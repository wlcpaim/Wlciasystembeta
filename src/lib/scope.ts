/**
 * Contêiner por robô: persona, oferta, planos, botões e mídias são gravados
 * com a chave "<especialista>@<botId>". Sem bot (legado/principal) = chave pura.
 */
import type { NextRequest } from "next/server";
import { prisma } from "./db";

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
  } catch {
    seen.add(botId); // já clonado (ou outro processo clonando agora)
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
    await Promise.all([
      prisma.persona.createMany({ data: pe.map(({ id, updatedAt, ...r }) => ({ ...r, specialistKey: k(r) })), skipDuplicates: true }),
      prisma.offer.createMany({ data: of.map(({ id, updatedAt, ...r }) => ({ ...r, specialistKey: k(r) })), skipDuplicates: true }),
      prisma.planConfig.createMany({ data: pc.map(({ id, updatedAt, ...r }) => ({ ...r, specialistKey: k(r) })), skipDuplicates: true }),
      prisma.media.createMany({ data: me.map(({ id, createdAt, updatedAt, ...r }) => ({ ...r, specialistKey: k(r) })) }),
      prisma.planButton.createMany({ data: pb.map(({ id, createdAt, updatedAt, ...r }) => ({ ...r, specialistKey: k(r) })) }),
    ]);
    seen.add(botId);
  } catch (e) {
    await prisma.setting.deleteMany({ where: { key: marker } }).catch(() => {});
    throw e;
  }
}
