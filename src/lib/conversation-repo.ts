/**
 * Persistência de conversas e mensagens — isolada do motor cognitivo.
 */
import { prisma } from "./db";
import { ensureSchemaOnce, isSchemaError, withDbRetry } from "./ensure-schema";
import { getActiveSpecialistKey } from "./agents";
import { inferGender, buildDisplayName } from "./identity";
import type { ConversationMeta } from "./conversation-types";

const recentMessages = { orderBy: { createdAt: "desc" as const }, take: 50 };

function chronological<T extends { messages: unknown[] }>(conv: T): T {
  return { ...conv, messages: [...conv.messages].reverse() };
}

const SESSION_START = /^\/start(?:\s|$)/;

/** Só a sessão atual (lista mais recente primeiro): corta no último /start do lead, inclusive. */
export function sessionOnlyDesc<T extends { role: string; content: string }>(desc: T[]): T[] {
  const i = desc.findIndex((m) => m.role === "user" && SESSION_START.test(String(m.content).trim()));
  return i === -1 ? desc : desc.slice(0, i + 1);
}

type LeadRef = { botId?: string | null; chatId: string; telegramUserId: string };

/** Remove estado pendente do lead (saudação agendada, retry, perfil) para nada "ressuscitar" após limpar/excluir. */
async function purgeLeadState(conv: LeadRef) {
  const bot = conv.botId || "primary";
  try {
    await prisma.setting.deleteMany({
      where: { key: { in: [`startdelay:${bot}:${conv.chatId}:${conv.telegramUserId}`, `leadprofile:${bot}:${conv.telegramUserId}`] } },
    });
    const rows = await prisma.setting.findMany({
      where: { key: { startsWith: "retryq:" } },
      select: { key: true, value: true },
      take: 500,
    });
    const mine = rows
      .filter((r) => {
        try {
          const j = JSON.parse(r.value);
          return String(j.telegramUserId) === conv.telegramUserId && String(j.chatId) === conv.chatId && (j.botId ?? null) === (conv.botId ?? null);
        } catch {
          return false;
        }
      })
      .map((r) => r.key);
    if (mine.length) await prisma.setting.deleteMany({ where: { key: { in: mine } } });
  } catch {
    /* best-effort */
  }
}

export async function getOrCreateConversation(
  telegramUserId: string,
  chatId: string,
  meta?: ConversationMeta
) {
  const found = await withDbRetry(() =>
    prisma.conversation.findFirst({
      where: { telegramUserId, chatId, botId: meta?.botId ?? null },
      include: { messages: recentMessages },
    })
  );
  let conv = found ? chronological(found) : null;

  const displayName = buildDisplayName(meta?.firstName, meta?.username);
  const gender = inferGender(meta?.firstName);

  if (!conv) {
    const defaultSpecialist = await getActiveSpecialistKey();
    const data = {
      telegramUserId,
      chatId,
      botId: meta?.botId ?? null,
      username: meta?.username,
      firstName: meta?.firstName,
      lastName: meta?.lastName,
      displayName: displayName || null,
      gender,
      specialistKey: meta?.defaultSpecialist || defaultSpecialist,
      languageCode: meta?.languageCode || null,
      isPremium: !!meta?.isPremium,
      campaign: meta?.campaign || null,
      heatLevel: 1,
      stage: "opener",
      techniquesUsed: "[]",
      pixExpireCount: 0,
      lastMessageAt: new Date(),
    };
    const refind = () =>
      prisma.conversation.findFirst({
        where: { telegramUserId, chatId, botId: meta?.botId ?? null },
        include: { messages: recentMessages },
      });
    try {
      conv = await prisma.conversation.create({ data, include: { messages: true } });
    } catch (e) {
      // P2002 (/start simultâneo): a outra requisição já criou. Reencontra com esperas (réplica/cache).
      let again = null as Awaited<ReturnType<typeof refind>>;
      for (let i = 0; i < 8 && !again; i++) {
        if (i > 0) await new Promise((r) => setTimeout(r, 120 + 180 * i));
        again = await refind().catch(() => null);
      }
      if (again) {
        conv = chronological(again);
      } else if (isSchemaError(e)) {
        await ensureSchemaOnce();
        try {
          conv = await prisma.conversation.create({ data, include: { messages: true } });
        } catch (e2) {
          const last = await refind().catch(() => null);
          if (!last) throw e2;
          conv = chronological(last);
        }
      } else {
        // última chance: qualquer erro de unique/concorrência → reencontrar
        const last = await refind().catch(() => null);
        if (last) conv = chronological(last);
        else throw e;
      }
    }
  } else {
    const updates: Record<string, unknown> = {};
    if (!conv.displayName && displayName) updates.displayName = displayName;
    if ((!conv.gender || conv.gender === "unknown") && gender !== "unknown") updates.gender = gender;
    if (meta?.firstName && !conv.firstName) updates.firstName = meta.firstName;
    if (meta?.username && !conv.username) updates.username = meta.username;
    if (meta?.languageCode && conv.languageCode !== meta.languageCode) updates.languageCode = meta.languageCode;
    if (meta?.isPremium !== undefined && conv.isPremium !== meta.isPremium) updates.isPremium = meta.isPremium;
    if (meta?.campaign && !conv.campaign) updates.campaign = meta.campaign;
    if (conv.blockedAt) updates.blockedAt = null;

    if (Object.keys(updates).length > 0) {
      conv = chronological(
        await prisma.conversation.update({
          where: { id: conv.id },
          data: updates,
          include: { messages: recentMessages },
        })
      );
    }
  }

  return conv;
}

export async function setLeadBlocked(
  telegramUserId: string,
  chatId: string,
  botId: string | null | undefined,
  blocked: boolean
) {
  const run = () =>
    prisma.conversation.updateMany({
      where: { telegramUserId, chatId, botId: botId ?? null, blockedAt: blocked ? null : { not: null } },
      data: { blockedAt: blocked ? new Date() : null },
    });
  try {
    await run();
  } catch (e) {
    if (!isSchemaError(e)) return;
    try {
      await ensureSchemaOnce();
      await run();
    } catch {
      /* best-effort */
    }
  }
}

export async function appendMessage(
  conversationId: string,
  role: "user" | "assistant" | "system",
  content: string
) {
  return prisma.message.create({
    data: { conversationId, role, content },
  });
}

export async function appendMediaEvent(
  conversationId: string,
  direction: "received" | "sent",
  type: string,
  details?: { label?: string | null; caption?: string | null; mediaId?: string | null; status?: "sent" | "failed" }
) {
  const status = details?.status || "sent";
  const label = details?.label ? ` · ${details.label}` : "";
  const caption = details?.caption ? ` · legenda: ${details.caption.slice(0, 180)}` : "";
  const mediaId = details?.mediaId ? ` · id: ${details.mediaId}` : "";
  return appendMessage(
    conversationId,
    "system",
    `[MÍDIA ${direction === "sent" ? "ENVIADA" : "RECEBIDA"} · ${type.toUpperCase()} · ${status.toUpperCase()}${mediaId}${label}${caption}]`
  );
}

export async function getInactiveConversations(minutesInactive = 45, maxFollowUps = 2) {
  const cutoff = new Date(Date.now() - minutesInactive * 60 * 1000);
  const rows = await prisma.conversation.findMany({
    where: {
      lastMessageAt: { lt: cutoff },
      followUpCount: { lt: maxFollowUps },
      stage: { notIn: ["won", "cold"] },
      messages: { some: {} },
    },
    include: {
      messages: { orderBy: { createdAt: "desc" }, take: 30 },
    },
    take: 15,
  });
  return rows.map((c) => ({ ...c, messages: sessionOnlyDesc(c.messages).slice(0, 8) }));
}

export async function markFollowUpSent(conversationId: string) {
  await prisma.conversation.update({
    where: { id: conversationId },
    data: {
      followUpCount: { increment: 1 },
      lastFollowUpAt: new Date(),
      lastMessageAt: new Date(),
    },
  });
}

export async function listConversations(limit = 50) {
  return prisma.conversation.findMany({
    orderBy: { lastMessageAt: "desc" },
    take: limit,
    include: {
      messages: { orderBy: { createdAt: "asc" } },
      _count: { select: { messages: true } },
    },
  });
}

export async function getConversationById(id: string) {
  return prisma.conversation.findUnique({
    where: { id },
    include: {
      messages: { orderBy: { createdAt: "asc" } },
    },
  });
}

export async function clearConversationHistory(id: string) {
  const conv = await prisma.conversation.findUnique({ where: { id }, select: { botId: true, chatId: true, telegramUserId: true } });
  if (!conv) return null;
  await purgeLeadState(conv);
  await prisma.message.deleteMany({ where: { conversationId: id } });
  return prisma.conversation.update({
    where: { id },
    data: {
      stage: "opener",
      heatLevel: 1,
      techniquesUsed: "[]",
      followUpCount: 0,
      pixExpireCount: 0,
      lastMessageAt: new Date(),
    },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
}

/** true = excluída; false = não existe. Lança "CONVERSATION_HAS_LINKS" se o banco bloquear por vínculos (ex.: pagamentos). */
export async function deleteConversation(id: string) {
  const conv = await prisma.conversation.findUnique({ where: { id }, select: { botId: true, chatId: true, telegramUserId: true } });
  if (!conv) return false;
  await purgeLeadState(conv);
  try {
    await prisma.$transaction([
      prisma.message.deleteMany({ where: { conversationId: id } }),
      prisma.conversation.delete({ where: { id } }),
    ]);
  } catch (e) {
    const code = (e as { code?: string })?.code;
    if (code === "P2025") return false;
    if (code === "P2003") throw new Error("CONVERSATION_HAS_LINKS");
    throw e;
  }
  return true;
}

export async function clearAllConversationHistories() {
  await prisma.setting.deleteMany({
    where: { OR: [{ key: { startsWith: "startdelay:" } }, { key: { startsWith: "retryq:" } }, { key: { startsWith: "leadprofile:" } }] },
  }).catch(() => {});
  await prisma.message.deleteMany({});
  await prisma.conversation.updateMany({
    data: {
      stage: "opener",
      heatLevel: 1,
      techniquesUsed: "[]",
      followUpCount: 0,
      pixExpireCount: 0,
      lastMessageAt: new Date(),
    },
  });
  return true;
}
