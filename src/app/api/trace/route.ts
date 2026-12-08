import { NextRequest, NextResponse } from "next/server";
import { readTrace, readTraceRows, clearTrace } from "@/lib/trace";
import { buildAudit } from "@/lib/audit-analysis";

export const dynamic = "force-dynamic";

/**
 * GET /api/trace?lead=<conversationId>&hours=24&limit=100 — funil resumido dos motores (formato antigo)
 * GET /api/trace?format=json[&download=1][&lead=<id>][&bot=<id|main>][&hours=24][&since=<ISO>] — AUDITORIA COMPLETA:
 *   cada passo após o /start, por lead → sessão → turno, resumo por motor, API×chat e diagnóstico com sugestões.
 *   download=1 baixa o arquivo auditoria-wlc-<data>.json para enviar e ajustar.
 * DELETE /api/trace[?lead=<id>] — zera o log para começar uma nova rodada de testes.
 */
export async function GET(req: NextRequest) {
  try {
    const q = req.nextUrl.searchParams;
    if (q.get("format") === "json") {
      const hours = Number(q.get("hours") || 24);
      const since = q.get("since") ? Date.parse(q.get("since") as string) : NaN;
      const rows = await readTraceRows({
        lead: q.get("lead") || undefined,
        bot: q.get("bot") || undefined,
        hours,
        sinceMs: Number.isFinite(since) ? since : undefined,
        limit: Number(q.get("limit") || 20000),
      });
      const audit = buildAudit(rows, { filtro: { lead: q.get("lead"), bot: q.get("bot"), horas: hours, desde: q.get("since") } });
      const body = JSON.stringify(audit, null, 2);
      const headers: Record<string, string> = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
      if (q.get("download") === "1") {
        const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
        headers["Content-Disposition"] = `attachment; filename="auditoria-wlc-${stamp}.json"`;
      }
      return new NextResponse(body, { status: 200, headers });
    }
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

export async function DELETE(req: NextRequest) {
  try {
    const removed = await clearTrace(req.nextUrl.searchParams.get("lead") || undefined);
    return NextResponse.json({ ok: true, removed });
  } catch (err) {
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
