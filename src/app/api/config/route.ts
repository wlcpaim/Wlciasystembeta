import { NextRequest, NextResponse } from "next/server";
import { botFromReq, cfgKey, ensureBotConfig } from "@/lib/scope";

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

export async function GET(req: NextRequest) {
  try {
    const bot = botFromReq(req);
    await ensureBotConfig(bot);
    const geminiKeys = await getGeminiKeys(bot); // com robô selecionado: só as keys exclusivas dele
    const activeSpecialist = await getActiveSpecialistKey();
    const specialists = listSpecialists();

    const keys: SpecialistKey[] = ["hot", "mkt", "linkhot", "freefire"];
    const personas: Record<string, ReturnType<typeof personaPayload>> = {};

    for (const key of keys) {
      const p = await getPersona(key, bot);
      personas[key] = personaPayload(p);
    }

    return NextResponse.json({
      telegramConfigured: Boolean(await getSetting("telegram_bot_token")),
      // compat + multi
      geminiKey: geminiKeys[0] || "",
      geminiKeys,
      geminiKeyCount: geminiKeys.length,
      geminiScope: bot ? "bot" : "geral",
      activeSpecialist,
      specialists,
      personas,
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao carregar configurações" }, { status: 500 });
  }
}
