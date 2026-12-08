/**
 * Telegram Webhook — SEM Telegraf (compatível com Cloudflare Workers)
 * Processa update manualmente e responde via api.telegram.org
 */
import { NextRequest, NextResponse } from "next/server";
import { getBotToken } from "@/lib/telegram";
import { getBotById } from "@/lib/bots";
import { handleIncomingMessage, getOrCreateConversation, appendMediaEvent, setLeadBlocked } from "@/lib/conversation";
import { withLeadLock } from "@/lib/lead-lock";
import { systemLog } from "@/lib/system-log";
import { getActiveSpecialistKey } from "@/lib/agents";
import { sleep, rand, getCachedFileId, cacheFileId, extractFileId } from "@/lib/delivery";
import { plansKeyboard, sendPixBlock, processCallback, type PlanView } from "@/lib/plan-buttons";
import { prisma } from "@/lib/db";
import { withDbRetry, healSchema, isMissingSchema, isTransientDbError } from "@/lib/ensure-schema";
import { maybeAudit } from "@/lib/audit";
import { enqueueRetry } from "@/lib/retry-queue";
import { enqueueStartDelay } from "@/lib/start-delay";
import { runFullCheck } from "@/lib/ai-health-runner";
import { traceOne, traceMany, type TraceEv } from "@/lib/trace";
import { ingestChannelPost, noteDetectedChannel, warnRegistry } from "@/lib/registry";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

// Diagnóstico: só mostra o erro real no chat se a variável SHOW_ERR=1 estiver definida no Worker.
const SHOW_ERR = process.env.SHOW_ERR === "1";
const errTag = (m: string) => (SHOW_ERR ? `\n\n[erro: ${m.replace(/\s+/g, " ").slice(0, 300)}]` : "");


/** Roda em segundo plano sem atrasar a resposta (waitUntil no Cloudflare; fire-and-forget fora dele). */
function defer(p: Promise<unknown>) {
  try {
    getCloudflareContext().ctx.waitUntil(p);
  } catch {
    void p;
  }
}

/**
 * Anti-duplicata: o Telegram reenvia o mesmo update se a resposta demora. A reivindicação é atômica no banco
 * (chave única), então vale mesmo entre instâncias diferentes. Em caso de dúvida (erro no banco) processa.
 */
const seenUpdates = new Set<string>();
async function unclaimUpdate(botId: string | undefined, updateId: number): Promise<void> {
  seenUpdates.delete(`upd:${botId || "p"}:${updateId}`);
  await prisma.setting.deleteMany({ where: { key: `upd:${botId || "p"}:${updateId}` } }).catch(() => {});
}

async function claimUpdate(botId: string | undefined, updateId: number): Promise<boolean> {
  const key = `upd:${botId || "p"}:${updateId}`;
  if (seenUpdates.has(key)) return false;
  seenUpdates.add(key);
  if (seenUpdates.size > 2000) seenUpdates.delete(seenUpdates.values().next().value as string);
  try {
    await prisma.setting.create({ data: { key, value: "1" } });
    if (Math.random() < 0.02) {
      prisma.setting.deleteMany({ where: { key: { startsWith: "upd:" }, updatedAt: { lt: new Date(Date.now() - 3600_000) } } }).catch(() => {});
    }
    return true;
  } catch (e) {
    return (e as { code?: string })?.code !== "P2002";
  }
}

/** Repete 1x quando o erro é de banco desatualizado ou conexão momentânea (nunca repete erro de lógica). */
async function retryDb<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (isMissingSchema(e)) await healSchema();
    else if (isTransientDbError(e)) await sleep(400 + Math.random() * 400);
    else throw e;
    return fn();
  }
}

async function tgApi(token: string, method: string, body: Record<string, unknown>) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    throw new Error(`Telegram ${method}: ${data.description || res.status}`);
  }
  return data;
}

function splitMessage(text: string): string[] {
  const cleaned = (text || "").trim();
  if (cleaned.length <= 190) return [cleaned];
  const sentences = cleaned.split(/(?<=[.!?…])\s+/);
  const chunks: string[] = [];
  let current = "";
  for (const s of sentences) {
    if ((current + " " + s).trim().length > 200) {
      if (current) chunks.push(current.trim());
      current = s;
    } else {
      current = current ? current + " " + s : s;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  // no máximo 3 balões: junta o excedente no último
  while (chunks.length > 3) { const last = chunks.pop()!; chunks[chunks.length - 1] += " " + last; }
  return chunks.length ? chunks : [cleaned];
}

/** Tempo de "digitando…" de quem escreve no celular: ~55 ms por letra, com variação, mín. 1,8 s e máx. 7 s. */
function typingMs(len: number, first: boolean): number {
  const base = (first ? 700 : 450) + len * rand(12, 20);
  return Math.round(Math.min(3800, Math.max(650, base)));
}

/** Mantém o "digitando…" aceso (o Telegram apaga a cada ~5 s) durante toda a espera. */
async function typeFor(token: string, chatId: string | number, ms: number, action = "typing") {
  let left = ms;
  while (left > 0) {
    await typing(token, chatId, action);
    const step = Math.min(left, 4000);
    await sleep(step);
    left -= step;
  }
}

type MediaOut = {
  type: string;
  fileId?: string | null;
  localPath?: string | null;
  caption?: string | null;
  mediaId?: string | null;
  channelId?: string | null;
  channelMsgId?: number | null;
} | null;

async function typing(token: string, chatId: string | number, action = "typing") {
  try { await tgApi(token, "sendChatAction", { chat_id: chatId, action }); } catch {}
}

/** Baixa o arquivo e sobe direto ao Telegram (multipart): contorna o limite de 20 MB (vídeo) / 5 MB (foto) do envio por URL. */
async function uploadFromUrl(token: string, method: string, field: string, chatId: string | number, url: string, caption?: string | null) {
  const src = await fetch(url);
  if (!src.ok) throw new Error(`download ${src.status}`);
  const len = Number(src.headers.get("content-length") || 0);
  if (len > 48 * 1024 * 1024) throw new Error("arquivo acima de 48 MB");
  const blob = await src.blob();
  const fd = new FormData();
  fd.append("chat_id", String(chatId));
  if (caption) fd.append("caption", caption);
  fd.append(field, blob, field === "video" ? "video.mp4" : field === "animation" ? "anim.mp4" : "foto.jpg");
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", body: fd });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) throw new Error(`Telegram ${method} upload: ${data.description || res.status}`);
  return data;
}

/**
 * Envia a mídia tentando, em ordem: file_id em cache → file_id do canal de registro → URL → upload direto → cópia do canal.
 * Antes só tentava UMA via (a URL) e a falha ficava silenciosa; agora cai na próxima e registra o motivo.
 */
async function sendMedia(token: string, chatId: string | number, media: MediaOut, botId: string | null | undefined, conversationId?: string) {
  if (!media) return;
  const isVideo = media.type === "video";
  const isAnim = media.type === "animation";
  const method = isAnim ? "sendAnimation" : isVideo ? "sendVideo" : "sendPhoto";
  const field = isAnim ? "animation" : isVideo ? "video" : "photo";
  const cached = await getCachedFileId(botId, media.mediaId);
  const url = media.localPath?.startsWith("http") ? media.localPath : null;

  type Via = { kind: "id" | "url" | "upload" | "copy"; value?: string };
  const via: Via[] = [];
  if (cached) via.push({ kind: "id", value: cached });
  if (media.fileId && media.fileId !== cached) via.push({ kind: "id", value: media.fileId });
  if (url) via.push({ kind: "url", value: url }, { kind: "upload", value: url });
  if (media.channelId && media.channelMsgId) via.push({ kind: "copy" });
  if (via.length === 0) {
    await traceOne({ leadId: conversationId, botId, engine: "send", step: "midia", ok: false, detail: "mídia sem arquivo (sem file_id, URL ou canal)", data: { tipo: media.type, mediaId: media.mediaId } });
    if (conversationId) await appendMediaEvent(conversationId, "sent", media.type, { caption: media.caption, mediaId: media.mediaId, status: "failed" });
    await systemLog("warn", "webhook.media", "mídia sem arquivo (sem file_id, URL ou canal)", { mediaId: media.mediaId });
    return;
  }

  await typing(token, chatId, isVideo || isAnim ? "upload_video" : "upload_photo");
  await sleep(rand(700, 1300));

  const errors: string[] = [];
  const tMedia = Date.now();
  for (const v of via) {
    try {
      let res: any;
      if (v.kind === "id" || v.kind === "url") {
        res = await tgApi(token, method, { chat_id: chatId, [field]: v.value, caption: media.caption || undefined, ...(isVideo ? { supports_streaming: true } : {}) });
      } else if (v.kind === "upload") {
        res = await uploadFromUrl(token, method, field, chatId, v.value as string, media.caption);
      } else {
        res = await tgApi(token, "copyMessage", { chat_id: chatId, from_chat_id: media.channelId, message_id: media.channelMsgId, caption: media.caption || "" });
      }
      if (v.kind !== "copy" && !cached) await cacheFileId(botId, media.mediaId, extractFileId(res, media.type));
      if (conversationId) await appendMediaEvent(conversationId, "sent", media.type, { caption: media.caption, mediaId: media.mediaId, status: "sent" });
      await traceOne({ leadId: conversationId, botId, engine: "send", step: "midia", ms: Date.now() - tMedia, detail: `enviada via ${v.kind}`, data: { tipo: media.type, via: v.kind, tentativas_falhas: errors, mediaId: media.mediaId, legenda: media.caption } });
      return;
    } catch (e) {
      errors.push(`${v.kind}: ${e instanceof Error ? e.message : String(e)}`.slice(0, 160));
    }
  }
  if (conversationId) await appendMediaEvent(conversationId, "sent", media.type, { caption: media.caption, mediaId: media.mediaId, status: "failed" });
  await traceOne({ leadId: conversationId, botId, engine: "send", step: "midia", ok: false, ms: Date.now() - tMedia, detail: errors.join(" | ").slice(0, 300), data: { tipo: media.type, erros: errors, mediaId: media.mediaId } });
  await systemLog("warn", "webhook.media", errors.join(" | ").slice(0, 480), { mediaId: media.mediaId });
  await warnRegistry(botId, "media-send", `Falha ao enviar mídia ao lead: ${errors.join(" | ").slice(0, 300)}`);
}

/** Tempo de "ler" a mensagem do lead antes de começar a digitar (sem mostrar "digitando"): mais texto = leitura mais longa. */
function readMs(readLen = 0): number {
  return Math.round(Math.min(2800, rand(650, 1200) + Math.min(readLen, 120) * rand(5, 11)));
}

export async function sendReply(
  token: string,
  chatId: string | number,
  text: string,
  media?: MediaOut,
  pixCode?: string | null,
  conversationId?: string,
  plans?: PlanView[] | null,
  paymentId?: string | null,
  opts?: { isStart?: boolean; botId?: string | null; readLen?: number }
) {
  const call = (method: string, body: Record<string, unknown>) => tgApi(token, method, body);
  const ev: TraceEv[] = [];
  const mark = (step: string, x: Partial<TraceEv> = {}) =>
    ev.push({ at: Date.now(), leadId: conversationId, botId: opts?.botId ?? null, engine: "send", step, ...x });
  try {
    // Nunca responde "na hora": primeiro lê (sem "digitando"), depois digita. No /start já existe uma espera própria.
    if (!opts?.isStart) {
      const rd = readMs(opts?.readLen);
      await sleep(rd);
      mark("leitura", { ms: rd, detail: `leu a mensagem (${opts?.readLen ?? 0} letras) por ${rd}ms`, data: { letras_lidas: opts?.readLen ?? 0 } });
    }

    // Planos: uma única mensagem com os botões configurados
    if (plans && plans.length > 0) {
      const tp = typingMs(Math.min(text.length, 140), true);
      await typeFor(token, chatId, tp);
      const ts = Date.now();
      await tgApi(token, "sendMessage", { chat_id: chatId, text, reply_markup: { inline_keyboard: plansKeyboard(plans) } });
      mark("planos", { ms: Date.now() - ts, detail: `menu com ${plans.length} plano(s)`, data: { digitando_ms: tp, texto: text, planos: plans.map((p) => ({ label: p.label, preco: p.price })) } });
      return; // nunca envia mídia junto do menu de planos
    }

    // PIX: um único bloco (texto + código copiável + botões). Digita o texto de verdade e "gera o código" com uma pausa extra.
    if (pixCode) {
      const tp = typingMs(Math.min(text.length, 160), true) + Math.round(rand(1800, 3200));
      await typeFor(token, chatId, tp);
      const ts = Date.now();
      await sendPixBlock(call, chatId, text, pixCode, paymentId);
      mark("pix_bloco", { ms: Date.now() - ts, detail: "bloco Pix enviado", data: { digitando_ms: tp, texto: text, pagamento: paymentId } });
      return;
    }

    // Mensagens curtas; o delay 30–60s do /start é feito pela fila start-delay (não bloqueia o Worker)
    let parts: string[];
    if (opts?.isStart) {
      parts = text.split(/\n{2,}/).map((t) => t.trim()).filter(Boolean);
    } else {
      parts = splitMessage(text);
    }

    for (let i = 0; i < parts.length; i++) {
      let pause = 0;
      if (i > 0) { pause = rand(600, 1500); await sleep(pause); } // respiro entre um balão e outro (pausa pra "pensar")
      const tp = typingMs(parts[i].length, i === 0);
      await typeFor(token, chatId, tp);
      const ts = Date.now();
      await tgApi(token, "sendMessage", { chat_id: chatId, text: parts[i], disable_web_page_preview: true });
      mark("balao", {
        ms: Date.now() - ts,
        detail: `${i + 1}/${parts.length} "${parts[i].slice(0, 50)}"`,
        data: { indice: i + 1, total: parts.length, chars: parts[i].length, texto: parts[i], digitando_ms: tp, ms_por_letra: Math.round(tp / Math.max(1, parts[i].length)), pausa_antes_ms: Math.round(pause) },
      });
    }

    await sendMedia(token, chatId, media ?? null, opts?.botId, conversationId);
  } catch (e) {
    mark("erro_envio", { ok: false, detail: (e instanceof Error ? e.message : String(e)).slice(0, 300), data: { texto: text } });
    throw e;
  } finally {
    await traceMany(ev);
  }
}

export async function processTelegramWebhook(req: NextRequest, botId?: string) {
  const started = Date.now();
  process.env.WLC_SERVERLESS = "1";

  try {
    const configuredSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (configuredSecret) {
      const suppliedSecret = req.headers.get("x-telegram-bot-api-secret-token");
      if (suppliedSecret !== configuredSecret) return NextResponse.json({ ok: false, error: "Webhook não autorizado" }, { status: 401 });
    }
    const bot = botId ? await getBotById(botId) : null;
    const token = botId ? (bot?.isActive ? bot.token : null) : await getBotToken();
    if (!token) {
      await systemLog("error", "webhook", "Token não configurado");
      return NextResponse.json({ ok: false, error: "Token not configured" }, { status: 503 });
    }

    const update = await req.json();
    if (!update || typeof update.update_id !== "number") {
      return NextResponse.json({ ok: false, error: "Invalid update" }, { status: 400 });
    }

    if (!(await claimUpdate(botId, update.update_id))) {
      return NextResponse.json({ ok: true, duplicate: true });
    }

    if (update.callback_query) {
      try {
        const cbKey = `${botId || "primary"}:${update.callback_query.message?.chat?.id ?? update.callback_query.from.id}:${update.callback_query.from.id}`;
        await withLeadLock(cbKey, () =>
          processCallback(
            (method, body) => tgApi(token, method, body),
            update.callback_query,
            { botId: botId || null }
          )
        );
      } catch (err) {
        await systemLog("error", "webhook.callback", err instanceof Error ? err.message : String(err));
      }
      return NextResponse.json({ ok: true, callback: true });
    }

    // Lead bloqueou (kicked) ou desbloqueou (member) o bot: alimenta o funil "Saiu".
    if (update.channel_post || update.edited_channel_post) {
      try {
        await ingestChannelPost(botId || null, token, update.channel_post || update.edited_channel_post, !!update.edited_channel_post);
      } catch (err) {
        await systemLog("warn", "webhook.channel", err instanceof Error ? err.message : String(err));
      }
      return NextResponse.json({ ok: true, channel: true });
    }

    if (update.my_chat_member) {
      const m = update.my_chat_member;
      if (m.chat?.type === "channel" && m.new_chat_member?.status === "administrator") {
        // Bot virou admin de um canal: aparece no painel (Mídia → Canal de registro) para o dono confirmar
        await noteDetectedChannel(botId || null, m.chat);
        return NextResponse.json({ ok: true, member: true });
      }
      if (m.chat?.type === "private" && m.from) {
        const status = m.new_chat_member?.status;
        await setLeadBlocked(String(m.from.id), String(m.chat.id), botId || null, status === "kicked" || status === "left");
      }
      return NextResponse.json({ ok: true, member: true });
    }

    const msg = update.message || update.edited_message;
    if (!msg) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const from = msg.from;
    const chat = msg.chat;
    if (!from || !chat) {
      return NextResponse.json({ ok: true, ignored: "no from/chat" });
    }

    const chatId = chat.id;
    const leadKey = `${botId || "primary"}:${chatId}:${from.id}`;
    const text: string | undefined = typeof msg.text === "string" ? msg.text : undefined;

    await systemLog("info", "webhook", `update ${update.update_id}`, {
      from: leadKey,
      text: text?.slice(0, 80) || (msg.photo ? "[photo]" : msg.sticker ? "[sticker]" : "[other]"),
    });

    // /start  (o texto depois de "/start " é a campanha: t.me/bot?start=<campanha>)
    if (text === "/start" || (typeof text === "string" && text.startsWith("/start "))) {
      const startCampaign = typeof text === "string" ? text.slice(7).trim().replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40) || undefined : undefined;
      let auditConvId: string | null = null;
      const tLock = Date.now();
      try {
        await withLeadLock(leadKey, async () => {
          const lockWait = Date.now() - tLock;
          const tConv = Date.now();
          const conv = await withDbRetry(() => getOrCreateConversation(String(from.id), String(chatId), {
            username: from.username, firstName: from.first_name, lastName: from.last_name,
            botId: botId || null, defaultSpecialist: bot?.defaultSpecialist,
            languageCode: from.language_code, isPremium: !!from.is_premium, campaign: startCampaign,
          }));
          auditConvId = conv.id;
          // Marca o início da sessão (cada /start abre uma sessão nova no JSON de auditoria)
          await traceOne({
            leadId: conv.id, botId: botId || null, engine: "start", step: "recebido", ms: Date.now() - tConv,
            detail: `/start de ${from.first_name || from.username || from.id}${startCampaign ? ` campanha=${startCampaign}` : ""}`,
            data: { lead_key: leadKey, telegram_user: String(from.id), username: from.username || null, nome: from.first_name || null, idioma: from.language_code || null, premium: !!from.is_premium, campanha: startCampaign || null, update_id: update.update_id, espera_lock_ms: lockWait, conversa_preexistente: Array.isArray((conv as any).messages) ? (conv as any).messages.length > 0 : null },
          });
          const tStart = Date.now();
          const result = await retryDb(() => handleIncomingMessage({
            telegramUserId: String(from.id),
            chatId: String(chatId),
            text: "/start",
            username: from.username,
            firstName: from.first_name,
            lastName: from.last_name,
            isStart: true,
            botId: botId || null,
            defaultSpecialist: bot?.defaultSpecialist,
            languageCode: from.language_code,
            isPremium: !!from.is_premium,
            campaign: startCampaign,
          }));
          // Recepção humanizada: agenda saudação 30–60s (sem segurar o Worker nem digitar o tempo todo)
          const delayMs = Math.round(rand(30_000, 60_000));
          const queued = await enqueueStartDelay({
            botId: botId || null,
            chatId: String(chatId),
            conversationId: conv.id,
            telegramUserId: String(from.id),
            text: result.text,
            delayMs,
          });
          await traceOne({
            leadId: conv.id, botId: botId || null, engine: "start", step: "delay_agendado", ok: queued, ms: Date.now() - tStart,
            detail: queued ? `saudação em ${Math.round(delayMs / 1000)}s: "${result.text.slice(0, 40)}"` : "fila falhou: enviando na hora",
            data: { delayMs, enviar_em: new Date(Date.now() + delayMs).toISOString(), texto: result.text, fila_ok: queued, processamento_start_ms: Date.now() - tStart },
          });
          if (!queued) {
            // fallback: envia na hora se a fila falhar (sem o delay longo)
            await sendReply(token, chatId, result.text, null, null, conv.id, null, null, { isStart: false, botId });
          }
        });
        await systemLog("info", "webhook", `/start ok ${Date.now() - started}ms`, { lead: leadKey });
        await traceOne({ leadId: auditConvId, botId: botId || null, engine: "start", step: "webhook_ok", ms: Date.now() - started, detail: `webhook /start concluído em ${Date.now() - started}ms` });
        // Robô de saúde: testa as APIs e posta no canal de registro (intervalo mínimo entre checks; não atrasa o lead)
        defer(runFullCheck({ trigger: "/start", botId: botId || null }));
      } catch (err) {
        const m = err instanceof Error ? err.message : String(err);
        await systemLog("error", "webhook.start", m, { lead: leadKey });
        const queued = await enqueueRetry(`${botId || "primary"}:${update.update_id}`, {
          kind: "start", botId: botId || null, chatId: String(chatId), telegramUserId: String(from.id), text: "/start",
          username: from.username, firstName: from.first_name, lastName: from.last_name,
          defaultSpecialist: bot?.defaultSpecialist, languageCode: from.language_code, isPremium: !!from.is_premium,
        }, m).catch(() => false);
        await traceOne({ leadId: auditConvId, botId: botId || null, engine: "start", step: "erro", ok: false, ms: Date.now() - started, detail: m.slice(0, 300), data: { lead_key: leadKey, erro: m.slice(0, 800), enfileirado_para_retry: !!queued } });
        if (!queued) {
          // nem a fila gravou (banco fora): devolve 503 e libera o update para o Telegram reentregar até estabilizar
          await unclaimUpdate(botId, update.update_id);
          return NextResponse.json({ ok: false, error: "queue_unavailable" }, { status: 503 });
        }
      }
      return NextResponse.json({ ok: true, ms: Date.now() - started });
    }

    // texto normal
    if (text && !text.startsWith("/")) {
      let auditConvId: string | null = null;
      const tLock = Date.now();
      try {
        await withLeadLock(leadKey, async () => {
          const lockWait = Date.now() - tLock;
          const conv = await withDbRetry(() => getOrCreateConversation(String(from.id), String(chatId), {
            username: from.username, firstName: from.first_name, lastName: from.last_name,
            botId: botId || null, defaultSpecialist: bot?.defaultSpecialist,
          }));
          auditConvId = conv.id;
          await traceOne({
            leadId: conv.id, botId: botId || null, engine: "webhook", step: "texto_recebido",
            detail: `lead: "${text.slice(0, 80)}"`,
            data: { texto: text, chars: text.length, update_id: update.update_id, editada: !!update.edited_message, espera_lock_ms: lockWait },
          });
          const result = await handleIncomingMessage({
            telegramUserId: String(from.id),
            chatId: String(chatId),
            text,
            username: from.username,
            firstName: from.first_name,
            lastName: from.last_name,
            botId: botId || null,
            defaultSpecialist: bot?.defaultSpecialist,
            languageCode: from.language_code,
            isPremium: !!from.is_premium,
          });
          await sendReply(token, chatId, result.text, result.media, result.pixCode, conv.id, result.plans, result.paymentId, { botId, readLen: text.length });
        });
        await systemLog("info", "webhook", `text ok ${Date.now() - started}ms`, { lead: leadKey });
        await traceOne({ leadId: auditConvId, botId: botId || null, engine: "webhook", step: "turno_ok", ms: Date.now() - started, detail: `turno completo em ${Date.now() - started}ms (do webhook até o último balão)` });
        maybeAudit(defer); // Logs-Chat: a cada 20 leads sem venda, audita em segundo plano
      } catch (err) {
        const m = err instanceof Error ? err.message : String(err);
        await systemLog("error", "webhook.text", m, { lead: leadKey });
        // Falhou: entra na fila e o cron responde em instantes (o lead não vê erro nem precisa reenviar)
        const queued = await enqueueRetry(`${botId || "primary"}:${update.update_id}`, {
          kind: "text", botId: botId || null, chatId: String(chatId), telegramUserId: String(from.id), text,
          username: from.username, firstName: from.first_name, lastName: from.last_name,
          defaultSpecialist: bot?.defaultSpecialist, languageCode: from.language_code, isPremium: !!from.is_premium,
        }, m).catch(() => false);
        await traceOne({ leadId: auditConvId, botId: botId || null, engine: "webhook", step: "erro", ok: false, ms: Date.now() - started, detail: m.slice(0, 300), data: { lead_key: leadKey, texto: text, erro: m.slice(0, 800), enfileirado_para_retry: !!queued } });
        if (!queued) {
          await unclaimUpdate(botId, update.update_id);
          return NextResponse.json({ ok: false, error: "queue_unavailable" }, { status: 503 });
        }
      }
      return NextResponse.json({ ok: true, ms: Date.now() - started });
    }

    // foto / sticker / animation
    if (msg.photo || msg.sticker || msg.animation) {
      try {
        const name = from.first_name || "";
        const conv = await getOrCreateConversation(String(from.id), String(chatId), {
          username: from.username, firstName: from.first_name, lastName: from.last_name,
          botId: botId || null, defaultSpecialist: bot?.defaultSpecialist,
        });
        const mediaType = msg.photo ? "photo" : msg.animation ? "animation" : "sticker";
        await appendMediaEvent(conv.id, "received", mediaType, { status: "sent" });
        const specialistKey = conv.specialistKey || await getActiveSpecialistKey();
        const reply =
          specialistKey === "hot"
            ? name
              ? `Hmm ${name}... gostei do que vi 😏 Me fala o que você quer.`
              : "Hmm... gostei do que vi 😏 Me fala o que você quer."
            : name
              ? `Recebi, ${name}. Me conta melhor o que você precisa.`
              : "Recebi. Me conta melhor o que você precisa.";
        await tgApi(token, "sendMessage", { chat_id: chatId, text: reply });
      } catch (err) {
        await systemLog("error", "webhook.media", String(err));
      }
      return NextResponse.json({ ok: true, ms: Date.now() - started });
    }

    return NextResponse.json({ ok: true, ignored: "unhandled", ms: Date.now() - started });
  } catch (err) {
    const m = err instanceof Error ? err.message : String(err);
    console.error("[tg-webhook] fatal:", m);
    try {
      await systemLog("error", "webhook.fatal", m);
    } catch {}
    return NextResponse.json({ ok: false, error: m }, { status: 200 });
  }
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "telegram-webhook",
    engine: "native",
    message: "POST updates here. Diagnóstico: GET /api/telegram/status | Logs: GET /api/system-log",
  });
}

