/**
 * Multi-bot foundation
 * - Bot model no Prisma
 * - Token principal continua em Setting (compat)
 * - Pool de bots ativos para scale horizontal futuro
 */

import { prisma } from "./db";
import { getSetting, setSetting } from "./db";
import { ensureBotConfig } from "./scope";

export async function getPrimaryBotToken(): Promise<string | null> {
  return getSetting("telegram_bot_token");
}

export async function listActiveBots() {
  try {
    const bots = await prisma.bot.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "asc" },
    });
    if (bots.length > 0) return bots;

    // Fallback: token único legado
    const token = await getPrimaryBotToken();
    if (!token) return [];
    return [
      {
        id: "primary",
        name: "Principal",
        token,
        username: null as string | null,
        defaultSpecialist: "hot",
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];
  } catch {
    const token = await getPrimaryBotToken();
    if (!token) return [];
    return [
      {
        id: "primary",
        name: "Principal",
        token,
        username: null as string | null,
        defaultSpecialist: "hot",
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];
  }
}

export async function upsertBot(data: {
  name: string;
  token: string;
  username?: string;
  defaultSpecialist?: string;
}) {
  const existing = await prisma.bot.findUnique({ where: { token: data.token } });
  if (existing) return prisma.bot.update({
    where: { id: existing.id },
    data: {
      name: data.name,
      username: data.username,
      defaultSpecialist: data.defaultSpecialist || "hot",
      isActive: true,
    },
  });
  const created = await prisma.bot.create({
    data: {
      name: data.name,
      token: data.token,
      username: data.username,
      defaultSpecialist: data.defaultSpecialist || "hot",
      isActive: true,
    },
  });
  await ensureBotConfig(created.id).catch((e) => console.error("clone config:", e));
  return created;
}

/** Ao validar token no painel, também registra no pool multi-bot */
export async function registerPrimaryToken(token: string, username?: string) {
  const bot = await upsertBot({
    name: username ? `@${username}` : "Principal",
    token,
    username,
    defaultSpecialist: "hot",
  });
  // Mantém compatibilidade com as rotas antigas sem tornar a gravação silenciosa.
  await setSetting("telegram_bot_token", token);
  return bot;
}

export async function getBotById(id: string) {
  return prisma.bot.findUnique({ where: { id } });
}

export async function listBots() {
  return prisma.bot.findMany({ orderBy: { createdAt: "asc" } });
}

export async function removeBot(id: string) {
  return prisma.bot.delete({ where: { id } });
}
