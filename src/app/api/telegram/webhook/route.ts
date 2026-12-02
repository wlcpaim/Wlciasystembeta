import { NextRequest, NextResponse } from "next/server";
import { processTelegramWebhook } from "@/lib/telegram-webhook-handler";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  return processTelegramWebhook(req);
}

export async function GET() {
  return NextResponse.json({ ok: true, service: "telegram-webhook", engine: "native" });
}
