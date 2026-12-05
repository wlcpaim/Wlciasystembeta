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
  if (cleaned.length <= 140) return [cleaned];
  const sentences = cleaned.split(/(?<=[.!?…])\s+/);
  const chunks: string[] = [];
  let current = "";
  for (const s of sentences) {
    if ((current + " " + s).trim().length > 155) {
      if (current) chunks.push(current.trim());
      current = s;
    } else {
      current = current ? current + " " + s : s;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.length ? chunks : [cleaned];
}

type MediaOut = {
  type: string;
  fileId?: string | null;
  localPath?: string | null;
  caption?: string | null;
  mediaId?: string | null;
} | null;

async function typing(token: string, chatId: string | number, action = "typing") {
  try { await tgApi(token, "sendChatAction", { chat_id: chatId, action }); } catch {}
}

/** Mídia enviada UMA vez: reaproveita o file_id do Telegram (sem novo upload) e grava o file_id no 1º envio */
async function sendMedia(token: string, chatId: string | number, media: MediaOut, botId: string | null | undefined, conversationId?: string) {
  if (!media) return;
  const cached = await getCachedFileId(botId, media.mediaId);
  const src = cached || (media.localPath?.startsWith("http") ? media.localPath : media.fileId || null);
  if (!src) return;
  const isVideo = media.type === "video";
  await typing(token, chatId, isVideo ? "upload_video" : "upload_photo");
  await sleep(rand(700, 1200));
  try {
    const res = await tgApi(token, isVideo ? "sendVideo" : "sendPhoto", {
      chat_id: chatId,
      [isVideo ? "video" : "photo"]: src,
      caption: media.caption || undefined,
    });
    if (!cached) await cacheFileId(botId, media.mediaId, extractFileId(res, media.type));
    if (conversationId) await appendMediaEvent(conversationId, "sent", media.type, { caption: media.caption, mediaId: media.mediaId, status: "sent" });
  } catch (e) {
    if (conversationId) await appendMediaEvent(conversationId, "sent", media.type, { caption: media.caption, mediaId: media.mediaId, status: "failed" });
    await systemLog("warn", "webhook.media", String(e));
  }
}

async function sendReply(
  token: string,
  chatId: string | number,
  text: string,
  media?: MediaOut,
  pixCode?: string | null,
  conversationId?: string,
  plans?: PlanView[] | null,
  paymentId?: string | null,
  opts?: { isStart?: boolean; botId?: string | null }
) {
  const call = (method: string, body: Record<string, unknown>) => tgApi(token, method, body);

  // Planos: uma única mensagem com os botões configurados
  if (plans && plans.length > 0) {
    await typing(token, chatId);
    await sleep(rand(800, 1300));
    await tgApi(token, "sendMessage", { chat_id: chatId, text, reply_markup: { inline_keyboard: plansKeyboard(plans) } });
    return; // nunca envia mídia junto do menu de planos
  }

  // PIX: um único bloco (texto + código copiável + botões). Sem texto extra, sem mídia.
  if (pixCode) {
    await typing(token, chatId);
    await sleep(rand(900, 1400));
    await sendPixBlock(call, chatId, text, pixCode, paymentId);
    return;
  }

  // /start: espera como quem acabou de ver a notificação, depois manda em mensagens curtas
  let parts: string[];
  if (opts?.isStart) {
    parts = text.split(/\n{2,}/).map((t) => t.trim()).filter(Boolean);
    await sleep(rand(2800, 4500));
  } else {
    parts = splitMessage(text);
  }

  for (let i = 0; i < parts.length; i++) {
    await typing(token, chatId);
    if (opts?.isStart) {
      // tempo de "digitação" proporcional ao tamanho; a 1ª fala é a mais lenta
      await sleep(Math.min(3200, (i === 0 ? 1500 : 1000) + parts[i].length * rand(28, 45)));
    } else {
      await sleep(i === 0 ? rand(1200, 1900) : rand(450, 800));
    }
    await tgApi(token, "sendMessage", { chat_id: chatId, text: parts[i], disable_web_page_preview: true });
  }

  await sendMedia(token, chatId, media ?? null, opts?.botId, conversationId);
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
    if (update.my_chat_member) {
      const m = update.my_chat_member;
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

    // /start
    if (text === "/start" || (typeof text === "string" && text.startsWith("/start "))) {
      try {
        await withLeadLock(leadKey, async () => {
          const conv = await withDbRetry(() => getOrCreateConversation(String(from.id), String(chatId), {
            username: from.username, firstName: from.first_name, lastName: from.last_name,
            botId: botId || null, defaultSpecialist: bot?.defaultSpecialist,
          }));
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
          }));
          await sendReply(token, chatId, result.text, null, null, conv.id, null, null, { isStart: true, botId });
        });
        await systemLog("info", "webhook", `/start ok ${Date.now() - started}ms`, { lead: leadKey });
      } catch (err) {
        const m = err instanceof Error ? err.message : String(err);
        await systemLog("error", "webhook.start", m, { lead: leadKey });
        try {
          // Falha no /start: o lead nunca vê erro. Recebe a saudação e o erro fica só no log (SHOW_ERR=1 mostra no chat).
          await tgApi(token, "sendMessage", {
            chat_id: chatId,
            text: (from.first_name ? `Oi ${from.first_name}, que bom te ver por aqui! 😘 Já já eu te respondo, me manda um oi?` : "Oi, que bom te ver por aqui! 😘 Já já eu te respondo, me manda um oi?") + errTag(m),
          });
        } catch {}
      }
      return NextResponse.json({ ok: true, ms: Date.now() - started });
    }

    // texto normal
    if (text && !text.startsWith("/")) {
      try {
        await withLeadLock(leadKey, async () => {
          const conv = await withDbRetry(() => getOrCreateConversation(String(from.id), String(chatId), {
            username: from.username, firstName: from.first_name, lastName: from.last_name,
            botId: botId || null, defaultSpecialist: bot?.defaultSpecialist,
          }));
          const result = await handleIncomingMessage({
            telegramUserId: String(from.id),
            chatId: String(chatId),
            text,
            username: from.username,
            firstName: from.first_name,
            lastName: from.last_name,
            botId: botId || null,
            defaultSpecialist: bot?.defaultSpecialist,
          });
          await sendReply(token, chatId, result.text, result.media, result.pixCode, conv.id, result.plans, result.paymentId, { botId });
        });
        await systemLog("info", "webhook", `text ok ${Date.now() - started}ms`, { lead: leadKey });
        maybeAudit(defer); // Logs-Chat: a cada 20 leads sem venda, audita em segundo plano
      } catch (err) {
        const m = err instanceof Error ? err.message : String(err);
        await systemLog("error", "webhook.text", m, { lead: leadKey });
        try {
          const soft = /gemini|api key|quota|429|timeout/i.test(m)
            ? "Tive um probleminha técnico rapidinho... me manda de novo que eu te respondo?"
            : "Travou aqui. Me manda de novo?";
          await tgApi(token, "sendMessage", { chat_id: chatId, text: soft + errTag(m) });
        } catch {}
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

