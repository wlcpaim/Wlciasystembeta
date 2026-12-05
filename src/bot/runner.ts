/**
 * WlcBot Runner — Humanizado + Identidade + Follow-up
 * Use este processo em VPS / serviço persistente para polling + follow-ups.
 * No Cloudflare, use o webhook (/api/telegram/webhook) para mensagens.
 */
import { Telegram } from "telegraf";
import { getBotToken } from "../lib/telegram";
import {
  getInactiveConversations,
  markFollowUpSent,
  setLeadBlocked,
} from "../lib/conversation";
import { getPersona, getActiveSpecialistKey } from "../lib/agents";
import { generateWithPersona } from "../lib/gemini";
import { prisma } from "../lib/db";
import type { SpecialistKey } from "../lib/agents";
import { expireOldPayments } from "../lib/payment";
import {
  createBot,
  sleep,
  typingDelay,
} from "../lib/bot-handler";

async function generateFollowUp(conversation: any): Promise<string> {
  // Especialista fixo por lead (não o global do painel)
  const specialistKey = (conversation.specialistKey || (await getActiveSpecialistKey())) as SpecialistKey;
  const persona = await getPersona(specialistKey);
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
      "[Lead sumiu. Mensagem curta de reengajamento]",
      { botId: conversation.botId ?? null, leadKey: conversation.id }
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

/** Resolve o Telegram client do bot DONO da conversa (cada lead pertence a um bot). */
const telegramByToken = new Map<string, Telegram>();
async function getTelegramForConversation(conv: any, primaryToken: string): Promise<Telegram | null> {
  let token: string | null = null;
  if (!conv.botId) {
    token = primaryToken;
  } else {
    const owner = await prisma.bot.findUnique({ where: { id: conv.botId } });
    token = owner?.isActive ? owner.token : null;
  }
  if (!token) return null;
  let tg = telegramByToken.get(token);
  if (!tg) {
    tg = new Telegram(token);
    telegramByToken.set(token, tg);
  }
  return tg;
}

async function runFollowUpLoop(primaryToken: string) {
  console.log("🔄 Follow-up ativo");

  setInterval(async () => {
    try {
      const inactive = await getInactiveConversations(40, 2);
      for (const conv of inactive) {
        try {
          const tg = await getTelegramForConversation(conv, primaryToken);
          if (!tg) {
            // Bot do lead removido/desativado: conta a tentativa para não travar a fila (take 15)
            await markFollowUpSent(conv.id);
            continue;
          }
          const text = await generateFollowUp(conv);
          try {
            await tg.sendChatAction(conv.chatId, "typing");
            await sleep(typingDelay(text, true));
            await tg.sendMessage(conv.chatId, text);
          } catch (sendErr) {
            // Lead bloqueou o bot / chat inexistente: conta a tentativa em vez de repetir para sempre
            await markFollowUpSent(conv.id);
            if (/blocked by the user|user is deactivated/i.test(String(sendErr))) await setLeadBlocked(conv.telegramUserId, conv.chatId, conv.botId, true);
            throw sendErr;
          }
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

  // Importante: se existir webhook ativo, o polling não recebe updates.
  // Removemos o webhook para o runner funcionar em modo polling.
  try {
    const del = await fetch(`https://api.telegram.org/bot${token}/deleteWebhook?drop_pending_updates=true`);
    const delData = await del.json();
    console.log("Webhook removido para polling:", delData.ok ? "ok" : delData);
  } catch (e) {
    console.warn("Não foi possível deletar webhook (pode continuar):", e);
  }

  const bot = createBot(token);

  // Restaura contadores de uso das keys (least-used sobrevive a restart)
  try {
    const { loadHealthSnapshot } = await import("../lib/gemini");
    await loadHealthSnapshot();
  } catch {}

  console.log("🔥 WlcBot Official ready — specialist-per-lead + recovery + least-used (polling)");
  await bot.launch();
  runFollowUpLoop(token);

  // Expira PIX antigos a cada 90s
  setInterval(async () => {
    try {
      const n = await expireOldPayments();
      if (n > 0) console.log(`⌛ ${n} pagamento(s) expirado(s)`);
    } catch (e) {
      console.error("expire payments:", e);
    }
  }, 90 * 1000);

  // Health log a cada 10 min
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
