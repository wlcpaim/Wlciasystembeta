import { NextRequest, NextResponse } from "next/server";
import { getBotById } from "../../../../../lib/bots";
import { setSetting } from "../../../../../lib/db";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const botId = typeof body.botId === "string" ? body.botId : "";
    if (!botId) return NextResponse.json({ ok: false, error: "Bot não informado." }, { status: 400 });
    const bot = await getBotById(botId);
    if (!bot || !bot.isActive) return NextResponse.json({ ok: false, error: "Bot não encontrado ou desativado." }, { status: 404 });
    const base = (typeof body.url === "string" && body.url.trim() ? body.url.trim() : process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/$/, "");
    const webhookUrl = `${base}/api/telegram/webhook/${bot.id}`;
    const secret = process.env.TELEGRAM_WEBHOOK_SECRET || undefined;
    const response = await fetch(`https://api.telegram.org/bot${bot.token}/setWebhook`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: webhookUrl, allowed_updates: ["message", "callback_query", "my_chat_member", "channel_post", "edited_channel_post"], drop_pending_updates: false, ...(secret ? { secret_token: secret } : {}) }),
      cache: "no-store",
    });
    const data = await response.json();
    if (!response.ok || !data.ok) return NextResponse.json({ ok: false, error: data.description || "Telegram recusou a configuração do webhook." }, { status: 502 });
    await setSetting("app_public_url", base);
    return NextResponse.json({ ok: true, botId: bot.id, webhookUrl });
  } catch (error) {
    console.error("Set bot webhook:", error);
    return NextResponse.json({ ok: false, error: "Falha ao configurar webhook do bot." }, { status: 503 });
  }
}
