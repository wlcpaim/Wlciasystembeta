/**
 * Regra ÚNICA robô ↔ lead (escritório, dashboard e leads usam isto).
 * - Conversa com botId = pertence a esse bot.
 * - Conversa com botId null (webhook legado) = pertence ao bot do token principal.
 */
import { listBots, getPrimaryBotToken } from "./bots";

export const PRIMARY_ID = "primary";

export async function resolveBotScope() {
  let bots = await listBots();
  const primaryToken = await getPrimaryBotToken();
  let legacyId = bots.find((b) => !!primaryToken && b.token === primaryToken)?.id ?? null;
  if (!legacyId && primaryToken) {
    // token principal fora da tabela Bot: robô virtual (conversas legadas não ficam órfãs)
    bots = [
      {
        id: PRIMARY_ID, name: "Principal", token: primaryToken, username: null as string | null,
        defaultSpecialist: "hot", isActive: true, createdAt: new Date(0), updatedAt: new Date(0),
      },
      ...bots,
    ];
    legacyId = PRIMARY_ID;
  }
  const botIds = new Set(bots.map((b) => b.id));
  const keyOf = (botId: string | null): string | null => botId ?? legacyId;
  const whereConv = (id: string) =>
    id === legacyId ? { OR: [{ botId: null }, { botId: id }] } : { botId: id };
  return { bots, botIds, legacyId, keyOf, whereConv };
}
