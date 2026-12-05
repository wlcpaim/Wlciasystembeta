import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { resolveBotScope } from "@/lib/bot-scope";
import { getGeminiKeys } from "@/lib/gemini";

export const dynamic = "force-dynamic";

const IDLE_MS = 120_000; // sem resposta do lead por 2min depois da msg do bot -> sofá
const TTL_MS = 30 * 60_000; // lead sai da cena 30min após a última mensagem
const MAX_DESKS = 8; // o motor usa só as mesas que o cenário tiver (derivadas das camadas)
const MAX_IDLE = 6; // lugares no sofá
const MAX_ENGAGED_PER_BOT = 12;

const BRT_MS = 3 * 3600_000; // America/Sao_Paulo (UTC-3, sem horário de verão)
const TODAY_CACHE_MS = 10_000; // o funil do dia é o mesmo para todos os visitantes: 1 consulta a cada 10 s por instância
let todayCache: { at: number; value: TodayStats } | null = null;

type TodayStats = { since: string; started: number; timeout: number; blocked: number; vip: number; revenue: number };

/** Funil do dia (00:00 de Brasília): start, timeout, saiu (bloqueou), vip (pagou) e receita paga. */
async function todayStats(
  now: number,
  bots: { id: string }[],
  whereConv: (id: string) => Prisma.ConversationWhereInput
): Promise<TodayStats> {
  if (todayCache && now - todayCache.at < TODAY_CACHE_MS) return todayCache.value;
  const since = new Date(Math.floor((now - BRT_MS) / 86_400_000) * 86_400_000 + BRT_MS);
  const scope: Prisma.ConversationWhereInput = { OR: bots.map((b) => whereConv(b.id)) };
  const silentSince = new Date(now - IDLE_MS);
  const paidToday = { status: "paid", paidAt: { gte: since }, conversation: scope };
  const [started, blocked, timeout, vipGroups, revenue] = await Promise.all([
    prisma.conversation.count({ where: { AND: [scope, { createdAt: { gte: since } }] } }),
    prisma.conversation.count({ where: { AND: [scope, { blockedAt: { gte: since } }] } }),
    // Timeout: começou hoje, parou de responder e ainda não comprou nem bloqueou (só sai comprando ou bloqueando).
    prisma.conversation.count({
      where: {
        AND: [
          scope,
          {
            createdAt: { gte: since },
            blockedAt: null,
            payments: { none: { status: "paid" } },
            messages: { none: { role: "user", createdAt: { gt: silentSince } } },
          },
        ],
      },
    }),
    prisma.payment.groupBy({ by: ["conversationId"], where: paidToday }),
    prisma.payment.aggregate({ _sum: { amount: true }, where: paidToday }),
  ]);
  const value = { since: since.toISOString(), started, timeout, blocked, vip: vipGroups.length, revenue: revenue._sum.amount ?? 0 };
  todayCache = { at: now, value };
  return value;
}

// Público e somente leitura: a página exportada pelo builder pode estar em outro domínio.
const CORS = {
  "Cache-Control": "no-store",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};
export function OPTIONS() {
  return new Response(null, { status: 204, headers: { ...CORS, "Access-Control-Max-Age": "86400" } });
}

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

    // receita por robô (mesma regra robô↔lead de todo o sistema)
    const botRevenue = await Promise.all(
      active.map((b) => prisma.payment.aggregate({ _sum: { amount: true }, where: { status: "paid", conversation: whereConv(b.id) } }))
    );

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
    const today = await todayStats(now, bots, whereConv).catch((e) => {
      console.error("cenario today:", e);
      return null;
    });
    return NextResponse.json(
      {
        today,
        serverTime: new Date(now).toISOString(),
        revenue: revenue._sum.amount ?? 0,
        secretaries,
        bots: active.map((b, i) => ({ id: b.id, name: b.username ? `@${b.username}` : b.name, revenue: botRevenue[i]._sum.amount ?? 0 })),
        leads,
      },
      { headers: CORS }
    );
  } catch (err) {
    console.error("cenario api:", err);
    return NextResponse.json({ error: "Erro ao carregar cenário" }, { status: 500, headers: CORS });
  }
}
