import { NextRequest, NextResponse } from "next/server";
import { processTelegramWebhook } from "@/lib/telegram-webhook-handler";
import { getBotById } from "@/lib/bots";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, context: { params: Promise<{ botId: string }> }) {
  const { botId } = await context.params;
  const bot = await getBotById(botId);
  if (!bot || !bot.isActive) return NextResponse.json({ ok: false, error: "Bot indisponível" }, { status: 404 });
  return processTelegramWebhook(req, botId);
}
