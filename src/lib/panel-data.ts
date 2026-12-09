/** Dados reais do banco para as páginas do painel (server-side). */
import { prisma } from "./db";
import { resolveBotScope } from "./bot-scope";
import { listFlows } from "./scope";
import { getSyncPayCredentials } from "./syncpay";

export const brl = (n: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n || 0);

export const dayKey = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);

export function timeAgo(d: Date | null | undefined) {
  if (!d) return "";
  const s = Math.max(0, (Date.now() - d.getTime()) / 1000);
  if (s < 60) return "agora";
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  return `${Math.floor(s / 86400)} d`;
}

export async function getDashboardData() {
  const since = new Date(Date.now() - 8 * 86_400_000);
  const [starts, paidAgg, allPix, pendingAgg, paid7, recentPay, recentConv, scope] = await Promise.all([
    prisma.conversation.count(),
    prisma.payment.aggregate({ where: { status: "paid" }, _count: { _all: true }, _sum: { amount: true } }),
    prisma.payment.count(),
    prisma.payment.aggregate({ where: { status: "pending" }, _count: { _all: true }, _sum: { amount: true } }),
    prisma.payment.findMany({
      where: { status: "paid", paidAt: { gte: since } },
      select: { amount: true, paidAt: true },
      take: 5000,
    }),
    prisma.payment.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true, amount: true, status: true, planLabel: true, createdAt: true, paidAt: true,
        conversation: { select: { displayName: true, firstName: true, username: true } },
      },
    }),
    prisma.conversation.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { id: true, displayName: true, firstName: true, username: true, createdAt: true },
    }),
    resolveBotScope(),
  ]);

  const paidCount = paidAgg._count._all;
  const revenue = paidAgg._sum.amount || 0;

  const days: { date: string; revenue: number }[] = [];
  for (let i = 6; i >= 0; i--) days.push({ date: dayKey(new Date(Date.now() - i * 86_400_000)), revenue: 0 });
  for (const p of paid7) {
    if (!p.paidAt) continue;
    const d = days.find((x) => x.date === dayKey(p.paidAt!));
    if (d) d.revenue += p.amount;
  }

  const nameOf = (c?: { displayName: string | null; firstName: string | null; username: string | null } | null) =>
    c?.displayName || c?.firstName || (c?.username ? `@${c.username}` : "Lead");

  const activity = [
    ...recentPay.map((p) => ({
      id: "p" + p.id,
      kind: p.status === "paid" ? "paid" : "pix",
      title: p.status === "paid" ? "Pagamento aprovado" : "PIX gerado",
      detail: `${nameOf(p.conversation)} — ${brl(p.amount)}${p.planLabel ? ` · ${p.planLabel}` : ""}`,
      at: (p.status === "paid" && p.paidAt) || p.createdAt,
    })),
    ...recentConv.map((c) => ({
      id: "c" + c.id, kind: "lead", title: "Novo lead", detail: `${nameOf(c)} — iniciou conversa`, at: c.createdAt,
    })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 8);

  return {
    starts,
    paidCount,
    revenue,
    ticket: paidCount ? revenue / paidCount : 0,
    pixCount: allPix,
    conversion: allPix ? (paidCount / allPix) * 100 : 0,
    pending: { count: pendingAgg._count._all, amount: pendingAgg._sum.amount || 0 },
    days,
    activity,
    botsTotal: scope.bots.length,
    botsActive: scope.bots.filter((b) => b.isActive).length,
  };
}

export async function getBotsData() {
  const scope = await resolveBotScope();
  return Promise.all(
    scope.bots.map(async (b) => {
      const [leads, sales] = await Promise.all([
        prisma.conversation.count({ where: scope.whereConv(b.id) }),
        prisma.payment.count({ where: { status: "paid", conversation: scope.whereConv(b.id) } }),
      ]);
      return { id: b.id, name: b.name, username: b.username, isActive: b.isActive, leads, sales };
    })
  );
}

export async function getFlowsData() {
  const scope = await resolveBotScope();
  const rows: { botName: string; flowName: string; active: boolean }[] = [];
  for (const b of scope.bots) {
    const botId = b.id === "primary" ? null : b.id;
    const { flows, active } = await listFlows(botId);
    const all = [{ id: "", name: "Fluxo 1" }, ...flows];
    for (const f of all) rows.push({ botName: b.name, flowName: f.name, active: f.id === active });
  }
  return rows;
}

export async function getGatewaysData() {
  const c = await getSyncPayCredentials();
  return { syncpay: !!(c.clientId && c.clientSecret) };
}
