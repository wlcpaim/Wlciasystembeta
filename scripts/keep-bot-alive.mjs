#!/usr/bin/env node
/**
 * Keep-alive externo do bot Telegram
 *
 * Uso:
 *   node scripts/keep-bot-alive.mjs https://SEU_DOMINIO
 *
 * Ou com variável:
 *   APP_URL=https://SEU_DOMINIO node scripts/keep-bot-alive.mjs
 *
 * Rode a cada 1 minuto:
 *   - cron: * * * * * node /caminho/scripts/keep-bot-alive.mjs https://seu-app.workers.dev
 *   - ou serviço grátis: cron-job.org / EasyCron apontando GET para
 *     https://SEU_DOMINIO/api/telegram/keepalive
 *
 * O endpoint verifica se o webhook do Telegram está online e reconecta se necessário.
 */

const APP_URL = (process.argv[2] || process.env.APP_URL || "").replace(/\/$/, "");

if (!APP_URL) {
  console.error("Uso: node scripts/keep-bot-alive.mjs https://SEU_DOMINIO");
  process.exit(1);
}

const url = `${APP_URL}/api/telegram/keepalive`;

async function main() {
  const started = Date.now();
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { "User-Agent": "wlcbot-keepalive/1.0" },
      signal: AbortSignal.timeout(25000),
    });
    const data = await res.json().catch(() => ({}));
    const ms = Date.now() - started;

    const status = data.status || (res.ok ? "ok" : "fail");
    const icon =
      status === "online" ? "✅" : status === "reconnected" ? "🔄" : "⚠️";

    console.log(
      `${icon} [${new Date().toISOString()}] ${status} (${ms}ms)`,
      data.message || "",
      data.url ? `→ ${data.url}` : ""
    );

    if (!res.ok && status !== "reconnected") {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error(
      `❌ [${new Date().toISOString()}] erro:`,
      err instanceof Error ? err.message : err
    );
    process.exitCode = 1;
  }
}

main();
