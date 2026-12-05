import { NextRequest, NextResponse } from "next/server";
import { scopeFromReq, cfgKey, ensureBotConfig } from "@/lib/scope";
import { getOffer, upsertOffer } from "@/lib/offer";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const specialist = req.nextUrl.searchParams.get("specialist") || "hot";
    const bot = scopeFromReq(req);
    await ensureBotConfig(bot);
    const offer = await getOffer(cfgKey(specialist, bot));
    return NextResponse.json({ ok: true, offer });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ ok: false, error: "Erro ao carregar oferta" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { specialistKey, title, price, link, description, scarcityText, isActive } = body;

    if (!specialistKey || !title || !price || !link) {
      return NextResponse.json(
        { ok: false, error: "specialistKey, title, price e link são obrigatórios" },
        { status: 400 }
      );
    }

    if (!["hot", "mkt"].includes(specialistKey)) {
      return NextResponse.json({ ok: false, error: "specialistKey inválido" }, { status: 400 });
    }

    const bot = scopeFromReq(req);
    await ensureBotConfig(bot);
    const offer = await upsertOffer({
      specialistKey: cfgKey(specialistKey, bot),
      title,
      price,
      link,
      description: description || "",
      scarcityText,
      isActive,
    });

    return NextResponse.json({ ok: true, offer });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ ok: false, error: "Erro ao salvar oferta" }, { status: 500 });
  }
}
