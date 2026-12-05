import { NextResponse } from "next/server";
import { runRemarketing } from "@/lib/remarketing";

export const dynamic = "force-dynamic";

/** Chame a cada 1 minuto (cron externo, como o keepalive). Envia remarketing e apaga mensagens vencidas. */
export async function GET() {
  try {
    return NextResponse.json({ ok: true, ...(await runRemarketing()) });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
export async function POST() {
  return GET();
}
