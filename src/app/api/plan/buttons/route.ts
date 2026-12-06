import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { scopeFromReq, cfgKey, ensureBotConfig } from "@/lib/scope";
import { PLAN_COLORS } from "@/lib/plan-buttons";

export const dynamic = "force-dynamic";
const SPECIALISTS = ["hot", "mkt", "linkhot", "freefire"];

export async function GET(req: NextRequest) {
  try {
    const specialist = req.nextUrl.searchParams.get("specialist") || "hot";
    const bot = scopeFromReq(req);
    await ensureBotConfig(bot);
    const buttons = await prisma.planButton.findMany({
      where: { specialistKey: cfgKey(specialist, bot) },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    });
    return NextResponse.json({ ok: true, buttons });
  } catch {
    return NextResponse.json({ ok: false, error: "Erro ao listar planos" }, { status: 500 });
  }
}

/** Cria (sem id) ou atualiza (com id) um botão de plano */
export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    const plain = String(b.specialistKey || "");
    const bot = scopeFromReq(req);
    await ensureBotConfig(bot);
    const specialistKey = cfgKey(plain, bot);
    const label = String(b.label || "").trim().slice(0, 40);
    const price = Number(b.price);
    const color = (PLAN_COLORS as readonly string[]).includes(b.color) ? b.color : "default";
    if (!SPECIALISTS.includes(plain)) return NextResponse.json({ ok: false, error: "Agente inválido" }, { status: 400 });
    if (!label) return NextResponse.json({ ok: false, error: "Informe o nome do plano" }, { status: 400 });
    if (!Number.isFinite(price) || price < 1) return NextResponse.json({ ok: false, error: "Preço mínimo R$ 1,00" }, { status: 400 });

    const data = { label, price: Math.round(price * 100) / 100, color, isActive: b.isActive !== false };
    if (b.id) {
      const button = await prisma.planButton.update({ where: { id: String(b.id) }, data });
      return NextResponse.json({ ok: true, button });
    }
    const count = await prisma.planButton.count({ where: { specialistKey } });
    if (count >= 8) return NextResponse.json({ ok: false, error: "Máximo de 8 planos por agente" }, { status: 400 });
    const button = await prisma.planButton.create({ data: { ...data, specialistKey, position: count } });
    return NextResponse.json({ ok: true, button });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ ok: false, error: "Erro ao salvar plano" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { id } = await req.json();
    if (!id) return NextResponse.json({ ok: false, error: "id obrigatório" }, { status: 400 });
    await prisma.planButton.deleteMany({ where: { id: String(id) } });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Erro ao excluir plano" }, { status: 500 });
  }
}
