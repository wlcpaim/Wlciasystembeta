/**
 * Estado de saúde das APIs (1 slot por key) — persistido em Setting `ai_health_v1`.
 *
 * Ciclo de cada key:
 *   ok → (falha) → waiting (lista de espera, fora do fallback)
 *   waiting → retestada com a PRÓXIMA versão de chat até responder → stabilizing
 *   stabilizing → STABLE_OKS testes seguidos OK → ok (volta ao fallback)
 *
 * Módulo de estado (sem chamadas à API Gemini): quem testa é o ai-health-runner.
 */
import { getSetting, setSetting } from "./db";
import { GEMINI_MODELS } from "./ai-models";

export type SlotStatus = "ok" | "waiting" | "stabilizing";
export type FailKind = "invalid" | "quota" | "overload" | "timeout" | "gone" | "other";

export type Slot = {
  id: string;
  status: SlotStatus;
  modelIdx: number;
  fails: number;
  okStreak: number;
  nextProbeAt: number;
  lastError?: string;
  lastKind?: FailKind;
  lastOkAt?: number;
  lastCheckAt?: number;
  lastMs?: number;
  waitingSince?: number;
  /** última alteração (merge entre instâncias: vence o mais recente) */
  upd?: number;
};

export const STABLE_OKS = 3;
const KEY = "ai_health_v2"; // v2: índices de versão mudaram (lista de 4 modelos) — recomeça limpo
const TTL_MS = 8_000;

export const slotId = (apiKey: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < apiKey.length; i++) {
    h ^= apiKey.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
};

export function classify(msg: string): FailKind {
  const m = String(msg || "").toLowerCase();
  if (/403|401|api key not valid|api_key_invalid|permission|dormant|expired/.test(m)) return "invalid";
  if (/404|not found|no longer|not supported for generatecontent/.test(m)) return "gone";
  if (/429|quota|rate.?limit|resource.?exhausted|too many requests/.test(m)) return "quota";
  if (/timeout/.test(m)) return "timeout";
  if (/503|500|overload|high demand|unavailable|experiencing|internal error/.test(m)) return "overload";
  return "other";
}

/** Espera até a próxima tentativa, por tipo de falha e nº de falhas (backoff). */
export function backoffMs(kind: FailKind, fails: number): number {
  const base = kind === "invalid" ? 10 * 60_000 : kind === "quota" ? 60_000 : 30_000;
  return Math.min(base * Math.pow(2, Math.max(0, Math.min(fails, 4) - 1)), 15 * 60_000);
}

let cache: { at: number; map: Record<string, Slot> } | null = null;

export async function loadSlots(force = false): Promise<Record<string, Slot>> {
  if (!force && cache && Date.now() - cache.at < TTL_MS) return cache.map;
  let map: Record<string, Slot> = cache?.map || {};
  try {
    const raw = await getSetting(KEY);
    map = raw ? JSON.parse(raw) : {};
  } catch {
    /* mantém o último conhecido */
  }
  cache = { at: Date.now(), map };
  return map;
}

export async function saveSlots(map: Record<string, Slot>): Promise<void> {
  try {
    // merge por slot: cron e atendimento gravam o mesmo JSON; vence a alteração mais recente (evita sobrescrever o outro)
    let fresh: Record<string, Slot> = {};
    try { const raw = await getSetting(KEY); fresh = raw ? JSON.parse(raw) : {}; } catch { /* sem leitura: grava o nosso */ }
    const merged: Record<string, Slot> = { ...fresh };
    for (const id of Object.keys(map)) {
      if (!fresh[id] || (map[id].upd || 0) >= (fresh[id].upd || 0)) merged[id] = map[id];
    }
    cache = { at: Date.now(), map: merged };
    await setSetting(KEY, JSON.stringify(merged));
  } catch {
    /* estado é best-effort: nunca derruba o atendimento */
  }
}

export function newSlot(id: string): Slot {
  return { id, status: "ok", modelIdx: 0, fails: 0, okStreak: 0, nextProbeAt: 0 };
}

export const nextModelIdx = (i: number) => (i + 1) % GEMINI_MODELS.length;

/** Key e versão que o atendimento deve usar agora. */
export async function slotFor(apiKey: string): Promise<Slot> {
  const map = await loadSlots();
  return map[slotId(apiKey)] || newSlot(slotId(apiKey));
}

/** Entra no fallback do atendimento? (só `ok`; waiting/stabilizing ficam fora até estabilizar) */
export const inRotation = (s: Slot) => s.status === "ok";

/** Chamada real do atendimento deu certo na versão `modelIdx`. Só grava se algo mudou. */
export async function reportSuccess(apiKey: string, modelIdx: number): Promise<void> {
  const map = await loadSlots();
  const id = slotId(apiKey);
  const s = map[id] || newSlot(id);
  if (s.status === "ok" && s.fails === 0 && s.modelIdx === modelIdx && map[id]) return;
  s.upd = Date.now();
  s.status = "ok";
  s.fails = 0;
  s.okStreak = 0;
  s.modelIdx = modelIdx;
  s.lastOkAt = Date.now();
  map[id] = s;
  await saveSlots(map);
}

/** Todas as versões falharam nesta key durante o atendimento → lista de espera. */
export async function reportFailure(apiKey: string, errMsg: string, opts?: { allModelsFailed?: boolean }): Promise<void> {
  const kind = classify(errMsg);
  if (kind === "other") return; // safety/vazio etc.: não é culpa da key
  const map = await loadSlots();
  const id = slotId(apiKey);
  const s = map[id] || newSlot(id);
  s.upd = Date.now();
  s.fails += 1;
  s.lastError = String(errMsg).slice(0, 140);
  s.lastKind = kind;
  s.lastCheckAt = Date.now();
  const hard = kind === "invalid" || opts?.allModelsFailed || s.fails >= 2;
  if (hard && s.status === "ok") {
    s.status = "waiting";
    s.okStreak = 0;
    s.waitingSince = Date.now();
    s.nextProbeAt = Date.now() + backoffMs(kind, s.fails);
  }
  map[id] = s;
  await saveSlots(map);
}
