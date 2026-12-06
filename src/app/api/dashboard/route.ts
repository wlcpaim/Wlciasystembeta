import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { resolveBotScope } from "@/lib/bot-scope";

export const dynamic = "force-dynamic";

const DAYS = 14;
const dayKey = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);

export async function GET() {
  try {
    const since = new Date(Date.now() - (DAYS + 1) * 86_400_000);

    const [paid, recent, activeBots, pending] = await Promise.all([
      prisma.payment.findMany({
        where: { status: "paid", paidAt: { gte: since } },
        select: { amount: true, paidAt: true },
        take: 5000,
      }),
      prisma.payment.findMany({
        where: { status: "paid" },
        orderBy: { paidAt: "desc" },
        take: 6,
        select: {
          id: true,
          amount: true,
          planLabel: true,
          planType: true,
          specialistKey: true,
          paidAt: true,
          conversation: { select: { displayName: true, firstName: true, username: true } },
        },
      }),
      resolveBotScope().then((s) => s.bots.filter((b) => b.isActive).length),
      prisma.payment.aggregate({
        where: { status: "pending" },
        _count: { _all: true },
        _sum: { amount: true },
      }),
    ]);

    const buckets = new Map<string, { revenue: number; sales: number }>();
    for (let i = DAYS - 1; i >= 0; i--) {
      buckets.set(dayKey(new Date(Date.now() - i * 86_400_000)), { revenue: 0, sales: 0 });
    }
    for (const p of paid) {
      if (!p.paidAt) continue;
      const b = buckets.get(dayKey(p.paidAt));
      if (b) {
        b.revenue += p.amount;
        b.sales += 1;
      }
    }
    const series = [...buckets.entries()].map(([date, v]) => ({ date, ...v }));
    const sum = (arr: typeof series, k: "revenue" | "sales") => arr.reduce((a, b) => a + b[k], 0);
    const last7 = series.slice(-7);
    const prev7 = series.slice(0, 7);
    const today = series[series.length - 1];
    const yesterday = series[series.length - 2];

    return NextResponse.json({
      series,
      today,
      yesterday,
      week: { revenue: sum(last7, "revenue"), sales: sum(last7, "sales") },
      prevWeek: { revenue: sum(prev7, "revenue"), sales: sum(prev7, "sales") },
      pending: { count: pending._count._all, amount: pending._sum.amount || 0 },
      activeBots,
      recent: recent.map((r) => ({
        id: r.id,
        amount: r.amount,
        plan: r.planLabel || r.planType,
        agent: r.specialistKey,
        paidAt: r.paidAt,
        name:
          r.conversation?.displayName ||
          r.conversation?.firstName ||
          r.conversation?.username ||
          "Lead",
      })),
    });
  } catch (err) {
    console.error("dashboard api:", err);
    return NextResponse.json({ error: "Erro ao carregar dashboard" }, { status: 500 });
  }
}
