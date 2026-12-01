/**
 * WlcBot Runner — Humanizado + Identidade + Follow-up
 */
import { Telegraf, Input } from "telegraf";
import path from "path";
import { getBotToken } from "../lib/telegram";
import {
  handleIncomingMessage,
  getInactiveConversations,
  markFollowUpSent,
} from "../lib/conversation";
import { getPersona, getActiveSpecialistKey } from "../lib/agents";
import { generateWithPersona } from "../lib/gemini";
import { prisma } from "../lib/db";
import { expireOldPayments } from "../lib/payment";
import { withLeadLock } from "../lib/lead-lock";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function typingDelay(text: string, isFirst = false): number {
  const chars = text.length;
  const base = isFirst ? 1400 : 750;
  const perChar = 28 + Math.random() * 32;
  const thinking = 700 + Math.random() * 1300;
  return Math.min(7000, base + chars * perChar + thinking);
}

function splitMessage(text: string): string[] {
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

async function sendHumanized(
  ctx: any,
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
          : Input.fromLocalFile(path.join(process.cwd(), "public", media.localPath.replace(/^\//, "")));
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

async function generateFollowUp(conversation: any): Promise<string> {
  const persona = await getPersona();
  const specialistKey = await getActiveSpecialistKey();
  const name = conversation.displayName || conversation.firstName || "";

  const history = (conversation.messages || [])
    .reverse()
    .filter((m: any) => m.role === "user" || m.role === "assistant")
    .slice(0, 8)
    .reverse()
    .map((m: any) => ({
      role: (m.role === "user" ? "user" : "model") as "user" | "model",
      parts: [{ text: m.content }],
    }));

  const followUpPrompt = `
${persona.systemPrompt}

[FOLLOW-UP]
Lead parou de responder. Reengaje curto e natural.
${name ? `Use o nome "${name}" se fizer sentido.` : ""}
1-2 frases no máximo. Sem desespero. Sem empurrar venda de cara.
Tom: ${specialistKey === "hot" ? "provocativo e leve" : "humano e profissional"}.
`;

  try {
    return await generateWithPersona(
      followUpPrompt,
      history,
      "[Lead sumiu. Mensagem curta de reengajamento]"
    );
  } catch {
    if (specialistKey === "hot") {
      const opts = name
        ? [`Sumiu, ${name}? Tava te esperando... 😈`, `Cadê você, ${name}? 🔥`, `Oi ${name}... ainda tá por aí? 😏`]
        : ["Sumiu, hein? Tava te esperando... 😈", "Cadê você? 🔥", "Oi... ainda tá por aí? 😏"];
      return opts[Math.floor(Math.random() * opts.length)];
    }
    return name
      ? `Oi ${name}! Passei pra saber se ainda tem interesse.`
      : "Oi! Passei pra saber se ainda tem interesse. Estou por aqui.";
  }
}

async function runFollowUpLoop(bot: Telegraf) {
  console.log("🔄 Follow-up ativo");

  setInterval(async () => {
    try {
      const inactive = await getInactiveConversations(40, 2);
      for (const conv of inactive) {
        try {
          const text = await generateFollowUp(conv);
          await bot.telegram.sendChatAction(conv.chatId, "typing");
          await sleep(typingDelay(text, true));
          await bot.telegram.sendMessage(conv.chatId, text);
          await markFollowUpSent(conv.id);
          await prisma.message.create({
            data: { conversationId: conv.id, role: "assistant", content: text },
          });
          console.log(`📤 Follow-up → ${conv.telegramUserId} (${conv.displayName || "sem nome"})`);
          await sleep(1800 + Math.random() * 2200);
        } catch (err) {
          console.error("Follow-up:", err);
        }
      }
    } catch (err) {
      console.error("Loop follow-up:", err);
    }
  }, 8 * 60 * 1000);
}

async function main() {
  const token = await getBotToken();
  if (!token) {
    console.error("❌ Token não configurado. Acesse /configurar.");
    process.exit(1);
  }

  const bot = new Telegraf(token);

  bot.start(async (ctx) => {
    const from = ctx.from;
    if (!from) return;

    const leadKey = String(from.id);

    try {
      await withLeadLock(leadKey, async () => {
        // Remove teclado antigo se existir
        await ctx.reply("...", { reply_markup: { remove_keyboard: true } }).catch(() => {});

        const result = await handleIncomingMessage({
          telegramUserId: leadKey,
          chatId: String(ctx.chat.id),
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
      const name = ctx.from?.first_name;
      await ctx.reply(name ? `Oi ${name}, tive um probleminha. Me manda de novo?` : "Oi, tive um probleminha. Me manda de novo?");
    }
  });

  bot.on("text", async (ctx) => {
    const from = ctx.from;
    if (!from || !ctx.message.text) return;
    if (ctx.message.text.startsWith("/")) return;

    const leadKey = String(from.id);

    try {
      await withLeadLock(leadKey, async () => {
        const result = await handleIncomingMessage({
          telegramUserId: leadKey,
          chatId: String(ctx.chat.id),
          text: ctx.message.text,
          username: from.username,
          firstName: from.first_name,
          lastName: from.last_name,
        });
        await sendHumanized(ctx, result.text, result.media);
      });
    } catch (err) {
      console.error("msg:", err);
      const msg = err instanceof Error ? err.message : "";
      // Resposta de continuidade — nunca deixa o lead no vácuo
      if (/gemini|api key|quota|429|timeout/i.test(msg)) {
        await ctx.reply("Tive um probleminha técnico rapidinho... me manda de novo que eu te respondo?");
      } else {
        await ctx.reply("Travou aqui. Me manda de novo?");
      }
    }
  });

  // Aceita também quando o lead envia foto/sticker (só registra presença)
  bot.on(["photo", "sticker", "animation"], async (ctx) => {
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
  });

  bot.catch((err, ctx) => {
    console.error(`Erro (${ctx.updateType}):`, err);
  });

  // Restaura contadores de uso das keys (least-used sobrevive a restart)
  try {
    const { loadHealthSnapshot } = await import("../lib/gemini");
    await loadHealthSnapshot();
  } catch {}

  console.log("🔥 WlcBot Official ready — specialist-per-lead + recovery + least-used");
  await bot.launch();
  runFollowUpLoop(bot);

  // Expira PIX antigos a cada 90s (timeout de chat/pagamento mais preciso)
  setInterval(async () => {
    try {
      const n = await expireOldPayments();
      if (n > 0) console.log(`⌛ ${n} pagamento(s) expirado(s)`);
    } catch (e) {
      console.error("expire payments:", e);
    }
  }, 90 * 1000);

  // Health log a cada 10 min (least-used funnel)
  setInterval(async () => {
    try {
      const { getGeminiHealthStatus, getGeminiKeys } = await import("../lib/gemini");
      const all = await getGeminiKeys();
      const status = getGeminiHealthStatus();
      const down = status.filter((s: any) => !s.available).length;
      const totalUses = status.reduce((a: number, s: any) => a + (s.uses || 0), 0);
      console.log(
        `🩺 Gemini: ${all.length} keys | ${Math.max(0, status.length - down)} saudáveis | ${totalUses} usos | estratégia: least-used`
      );
    } catch {}
  }, 10 * 60 * 1000);

  process.once("SIGINT", () => bot.stop("SIGINT"));
  process.once("SIGTERM", () => bot.stop("SIGTERM"));
}

main().catch((err) => {
  console.error("Falha:", err);
  process.exit(1);
});
