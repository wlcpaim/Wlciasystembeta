import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { listBots, listActiveBots } from "@/lib/bots";
import type { OfficeEvent, OfficePayload, OfficeBot } from "@/components/office/types";

export const dynamic = "force-dynamic";

const WINDOW_MS = 20_000; // replay inicial: apenas atividade real dos últimos 20s
const MAX_BACK_MS = 120_000;
const RECENT_PER_BOT = 5;
const PRIMARY = "primary";

const alias = (id: string) => `Lead ${id.slice(-4).toUpperCase()}`;

/** Conversas legadas (botId null) pertencem ao bot "primary", e a nenhum outro. */
const keyOf = (botId: string | null): string | null => botId ?? PRIMARY;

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
    const dbKey = (id: string) => (id === PRIMARY ? null : id);

    const [messages, payments, recentConvs, paidCounts, busyConvs] = await Promise.all([
      prisma.message.findMany({
        where: { createdAt: { gt: since }, role: { in: ["user", "assistant"] } },
        orderBy: { createdAt: "asc" },
        take: 100,
        select: {
          id: true,
          role: true,
          createdAt: true,
          conversation: { select: { id: true, botId: true, createdAt: true } },
        },
      }),
      prisma.payment.findMany({
        where: { status: "paid", paidAt: { gt: since } },
        orderBy: { paidAt: "asc" },
        take: 50,
        select: { id: true, paidAt: true, conversation: { select: { id: true, botId: true } } },
      }),
      prisma.conversation.findMany({
        orderBy: { lastMessageAt: "desc" },
        take: 80,
        select: { id: true, botId: true, stage: true, lastMessageAt: true },
      }),
      Promise.all(
        bots.map((b) =>
          prisma.payment.count({ where: { status: "paid", conversation: { botId: dbKey(b.id) } } })
        )
      ),
      prisma.conversation.findMany({
        where: { lastMessageAt: { gt: new Date(now - WINDOW_MS) } },
        select: { id: true, botId: true },
      }),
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
        alias: alias(m.conversation.id),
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
        alias: alias(p.conversation.id),
        isNew: false,
      });
    }
    events.sort((a, b) => a.at.localeCompare(b.at));

    const busy = new Map<string, number>();
    for (const c of busyConvs) {
      const k = keyOf(c.botId);
      if (k) busy.set(k, (busy.get(k) || 0) + 1);
    }

    const officeBots: OfficeBot[] = bots.map((b, i) => ({
      id: b.id,
      name: b.name,
      username: b.username ?? null,
      isActive: b.isActive,
      busyLeads: busy.get(b.id) || 0,
      completed: paidCounts[i],
      recent: recentConvs
        .filter((c) => keyOf(c.botId) === b.id)
        .slice(0, RECENT_PER_BOT)
        .map((c) => ({
          leadId: c.id,
          alias: alias(c.id),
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
