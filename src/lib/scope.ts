/**
 * Contêiner por robô: persona, oferta, planos, botões e mídias são gravados
 * com a chave "<especialista>@<botId>". Sem bot (legado/principal) = chave pura.
 */
import type { NextRequest } from "next/server";
import { prisma, getSetting, setSetting } from "./db";
import { systemLog } from "./system-log";
import { ensureSchemaOnce } from "./ensure-schema";

export const SPECS = ["hot", "mkt", "linkhot", "freefire"];
export const BOT_COOKIE = "wlc_bot";

export const cfgKey = (spec: string, botId?: string | null) => (botId ? `${spec}@${botId}` : spec);

/** Bot selecionado no painel (cookie ou ?bot=). Vazio = bot principal/legado. */
export function botFromReq(req: NextRequest): string | null {
  const v = req.nextUrl.searchParams.get("bot") ?? req.cookies.get(BOT_COOKIE)?.value ?? "";
  return /^[A-Za-z0-9_-]{1,64}$/.test(v) ? v : null;
}

const seen = new Set<string>();

/**
 * Clona a config base para o bot, tabela por tabela (cada uma com seu marcador/trava).
 * Uma tabela com problema não impede as outras; nunca lança. O que faltar é refeito na próxima chamada.
 */
export async function ensureBotConfig(botId?: string | null) {
  if (!botId || seen.has(botId)) return;
  if (await getSetting(`botcfg:${botId}`).catch(() => null)) { seen.add(botId); return; }
  await ensureSchemaOnce(); // PlanButton/índices precisam existir para o clone completar
  const sfx = `@${botId}`;
  const where = { specialistKey: { in: SPECS } };
  const k = (r: { specialistKey: string }) => r.specialistKey + sfx;

  const steps: Record<string, () => Promise<void>> = {
    persona: async () => {
      const rows = await prisma.persona.findMany({ where });
      if (rows.length) await prisma.persona.createMany({ data: rows.map(({ id, updatedAt, ...r }) => ({ ...r, specialistKey: k(r) })), skipDuplicates: true });
      // espécie sem persona na base: grava o treino padrão do código no contêiner do bot
      const [hot, mkt, linkhot, freefire] = await Promise.all([import("./agents/hot"), import("./agents/mkt"), import("./agents/linkhot"), import("./agents/freefire")]);
      for (const m of [hot, mkt, linkhot, freefire]) await m.getOrCreatePersona(`${m.SPECIALIST_KEY}${sfx}`);
    },
    offer: async () => {
      const rows = await prisma.offer.findMany({ where });
      if (rows.length) await prisma.offer.createMany({ data: rows.map(({ id, updatedAt, ...r }) => ({ ...r, specialistKey: k(r) })), skipDuplicates: true });
    },
    plan: async () => {
      const rows = await prisma.planConfig.findMany({ where });
      if (rows.length) await prisma.planConfig.createMany({ data: rows.map(({ id, updatedAt, ...r }) => ({ ...r, specialistKey: k(r) })), skipDuplicates: true });
    },
    media: async () => {
      const rows = await prisma.media.findMany({ where });
      if (rows.length) await prisma.media.createMany({ data: rows.map(({ id, createdAt, updatedAt, ...r }) => ({ ...r, specialistKey: k(r) })) });
    },
    buttons: async () => {
      const rows = await prisma.planButton.findMany({ where });
      if (rows.length) await prisma.planButton.createMany({ data: rows.map(({ id, createdAt, updatedAt, ...r }) => ({ ...r, specialistKey: k(r) })) });
    },
  };

  let allOk = true;
  for (const [name, run] of Object.entries(steps)) {
    const marker = `botcfg:${botId}:${name}`;
    try {
      await prisma.setting.create({ data: { key: marker, value: "1" } }); // trava + marcador
    } catch {
      if (await getSetting(marker).catch(() => null)) continue; // já clonado/em andamento
      allOk = false;
      continue;
    }
    try {
      await run();
    } catch (e) {
      allOk = false;
      await prisma.setting.deleteMany({ where: { key: marker } }).catch(() => {});
      await systemLog("error", "scope.clone", `${name}: ${e instanceof Error ? e.message : String(e)}`.slice(0, 400), { botId }).catch(() => {});
    }
  }
  if (allOk) {
    await setSetting(`botcfg:${botId}`, "1").catch(() => {});
    seen.add(botId);
  }
}

/**
 * Chave de config para uso em ATENDIMENTO (nunca lança).
 * Contêiner do bot pronto => "<spec>@<botId>"; senão cai na config base, e o atendimento segue normal.
 */
export async function runtimeKey(spec: string, botId?: string | null): Promise<string> {
  if (!botId) return spec;
  try {
    if (!seen.has(botId)) {
      await ensureBotConfig(botId);
      if (!seen.has(botId) && (await getSetting(`botcfg:${botId}`))) seen.add(botId);
    }
    return seen.has(botId) ? cfgKey(spec, botId) : spec;
  } catch (e) {
    await systemLog("error", "scope.clone", e instanceof Error ? e.message : String(e), { botId }).catch(() => {});
    return spec;
  }
}
