import { NextRequest, NextResponse } from "next/server";
import { scopeFromReq } from "@/lib/scope";
import { getRemarketingCfg, setRemarketingCfg, getRemarketingLastRun } from "@/lib/remarketing";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    return NextResponse.json({ ok: true, cfg: await getRemarketingCfg(scopeFromReq(req)), lastRun: await getRemarketingLastRun(), serverNow: Date.now() });
  } catch {
    return NextResponse.json({ ok: false, error: "Erro ao carregar remarketing" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    return NextResponse.json({ ok: true, cfg: await setRemarketingCfg(scopeFromReq(req), body) });
  } catch {
    return NextResponse.json({ ok: false, error: "Erro ao salvar remarketing" }, { status: 500 });
  }
}
