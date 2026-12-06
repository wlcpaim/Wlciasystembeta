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

async function runFollowUpLoop(_primaryToken: string) {
  console.log("🔄 Remarketing ativo (config em /configurar → Remarketing)");
  const { runRemarketing } = await import("../lib/remarketing");
  setInterval(async () => {
    try {
      const r = await runRemarketing();
      if (r.sent || r.deleted) console.log(`📤 Remarketing: ${r.sent} enviada(s), ${r.deleted} apagada(s)`);
    } catch (err) {
      console.error("Loop remarketing:", err);
    }
  }, 60 * 1000);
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
