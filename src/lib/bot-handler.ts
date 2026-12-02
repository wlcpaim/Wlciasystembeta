/**
 * Shared Telegram bot handlers — used by runner (polling) and webhook (Cloudflare).
 */
import { Telegraf, Context, Input } from "telegraf";
import path from "path";
import { handleIncomingMessage } from "./conversation";
import { getPersona, getActiveSpecialistKey } from "./agents";
import { generateWithPersona } from "./gemini";
import { withLeadLock } from "./lead-lock";

export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function typingDelay(text: string, isFirst = false): number {
  const chars = text.length;
  const base = isFirst ? 1400 : 750;
  const perChar = 28 + Math.random() * 32;
  const thinking = 700 + Math.random() * 1300;
  // On Workers, keep delays shorter to stay under CPU/time limits
  const max = typeof process !== "undefined" && process.env.CF_PAGES ? 3500 : 7000;
  return Math.min(max, base + chars * perChar + thinking);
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
  } | null
) {
  const parts = splitMessage(text);

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    await ctx.sendChatAction("typing");
    await sleep(typingDelay(part, i === 0));
    await ctx.reply(part, { parse_mode: undefined });

    if (i < parts.length - 1) {
      await sleep(450 + Math.random() * 750);
    }
  }

  if (media && (media.fileId || media.localPath)) {
    await sleep(800 + Math.random() * 1000);
    await ctx.sendChatAction(media.type === "video" ? "upload_video" : "upload_photo");
    await sleep(900 + Math.random() * 900);

    try {
      if (media.localPath) {
        const input = media.localPath.startsWith("http")
          ? media.localPath
          : Input.fromLocalFile(
              path.join(process.cwd(), "public", media.localPath.replace(/^\//, ""))
            );
        if (media.type === "video") {
          await ctx.replyWithVideo(input, { caption: media.caption || undefined });
        } else {
          await ctx.replyWithPhoto(input, { caption: media.caption || undefined });
        }
      } else if (media.fileId) {
        if (media.type === "video") {
          await ctx.replyWithVideo(media.fileId, { caption: media.caption || undefined });
        } else {
          await ctx.replyWithPhoto(media.fileId, { caption: media.caption || undefined });
        }
      }
    } catch (err) {
      console.error("Erro mídia:", err);
    }
  }
}

export async function handleStart(ctx: Context) {
  const from = ctx.from;
  const chat = ctx.chat;
  if (!from || !chat) return;

  const leadKey = String(from.id);

  try {
    await withLeadLock(leadKey, async () => {
      // Remove teclado antigo se existir
      await ctx.reply("...", { reply_markup: { remove_keyboard: true } }).catch(() => {});

      const result = await handleIncomingMessage({
        telegramUserId: leadKey,
        chatId: String(chat.id),
        text: "/start",
        username: from.username,
        firstName: from.first_name,
        lastName: from.last_name,
        isStart: true,
      });

      await sendHumanized(ctx, result.text, result.media);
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

  const leadKey = String(from.id);

  try {
    await withLeadLock(leadKey, async () => {
      const result = await handleIncomingMessage({
        telegramUserId: leadKey,
        chatId: String(chat.id),
        text,
        username: from.username,
        firstName: from.first_name,
        lastName: from.last_name,
      });
      await sendHumanized(ctx, result.text, result.media);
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
  if (!from) return;
  try {
    await ctx.sendChatAction("typing");
    await sleep(900 + Math.random() * 800);
    const name = from.first_name || "";
    const specialistKey = await getActiveSpecialistKey();
    const reply =
      specialistKey === "hot"
        ? name
          ? `Hmm ${name}... gostei do que vi 😏 Me fala o que você quer.`
          : "Hmm... gostei do que vi 😏 Me fala o que você quer."
        : name
          ? `Recebi, ${name}. Me conta melhor o que você precisa.`
          : "Recebi. Me conta melhor o que você precisa.";
    await ctx.reply(reply);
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

  bot.catch((err, ctx) => {
    console.error(`Erro (${ctx.updateType}):`, err);
  });

  return bot;
}
