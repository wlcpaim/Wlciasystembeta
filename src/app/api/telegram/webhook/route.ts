/**
 * Telegram Webhook — Cloudflare Workers / OpenNext
 *
 * Configure uma vez:
 *   POST /api/telegram/set-webhook
 *   ou botão "Ativar Webhook" em /configurar
 *
 * Diagnóstico:
 *   GET /api/telegram/status
 */
import { NextRequest, NextResponse } from "next/server";
import { getBotToken } from "@/lib/telegram";
import { createBot } from "@/lib/bot-handler";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const started = Date.now();
  try {
    const token = await getBotToken();
    if (!token) {
      console.error("[tg-webhook] token não configurado no banco");
      return NextResponse.json({ ok: false, error: "Token not configured" }, { status: 503 });
    }

    const update = await req.json();
    if (!update || typeof update.update_id !== "number") {
      return NextResponse.json({ ok: false, error: "Invalid update" }, { status: 400 });
    }

    // Força delays curtos neste request (Worker tem limite de tempo)
    process.env.WLC_SERVERLESS = "1";

    const bot = createBot(token);
    await bot.handleUpdate(update);

    console.log(`[tg-webhook] ok update_id=${update.update_id} ${Date.now() - started}ms`);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[tg-webhook] error:", msg, err);
    // 200 para o Telegram não reenviar em loop infinito
    return NextResponse.json({ ok: false, error: msg }, { status: 200 });
  }
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "telegram-webhook",
    message: "POST updates here. Diagnóstico: GET /api/telegram/status",
  });
}
