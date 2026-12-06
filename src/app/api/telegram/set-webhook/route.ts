/**
 * Registers the Telegram webhook pointing to this deployment.
 * Call once after deploy (or from /configurar).
 * Also saves app_public_url in Setting so PIX webhooks use the correct domain.
 *
 * Body (optional): { "url": "https://seu-dominio.com" }
 * If omitted, uses NEXT_PUBLIC_APP_URL or the request host.
 */
import { NextRequest, NextResponse } from "next/server";
import { getBotToken } from "@/lib/telegram";
import { setSetting } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const token = await getBotToken();
    if (!token) {
      return NextResponse.json(
        { ok: false, error: "Token do bot não configurado. Vá em /configurar e valide o token." },
        { status: 400 }
      );
    }

    let body: any = {};
    try {
      body = await req.json();
    } catch {
      // empty body is fine
    }

    const base =
      (body.url as string)?.replace(/\/$/, "") ||
      process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
      req.nextUrl.origin;

    const webhookUrl = `${base}/api/telegram/webhook`;

    // Salva a URL pública para o SyncPay (webhook de pagamento) e outros usos
    await setSetting("app_public_url", base);

    const secret = process.env.TELEGRAM_WEBHOOK_SECRET || undefined;

    const setRes = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: webhookUrl,
        allowed_updates: ["message", "callback_query", "my_chat_member", "channel_post", "edited_channel_post"],
        drop_pending_updates: false, // keepalive não descarta mensagens
        ...(secret ? { secret_token: secret } : {}),
      }),
    });

    const data = await setRes.json();

    if (!data.ok) {
      return NextResponse.json(
        { ok: false, error: data.description || "Falha ao setar webhook", telegram: data },
        { status: 400 }
      );
    }

    const infoRes = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`);
    const info = await infoRes.json();

    return NextResponse.json({
      ok: true,
      webhookUrl,
      appPublicUrl: base,
      telegram: data,
      info: info.result,
    });
  } catch (err) {
    console.error("set-webhook:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const token = await getBotToken();
    if (!token) {
      return NextResponse.json({ ok: false, error: "Token não configurado" }, { status: 400 });
    }

    const infoRes = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`);
    const info = await infoRes.json();

    return NextResponse.json({
      ok: true,
      info: info.result,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
