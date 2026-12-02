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
    const scope0 = await resolveBotScope();
    const period = searchParams.get("period") || "tudo";
    const botSel = searchParams.get("bot") || "";
    const statusSel = searchParams.get("status") || "";
    const q = (searchParams.get("q") || "").trim();

    // Período em horário de Brasília (UTC-3)
    const BRT = 3 * 3600_000;
    const dayStart = (offsetDays: number) => {
      const d = new Date(Date.now() - BRT);
      d.setUTCHours(0, 0, 0, 0);
      return new Date(d.getTime() + BRT - offsetDays * 86_400_000);
    };
    const periodWhere: any =
      period === "hoje" ? { createdAt: { gte: dayStart(0) } }
      : period === "ontem" ? { createdAt: { gte: dayStart(1), lt: dayStart(0) } }
      : period === "semana" ? { createdAt: { gte: dayStart(6) } }
      : period === "mes" ? { createdAt: { gte: dayStart(29) } }
      : {};
    const baseAnd: any[] = [periodWhere];
    if (botSel && scope0.botIds.has(botSel)) baseAnd.push(scope0.whereConv(botSel));
    const baseWhere = { AND: baseAnd };

    const statusWhere: any =
      statusSel === "pago" ? { payments: { some: { status: "paid" } } }
      : statusSel === "pendente" ? { payments: { some: { status: "pending", expiresAt: { gt: new Date() } }, none: { status: "paid" } } }
      : statusSel === "novo" ? { payments: { none: {} } }
      : statusSel === "expirado" ? { payments: { some: {}, none: { OR: [{ status: "paid" }, { status: "pending", expiresAt: { gt: new Date() } }] } } }
      : {};
    const where: any = { AND: [...baseAnd, statusWhere] };
    if (stage) where.AND.push({ stage });
    if (q) where.AND.push({ OR: [
      { displayName: { contains: q, mode: "insensitive" } }, { firstName: { contains: q, mode: "insensitive" } },
      { username: { contains: q, mode: "insensitive" } }, { telegramUserId: { contains: q } },
    ] });

    const [cTotal, cPaid, cPending, cNew] = await Promise.all([
      prisma.conversation.count({ where: baseWhere }),
      prisma.conversation.count({ where: { AND: [...baseAnd, { payments: { some: { status: "paid" } } }] } }),
      prisma.conversation.count({ where: { AND: [...baseAnd, { payments: { some: { status: "pending", expiresAt: { gt: new Date() } }, none: { status: "paid" } } }] } }),
      prisma.conversation.count({ where: { AND: [...baseAnd, { payments: { none: {} } }] } }),
    ]);
    const counts = { total: cTotal, pagos: cPaid, pendentes: cPending, novos: cNew };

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

    const revRows = await prisma.payment.groupBy({
      by: ["conversationId"],
      where: { status: "paid", conversationId: { in: leads.map((l) => l.id) } },
      _sum: { amount: true },
    });
    const revBy = new Map(revRows.map((r) => [r.conversationId, r._sum.amount || 0]));
    const botName = new Map(scope0.bots.map((b) => [b.id, b.username ? `@${b.username}` : b.name]));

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
      counts,
      botOptions: scope0.bots.map((b) => ({ id: b.id, name: b.username ? `@${b.username}` : b.name })),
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
        chatId: l.chatId,
        botId: scope0.keyOf(l.botId),
        botName: botName.get(scope0.keyOf(l.botId) || "") || "—",
        revenue: revBy.get(l.id) || 0,
        status: l.payments.some((p) => p.status === "paid") ? "pago"
          : l.payments.some((p) => p.status === "pending" && (!p.expiresAt || p.expiresAt > new Date())) ? "pendente"
          : l.payments.length ? "expirado" : "novo",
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
