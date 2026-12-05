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

/** Fluxo em edição no painel (cookie wlc_flow ou ?flow=). Vazio = fluxo padrão do robô. */
export const FLOW_COOKIE = "wlc_flow";
export function flowFromReq(req: NextRequest): string | null {
  const v = req.nextUrl.searchParams.get("flow") ?? req.cookies.get(FLOW_COOKIE)?.value ?? "";
  return /^[A-Za-z0-9_-]{1,32}$/.test(v) ? v : null;
}

/** Escopo de configuração em edição: robô (+ fluxo). Fluxo padrão = só o botId (compatível com o legado). */
export function scopeFromReq(req: NextRequest): string | null {
  const bot = botFromReq(req);
  const flow = flowFromReq(req);
  return flow ? `${bot || "main"}~${flow}` : bot;
}

/** Nome estável do escopo para chaves em Setting ("main" = robô principal sem fluxo). */
export const scopeName = (scope?: string | null) => scope || "main";

// ===== Fluxos: cada robô tem N fluxos independentes (persona, oferta, planos, mídia, remarketing) =====
export type FlowInfo = { id: string; name: string };
const botKeyOf = (botId?: string | null) => botId || "main";

export async function listFlows(botId?: string | null): Promise<{ flows: FlowInfo[]; active: string }> {
  const k = botKeyOf(botId);
  let flows: FlowInfo[] = [];
  try { flows = JSON.parse((await getSetting(`flows:${k}`)) || "[]"); } catch { flows = []; }
  const active = (await getSetting(`flowact:${k}`).catch(() => null)) || "";
  return { flows, active: active && flows.some((f) => f.id === active) ? active : "" };
}
export async function saveFlows(botId: string | null | undefined, flows: FlowInfo[]) {
  await setSetting(`flows:${botKeyOf(botId)}`, JSON.stringify(flows));
}
export async function setActiveFlow(botId: string | null | undefined, flowId: string) {
  await setSetting(`flowact:${botKeyOf(botId)}`, flowId || "");
  flowCache.delete(botKeyOf(botId));
}

const flowCache = new Map<string, { at: number; scope: string | null }>();

/** Escopo em USO (atendimento): robô + fluxo ativo. null = legado (principal sem fluxo). */
export async function activeScope(botId?: string | null): Promise<string | null> {
  const k = botKeyOf(botId);
  const hit = flowCache.get(k);
  if (hit && Date.now() - hit.at < 15_000) return hit.scope;
  let scope: string | null = botId || null;
  try {
    const { active } = await listFlows(botId);
    if (active) scope = `${k}~${active}`;
  } catch {}
  flowCache.set(k, { at: Date.now(), scope });
  return scope;
}

const seen = new Set<string>();

/**
 * Clona a config base para o bot, tabela por tabela (cada uma com seu marcador/trava).
 * Uma tabela com problema não impede as outras; nunca lança. O que faltar é refeito na próxima chamada.
 */
export async function ensureBotConfig(botId?: string | null) {
  // botId aqui é o ESCOPO ("<bot>" ou "<bot>~<fluxo>")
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
export async function runtimeKey(spec: string, convBotId?: string | null): Promise<string> {
  const botId = await activeScope(convBotId);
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
