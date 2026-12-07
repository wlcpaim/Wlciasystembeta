/**
 * Shared Telegram bot handlers — used by runner (polling) and webhook (Cloudflare).
 */
import { Telegraf, Context, Input } from "telegraf";
import path from "path";
import { handleIncomingMessage, getOrCreateConversation, appendMediaEvent, setLeadBlocked } from "./conversation";
import { getPersona, getActiveSpecialistKey } from "./agents";
import { generateWithPersona } from "./gemini";
import { withLeadLock } from "./lead-lock";
import { plansKeyboard, sendPixBlock, processCallback, type PlanView } from "./plan-buttons";

export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Detecta ambiente serverless (Cloudflare Workers / OpenNext) */
function isServerless(): boolean {
  try {
    if (process.env.WLC_SERVERLESS === "1") return true;
    if (process.env.CF_PAGES || process.env.CF_WORKER || process.env.OPEN_NEXT) return true;
    if (typeof (globalThis as any).Cloudflare !== "undefined") return true;
    return false;
  } catch {
    return true;
  }
}

/** Tempo de "leu a notificação" antes de começar a digitar (humano realista). */
export function readDelay(isFirst = false): number {
  if (isServerless()) return isFirst ? 600 + Math.random() * 900 : 400 + Math.random() * 700;
  return isFirst ? 1200 + Math.random() * 2200 : 800 + Math.random() * 1800;
}

export function typingDelay(text: string, isFirst = false): number {
  // Ritmo humano: ~35-70 ms/char + pausa de pensamento. Cap para não travar Worker.
  // No /start (após espera 30-60s) usa digitação um pouco mais longa para parecer natural.
  if (isServerless()) return isFirst ? 900 + Math.random() * 900 : 400 + Math.random() * 450;
  const chars = Math.max(8, text.length);
  const base = isFirst ? 900 : 400;
  const perChar = 32 + Math.random() * 48;
  const thinking = 400 + Math.random() * 1100;
  return Math.min(7500, base + chars * perChar + thinking);
}

export function splitMessage(text: string): string[] {
  const cleaned = text.trim();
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
  return chunks.length > 0 ? chunks : [cleaned];
}

export async function sendHumanized(
  ctx: Context,
  text: string,
  media?: {
    type: string;
    fileId?: string | null;
    localPath?: string | null;
    caption?: string | null;
    mediaId?: string | null;
  } | null,
  conversationId?: string,
  pixCode?: string | null,
  plans?: PlanView[] | null,
  paymentId?: string | null,
  isStart = false
) {
  const call = (method: string, body: Record<string, unknown>) => ctx.telegram.callApi(method as any, body as any);
  let handled = false;
  const serverless = isServerless();
  if (plans && plans.length > 0) {
    await sleep(readDelay(true)); // leu a notificação
    try { await ctx.sendChatAction("typing"); } catch {}
    await sleep(typingDelay(text, true));
    await ctx.reply(text, { reply_markup: { inline_keyboard: plansKeyboard(plans) as any } });
    handled = true;
  } else if (pixCode && pixCode.trim()) {
    await sleep(readDelay(true));
    try { await ctx.sendChatAction("typing"); } catch {}
    await sleep(typingDelay(text + pixCode, true)); // digita texto + "gera" código
    await sendPixBlock(call, ctx.chat!.id, text, pixCode.trim(), paymentId);
    handled = true;
  }
  const parts = handled ? [] : isStart ? text.split(/\n{2,}/).map((t) => t.trim()).filter(Boolean) : splitMessage(text);
  // /start: no polling também usa a fila (mesmo comportamento do webhook). Se isStart, não envia aqui.
  if (isStart && parts.length) {
    try {
      const { enqueueStartDelay } = await import("./start-delay");
      const chatId = String(ctx.chat?.id ?? "");
      const from = ctx.from;
      const ok = await enqueueStartDelay({
        botId: null,
        chatId,
        conversationId: conversationId || "",
        telegramUserId: String(from?.id ?? ""),
        text,
      });
      if (ok) return; // cron entrega após 30–60s
    } catch {}
    // fallback: delay local só se a fila falhar (polling não-serverless)
    if (!serverless) await sleep(30_000 + Math.random() * 30_000);
  }

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (i === 0 && !isStart) await sleep(readDelay(false));
    try {
      await ctx.sendChatAction("typing");
    } catch {}
    await sleep(typingDelay(part, i === 0));
    await ctx.reply(part, { parse_mode: undefined });

    if (i < parts.length - 1) {
      await sleep(serverless ? 120 + Math.random() * 200 : 500 + Math.random() * 900);
    }
  }

  if (!handled && media && (media.fileId || media.localPath)) {
    if (!serverless) {
      await sleep(800 + Math.random() * 1000);
    }
    try {
      await ctx.sendChatAction(media.type === "video" ? "upload_video" : "upload_photo");
    } catch {}
    if (!serverless) {
      await sleep(900 + Math.random() * 900);
    }

    try {
      // No Worker só envia URL pública ou fileId — nunca arquivo local
      if (media.localPath && media.localPath.startsWith("http")) {
        if (media.type === "video") {
          await ctx.replyWithVideo(media.localPath, { caption: media.caption || undefined });
        } else {
          await ctx.replyWithPhoto(media.localPath, { caption: media.caption || undefined });
        }
        if (conversationId) await appendMediaEvent(conversationId, "sent", media.type, { caption: media.caption, mediaId: media.mediaId });
      } else if (media.fileId) {
        if (media.type === "video") {
          await ctx.replyWithVideo(media.fileId, { caption: media.caption || undefined });
        } else {
          await ctx.replyWithPhoto(media.fileId, { caption: media.caption || undefined });
        }
        if (conversationId) await appendMediaEvent(conversationId, "sent", media.type, { caption: media.caption, mediaId: media.mediaId });
      } else if (media.localPath && !serverless) {
        const input = Input.fromLocalFile(
          path.join(process.cwd(), "public", media.localPath.replace(/^\//, ""))
        );
        if (media.type === "video") {
          await ctx.replyWithVideo(input, { caption: media.caption || undefined });
        } else {
          await ctx.replyWithPhoto(input, { caption: media.caption || undefined });
        }
        if (conversationId) await appendMediaEvent(conversationId, "sent", media.type, { caption: media.caption, mediaId: media.mediaId });
      }
    } catch (err) {
      if (conversationId) await appendMediaEvent(conversationId, "sent", media.type, { caption: media.caption, mediaId: media.mediaId, status: "failed" });
      console.error("Erro mídia:", err);
    }
  }
}

export async function handleStart(ctx: Context) {
  const from = ctx.from;
  const chat = ctx.chat;
  if (!from || !chat) return;

  const leadKey = `${chat.id}:${from.id}`;

  try {
    await withLeadLock(leadKey, async () => {
      const conv = await getOrCreateConversation(String(from.id), String(chat.id), {
        username: from.username, firstName: from.first_name, lastName: from.last_name,
      });
      const result = await handleIncomingMessage({
        telegramUserId: String(from.id),
        chatId: String(chat.id),
        text: "/start",
        username: from.username,
        firstName: from.first_name,
        lastName: from.last_name,
        isStart: true,
      });

      await sendHumanized(ctx, result.text, null, conv.id, null, null, null, true);
    });
  } catch (err) {
    console.error("/start:", err);
    const name = from.first_name;
    await ctx.reply(
      name
        ? `Oi ${name}, tive um probleminha. Me manda de novo?`
        : "Oi, tive um probleminha. Me manda de novo?"
    );
  }
}

export async function handleText(ctx: Context) {
  const from = ctx.from;
  const chat = ctx.chat;
  const msg = ctx.message;
  if (!from || !chat || !msg || !("text" in msg) || typeof msg.text !== "string") return;

  const text = msg.text;
  if (text.startsWith("/")) return;

  const leadKey = `${chat.id}:${from.id}`;

  try {
    await withLeadLock(leadKey, async () => {
      const conv = await getOrCreateConversation(String(from.id), String(chat.id), {
        username: from.username, firstName: from.first_name, lastName: from.last_name,
      });
      const result = await handleIncomingMessage({
        telegramUserId: String(from.id),
        chatId: String(chat.id),
        text,
        username: from.username,
        firstName: from.first_name,
        lastName: from.last_name,
      });
      await sendHumanized(ctx, result.text, result.media, conv.id, result.pixCode, result.plans, result.paymentId);
    });
  } catch (err) {
    console.error("msg:", err);
    const errMsg = err instanceof Error ? err.message : "";
    if (/gemini|api key|quota|429|timeout/i.test(errMsg)) {
      await ctx.reply("Tive um probleminha técnico rapidinho... me manda de novo que eu te respondo?");
    } else {
      await ctx.reply("Travou aqui. Me manda de novo?");
    }
  }
}

export async function handleMedia(ctx: Context) {
  const from = ctx.from;
  const chat = ctx.chat;
  if (!from || !chat) return;
  const leadKey = `${chat.id}:${from.id}`;
  try {
    await withLeadLock(leadKey, async () => {
    const { getOrCreateConversation, appendMediaEvent } = await import("./conversation");
    const conv = await getOrCreateConversation(String(from.id), String(chat.id), {
      username: from.username, firstName: from.first_name, lastName: from.last_name,
    });
    const msg: any = ctx.message;
    const mediaType = msg && "photo" in msg ? "photo" : msg && "animation" in msg ? "animation" : "sticker";
    await appendMediaEvent(conv.id, "received", mediaType, { status: "sent" });
    await ctx.sendChatAction("typing");
    await sleep(900 + Math.random() * 800);
    const name = from.first_name || "";
    const specialistKey = conv.specialistKey || await getActiveSpecialistKey();
    const reply =
      specialistKey === "hot"
        ? name
          ? `Hmm ${name}... gostei do que vi 😏 Me fala o que você quer.`
          : "Hmm... gostei do que vi 😏 Me fala o que você quer."
        : name
          ? `Recebi, ${name}. Me conta melhor o que você precisa.`
          : "Recebi. Me conta melhor o que você precisa.";
    await ctx.reply(reply);
    });
  } catch (err) {
    console.error("media in:", err);
  }
}

/**
 * Creates a configured Telegraf instance with all handlers registered.
 * Used by both polling runner and webhook.
 */
export function createBot(token: string): Telegraf {
  const bot = new Telegraf(token);

  bot.start(handleStart);
  bot.on("text", handleText);
  bot.on(["photo", "sticker", "animation"], handleMedia);
  bot.on("my_chat_member", async (ctx) => {
    const m = ctx.myChatMember;
    if (m.chat.type !== "private") return;
    const s = m.new_chat_member.status;
    await setLeadBlocked(String(m.from.id), String(m.chat.id), null, s === "kicked" || s === "left");
  });
  bot.on("callback_query", async (ctx) => {
    const cb: any = ctx.callbackQuery;
    await processCallback(
      (method, body) => ctx.telegram.callApi(method as any, body as any),
      cb,
      { botId: null }
    );
  });

  bot.catch((err, ctx) => {
    console.error(`Erro (${ctx.updateType}):`, err);
  });

  return bot;
}
