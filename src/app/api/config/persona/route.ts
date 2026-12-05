import { NextRequest, NextResponse } from "next/server";
import { scopeFromReq, ensureBotConfig } from "@/lib/scope";
import { updatePersona, setActiveSpecialistKey, SpecialistKey } from "@/lib/agents";

export const dynamic = "force-dynamic";

const VALID: SpecialistKey[] = ["hot", "mkt", "linkhot", "freefire"];

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const key = (body.specialistKey || "hot") as SpecialistKey;

    if (!VALID.includes(key)) {
      return NextResponse.json({ ok: false, error: "Especialista inválido" }, { status: 400 });
    }

    // Optionally set as active
    if (body.setActive === true) {
      await setActiveSpecialistKey(key);
    }

    const bot = scopeFromReq(req);
    await ensureBotConfig(bot);
    const updated = await updatePersona(key, {
      name: body.name,
      personality: body.personality,
      languageStyle: body.languageStyle,
      communicationStyle: body.communicationStyle,
      attendanceBehavior: body.attendanceBehavior,
      commercialInstructions: body.commercialInstructions,
      contextRules: body.contextRules,
    }, bot);

    return NextResponse.json({ ok: true, persona: updated, specialistKey: key });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ ok: false, error: "Erro ao salvar persona" }, { status: 500 });
  }
}
