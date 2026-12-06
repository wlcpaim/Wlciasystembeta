/**
 * Canal de registro — funciona como HD de mídia e como livro-caixa de vendas.
 *
 *  1) MÍDIA: tudo que for postado no canal (pelo admin ou pelo próprio painel) vira mídia do robô.
 *     O bot guarda o file_id do Telegram (sem limite de upload e sem Supabase) e envia ao lead por ele.
 *     Legenda opcional na 1ª linha:  #hot p5 Nome da mídia   (categoria, prioridade, label)
 *     Demais linhas = legenda que o lead vai ver.
 *  2) VENDAS: cada pagamento aprovado gera um "📋 REGISTRO ✅ Pagamento Aprovado!" no canal.
 *  3) FUNIL (opcional): novo lead e Pix gerado.
 *
 * Config por robô em Setting `regchan:<botId|main>`. Nada aqui lança erro para o fluxo de atendimento.
 */
import { prisma, getSetting, setSetting } from "./db";
import { getBotById, getPrimaryBotToken } from "./bots";
import { activeScope, cfgKey, ensureBotConfig, SPECS } from "./scope";
import { addMedia } from "./media";
import { systemLog } from "./system-log";
import { cleanPlanLabel } from "./pix-copy";

export type RegistryCfg = { channelId: string; title: string; sales: boolean; funnel: boolean };
export type DetectedChannel = { id: string; title: string; at: string };

const botKey = (botId?: string | null) => botId || "main";

export async function getRegistryCfg(botId?: string | null): Promise<RegistryCfg | null> {
  try {
    const raw = await getSetting(`regchan:${botKey(botId)}`);
    if (!raw) return null;
    const j = JSON.parse(raw);
    if (!j?.channelId) return null;
    return { channelId: String(j.channelId), title: String(j.title || ""), sales: j.sales !== false, funnel: !!j.funnel };
  } catch {
    return null;
  }
}

export async function setRegistryCfg(botId: string | null | undefined, cfg: RegistryCfg | null) {
  await setSetting(`regchan:${botKey(botId)}`, cfg ? JSON.stringify(cfg) : "");
}

export async function botToken(botId?: string | null): Promise<string | null> {
  if (!botId) return getPrimaryBotToken();
  const b = await getBotById(botId).catch(() => null);
  return b?.isActive ? b.token : null;
}

async function tg(token: string, method: string, body: Record<string, unknown> | FormData) {
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    ...(isForm ? { body: body as FormData } : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || data?.ok === false) throw new Error(data?.description || `HTTP ${res.status}`);
  return data;
}

// ---------------------------------------------------------------- conexão

/** Aceita -100123…, 123…, @canal ou https://t.me/canal */
function normalizeChannelRef(raw: string): string {
  const t = String(raw || "").trim();
  const link = t.match(/t\.me\/(?:c\/)?([A-Za-z0-9_]+)/i);
  if (link) return /^\d+$/.test(link[1]) ? `-100${link[1]}` : `@${link[1]}`;
  if (/^-?\d+$/.test(t)) return t.startsWith("-") ? t : `-100${t}`;
  return t.startsWith("@") ? t : `@${t}`;
}

export async function connectRegistry(botId: string | null, channelRef: string) {
  const token = await botToken(botId);
  if (!token) return { ok: false as const, error: "Robô sem token ativo." };
  const ref = normalizeChannelRef(channelRef);
  try {
    const chat = (await tg(token, "getChat", { chat_id: ref })).result;
    const me = (await tg(token, "getMe", {})).result;
    const member = (await tg(token, "getChatMember", { chat_id: chat.id, user_id: me.id })).result;
    const isAdmin = member.status === "administrator" || member.status === "creator";
    if (!isAdmin) return { ok: false as const, error: "O bot está no canal, mas não é administrador. Promova o bot a admin." };
    if (chat.type === "channel" && member.status === "administrator" && member.can_post_messages === false) {
      return { ok: false as const, error: "Dê ao bot a permissão de postar mensagens no canal." };
    }
    const cfg: RegistryCfg = {
      channelId: String(chat.id),
      title: String(chat.title || chat.username || chat.id),
      sales: true,
      funnel: false,
    };
    const prev = await getRegistryCfg(botId);
    if (prev && prev.channelId === cfg.channelId) {
      cfg.sales = prev.sales;
      cfg.funnel = prev.funnel;
    }
    await setRegistryCfg(botId, cfg);
    return { ok: true as const, cfg };
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    if (/chat not found|not found/i.test(m)) {
      return { ok: false as const, error: "Canal não encontrado. Adicione o bot como admin do canal e use o @ público ou o ID (-100…)." };
    }
    return { ok: false as const, error: m.slice(0, 200) };
  }
}

/** Canais onde o bot virou admin (aparecem no painel para o dono confirmar; nunca conecta sozinho). */
export async function noteDetectedChannel(botId: string | null, chat: { id: number | string; title?: string }) {
  try {
    const key = `regchan:detected:${botKey(botId)}`;
    const list: DetectedChannel[] = JSON.parse((await getSetting(key)) || "[]");
    const id = String(chat.id);
    const next = [{ id, title: String(chat.title || id), at: new Date().toISOString() }, ...list.filter((c) => c.id !== id)].slice(0, 5);
    await setSetting(key, JSON.stringify(next));
  } catch {}
}
export async function getDetectedChannels(botId: string | null): Promise<DetectedChannel[]> {
  try {
    return JSON.parse((await getSetting(`regchan:detected:${botKey(botId)}`)) || "[]");
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------- publicar no canal

/** Envia texto ao canal de registro. Nunca lança. */
export async function postRegistry(botId: string | null | undefined, text: string, opts?: { force?: boolean }): Promise<boolean> {
  try {
    const cfg = await getRegistryCfg(botId);
    if (!cfg) return false;
    const token = await botToken(botId);
    if (!token) return false;
    await tg(token, "sendMessage", { chat_id: cfg.channelId, text: text.slice(0, 4000), disable_web_page_preview: true });
    return true;
  } catch (e) {
    await systemLog("warn", "registry.post", e instanceof Error ? e.message : String(e), { botId: botId || "main" });
    return false;
  }
}

/** Aviso operacional no canal (no máximo 1 a cada `minutes` por chave) — ex.: mídia que não saiu. Nunca lança. */
export async function warnRegistry(botId: string | null | undefined, key: string, text: string, minutes = 10) {
  try {
    if (!(await getRegistryCfg(botId))) return;
    const k = `reg:warn:${botKey(botId)}:${key}`;
    const last = Number((await getSetting(k)) || 0);
    if (Date.now() - last < minutes * 60_000) return;
    await setSetting(k, String(Date.now()));
    await postRegistry(botId, `⚠️ ${text}`);
  } catch {}
}

// ---------------------------------------------------------------- mídia

type ParsedCaption = { spec: string; priority: number; label: string; caption: string };

/**
 * 1ª linha com tags => cabeçalho: "#hot p5 Nome". Sem tags => tudo é legenda.
 * Categorias: hot, mkt, linkhot, freefire. Prioridade: p1..p10 (ou #5).
 */
export function parseMediaCaption(raw: string | undefined, defaultSpec: string): ParsedCaption {
  const out: ParsedCaption = { spec: defaultSpec, priority: 5, label: "", caption: "" };
  const text = String(raw || "").trim();
  if (!text) return out;
  const [first, ...rest] = text.split(/\r?\n/);
  const tokens = first.trim().split(/\s+/);
  let hasTag = false;
  const labelWords: string[] = [];
  for (const tk of tokens) {
    const low = tk.toLowerCase().replace(/^#/, "");
    if (tk.startsWith("#") && SPECS.includes(low)) { out.spec = low; hasTag = true; continue; }
    const p = low.match(/^p(\d{1,2})$/) || (tk.startsWith("#") ? low.match(/^(\d{1,2})$/) : null);
    if (p && Number(p[1]) >= 1 && Number(p[1]) <= 10) { out.priority = Number(p[1]); hasTag = true; continue; }
    labelWords.push(tk);
  }
  if (hasTag) {
    out.label = labelWords.join(" ").slice(0, 80);
    out.caption = rest.join("\n").trim().slice(0, 1000);
  } else {
    out.caption = text.slice(0, 1000);
  }
  return out;
}

function mediaOf(post: any): { type: "photo" | "video" | "animation"; fileId: string } | null {
  if (post.photo?.length) return { type: "photo", fileId: post.photo[post.photo.length - 1].file_id };
  if (post.animation?.file_id) return { type: "animation", fileId: post.animation.file_id };
  if (post.video?.file_id) return { type: "video", fileId: post.video.file_id };
  return null;
}

async function react(token: string, chatId: string | number, messageId: number, emoji: string, fallbackText: string) {
  try {
    await tg(token, "setMessageReaction", { chat_id: chatId, message_id: messageId, reaction: [{ type: "emoji", emoji }] });
  } catch {
    try {
      await tg(token, "sendMessage", { chat_id: chatId, text: fallbackText, reply_to_message_id: messageId, disable_notification: true });
    } catch {}
  }
}

/** Post (novo ou editado) no canal de registro => mídia do robô. Idempotente por (canal, mensagem). */
export async function ingestChannelPost(botId: string | null, token: string, post: any, edited: boolean) {
  const cfg = await getRegistryCfg(botId);
  if (!cfg || String(post?.chat?.id) !== cfg.channelId) return; // só o canal conectado vale
  const m = mediaOf(post);
  if (!m) {
    if (post.document) {
      await react(token, cfg.channelId, post.message_id, "🤔", "⚠️ Envie como foto/vídeo (não como arquivo) para eu registrar.");
    }
    return;
  }

  const bot = botId ? await getBotById(botId).catch(() => null) : null;
  const defaultSpec = SPECS.includes(bot?.defaultSpecialist || "") ? (bot!.defaultSpecialist as string) : "hot";
  const p = parseMediaCaption(post.caption, defaultSpec);

  const scope = await activeScope(botId);
  await ensureBotConfig(scope);
  const key = cfgKey(p.spec, scope);

  const existing = await prisma.media.findFirst({ where: { channelId: cfg.channelId, channelMsgId: post.message_id } });
  if (existing) {
    if (!edited) return; // reentrega do mesmo post
    await prisma.media.update({
      where: { id: existing.id },
      data: { specialistKey: key, priority: p.priority, label: p.label || null, caption: p.caption || null, fileId: m.fileId, type: m.type },
    });
    await react(token, cfg.channelId, post.message_id, "👌", `✅ Atualizada: ${p.spec.toUpperCase()} · P${p.priority}${p.label ? ` · ${p.label}` : ""}`);
    return;
  }

  await addMedia({
    specialistKey: key,
    type: m.type,
    fileId: m.fileId,
    priority: p.priority,
    caption: p.caption || undefined,
    label: p.label || undefined,
    channelId: cfg.channelId,
    channelMsgId: post.message_id,
  });
  await react(token, cfg.channelId, post.message_id, "👍", `✅ Registrada: ${p.spec.toUpperCase()} · P${p.priority}${p.label ? ` · ${p.label}` : ""}`);
}

/** Painel: envia o arquivo ao canal (vira o "HD") e devolve o file_id + id da mensagem. Lança em caso de falha. */
export async function postMediaToRegistry(
  botId: string | null,
  file: Blob & { name?: string },
  meta: { spec: string; priority: number; label?: string; caption?: string }
) {
  const cfg = await getRegistryCfg(botId);
  const token = await botToken(botId);
  if (!cfg || !token) throw new Error("Canal de registro não configurado");
  const isVideo = (file.type || "").startsWith("video");
  const header = `#${meta.spec} p${meta.priority}${meta.label ? ` ${meta.label}` : ""}`;
  const caption = [header, meta.caption].filter(Boolean).join("\n").slice(0, 1024);
  const fd = new FormData();
  fd.append("chat_id", cfg.channelId);
  fd.append("caption", caption);
  fd.append(isVideo ? "video" : "photo", file, file.name || (isVideo ? "video.mp4" : "foto.jpg"));
  if (isVideo) fd.append("supports_streaming", "true");
  const res = await tg(token, isVideo ? "sendVideo" : "sendPhoto", fd);
  const r = res.result;
  const fileId = isVideo ? r.video?.file_id : r.photo?.[r.photo.length - 1]?.file_id;
  if (!fileId) throw new Error("Telegram não devolveu o file_id");
  return { type: (isVideo ? "video" : "photo") as "video" | "photo", fileId: String(fileId), channelId: cfg.channelId, channelMsgId: Number(r.message_id) };
}

// ---------------------------------------------------------------- vendas / funil

const dur = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h ${Math.floor((s % 3600) / 60)}m ${s % 60}s`;
};
const money = (n: number) => `R$ ${n.toFixed(2)}`;

/** Meia-noite de hoje em Brasília (UTC-3, sem horário de verão desde 2019) */
function startOfTodayBR(): Date {
  const br = new Date(Date.now() - 3 * 3600_000);
  return new Date(Date.UTC(br.getUTCFullYear(), br.getUTCMonth(), br.getUTCDate(), 3, 0, 0));
}

async function leadBlock(conv: any, botId: string | null) {
  const bot = botId ? await getBotById(botId).catch(() => null) : null;
  const name = [conv.firstName, conv.lastName].filter(Boolean).join(" ") || conv.displayName || "—";
  return [
    `🤖 Bot: ${bot?.username ? `@${bot.username}` : bot?.name || "principal"}`,
    `🆔 ID Bot: ${botId || "principal"}`,
    `🆔 ID Cliente: ${conv.telegramUserId}`,
    `👤 Nome de Perfil: ${name}`,
    `🔗 Slug: ${conv.username ? `@${conv.username}` : "Sem username"}`,
    `🌍 Idioma: ${conv.languageCode || "—"}`,
    `⭐ Telegram Premium: ${conv.isPremium ? "Sim" : "Não"}`,
  ];
}

/** Pagamento aprovado => registro no canal. Exatamente uma vez por pagamento (retries do gateway não duplicam). */
export async function registerSale(paymentId: string) {
  try {
    const pay = await prisma.payment.findUnique({ where: { id: paymentId }, include: { conversation: true } });
    if (!pay?.paidAt) return;
    const conv = pay.conversation;
    const botId = conv.botId ?? null;
    const cfg = await getRegistryCfg(botId);
    if (!cfg || !cfg.sales) return;

    const claimKey = `reg:sale:${pay.id}`;
    try {
      await prisma.setting.create({ data: { key: claimKey, value: "1" } });
    } catch {
      return; // já registrado
    }

    const fromRemarketing =
      !!conv.lastRemarketingAt &&
      pay.createdAt.getTime() >= conv.lastRemarketingAt.getTime() &&
      pay.createdAt.getTime() - conv.lastRemarketingAt.getTime() <= 24 * 3600_000;
    const campaign = conv.campaign || "Orgânico/Direto";

    const today = await prisma.payment.findMany({
      where: {
        status: "paid",
        paidAt: { gte: startOfTodayBR() },
        conversation: { botId, campaign: conv.campaign ?? null },
      },
      select: { amount: true },
    });
    const total = today.reduce((a, p) => a + p.amount, 0);

    const lines = [
      "📋 REGISTRO",
      "✅ Pagamento Aprovado!",
      "",
      ...(await leadBlock(conv, botId)),
      "",
      `📦 Categoria: ${fromRemarketing ? "Remarketing" : `Funil ${pay.specialistKey.toUpperCase()}`}`,
      `📦 Plano: ${cleanPlanLabel(pay.planLabel)}`,
      `💵 Valor: ${money(pay.amount)}`,
      `⏱️ Duração: Vitalício`,
      `⏳ Tempo Conversão: ${dur(pay.paidAt.getTime() - conv.createdAt.getTime())}`,
      "",
      `🔑 ID Transação Interna: ${pay.id}`,
      `🏦 ID Transação Gateway: ${pay.syncIdentifier || "—"}`,
      `💱 Tipo Moeda: BRL`,
      `💳 Método Pagamento: pix`,
      `🏪 Plataforma Pagamento: syncpay`,
      "",
      `📢 Campanha: ${campaign}`,
      `📊 Vendas desta campanha hoje: ${today.length}`,
      `💰 Faturamento desta campanha hoje: ${money(total)}`,
    ];
    const ok = await postRegistry(botId, lines.join("\n"));
    if (!ok) await prisma.setting.deleteMany({ where: { key: claimKey } }).catch(() => {}); // permite nova tentativa no retry do gateway
  } catch (e) {
    await systemLog("warn", "registry.sale", e instanceof Error ? e.message : String(e));
  }
}

/** Eventos de funil (opcional no painel): novo lead e Pix gerado. Nunca lança. */
export async function registryFunnel(
  kind: "lead" | "pix",
  conv: any,
  extra?: { amount?: number; planLabel?: string | null }
) {
  try {
    const botId = conv.botId ?? null;
    const cfg = await getRegistryCfg(botId);
    if (!cfg || !cfg.funnel) return;
    const lines = ["📋 REGISTRO", kind === "lead" ? "🆕 Novo lead" : "🧾 Pix gerado", "", ...(await leadBlock(conv, botId))];
    if (kind === "pix" && extra?.amount != null) {
      lines.push("", `📦 Plano: ${cleanPlanLabel(extra.planLabel)}`, `💵 Valor: ${money(extra.amount)}`);
    }
    lines.push("", `📢 Campanha: ${conv.campaign || "Orgânico/Direto"}`);
    await postRegistry(botId, lines.join("\n"));
  } catch {}
}
