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
    try {
      conv = await prisma.conversation.create({ data, include: { messages: true } });
    } catch (e) {
      if (!isSchemaError(e)) throw e;
      const again = await prisma.conversation.findFirst({
        where: { telegramUserId, chatId, botId: meta?.botId ?? null },
        include: { messages: recentMessages },
      });
      if (again) {
        conv = chronological(again);
      } else {
        await ensureSchemaOnce();
        conv = await prisma.conversation.create({ data, include: { messages: true } });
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
  return prisma.conversation.findMany({
    where: {
      lastMessageAt: { lt: cutoff },
      followUpCount: { lt: maxFollowUps },
      stage: { notIn: ["won", "cold"] },
      messages: { some: {} },
    },
    include: {
      messages: { orderBy: { createdAt: "desc" }, take: 8 },
    },
    take: 15,
  });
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

export async function deleteConversation(id: string) {
  await prisma.conversation.delete({ where: { id } });
  return true;
}

export async function clearAllConversationHistories() {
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
