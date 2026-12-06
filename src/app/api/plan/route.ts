import { NextRequest, NextResponse } from "next/server";
import { scopeFromReq, cfgKey, ensureBotConfig } from "@/lib/scope";
import { getPlanConfig, upsertPlanConfig } from "@/lib/payment";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const specialist = req.nextUrl.searchParams.get("specialist") || "hot";
    const bot = scopeFromReq(req);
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
    const bot = scopeFromReq(req);
    await ensureBotConfig(bot);
    const specialistKey = cfgKey(body.specialistKey || "hot", bot);

    const data: Record<string, unknown> = {};
    for (const k of ["minPrice", "maxPrice", "basePrice", "maxDiscountPct", "downsellPrice", "upsellPrice", "timeoutMinutes"]) {
      const n = Number(body[k]);
      if (body[k] !== undefined && body[k] !== "" && Number.isFinite(n) && n >= 0) data[k] = n;
    }
    if (typeof body.deliveryText === "string") data.deliveryText = body.deliveryText;
    if (typeof body.deliveryLink === "string") data.deliveryLink = body.deliveryLink;
    const cur = await getPlanConfig(specialistKey);
    const min = (data.minPrice as number) ?? cur.minPrice;
    const max = (data.maxPrice as number) ?? cur.maxPrice;
    if (min < 1) return NextResponse.json({ ok: false, error: "Preço mínimo R$ 1,00" }, { status: 400 });
    if (min > max) return NextResponse.json({ ok: false, error: "O mínimo não pode ser maior que o máximo" }, { status: 400 });
    if (data.timeoutMinutes !== undefined && (data.timeoutMinutes as number) < 1) data.timeoutMinutes = 1;

    const plan = await upsertPlanConfig(specialistKey, data as any);

    return NextResponse.json({ ok: true, plan });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ ok: false, error: "Erro ao salvar plano" }, { status: 500 });
  }
}
