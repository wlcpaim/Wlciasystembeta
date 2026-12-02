import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { sanitizeOfficeText, officeLeadName } from "@/lib/office-text";
import { listBots, listActiveBots, getPrimaryBotToken } from "@/lib/bots";
import type { OfficeEvent, OfficePayload, OfficeBot } from "@/components/office/types";

export const dynamic = "force-dynamic";

const WINDOW_MS = 20_000; // replay inicial: apenas atividade real dos últimos 20s
const MAX_BACK_MS = 120_000;
const RECENT_PER_BOT = 5;
const PRIMARY = "primary";

const CONV_NAME = { id: true, botId: true, displayName: true, firstName: true, username: true } as const;

export async function GET(req: Request) {
  try {
    const now = Date.now();
    const raw = new URL(req.url).searchParams.get("since");
    let since = raw ? new Date(raw) : new Date(now - WINDOW_MS);
    if (Number.isNaN(since.getTime()) || since.getTime() < now - MAX_BACK_MS) {
      since = new Date(now - WINDOW_MS);
    }

    let bots = await listBots();
    if (bots.length === 0) bots = await listActiveBots();

    const botIds = new Set(bots.map((b) => b.id));

    // O webhook legado (/api/telegram/webhook) grava conversas com botId null e usa o token
    // de Setting("telegram_bot_token"). Essas conversas pertencem ao bot cujo token é esse.
    const primaryToken = await getPrimaryBotToken();
    const legacyId = bots.find((b) => b.id === PRIMARY || (!!primaryToken && b.token === primaryToken))?.id ?? null;
    const keyOf = (botId: string | null): string | null => botId ?? legacyId;
    const paidWhere = (id: string) =>
      id === legacyId ? { OR: [{ botId: null }, { botId: id }] } : { botId: id };

    const [messages, payments, recentConvs, paidCounts, busyConvs, personas] = await Promise.all([
      prisma.message.findMany({
        where: { createdAt: { gt: since }, role: { in: ["user", "assistant"] } },
        orderBy: { createdAt: "asc" },
        take: 100,
        select: {
          id: true,
          role: true,
          content: true,
          createdAt: true,
          conversation: { select: { ...CONV_NAME, createdAt: true } },
        },
      }),
      prisma.payment.findMany({
        where: { status: "paid", paidAt: { gt: since } },
        orderBy: { paidAt: "asc" },
        take: 50,
        select: { id: true, paidAt: true, conversation: { select: CONV_NAME } },
      }),
      prisma.conversation.findMany({
        orderBy: { lastMessageAt: "desc" },
        take: 80,
        select: { ...CONV_NAME, stage: true, lastMessageAt: true },
      }),
      Promise.all(
        bots.map((b) =>
          prisma.payment.count({ where: { status: "paid", conversation: paidWhere(b.id) } })
        )
      ),
      prisma.conversation.findMany({
        where: { lastMessageAt: { gt: new Date(now - WINDOW_MS) } },
        select: { id: true, botId: true },
      }),
      prisma.persona.findMany({ select: { specialistKey: true, name: true } }),
    ]);

    const events: OfficeEvent[] = [];
    for (const m of messages) {
      const botId = keyOf(m.conversation.botId);
      if (!botId || !botIds.has(botId)) continue;
      events.push({
        id: `m:${m.id}`,
        type: m.role === "user" ? "lead_message" : "agent_message",
        at: m.createdAt.toISOString(),
        botId,
        leadId: m.conversation.id,
        alias: officeLeadName(m.conversation, m.conversation.id),
        text: sanitizeOfficeText(m.content),
        isNew: m.createdAt.getTime() - m.conversation.createdAt.getTime() < 20_000,
      });
    }
    for (const p of payments) {
      const botId = keyOf(p.conversation.botId);
      if (!botId || !botIds.has(botId) || !p.paidAt) continue;
      events.push({
        id: `p:${p.id}`,
        type: "completed",
        at: p.paidAt.toISOString(),
        botId,
        leadId: p.conversation.id,
        alias: officeLeadName(p.conversation, p.conversation.id),
        text: null,
        isNew: false,
      });
    }
    events.sort((a, b) => a.at.localeCompare(b.at));

    const busy = new Map<string, number>();
    for (const c of busyConvs) {
      const k = keyOf(c.botId);
      if (k) busy.set(k, (busy.get(k) || 0) + 1);
    }

    const personaName = new Map(personas.map((p) => [p.specialistKey, p.name]));
    const officeBots: OfficeBot[] = bots.map((b, i) => ({
      id: b.id,
      name: b.name,
      username: b.username ?? null,
      persona: (b.id === legacyId ? personaName.get(b.defaultSpecialist) : personaName.get(`${b.defaultSpecialist}@${b.id}`) ?? personaName.get(b.defaultSpecialist)) || b.name.replace(/^@/, ""),
      isActive: b.isActive,
      busyLeads: busy.get(b.id) || 0,
      completed: paidCounts[i],
      recent: recentConvs
        .filter((c) => keyOf(c.botId) === b.id)
        .slice(0, RECENT_PER_BOT)
        .map((c) => ({
          leadId: c.id,
          alias: officeLeadName(c, c.id),
          stage: c.stage,
          lastMessageAt: c.lastMessageAt.toISOString(),
        })),
    }));

    const cursor = events.length ? events[events.length - 1].at : new Date(now - 3_000).toISOString(); // sobreposição de 3s; o cliente deduplica por id
    const body: OfficePayload = { serverTime: new Date(now).toISOString(), cursor, bots: officeBots, events };
    return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("office api:", err);
    return NextResponse.json({ error: "Erro ao carregar escritório" }, { status: 500 });
  }
}
