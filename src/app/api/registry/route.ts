import { NextRequest, NextResponse } from "next/server";
import { botFromReq } from "@/lib/scope";
import {
  getRegistryCfg, setRegistryCfg, connectRegistry, getDetectedChannels, postRegistry,
} from "@/lib/registry";

export const dynamic = "force-dynamic";

/** Canal de registro do robô selecionado no painel (cookie wlc_bot / ?bot=) */
export async function GET(req: NextRequest) {
  try {
    const bot = botFromReq(req);
    return NextResponse.json({ ok: true, cfg: await getRegistryCfg(bot), detected: await getDetectedChannels(bot) });
  } catch {
    return NextResponse.json({ ok: false, error: "Erro ao carregar o canal de registro" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const bot = botFromReq(req);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    if (action === "connect") {
      const r = await connectRegistry(bot, String(body.channel || ""));
      if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
      const sent = await postRegistry(bot, "✅ Canal de registro conectado.\n\nMídia: poste fotos/vídeos aqui com a legenda  #hot p5 Nome  (categoria, prioridade, label). Vendas aprovadas também caem aqui.");
      return NextResponse.json({ ok: true, cfg: r.cfg, tested: sent });
    }

    const cur = await getRegistryCfg(bot);
    if (!cur) return NextResponse.json({ ok: false, error: "Conecte um canal primeiro." }, { status: 400 });

    if (action === "settings") {
      const next = { ...cur, sales: body.sales !== undefined ? !!body.sales : cur.sales, funnel: body.funnel !== undefined ? !!body.funnel : cur.funnel };
      await setRegistryCfg(bot, next);
      return NextResponse.json({ ok: true, cfg: next });
    }
    if (action === "test") {
      const ok = await postRegistry(bot, "🧪 Teste do canal de registro: tudo certo.");
      return NextResponse.json({ ok, error: ok ? undefined : "Não consegui postar no canal. Confira se o bot é admin com permissão de postar." }, { status: ok ? 200 : 400 });
    }
    if (action === "disconnect") {
      await setRegistryCfg(bot, null);
      return NextResponse.json({ ok: true, cfg: null });
    }
    return NextResponse.json({ ok: false, error: "Ação inválida" }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message.slice(0, 200) : "Erro" }, { status: 500 });
  }
}
