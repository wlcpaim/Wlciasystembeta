import { NextRequest, NextResponse } from "next/server";
import { botFromReq, cfgKey, ensureBotConfig } from "@/lib/scope";
import { getPlanConfig, upsertPlanConfig } from "@/lib/payment";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const specialist = req.nextUrl.searchParams.get("specialist") || "hot";
    const bot = botFromReq(req);
    await ensureBotConfig(bot);
    const plan = await getPlanConfig(cfgKey(specialist, bot));
    return NextResponse.json({ ok: true, plan });
  } catch (err) {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const bot = botFromReq(req);
    await ensureBotConfig(bot);
    const specialistKey = cfgKey(body.specialistKey || "hot", bot);

    const plan = await upsertPlanConfig(specialistKey, {
      minPrice: Number(body.minPrice),
      maxPrice: Number(body.maxPrice),
      basePrice: Number(body.basePrice),
      maxDiscountPct: Number(body.maxDiscountPct),
      downsellPrice: Number(body.downsellPrice),
      upsellPrice: Number(body.upsellPrice),
      timeoutMinutes: Number(body.timeoutMinutes),
      deliveryText: body.deliveryText,
      deliveryLink: body.deliveryLink,
    });

    return NextResponse.json({ ok: true, plan });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ ok: false, error: "Erro ao salvar plano" }, { status: 500 });
  }
}
