import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { botFromReq, flowFromReq, listFlows, saveFlows, setActiveFlow, SPECS } from "@/lib/scope";

export const dynamic = "force-dynamic";

/** Lista os fluxos do robô selecionado + qual está ativo (em uso) e qual está em edição. */
export async function GET(req: NextRequest) {
  try {
    const bot = botFromReq(req);
    const { flows, active } = await listFlows(bot);
    const cur = flowFromReq(req) || "";
    return NextResponse.json({
      ok: true,
      flows: [{ id: "", name: "Fluxo 1" }, ...flows],
      active,
      current: cur && flows.some((f) => f.id === cur) ? cur : "",
    });
  } catch {
    return NextResponse.json({ ok: false, error: "Erro ao listar fluxos" }, { status: 500 });
  }
}

/** { action: create|rename|delete|activate, id?, name? } */
export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    const bot = botFromReq(req);
    const bk = bot || "main";
    const { flows, active } = await listFlows(bot);
    const name = String(b.name || "").trim().slice(0, 30);
    const id = String(b.id ?? "");

    if (b.action === "create") {
      if (!name) return NextResponse.json({ ok: false, error: "Informe o nome do fluxo" }, { status: 400 });
      if (flows.length >= 9) return NextResponse.json({ ok: false, error: "Máximo de 10 fluxos por robô" }, { status: 400 });
      const nid = Math.random().toString(36).slice(2, 8);
      await saveFlows(bot, [...flows, { id: nid, name }]);
      return NextResponse.json({ ok: true, id: nid });
    }
    if (b.action === "rename") {
      if (!name) return NextResponse.json({ ok: false, error: "Informe o nome" }, { status: 400 });
      if (!flows.some((f) => f.id === id)) return NextResponse.json({ ok: false, error: "Fluxo padrão não pode ser renomeado" }, { status: 400 });
      await saveFlows(bot, flows.map((f) => (f.id === id ? { ...f, name } : f)));
      return NextResponse.json({ ok: true });
    }
    if (b.action === "activate") {
      if (id && !flows.some((f) => f.id === id)) return NextResponse.json({ ok: false, error: "Fluxo não existe" }, { status: 404 });
      await setActiveFlow(bot, id);
      return NextResponse.json({ ok: true });
    }
    if (b.action === "delete") {
      if (!flows.some((f) => f.id === id)) return NextResponse.json({ ok: false, error: "Fluxo padrão não pode ser excluído" }, { status: 400 });
      if (active === id) await setActiveFlow(bot, "");
      await saveFlows(bot, flows.filter((f) => f.id !== id));
      // limpa a config do fluxo (cada fluxo é isolado)
      const scope = `${bk}~${id}`;
      const keys = SPECS.map((s) => `${s}@${scope}`);
      await Promise.allSettled([
        prisma.persona.deleteMany({ where: { specialistKey: { in: keys } } }),
        prisma.offer.deleteMany({ where: { specialistKey: { in: keys } } }),
        prisma.planConfig.deleteMany({ where: { specialistKey: { in: keys } } }),
        prisma.planButton.deleteMany({ where: { specialistKey: { in: keys } } }),
        prisma.media.deleteMany({ where: { specialistKey: { in: keys } } }),
        prisma.setting.deleteMany({ where: { OR: [{ key: { startsWith: `botcfg:${scope}` } }, { key: { endsWith: `@${scope}` } }, { key: { in: [`remk:${scope}`, `deliv:${scope}`] } }] } }),
        prisma.flow.deleteMany({ where: { name: `scope:${scope}` } }),
      ]);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ ok: false, error: "Ação inválida" }, { status: 400 });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ ok: false, error: "Erro ao salvar fluxo" }, { status: 500 });
  }
}
