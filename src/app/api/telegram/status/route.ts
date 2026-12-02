/**
 * Diagnóstico do bot Telegram
 * GET /api/telegram/status
 *
 * Mostra: token configurado?, webhook ativo?, URL, últimos erros do Telegram
 */
import { NextRequest, NextResponse } from "next/server";
import { getBotToken } from "@/lib/telegram";
import { getSetting } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const out: Record<string, unknown> = {
    ok: true,
    time: new Date().toISOString(),
    origin: req.nextUrl.origin,
  };

  try {
    const token = await getBotToken();
    out.tokenConfigured = !!token;
    out.tokenPreview = token ? `${token.slice(0, 8)}…${token.slice(-4)}` : null;

    const appUrl = await getSetting("app_public_url");
    out.appPublicUrl = appUrl || process.env.NEXT_PUBLIC_APP_URL || null;
    out.expectedWebhook = appUrl
      ? `${appUrl.replace(/\/$/, "")}/api/telegram/webhook`
      : `${req.nextUrl.origin}/api/telegram/webhook`;

    if (!token) {
      out.bot = null;
      out.webhook = null;
      out.hint =
        "Token não encontrado no banco. Vá em /configurar, cole o token e clique Conectar.";
      return NextResponse.json(out);
    }

    // getMe
    const meRes = await fetch(`https://api.telegram.org/bot${token}/getMe`);
    const me = await meRes.json();
    out.bot = me.ok
      ? { id: me.result.id, username: me.result.username, name: me.result.first_name }
      : { error: me.description || "getMe failed" };

    // getWebhookInfo
    const whRes = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`);
    const wh = await whRes.json();
    const info = wh.result || {};
    out.webhook = {
      url: info.url || null,
      hasCustomCertificate: info.has_custom_certificate,
      pendingUpdateCount: info.pending_update_count,
      lastErrorDate: info.last_error_date
        ? new Date(info.last_error_date * 1000).toISOString()
        : null,
      lastErrorMessage: info.last_error_message || null,
      maxConnections: info.max_connections,
      allowedUpdates: info.allowed_updates,
    };

    const expected = out.expectedWebhook as string;
    if (!info.url) {
      out.hint =
        "Webhook NÃO está configurado. Clique em 'Ativar Webhook' em /configurar ou chame POST /api/telegram/set-webhook";
      out.ok = false;
    } else if (info.url !== expected && !String(info.url).includes("/api/telegram/webhook")) {
      out.hint = `Webhook aponta para outra URL (${info.url}). Reative o webhook neste domínio.`;
      out.ok = false;
    } else if (info.last_error_message) {
      out.hint = `Telegram reporta erro no webhook: ${info.last_error_message}. Veja logs do Worker.`;
      out.ok = false;
    } else {
      out.hint = "Webhook parece OK. Se o bot não responde, veja logs do Worker ao enviar /start.";
    }
  } catch (err) {
    out.ok = false;
    out.error = err instanceof Error ? err.message : String(err);
    out.hint =
      "Falha ao consultar status (DB ou rede). Confira Hyperdrive/DATABASE_URL e secrets do Worker.";
  }

  return NextResponse.json(out, { status: out.ok ? 200 : 503 });
}
