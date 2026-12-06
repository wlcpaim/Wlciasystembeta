/**
 * Keepalive do bot Telegram
 * - Verifica se o webhook está configurado e apontando para este domínio
 * - Se estiver offline / URL errada / sem token → reconecta automaticamente
 * - Pode ser chamado a cada 1 minuto por cron externo (cron-job.org, etc.)
 *
 * GET ou POST /api/telegram/keepalive
 */
import { NextRequest, NextResponse } from "next/server";
import { getBotToken } from "@/lib/telegram";
import { getSetting, setSetting, prisma } from "@/lib/db";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

type Target = {
  label: string;
  token: string;
  /** URLs que já consideramos "online" para este bot */
  accepted: string[];
  /** URL usada ao reconectar */
  reconnectTo: string;
};

/** Verifica/reconecta o webhook de UM bot. */
async function ensureOne(t: Target) {
  const infoRes = await fetch(`https://api.telegram.org/bot${t.token}/getWebhookInfo`);
  const infoData = await infoRes.json();
  const info = infoData.result || {};

  const currentUrl = info.url || "";
  const hasError = !!info.last_error_message;
  const pending = info.pending_update_count || 0;

  if (t.accepted.includes(currentUrl) && !hasError && (info.allowed_updates || []).includes("channel_post")) {
    return {
      ok: true,
      bot: t.label,
      status: "online",
      message: "Webhook OK",
      url: currentUrl,
      pending_update_count: pending,
      last_error: info.last_error_message || null,
    };
  }

  // O secret_token precisa ser reenviado, senão o Telegram deixa de mandá-lo
  // e o handler passa a recusar todos os updates (401).
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET || undefined;
  const setRes = await fetch(`https://api.telegram.org/bot${t.token}/setWebhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: t.reconnectTo,
      allowed_updates: ["message", "callback_query", "my_chat_member", "channel_post", "edited_channel_post"],
      drop_pending_updates: false,
      ...(secret ? { secret_token: secret } : {}),
    }),
  });
  const setData = await setRes.json();

  if (!setData.ok) {
    return {
      ok: false,
      bot: t.label,
      status: "reconnect_failed",
      message: setData.description || "Falha ao reconectar webhook",
      expectedUrl: t.reconnectTo,
      previousUrl: currentUrl,
      telegram: setData,
    };
  }

  return {
    ok: true,
    bot: t.label,
    status: "reconnected",
    message: "Webhook reconectado com sucesso",
    url: t.reconnectTo,
    previousUrl: currentUrl,
    previousError: info.last_error_message || null,
  };
}

async function ensureWebhook(req: NextRequest) {
  const primaryToken = await getBotToken();

  let bots: Awaited<ReturnType<typeof prisma.bot.findMany>> = [];
  try {
    bots = await prisma.bot.findMany({ where: { isActive: true }, orderBy: { createdAt: "asc" } });
  } catch {
    bots = [];
  }

  if (!primaryToken && bots.length === 0) {
    return {
      ok: false,
      status: "no_token",
      message: "Token do bot não configurado. Vá em /configurar.",
    };
  }

  // URL pública preferida
  const stored = await getSetting("app_public_url");
  const base = (
    stored ||
    process.env.NEXT_PUBLIC_APP_URL ||
    req.nextUrl.origin
  ).replace(/\/$/, "");
  const legacyUrl = `${base}/api/telegram/webhook`;

  // Cada bot do pool tem a sua própria URL (/api/telegram/webhook/<id>).
  // O token principal pode usar a URL legada OU a do bot — aceitar as duas evita
  // que o keepalive fique trocando o webhook (e a sessão) a cada minuto.
  const targets: Target[] = bots.map((b) => {
    const botUrl = `${legacyUrl}/${b.id}`;
    const isPrimary = b.token === primaryToken;
    return {
      label: b.username ? `@${b.username}` : b.name,
      token: b.token,
      accepted: isPrimary ? [botUrl, legacyUrl] : [botUrl],
      reconnectTo: isPrimary ? legacyUrl : botUrl,
    };
  });
  if (primaryToken && !bots.some((b) => b.token === primaryToken)) {
    targets.unshift({ label: "principal", token: primaryToken, accepted: [legacyUrl], reconnectTo: legacyUrl });
  }

  if (stored !== base) await setSetting("app_public_url", base);

  const results: Array<{ ok: boolean; bot: string; status: string; message: string } & Record<string, unknown>> = [];
  for (const t of targets) {
    try {
      results.push(await ensureOne(t));
    } catch (err) {
      results.push({
        ok: false,
        bot: t.label,
        status: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const failed = results.filter((r) => !r.ok);
  const changed = results.filter((r) => r.status === "reconnected");
  return {
    ok: failed.length === 0,
    status: failed.length ? failed[0].status : changed.length ? "reconnected" : "online",
    message: failed.length
      ? failed[0].message
      : changed.length
        ? "Webhook reconectado com sucesso"
        : "Webhook OK",
    bots: results,
  };
}

export async function GET(req: NextRequest) {
  // Remarketing + expiração de Pix rodam SEMPRE, em segundo plano (waitUntil), mesmo se a checagem do webhook falhar
  // e sem depender de o cron externo esperar a resposta (o cron-job.org cancela em ~30s).
  const tick = (async () => {
    try { const { runPeriodicJobs } = await import("@/lib/periodic"); await runPeriodicJobs(); } catch (e) { console.error("periodic tick:", e); }
  })();
  try { getCloudflareContext().ctx.waitUntil(tick); } catch { /* fora do Cloudflare: segue sem aguardar */ }

  try {
    const result = await ensureWebhook(req);
    return NextResponse.json(result, { status: result.ok ? 200 : 503 });
  } catch (err) {
    console.error("keepalive:", err);
    return NextResponse.json(
      { ok: false, status: "error", message: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  return GET(req);
}
