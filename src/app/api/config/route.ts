import { NextResponse } from "next/server";
import { getSetting } from "@/lib/db";
import { getPersona, getActiveSpecialistKey, listSpecialists, SpecialistKey } from "@/lib/agents";
import { getGeminiKeys } from "@/lib/gemini";

export const dynamic = "force-dynamic";

function personaPayload(p: Awaited<ReturnType<typeof getPersona>>) {
  return {
    name: p.name,
    personality: p.personality,
    languageStyle: p.languageStyle,
    communicationStyle: p.communicationStyle,
    attendanceBehavior: p.attendanceBehavior,
    commercialInstructions: p.commercialInstructions,
    contextRules: p.contextRules,
  };
}

export async function GET() {
  try {
    const telegramToken = await getSetting("telegram_bot_token");
    const geminiKeys = await getGeminiKeys();
    const activeSpecialist = await getActiveSpecialistKey();
    const specialists = listSpecialists();

    const keys: SpecialistKey[] = ["hot", "mkt", "linkhot", "freefire"];
    const personas: Record<string, ReturnType<typeof personaPayload>> = {};

    for (const key of keys) {
      const p = await getPersona(key);
      personas[key] = personaPayload(p);
    }

    return NextResponse.json({
      telegramToken: telegramToken || "",
      // compat + multi
      geminiKey: geminiKeys[0] || "",
      geminiKeys,
      geminiKeyCount: geminiKeys.length,
      activeSpecialist,
      specialists,
      personas,
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao carregar configurações" }, { status: 500 });
  }
}
