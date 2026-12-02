/**
 * Telegram Webhook endpoint for Cloudflare Workers / OpenNext.
 * Receives updates from Telegram and processes them with the same handlers as the polling runner.
 *
 * After deploying, set the webhook once:
 *   POST /api/telegram/set-webhook   (or use the button in /configurar)
 *   or manually:
 *   curl "https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://SEU_DOMINIO/api/telegram/webhook"
 */
import { NextRequest, NextResponse } from "next/server";
import { getBotToken } from "@/lib/telegram";
import { createBot } from "@/lib/bot-handler";

export const dynamic = "force-dynamic";
export const runtime = "nodejs"; // needed for Telegraf + Prisma adapter

export async function POST(req: NextRequest) {
  try {
    const token = await getBotToken();
    if (!token) {
      console.error("Webhook: token não configurado");
      return NextResponse.json({ ok: false, error: "Token not configured" }, { status: 503 });
    }

    const update = await req.json();
    if (!update || !update.update_id) {
      return NextResponse.json({ ok: false, error: "Invalid update" }, { status: 400 });
    }

    const bot = createBot(token);

    // Process the update. Telegraf will call the registered handlers.
    // We do not call bot.launch() — only handleUpdate for webhook mode.
    await bot.handleUpdate(update);

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Telegram webhook error:", err);
    // Always return 200 to Telegram so it doesn't retry endlessly on our errors
    return NextResponse.json({ ok: false, error: String(err) }, { status: 200 });
  }
}

// Telegram sometimes does a GET to check the endpoint
export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "telegram-webhook",
    message: "POST updates here. Use /api/telegram/set-webhook to register the URL.",
  });
}
