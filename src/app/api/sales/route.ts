import { NextRequest, NextResponse } from "next/server";
import { scopeFromReq, cfgKey, ensureBotConfig, SPECS } from "@/lib/scope";
import { getSalesCfg, setSalesCfg, getDeliverables, setDeliverables } from "@/lib/sales";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const spec = req.nextUrl.searchParams.get("specialist") || "hot";
    const scope = scopeFromReq(req);
    await ensureBotConfig(scope);
    const [cfg, deliverables] = await Promise.all([getSalesCfg(cfgKey(spec, scope)), getDeliverables(scope)]);
    return NextResponse.json({ ok: true, ...cfg, deliverables });
  } catch {
    return NextResponse.json({ ok: false, error: "Erro ao carregar vendas" }, { status: 500 });
  }
}

/** { specialistKey?, mode?, layout?, deliverables? } */
export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    const scope = scopeFromReq(req);
    await ensureBotConfig(scope);
    let cfg;
    if (b.mode || b.layout) {
      if (!SPECS.includes(String(b.specialistKey))) return NextResponse.json({ ok: false, error: "Agente inválido" }, { status: 400 });
      cfg = await setSalesCfg(cfgKey(b.specialistKey, scope), { mode: b.mode, layout: b.layout });
    }
    let deliverables;
    if (Array.isArray(b.deliverables)) deliverables = await setDeliverables(scope, b.deliverables);
    return NextResponse.json({ ok: true, ...(cfg || {}), ...(deliverables ? { deliverables } : {}) });
  } catch {
    return NextResponse.json({ ok: false, error: "Erro ao salvar" }, { status: 500 });
  }
}
