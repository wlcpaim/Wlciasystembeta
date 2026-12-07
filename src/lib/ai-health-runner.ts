/**
 * Robô de saúde das APIs.
 *  - runFullCheck: testa TODAS as keys em paralelo e posta o resultado no canal de registro
 *    (disparado no /start com intervalo mínimo, e pelo cron a cada 10 min em modo silencioso).
 *  - processHealthQueue: a cada tick, retesta keys da lista de espera (trocando a versão do chat)
 *    e keys em estabilização; quando estabilizam (STABLE_OKS testes OK) voltam ao fallback.
 * Nunca lança.
 */
import { GoogleGenerativeAI } from "@google/generative-ai";
import { GEMINI_MODELS } from "./ai-models";
import { getGeminiKeys } from "./gemini";
import { getSetting, setSetting } from "./db";
import { listActiveBots } from "./bots";
import { getRegistryCfg, postRegistry } from "./registry";
import { systemLog } from "./system-log";
import {
  STABLE_OKS, backoffMs, classify, loadSlots, newSlot, nextModelIdx, saveSlots, slotId,
  type FailKind, type Slot,
} from "./ai-health";

const PROBE_TIMEOUT_MS = 9_000;
const START_MIN_GAP_MS = 2 * 60_000;
export const CRON_FULL_EVERY_MS = 10 * 60_000;
const STABILIZE_GAP_MS = 30_000;
const LAST_FULL_KEY = "ai_health_last_full";

type Probe = { ok: boolean; ms: number; error?: string; kind?: FailKind };
type Step = { model: string; ok: boolean; ms: number; kind?: FailKind };
export type SlotReport = { n: number; tail: string; before: Slot["status"]; after: Slot["status"]; model: string; okStreak: number; steps: Step[] };

const KIND_LABEL: Record<FailKind, string> = {
  invalid: "key recusada", quota: "cota (429)", overload: "sobrecarga (503)", timeout: "timeout", gone: "versão inexistente (404)", other: "falha",
};

async function probe(apiKey: string, modelIdx: number): Promise<Probe> {
  const t0 = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({
      model: GEMINI_MODELS[modelIdx],
      generationConfig: { maxOutputTokens: 8, temperature: 0 },
    });
    const res = await Promise.race([
      model.generateContent("Responda apenas: OK"),
      new Promise<never>((_, rej) => { timer = setTimeout(() => rej(new Error("timeout_probe")), PROBE_TIMEOUT_MS); }),
    ]);
    if (!res.response.text()?.trim()) throw new Error("resposta vazia");
    return { ok: true, ms: Date.now() - t0 };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, ms: Date.now() - t0, error: msg.slice(0, 140), kind: classify(msg) };
  } finally {
    clearTimeout(timer);
  }
}

/** Testa 1 key: tenta a versão atual (ou a próxima, se estava em espera) e troca de versão até responder. */
async function testSlot(apiKey: string, s: Slot, n: number, maxTries = 3): Promise<SlotReport> {
  const before = s.status;
  s.upd = Date.now();
  const steps: Step[] = [];
  let idx = s.status === "waiting" ? nextModelIdx(s.modelIdx) : s.modelIdx;
  let recovered = false;
  for (let i = 0; i < maxTries; i++) {
    const r = await probe(apiKey, idx);
    steps.push({ model: GEMINI_MODELS[idx], ok: r.ok, ms: r.ms, kind: r.kind });
    s.lastCheckAt = Date.now();
    if (r.ok) {
      const firstTryOk = i === 0 && before === "ok";
      s.modelIdx = idx;
      s.lastMs = r.ms;
      s.lastOkAt = Date.now();
      s.lastError = undefined;
      s.lastKind = undefined;
      s.fails = 0;
      if (firstTryOk) {
        s.status = "ok";
        s.okStreak = 0;
        s.nextProbeAt = 0;
      } else {
        // voltou a responder (talvez em outra versão): precisa estabilizar antes de reentrar no fallback
        s.okStreak = before === "stabilizing" && i === 0 ? s.okStreak + 1 : 1;
        if (s.okStreak >= STABLE_OKS) {
          s.status = "ok";
          s.okStreak = 0;
          s.nextProbeAt = 0;
          s.waitingSince = undefined;
        } else {
          s.status = "stabilizing";
          s.nextProbeAt = Date.now() + STABILIZE_GAP_MS;
        }
      }
      recovered = true;
      break;
    }
    s.lastError = r.error;
    s.lastKind = r.kind;
    if (r.kind === "invalid") break; // trocar de versão não resolve key recusada
    idx = nextModelIdx(idx);
  }
  if (!recovered) {
    s.fails += 1;
    s.status = "waiting";
    s.okStreak = 0;
    s.waitingSince = s.waitingSince || Date.now();
    s.modelIdx = idx; // próxima versão a testar
    s.nextProbeAt = Date.now() + backoffMs(s.lastKind || "other", s.fails);
  }
  return { n, tail: apiKey.slice(-4), before, after: s.status, model: GEMINI_MODELS[s.modelIdx], okStreak: s.okStreak, steps };
}

async function allKeys(botId?: string | null): Promise<string[]> {
  const own = botId ? await getGeminiKeys(botId).catch(() => []) : [];
  const shared = await getGeminiKeys(null).catch(() => []);
  return [...new Set([...own, ...shared])];
}

function lineFor(r: SlotReport): string {
  const last = r.steps[r.steps.length - 1];
  if (r.after === "ok") {
    const switched = r.steps.length > 1 || r.before !== "ok";
    return `API ${r.n} ✅ ${last.ms}ms · ${r.model}${switched ? " (estável, voltou ao fallback)" : ""}`;
  }
  if (r.after === "stabilizing") return `API ${r.n} 🔄 estabilizando ${r.okStreak}/${STABLE_OKS} · ${r.model}`;
  const why = r.steps.find((s) => !s.ok)?.kind;
  return `API ${r.n} ❌ ${why ? KIND_LABEL[why] : "falha"} · lista de espera · próxima versão: ${r.model}`;
}

export function formatReport(reports: SlotReport[], title: string): string {
  const total = reports.length;
  const ok = reports.filter((r) => r.after === "ok").length;
  const strip = reports.map((r) => (r.after === "ok" ? "ok" : r.after === "stabilizing" ? "🔄" : "❌")).join(" ");
  const details = reports.filter((r) => r.after !== "ok" || r.steps.length > 1 || r.before !== "ok").map(lineFor);
  return [`🩺 ${title}`, strip, ...details, `${ok}/${total} OK`].join("\n");
}

/** Posta no canal de registro de cada robô ativo (1x por canal). */
async function broadcast(text: string, botId?: string | null) {
  try {
    const ids: (string | null)[] = botId !== undefined ? [botId] : [null, ...(await listActiveBots()).map((b) => b.id)];
    const seen = new Set<string>();
    for (const id of ids) {
      const cfg = await getRegistryCfg(id === "primary" ? null : id);
      if (!cfg || seen.has(cfg.channelId)) continue;
      seen.add(cfg.channelId);
      await postRegistry(id === "primary" ? null : id, text);
    }
  } catch {
    /* canal é só informativo */
  }
}

export async function runFullCheck(opts: { trigger: string; botId?: string | null; force?: boolean; quiet?: boolean; minGapMs?: number }) {
  try {
    const gap = opts.minGapMs ?? START_MIN_GAP_MS;
    const last = Number((await getSetting(LAST_FULL_KEY).catch(() => "0")) || 0);
    if (!opts.force && Date.now() - last < gap) return { ran: false as const, reason: "throttled" };
    await setSetting(LAST_FULL_KEY, String(Date.now())).catch(() => {}); // reserva antes de testar (evita tempestade de checks)

    const keys = await allKeys(opts.botId);
    if (!keys.length) {
      if (!opts.quiet) await broadcast("🩺 CHECK DAS APIs\n❌ nenhuma API cadastrada\n0/0 OK", opts.botId);
      return { ran: true as const, total: 0, ok: 0 };
    }
    const map = await loadSlots(true);
    const reports = await Promise.all(
      keys.map((k, i) => {
        const id = slotId(k);
        const s = map[id] || (map[id] = newSlot(id));
        return testSlot(k, s, i + 1);
      })
    );
    await saveSlots(map);
    const ok = reports.filter((r) => r.after === "ok").length;
    const changed = reports.some((r) => r.after !== "ok" || r.before !== "ok" || r.steps.length > 1);
    if (!opts.quiet || changed) await broadcast(formatReport(reports, `CHECK DAS APIs · ${opts.trigger}`), opts.botId);
    if (ok < reports.length) await systemLog("warn", "ai-health", `${ok}/${reports.length} OK (${opts.trigger})`, { trigger: opts.trigger }).catch(() => {});
    return { ran: true as const, total: reports.length, ok, reports };
  } catch (e) {
    await systemLog("error", "ai-health", e instanceof Error ? e.message : String(e)).catch(() => {});
    return { ran: false as const, reason: "error" };
  }
}

/** Cron (1/min): retesta waiting/stabilizing vencidos; avisa no canal quando algo muda de estado. */
export async function processHealthQueue(budgetMs = 20_000) {
  const started = Date.now();
  let tested = 0;
  try {
    const keys = await allKeys(null);
    const map = await loadSlots(true);
    const due = keys.filter((k) => {
      const s = map[slotId(k)];
      return s && s.status !== "ok" && s.nextProbeAt <= Date.now();
    });
    const events: string[] = [];
    await Promise.all(
      due.map(async (k) => {
        if (Date.now() - started > budgetMs) return;
        const s = map[slotId(k)];
        const r = await testSlot(k, s, keys.indexOf(k) + 1);
        tested++;
        if (r.before !== r.after) events.push(lineFor(r));
      })
    );
    if (tested) await saveSlots(map);
    if (events.length) {
      const ok = keys.filter((k) => (map[slotId(k)]?.status || "ok") === "ok").length;
      await broadcast(`🩺 STATUS DAS APIs\n${events.join("\n")}\n${ok}/${keys.length} OK`);
    }
    // varredura geral silenciosa a cada 10 min (só avisa se achar problema)
    const full = await runFullCheck({ trigger: "cron", quiet: true, minGapMs: CRON_FULL_EVERY_MS });
    return { tested, full: full.ran };
  } catch (e) {
    await systemLog("error", "ai-health.queue", e instanceof Error ? e.message : String(e)).catch(() => {});
    return { tested, full: false };
  }
}

export async function getHealthSummary() {
  const keys = await allKeys(null);
  const map = await loadSlots(true);
  return keys.map((k, i) => {
    const s = map[slotId(k)] || newSlot(slotId(k));
    return {
      api: i + 1, tail: k.slice(-4), status: s.status, model: GEMINI_MODELS[s.modelIdx], okStreak: s.okStreak,
      fails: s.fails, lastError: s.lastError, lastMs: s.lastMs, lastOkAt: s.lastOkAt, nextProbeAt: s.nextProbeAt,
    };
  });
}
