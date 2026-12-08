import { NextRequest, NextResponse } from "next/server";
import { readTrace, readTraceRows, clearTrace, traceStatus } from "@/lib/trace";
import { prisma } from "@/lib/db";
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
    if (q.get("format") === "status") return NextResponse.json({ ok: true, ...(await traceStatus()) });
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
      const audit: any = buildAudit(rows, { filtro: { lead: q.get("lead"), bot: q.get("bot"), horas: hours, desde: q.get("since") } });
      audit.status_log = await traceStatus();
      audit.historico_conversas = await loadConversations(q.get("lead"), q.get("bot"), hours, rows.map((r) => r.leadId).filter((x): x is string => !!x));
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

/** Histórico completo das conversas (mensagens do lead e do bot) dos leads do período. */
async function loadConversations(lead: string | null, bot: string | null, hours: number, ids: string[]) {
  try {
    const since = new Date(Date.now() - hours * 3600_000);
    const where: any = lead
      ? { id: lead }
      : { OR: [{ id: { in: [...new Set(ids)] } }, { lastMessageAt: { gte: since } }], ...(bot ? { botId: bot === "main" ? null : bot } : {}) };
    const convs: any[] = await prisma.conversation.findMany({
      where,
      orderBy: { lastMessageAt: "desc" },
      take: 60,
      include: { messages: { orderBy: { createdAt: "asc" }, take: 400 } },
    });
    return convs.map((c) => ({
      lead: c.id, bot: c.botId ?? null, nome: c.displayName || c.firstName || c.username || null, username: c.username || null,
      estagio: c.stage, calor: c.heatLevel, ultima_mensagem: c.lastMessageAt,
      mensagens: (c.messages || []).map((m: any) => ({ t: m.createdAt, quem: m.role === "user" ? "lead" : m.role === "assistant" ? "bot" : m.role, texto: m.content })),
    }));
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}
