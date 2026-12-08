import { NextRequest, NextResponse } from "next/server";
import { readTrace } from "@/lib/trace";

export const dynamic = "force-dynamic";

/** GET /api/trace?lead=<conversationId>&hours=24&limit=100 — funil de auditoria dos motores */
export async function GET(req: NextRequest) {
  try {
    const q = req.nextUrl.searchParams;
    const data = await readTrace({
      lead: q.get("lead") || undefined,
      hours: Number(q.get("hours") || 24),
      limit: Number(q.get("limit") || 100),
    });
    return NextResponse.json({ ok: true, ...data });
  } catch (err) {
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
