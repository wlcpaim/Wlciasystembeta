import { NextRequest, NextResponse } from "next/server";
import { getPlanConfig, upsertPlanConfig } from "@/lib/payment";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const specialist = req.nextUrl.searchParams.get("specialist") || "hot";
    const plan = await getPlanConfig(specialist);
    return NextResponse.json({ ok: true, plan });
  } catch (err) {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const specialistKey = body.specialistKey || "hot";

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
