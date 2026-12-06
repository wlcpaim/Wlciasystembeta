import { NextResponse } from "next/server";
import { runPeriodicJobs } from "@/lib/periodic";

export const dynamic = "force-dynamic";

/** Chamado a cada 1 min pelo Cron Trigger do Worker (custom-worker.ts). Também pode ser chamado à mão para testar. */
export async function GET() {
  try {
    return NextResponse.json({ ok: true, ...(await runPeriodicJobs()) });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
export async function POST() {
  return GET();
}
