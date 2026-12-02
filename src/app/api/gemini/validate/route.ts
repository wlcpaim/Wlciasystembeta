import { NextRequest, NextResponse } from "next/server";
import { botFromReq } from "@/lib/scope";
import {
  validateAndFilterKeys,
  setGeminiKeys,
  getGeminiKeys,
  getGeminiHealthStatus,
} from "@/lib/gemini";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const bot = botFromReq(req); // robô selecionado no painel (vazio = pool geral)

    let keys: string[] = [];
    if (typeof body.apiKey === "string") {
      keys = body.apiKey
        .split(/[\n,;]+/)
        .map((k: string) => k.trim())
        .filter(Boolean);
    } else if (Array.isArray(body.apiKeys)) {
      keys = body.apiKeys.map((k: string) => String(k).trim()).filter(Boolean);
    }

    if (keys.length === 0) {
      return NextResponse.json({ ok: false, error: "Nenhuma key fornecida" }, { status: 400 });
    }

    // Substitui o pool pelas keys enviadas que forem válidas
    // (se body.replace === true) ou faz merge (default)
    const { valid, invalid } = await validateAndFilterKeys(keys);

    if (valid.length === 0) {
      return NextResponse.json({
        ok: false,
        error:
          "Nenhuma key válida: " +
          (invalid[0]?.error || "sem detalhe").slice(0, 200) +
          (/403|401|permission|unrestricted|api key not valid|api_key_invalid|blocked|dormant/i.test(invalid[0]?.error || "")
            ? " | Dica: o Google bloqueia keys antigas sem restrição. Crie uma key nova em aistudio.google.com/api-keys."
            : ""),
        invalid,
      });
    }

    let finalKeys: string[];
    if (body.replace === true) {
      finalKeys = valid;
    } else {
      const existing = await getGeminiKeys(bot);
      finalKeys = [...new Set([...existing, ...valid])];
    }

    await setGeminiKeys(finalKeys, bot);

    return NextResponse.json({
      ok: true,
      message: bot
        ? `${valid.length} key(s) válida(s). Exclusivas deste robô: ${finalKeys.length}`
        : `${valid.length} key(s) válida(s). Total no pool: ${finalKeys.length}`,
      validCount: valid.length,
      totalKeys: finalKeys.length,
      invalid,
      health: getGeminiHealthStatus(),
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ ok: false, error: "Erro ao validar keys" }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const bot = botFromReq(req);
    const keys = await getGeminiKeys(bot);
    const health = getGeminiHealthStatus();
    return NextResponse.json({
      count: keys.length,
      keys: keys.map((k) => k.slice(0, 8) + "…" + k.slice(-4)),
      health,
      scope: bot ? "bot" : "geral",
      strategy: "por robô + afinidade por lead + failover",
    });
  } catch {
    return NextResponse.json({ count: 0, keys: [], health: [] });
  }
}
