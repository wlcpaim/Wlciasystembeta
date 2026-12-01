/**
 * Multi-bot foundation
 * - Bot model no Prisma
 * - Token principal continua em Setting (compat)
 * - Pool de bots ativos para scale horizontal futuro
 */

import { prisma } from "./db";
import { getSetting, setSetting } from "./db";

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
  return prisma.bot.upsert({
    where: { token: data.token },
    update: {
      name: data.name,
      username: data.username,
      defaultSpecialist: data.defaultSpecialist || "hot",
      isActive: true,
    },
    create: {
      name: data.name,
      token: data.token,
      username: data.username,
      defaultSpecialist: data.defaultSpecialist || "hot",
      isActive: true,
    },
  });
}

/** Ao validar token no painel, também registra no pool multi-bot */
export async function registerPrimaryToken(token: string, username?: string) {
  await setSetting("telegram_bot_token", token);
  try {
    await upsertBot({
      name: username ? `@${username}` : "Principal",
      token,
      username,
      defaultSpecialist: "hot",
    });
  } catch {
    // schema Bot pode ainda não estar migrado
  }
}
