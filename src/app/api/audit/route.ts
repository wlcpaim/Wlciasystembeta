import { NextRequest, NextResponse } from "next/server";
import {
  AUDIT_BATCH,
  clearAudits,
  eligibleGroups,
  getAuditLog,
  getAutoEvolve,
  runAudit,
  setAutoEvolve,
  setStatus,
} from "@/lib/audit";

export const dynamic = "force-dynamic";

async function snapshot() {
  const [log, auto, groups] = await Promise.all([getAuditLog(), getAutoEvolve(), eligibleGroups().catch(() => [])]);
  return {
    ok: true,
    batch: AUDIT_BATCH,
    auto,
    progress: groups.slice(0, 6).map((g) => ({ key: g.key, agent: g.specialistKey, bot: g.botName, count: g.ids.length })),
    // "undo" (texto anterior do agente) não vai para o navegador
    audits: log.map(({ undo, ...a }) => ({ ...a, canRevert: typeof undo === "string" })),
  };
}

export async function GET() {
  try {
    return NextResponse.json(await snapshot());
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "erro" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as { action?: string; id?: string; value?: boolean };
    let note: string | undefined;
    switch (body.action) {
      case "auto":
        await setAutoEvolve(!!body.value);
        break;
      case "run": {
        const r = await runAudit({ min: 5 });
        if (!r.ran) note = r.reason;
        break;
      }
      case "apply":
      case "dismiss":
      case "revert":
        if (!body.id || !(await setStatus(body.id, body.action))) return NextResponse.json({ ok: false, error: "Auditoria não encontrada" }, { status: 404 });
        break;
      case "clear":
        await clearAudits();
        break;
      default:
        return NextResponse.json({ ok: false, error: "Ação inválida" }, { status: 400 });
    }
    return NextResponse.json({ ...(await snapshot()), note });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "erro" }, { status: 500 });
  }
}
