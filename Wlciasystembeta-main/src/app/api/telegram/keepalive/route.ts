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
import { getSetting, setSetting } from "@/lib/db";

export const dynamic = "force-dynamic";

async function ensureWebhook(req: NextRequest) {
  const token = await getBotToken();
  if (!token) {
    return {
      ok: false,
      status: "no_token",
      message: "Token do bot não configurado. Vá em /configurar.",
    };
  }

  // URL pública preferida
  const stored = await getSetting("app_public_url");
  const base =
    stored ||
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
    req.nextUrl.origin;

  const expectedUrl = `${base.replace(/\/$/, "")}/api/telegram/webhook`;

  // Estado atual no Telegram
  const infoRes = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`);
  const infoData = await infoRes.json();
  const info = infoData.result || {};

  const currentUrl = info.url || "";
  const hasError = !!info.last_error_message;
  const pending = info.pending_update_count || 0;

  // Já está ok?
  if (currentUrl === expectedUrl && !hasError) {
    return {
      ok: true,
      status: "online",
      message: "Webhook OK",
      url: currentUrl,
      pending_update_count: pending,
      last_error: info.last_error_message || null,
    };
  }

  // Precisa reconectar
  await setSetting("app_public_url", base.replace(/\/$/, ""));

  const setRes = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: expectedUrl,
      allowed_updates: ["message", "callback_query"],
      drop_pending_updates: false,
    }),
  });
  const setData = await setRes.json();

  if (!setData.ok) {
    return {
      ok: false,
      status: "reconnect_failed",
      message: setData.description || "Falha ao reconectar webhook",
      expectedUrl,
      previousUrl: currentUrl,
      telegram: setData,
    };
  }

  return {
    ok: true,
    status: "reconnected",
    message: "Webhook reconectado com sucesso",
    url: expectedUrl,
    previousUrl: currentUrl,
    previousError: info.last_error_message || null,
  };
}

export async function GET(req: NextRequest) {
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
