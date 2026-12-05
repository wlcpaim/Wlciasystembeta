/**
 * Vendas por fluxo: modo de planos (IA / manual), layout dos botões e entregáveis universais.
 * Tudo em Setting (sem migration).
 */
import { getSetting, setSetting } from "./db";
import { activeScope, scopeName } from "./scope";

export type SalesCfg = { mode: "ai" | "manual"; layout: "list" | "row" };
export type Deliverable = { id: string; text: string; link?: string };

const DEFAULT_SALES: SalesCfg = { mode: "manual", layout: "list" };

/** key = "<spec>[@escopo]" (mesma chave de PlanButton/PlanConfig) */
export async function getSalesCfg(key: string): Promise<SalesCfg> {
  try {
    const raw = await getSetting(`sales:${key}`);
    if (!raw) return { ...DEFAULT_SALES };
    const j = JSON.parse(raw);
    return {
      mode: j.mode === "ai" ? "ai" : "manual",
      layout: j.layout === "row" ? "row" : "list",
    };
  } catch {
    return { ...DEFAULT_SALES };
  }
}
export async function setSalesCfg(key: string, patch: Partial<SalesCfg>) {
  const cur = await getSalesCfg(key);
  const next: SalesCfg = {
    mode: patch.mode === "ai" || patch.mode === "manual" ? patch.mode : cur.mode,
    layout: patch.layout === "row" || patch.layout === "list" ? patch.layout : cur.layout,
  };
  await setSetting(`sales:${key}`, JSON.stringify(next));
  return next;
}

/** Entregáveis universais do fluxo (valem para qualquer plano comprado) */
export async function getDeliverables(scope: string | null | undefined): Promise<Deliverable[]> {
  try {
    const raw = await getSetting(`deliv:${scopeName(scope)}`);
    const arr = raw ? JSON.parse(raw) : [];
    return (Array.isArray(arr) ? arr : [])
      .map((d: any) => ({ id: String(d.id || Math.random().toString(36).slice(2, 8)), text: String(d.text || "").slice(0, 1000), link: String(d.link || "").slice(0, 500) }))
      .filter((d: Deliverable) => d.text.trim() || d.link?.trim())
      .slice(0, 10);
  } catch {
    return [];
  }
}
export async function setDeliverables(scope: string | null | undefined, items: Deliverable[]) {
  const clean = (items || [])
    .map((d) => ({ id: String(d.id || Math.random().toString(36).slice(2, 8)), text: String(d.text || "").trim().slice(0, 1000), link: String(d.link || "").trim().slice(0, 500) }))
    .filter((d) => d.text || d.link)
    .slice(0, 10);
  await setSetting(`deliv:${scopeName(scope)}`, JSON.stringify(clean));
  return clean;
}

/** Entregáveis do fluxo ATIVO do robô dono da conversa (usado após o pagamento) */
export async function getDeliverablesForBot(botId: string | null | undefined) {
  return getDeliverables(await activeScope(botId));
}
