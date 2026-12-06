import { NextRequest, NextResponse } from "next/server";
import { scopeFromReq } from "@/lib/scope";
import { getCogTree, setCogTree } from "@/lib/cognitive-hot-store";
import { DEFAULT_COG_TREE, COG_AFTER_FAILS } from "@/lib/cognitive-hot";

export const dynamic = "force-dynamic";

/** Árvore Cognitive HOT do fluxo em edição: `custom` (do painel, tem prioridade) e `defaults` (base). */
export async function GET(req: NextRequest) {
  try {
    return NextResponse.json({ ok: true, custom: await getCogTree(scopeFromReq(req)), defaults: DEFAULT_COG_TREE, afterFails: COG_AFTER_FAILS });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const custom = await setCogTree(scopeFromReq(req), body?.tree ?? {});
    return NextResponse.json({ ok: true, custom });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
