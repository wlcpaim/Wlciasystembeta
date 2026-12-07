import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma, getSetting } from "@/lib/db";
import { resolveBotScope } from "@/lib/bot-scope";
import { getGeminiKeys, getGeminiHealthStatus } from "@/lib/gemini";

export const dynamic = "force-dynamic";

const IDLE_MS = 120_000; // sem resposta do lead por 2min depois da msg do bot -> sofá
const TTL_MS = 30 * 60_000; // lead sai da cena 30min após a última mensagem
const MAX_DESKS = 8; // o motor usa só as mesas que o cenário tiver (derivadas das camadas)
const MAX_IDLE = 6; // lugares no sofá
const MAX_ENGAGED_PER_BOT = 12;

const BRT_MS = 3 * 3600_000; // America/Sao_Paulo (UTC-3, sem horário de verão)
const TODAY_CACHE_MS = 10_000; // o funil do dia é o mesmo para todos os visitantes: 1 consulta a cada 10 s por instância
let todayCache: { at: number; value: TodayStats } | null = null;

const STEP_MS = 10 * 60_000; // gráfico: 1 ponto a cada 10 min, zera às 00:00 de Brasília
type Series = { step: number; n: number; leads: number[]; vip: number[]; rev: number[] };

type TodayStats = { since: string; started: number; timeout: number; blocked: number; vip: number; revenue: number; pix: number; conv: number; series: Series };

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
  const [started, blocked, timeout, vipGroups, revenue, pix, leadRows, paidRows] = await Promise.all([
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
    // Pix gerados hoje (qualquer status)
    prisma.payment.count({ where: { createdAt: { gte: since }, conversation: scope } }),
    // pontos do gráfico (só horários/valores, nada pessoal)
    prisma.conversation.findMany({ where: { AND: [scope, { createdAt: { gte: since } }] }, select: { createdAt: true }, take: 20000 }),
    prisma.payment.findMany({ where: paidToday, orderBy: { paidAt: "asc" }, select: { conversationId: true, paidAt: true, amount: true }, take: 20000 }),
  ]);
  const n = Math.min(144, Math.floor((now - since.getTime()) / STEP_MS) + 1);
  const series: Series = { step: STEP_MS, n, leads: Array(n).fill(0), vip: Array(n).fill(0), rev: Array(n).fill(0) };
  const at = (d: Date | null) => (d ? Math.min(n - 1, Math.max(0, Math.floor((d.getTime() - since.getTime()) / STEP_MS))) : -1);
  for (const r of leadRows) { const i = at(r.createdAt); if (i >= 0) series.leads[i]++; }
  const seenVip = new Set<string>();
  for (const r of paidRows) {
    const i = at(r.paidAt);
    if (i < 0) continue;
    series.rev[i] += r.amount;
    if (!seenVip.has(r.conversationId)) { seenVip.add(r.conversationId); series.vip[i]++; }
  }
  const vip = vipGroups.length;
  const conv = started > 0 ? Math.round((vip / started) * 1000) / 10 : 0; // % lead -> vip
  const value = { since: since.toISOString(), started, timeout, blocked, vip, revenue: revenue._sum.amount ?? 0, pix, conv, series };
  todayCache = { at: now, value };
  return value;
}


type Level = "ok" | "warn" | "down";
type Health = {
  level: Level;
  bots: { on: number; total: number };
  apis: { on: number; total: number };
  gateway: Level;
  at: string;
};
const HEALTH_CACHE_MS = 45_000;
let healthCache: { at: number; value: Health } | null = null;
let badStreak = 0;

async function tgJson(token: string, method: string): Promise<{ ok?: boolean; result?: Record<string, unknown> }> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 4000);
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { signal: c.signal, cache: "no-store" });
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

/**
 * Saúde do sistema (cache 45 s, nunca expõe segredos):
 * bots = token válido (getMe) + webhook ativo e sem erro recente; apis = chaves Gemini únicas fora de cooldown;
 * gateway = credenciais SyncPay salvas e nenhum Pix recente falhando sem gerar código.
 */
async function systemHealth(
  now: number,
  bots: { id: string; token: string; isActive: boolean }[],
  geminiKeys: string[]
): Promise<Health> {
  if (healthCache && now - healthCache.at < HEALTH_CACHE_MS) return healthCache.value;
  const list = bots.filter((b) => b.isActive);
  const checks = await Promise.all(
    list.map(async (b) => {
      const once = async () => {
        const me = await tgJson(b.token, "getMe");
        if (!me.ok) return false;
        const wh = (await tgJson(b.token, "getWebhookInfo")).result || {};
        if (!wh.url) return false;
        const errAt = typeof wh.last_error_date === "number" ? wh.last_error_date * 1000 : 0;
        return !(wh.last_error_message && now - errAt < 10 * 60_000);
      };
      // 1 nova tentativa antes de dar o bot como caído (falha momentânea de rede não pode pintar de vermelho)
      for (let i = 0; i < 2; i++) {
        try { if (await once()) return true; } catch {}
      }
      return false;
    })
  );
  const botsOn = checks.filter(Boolean).length;

  const keys = Array.from(new Set(geminiKeys));
  const hs = getGeminiHealthStatus();
  const health = new Map((hs.keys || []).map((h: { key: string; available: boolean }) => [h.key, h.available]));
  const apisOn = keys.filter((k) => health.get(k.slice(0, 8) + "…" + k.slice(-4)) !== false).length;

  let gateway: Level = "down";
  try {
    const [id, secret] = await Promise.all([getSetting("syncpay_client_id"), getSetting("syncpay_client_secret")]);
    gateway = id && secret ? "ok" : "down";
    if (gateway === "ok") {
      // últimos Pix: todos sem código gerado = gateway falhando
      const recent = await prisma.payment.findMany({
        where: { createdAt: { gt: new Date(now - 30 * 60_000) } },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: { pixCode: true },
      });
      if (recent.length >= 3 && recent.every((p) => !p.pixCode)) gateway = "warn";
    }
  } catch {
    gateway = "down";
  }

  let level: Level;
  if (list.length === 0 || botsOn === 0 || keys.length === 0 || apisOn === 0) level = "down";
  else if (botsOn < list.length || apisOn < keys.length || gateway !== "ok") level = "warn";
  else level = "ok";

  const value: Health = {
    level,
    bots: { on: botsOn, total: list.length },
    apis: { on: apisOn, total: keys.length },
    gateway,
    at: new Date(now).toISOString(),
  };
  // Histerese: piora só é publicada após 2 checagens seguidas ruins; melhora é imediata (sem piscar vermelho/laranja à toa).
  const rank = { ok: 0, warn: 1, down: 2 } as const;
  const prev = healthCache?.value;
  if (prev && rank[value.level] > rank[prev.level] && badStreak < 1) {
    badStreak++;
    healthCache = { at: now - HEALTH_CACHE_MS + 8_000, value: prev }; // reconfere em ~8 s
    return prev;
  }
  badStreak = 0;
  healthCache = { at: now, value };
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
    const allKeys = Array.from(new Set<string>([...poolKeys, ...botKeys.flat()]));
    const sys = await systemHealth(now, bots, allKeys).catch((e) => {
      console.error("cenario health:", e);
      return null;
    });
    return NextResponse.json(
      {
        today,
        health: sys,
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
