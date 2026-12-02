import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { resolveBotScope } from "@/lib/bot-scope";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const limit = Math.min(Number(searchParams.get("limit") || 50), 200);
    const stage = searchParams.get("stage");
    const status = searchParams.get("status"); // paid | pending | all

    // === Funil metrics ===
    const totalLeads = await prisma.conversation.count();

    const pixGenerated = await prisma.payment.count({
      where: { status: { in: ["pending", "paid", "expired"] } },
    });

    const pixPaid = await prisma.payment.count({
      where: { status: "paid" },
    });

    const totalPaidAmount = await prisma.payment.aggregate({
      where: { status: "paid" },
      _sum: { amount: true },
    });

    const avgHeat = await prisma.conversation.aggregate({
      _avg: { heatLevel: true },
    });

    // Stages distribution
    const stages = await prisma.conversation.groupBy({
      by: ["stage"],
      _count: { stage: true },
    });

    // Heat distribution
    const heatBuckets = await prisma.$queryRaw`
      SELECT 
        CASE 
          WHEN "heatLevel" <= 3 THEN 'frio'
          WHEN "heatLevel" <= 6 THEN 'morno'
          ELSE 'quente'
        END as bucket,
        COUNT(*)::int as count
      FROM "Conversation"
      GROUP BY bucket
    ` as { bucket: string; count: number }[];

    // Recent leads
    const where: any = {};
    if (stage) where.stage = stage;

    const leads = await prisma.conversation.findMany({
      where,
      orderBy: { lastMessageAt: "desc" },
      take: limit,
      include: {
        payments: {
          orderBy: { createdAt: "desc" },
          take: 3,
        },
        _count: { select: { messages: true } },
      },
    });

    // Conversion rates
    const conversionToPix = totalLeads > 0 ? (pixGenerated / totalLeads) * 100 : 0;
    const conversionToPaid = pixGenerated > 0 ? (pixPaid / pixGenerated) * 100 : 0;
    const overallConversion = totalLeads > 0 ? (pixPaid / totalLeads) * 100 : 0;

    // Ranking por especialista (conversão real)
    const paidBySpec = await prisma.payment.groupBy({
      by: ["specialistKey"],
      where: { status: "paid" },
      _count: { specialistKey: true },
      _sum: { amount: true },
    });
    const leadsBySpec = await prisma.conversation.groupBy({
      by: ["specialistKey"],
      _count: { specialistKey: true },
    });
    const ranking = leadsBySpec.map((ls) => {
      const paid = paidBySpec.find((p) => p.specialistKey === ls.specialistKey);
      const leadCount = ls._count.specialistKey;
      const paidCount = paid?._count.specialistKey || 0;
      return {
        specialistKey: ls.specialistKey,
        leads: leadCount,
        paid: paidCount,
        revenue: paid?._sum.amount || 0,
        conversion: leadCount > 0 ? Number(((paidCount / leadCount) * 100).toFixed(1)) : 0,
      };
    }).sort((a, b) => b.conversion - a.conversion);

    // Eixo dos robôs: mesma regra robô↔lead do escritório (soma bate com o total de leads)
    const scope = await resolveBotScope();
    const byBot = await Promise.all(
      scope.bots.map(async (b) => {
        const w = scope.whereConv(b.id);
        const [l, paid, pend] = await Promise.all([
          prisma.conversation.count({ where: w }),
          prisma.payment.aggregate({ where: { status: "paid", conversation: w }, _count: { _all: true }, _sum: { amount: true } }),
          prisma.payment.count({ where: { status: "pending", conversation: w } }),
        ]);
        const pc = paid._count._all;
        return {
          botId: b.id, name: b.name, username: b.username, isActive: b.isActive,
          leads: l, paid: pc, pending: pend, revenue: paid._sum.amount || 0,
          conversion: l > 0 ? Number(((pc / l) * 100).toFixed(1)) : 0,
        };
      })
    );
    const mapped = byBot.reduce((a, r) => a + r.leads, 0);
    if (totalLeads > mapped) {
      byBot.push({ botId: "none", name: "Sem robô", username: null, isActive: false, leads: totalLeads - mapped, paid: 0, pending: 0, revenue: 0, conversion: 0 });
    }

    return NextResponse.json({
      byBot,
      funnel: {
        leads: totalLeads,
        pixGenerated,
        pixPaid,
        totalRevenue: totalPaidAmount._sum.amount || 0,
        conversionToPix: Number(conversionToPix.toFixed(1)),
        conversionToPaid: Number(conversionToPaid.toFixed(1)),
        overallConversion: Number(overallConversion.toFixed(1)),
        avgHeat: Number((avgHeat._avg.heatLevel || 0).toFixed(1)),
      },
      ranking,
      stages: stages.map((s) => ({
        stage: s.stage,
        count: s._count.stage,
      })),
      heat: heatBuckets,
      leads: leads.map((l) => ({
        id: l.id,
        telegramUserId: l.telegramUserId,
        displayName: l.displayName || l.firstName || l.username || "Lead",
        username: l.username,
        heatLevel: l.heatLevel,
        stage: l.stage,
        gender: l.gender,
        messagesCount: l._count.messages,
        lastMessageAt: l.lastMessageAt,
        createdAt: l.createdAt,
        payments: l.payments.map((p) => ({
          id: p.id,
          amount: p.amount,
          status: p.status,
          planType: p.planType,
          createdAt: p.createdAt,
          paidAt: p.paidAt,
        })),
        hasPaid: l.payments.some((p) => p.status === "paid"),
        hasPendingPix: l.payments.some((p) => p.status === "pending"),
      })),
    });
  } catch (err) {
    console.error("leads api:", err);
    return NextResponse.json({ error: "Erro ao carregar leads" }, { status: 500 });
  }
}
