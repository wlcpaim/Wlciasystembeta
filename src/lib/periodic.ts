/**
 * Tarefas de 1 em 1 minuto: expirar Pix vencidos (liga a recuperação/downsell) e rodar o remarketing.
 * Chamada pelo Cron Trigger nativo do Cloudflare (custom-worker.ts → /api/cron/tick) e também pelo keepalive.
 * Seguro para rodar em paralelo: o remarketing reserva cada envio de forma atômica no banco.
 */
import { expireOldPayments } from "./payment";
import { runRemarketing } from "./remarketing";

export async function runPeriodicJobs() {
  let expired = 0;
  try {
    expired = await expireOldPayments();
  } catch (e) {
    console.error("expireOldPayments:", e);
  }
  const remarketing = await runRemarketing();
  return { expired, remarketing };
}
