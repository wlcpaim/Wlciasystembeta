/**
 * Contêiner por robô: persona, oferta, planos, botões e mídias são gravados
 * com a chave "<especialista>@<botId>". Sem bot (legado/principal) = chave pura.
 */
import type { NextRequest } from "next/server";
import { prisma, getSetting } from "./db";
import { systemLog } from "./system-log";

export const SPECS = ["hot", "mkt", "linkhot", "freefire"];
export const BOT_COOKIE = "wlc_bot";

export const cfgKey = (spec: string, botId?: string | null) => (botId ? `${spec}@${botId}` : spec);

/** Bot selecionado no painel (cookie ou ?bot=). Vazio = bot principal/legado. */
export function botFromReq(req: NextRequest): string | null {
  const v = req.nextUrl.searchParams.get("bot") ?? req.cookies.get(BOT_COOKIE)?.value ?? "";
  return /^[A-Za-z0-9_-]{1,64}$/.test(v) ? v : null;
}

const seen = new Set<string>();

/** Clona a config base para o bot UMA vez (marcador persistente). Depois disso, cada bot edita só o seu. */
export async function ensureBotConfig(botId?: string | null) {
  if (!botId || seen.has(botId)) return;
  const marker = `botcfg:${botId}`;
  try {
    await prisma.setting.create({ data: { key: marker, value: "1" } });
  } catch (e) {
    if (await getSetting(marker)) seen.add(botId); // já clonado de fato
    else throw e; // erro real (ex.: banco) — quem chamou decide
    return;
  }
  const sfx = `@${botId}`;
  const where = { specialistKey: { in: SPECS } };
  try {
    const [pe, of, pc, me, pb] = await Promise.all([
      prisma.persona.findMany({ where }),
      prisma.offer.findMany({ where }),
      prisma.planConfig.findMany({ where }),
      prisma.media.findMany({ where }),
      prisma.planButton.findMany({ where }),
    ]);
    const k = (r: { specialistKey: string }) => r.specialistKey + sfx;
    // sequencial (uma conexão por requisição no Worker)
    if (pe.length) await prisma.persona.createMany({ data: pe.map(({ id, updatedAt, ...r }) => ({ ...r, specialistKey: k(r) })), skipDuplicates: true });
    if (of.length) await prisma.offer.createMany({ data: of.map(({ id, updatedAt, ...r }) => ({ ...r, specialistKey: k(r) })), skipDuplicates: true });
    if (pc.length) await prisma.planConfig.createMany({ data: pc.map(({ id, updatedAt, ...r }) => ({ ...r, specialistKey: k(r) })), skipDuplicates: true });
    if (me.length) await prisma.media.createMany({ data: me.map(({ id, createdAt, updatedAt, ...r }) => ({ ...r, specialistKey: k(r) })) });
    if (pb.length) await prisma.planButton.createMany({ data: pb.map(({ id, createdAt, updatedAt, ...r }) => ({ ...r, specialistKey: k(r) })) });
    seen.add(botId);
  } catch (e) {
    await prisma.setting.deleteMany({ where: { key: marker } }).catch(() => {});
    throw e;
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
