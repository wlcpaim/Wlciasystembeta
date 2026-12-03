import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { resolveBotScope } from "@/lib/bot-scope";
import { getGeminiKeys } from "@/lib/gemini";

export const dynamic = "force-dynamic";

const IDLE_MS = 120_000; // sem resposta do lead por 2min depois da msg do bot -> sofá
const TTL_MS = 30 * 60_000; // lead sai da cena 30min após a última mensagem
const MAX_DESKS = 4;
const MAX_IDLE = 6; // lugares no sofá
const MAX_ENGAGED_PER_BOT = 12;

/** Dados REAIS da landpage: bots ativos, apis (secretárias), leads e receita. Nada simulado. */
export async function GET() {
  try {
    const now = Date.now();
    const { bots, whereConv } = await resolveBotScope();
    const active = bots.filter((b) => b.isActive).slice(0, MAX_DESKS);
    const since = new Date(now - TTL_MS);

    const [perBot, revenue, poolKeys, botKeys] = await Promise.all([
      Promise.all(
        active.map((b) =>
          prisma.conversation.findMany({
            where: {
              AND: [whereConv(b.id), { lastMessageAt: { gt: since } }],
              payments: { none: { status: "paid", paidAt: { gt: since } } },
            },
            orderBy: { lastMessageAt: "desc" },
            take: 40,
            select: {
              id: true,
              createdAt: true,
              lastMessageAt: true,
              messages: {
                where: { role: { in: ["user", "assistant"] } },
                orderBy: { createdAt: "desc" },
                take: 1,
                select: { role: true, createdAt: true },
              },
            },
          })
        )
      ),
      prisma.payment.aggregate({ _sum: { amount: true }, where: { status: "paid" } }),
      getGeminiKeys().catch(() => [] as string[]),
      Promise.all(active.map((b) => getGeminiKeys(b.id).catch(() => [] as string[]))),
    ]);

    // secretárias = apis (chaves Gemini únicas: pool geral + exclusivas dos bots). Nunca expõe as chaves.
    const secretaries = new Set<string>([...poolKeys, ...botKeys.flat()]).size;

    type L = { id: string; botId: string; status: "engaged" | "idle"; createdAt: string; at: number };
    const engaged: L[] = [];
    const idle: L[] = [];
    active.forEach((b, i) => {
      let n = 0;
      for (const c of perBot[i]) {
        const last = c.messages[0];
        const at = (last?.createdAt ?? c.lastMessageAt).getTime();
        const isEngaged = !last || last.role === "user" || now - at < IDLE_MS;
        const lead: L = {
          id: c.id,
          botId: b.id,
          status: isEngaged ? "engaged" : "idle",
          createdAt: c.createdAt.toISOString(),
          at,
        };
        if (isEngaged) {
          if (n++ < MAX_ENGAGED_PER_BOT) engaged.push(lead);
        } else idle.push(lead);
      }
    });
    idle.sort((a, b) => b.at - a.at);

    const leads = [...engaged, ...idle.slice(0, MAX_IDLE)].map(({ at: _at, ...l }) => l);
    return NextResponse.json(
      {
        serverTime: new Date(now).toISOString(),
        revenue: revenue._sum.amount ?? 0,
        secretaries,
        bots: active.map((b) => ({ id: b.id })),
        leads,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("cenario api:", err);
    return NextResponse.json({ error: "Erro ao carregar cenário" }, { status: 500 });
  }
}
