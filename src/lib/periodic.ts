/**
 * Tarefas de 1 em 1 minuto: expirar Pix vencidos (liga a recuperação/downsell) e rodar o remarketing.
 * Chamada pelo Cron Trigger nativo do Cloudflare (custom-worker.ts → /api/cron/tick) e também pelo keepalive.
 * Seguro para rodar em paralelo: o remarketing reserva cada envio de forma atômica no banco.
 */
import { expireOldPayments } from "./payment";
import { runRemarketing } from "./remarketing";
import { processRetryQueue } from "./retry-queue";
import { processStartDelays } from "./start-delay";
import { processHealthQueue } from "./ai-health-runner";

export async function runPeriodicJobs() {
  let expired = 0;
  try {
    expired = await expireOldPayments();
  } catch (e) {
    console.error("expireOldPayments:", e);
  }
  // Recepção humanizada pós-/start (30–60s)
  let startDelay: Awaited<ReturnType<typeof processStartDelays>> | null = null;
  try {
    startDelay = await processStartDelays(20_000);
  } catch (e) {
    console.error("processStartDelays:", e);
  }
  // respostas que falharam (IA/banco/Telegram) são reprocessadas
  let retry: Awaited<ReturnType<typeof processRetryQueue>> | null = null;
  try {
    retry = await processRetryQueue();
  } catch (e) {
    console.error("processRetryQueue:", e);
  }
  // Robô de saúde das APIs: lista de espera, troca de versão e estabilização
  let aiHealth: Awaited<ReturnType<typeof processHealthQueue>> | null = null;
  try {
    aiHealth = await processHealthQueue(15_000);
  } catch (e) {
    console.error("processHealthQueue:", e);
  }
  const remarketing = await runRemarketing({ budgetMs: 25_000 });
  return { expired, startDelay, retry, aiHealth, remarketing };
}
