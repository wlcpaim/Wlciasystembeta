import { NextRequest, NextResponse } from "next/server";
import { scopeFromReq, ensureBotConfig } from "@/lib/scope";
import { resetPersonas, SpecialistKey } from "@/lib/agents";

export const dynamic = "force-dynamic";

const VALID: SpecialistKey[] = ["hot", "mkt", "linkhot", "freefire"];

/** Preenche o banco com o treino que está no código. Body opcional: { specialistKey: "hot" } (sem body = todos). */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const key = body?.specialistKey as SpecialistKey | undefined;
    if (key && !VALID.includes(key)) {
      return NextResponse.json({ ok: false, error: "Especialista inválido" }, { status: 400 });
    }
    const bot = scopeFromReq(req);
    await ensureBotConfig(bot);
    const personas = await resetPersonas(key ? [key] : VALID, bot);
    return NextResponse.json({ ok: true, personas });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ ok: false, error: "Erro ao restaurar treino" }, { status: 500 });
  }
}
