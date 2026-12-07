import { NextResponse } from "next/server";
import { getHealthSummary, runFullCheck } from "@/lib/ai-health-runner";

export const dynamic = "force-dynamic";

/** Estado atual das APIs (sem chamar a Gemini). */
export async function GET() {
  try {
    const apis = await getHealthSummary();
    return NextResponse.json({ ok: true, ok_count: apis.filter((a) => a.status === "ok").length, total: apis.length, apis });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

/** Roda o check agora (ignora o intervalo mínimo) e posta no canal de registro. */
export async function POST() {
  const r = await runFullCheck({ trigger: "manual", force: true });
  return NextResponse.json({ ok: r.ran, ...("total" in r ? { total: r.total, ok_count: r.ok } : { reason: (r as any).reason }) });
}
