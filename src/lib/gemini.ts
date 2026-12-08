/**
 * Gemini Multi-API — Funil de keys pensado em escala
 *
 * - Keys EXCLUSIVAS por robô (gemini_api_keys@<botId>) + pool geral como reserva
 * - Afinidade por lead: a mesma conversa sempre começa pela mesma key (hash do lead),
 *   e leads diferentes se espalham entre as keys (sem depender de contador em memória,
 *   que no Worker reinicia a cada instância e fazia TODO mundo cair na 1ª key)
 * - Cada chamada monta um chat novo só com o histórico daquele lead (a API Gemini é sem sessão)
 * - Failover limitado (MAX_ATTEMPTS) em quota/429/timeout; key inválida fica de fora por mais tempo
 * - Leitura das keys em cache curto (menos consultas ao banco por mensagem)
 */

import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } from "@google/generative-ai";
import { getSetting, setSetting } from "./db";
import { GEMINI_MODELS, chatIdOf, apiIdAt } from "./ai-models";
import { traceMany, type TraceEv } from "./trace";
import { claimLeastRecent, newStartId, readAssign, saveAssign } from "./ai-lru";
import { loadSlots, slotId, slotFor, inRotation, reportSuccess, reportFailure, classify } from "./ai-health";

// Versões de chat (modelos): fonte única em ai-models.ts. Cada key guarda a versão que está funcionando (ai-health).
export { GEMINI_MODELS };
let modelIdx = 0;
export const GEMINI_MODEL = GEMINI_MODELS[0];

/**
 * Nicho adulto +18 entre adultos: sem isso o Gemini bloqueia ou suaviza a resposta (o bot cai em "problema técnico").
 * O conteúdo envolvendo menores continua bloqueado pelo próprio Google, independente destes limites.
 */
const SAFETY = [
  HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
  HarmCategory.HARM_CATEGORY_HARASSMENT,
  HarmCategory.HARM_CATEGORY_HATE_SPEECH,
  HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
].map((category) => ({ category, threshold: HarmBlockThreshold.BLOCK_NONE }));
function currentModel() {
  return GEMINI_MODELS[Math.min(modelIdx, GEMINI_MODELS.length - 1)];
}
function isModelGone(msg: string) {
  return /404|not found|no longer|not supported for generatecontent/i.test(msg);
}
// 503/overload/timeout ou 429/quota de modelo: tenta o próximo modelo na mesma chamada (cotas free são por modelo)
function isModelRetryable(msg: string) {
  return /503|500|overload|high demand|unavailable|experiencing|internal error|timeout_gemini|429|quota|rate.?limit|resource.?exhausted|too many requests/i.test(msg);
}

/** Roda a chamada a partir da versão `startIdx` (a da key); se 404/429/503, tenta a próxima versão. Devolve também a versão que respondeu. */
async function withModelFallback<T>(run: (model: string) => Promise<T>, startIdx = modelIdx, maxModels = GEMINI_MODELS.length): Promise<{ value: T; idx: number }> {
  let lastErr: unknown = null;
  const first = Math.min(Math.max(startIdx, 0), GEMINI_MODELS.length - 1);
  for (let step = 0; step < Math.min(maxModels, GEMINI_MODELS.length); step++) {
    const i = (first + step) % GEMINI_MODELS.length; // dá a volta na lista: toda versão é tentada uma vez
    try {
      return { value: await run(GEMINI_MODELS[i]), idx: i };
    } catch (e) {
      lastErr = e;
      const m = e instanceof Error ? e.message : String(e);
      if (isModelGone(m)) {
        modelIdx = Math.min(i + 1, GEMINI_MODELS.length - 1); // permanente: modelo não existe mais
      } else if (!isModelRetryable(m)) {
        throw e; // key inválida / safety / outro: não é problema de modelo
      }
      // 429/quota neste modelo → tenta a próxima versão (não marca key ruim ainda)
    }
  }
  throw lastErr;
}

type KeyHealth = {
  uses: number;
  failures: number;
  lastFailAt: number;
  lastSuccessAt: number;
  lastUsedAt: number;
  cooldownUntil: number;
  lastModel?: string;
  modelHits?: Record<string, number>;
};

const healthMap = new Map<string, KeyHealth>();
const COOLDOWN_MS = 40_000;
const INVALID_COOLDOWN_MS = 10 * 60_000; // key recusada (403/401/inválida): não insistir
const MAX_ATTEMPTS = 6; // mais tentativas para cobrir keys + modelos free
const POOL_TTL_MS = 30_000;
const MAX_FAILURES_BEFORE_COOLDOWN = 2;
const DEFAULT_BUDGET_MS = 40_000; // orçamento TOTAL de uma chamada (todas as keys/versões) — abaixo do watchdog do lead (120s)
const MODELS_PER_KEY = 2; // versões tentadas por key numa chamada; o robô de saúde cuida das demais
const PER_ATTEMPT_TIMEOUT_MS = 22_000; // 22s por tentativa → orçamento total ~2-3 min com fallbacks antes de cog

function getHealth(key: string): KeyHealth {
  let h = healthMap.get(key);
  if (!h) {
    h = {
      uses: 0,
      failures: 0,
      lastFailAt: 0,
      lastSuccessAt: 0,
      lastUsedAt: 0,
      cooldownUntil: 0,
    };
    healthMap.set(key, h);
  }
  return h;
}

function markSuccess(key: string, modelName?: string) {
  const h = getHealth(key);
  h.uses += 1;
  h.failures = 0;
  h.lastSuccessAt = Date.now();
  h.lastUsedAt = Date.now();
  h.cooldownUntil = 0;
  if (modelName) {
    h.lastModel = modelName;
    h.modelHits = h.modelHits || {};
    h.modelHits[modelName] = (h.modelHits[modelName] || 0) + 1;
  }
  // snapshot leve a cada 25 usos
  if (h.uses % 25 === 0) {
    void persistHealthSnapshot();
  }
}

async function persistHealthSnapshot() {
  try {
    const snapshot: Record<string, { uses: number; failures: number }> = {};
    for (const [key, h] of healthMap.entries()) {
      snapshot[key] = { uses: h.uses, failures: h.failures };
    }
    await setSetting("gemini_key_health", JSON.stringify(snapshot));
  } catch {}
}

export async function loadHealthSnapshot() {
  try {
    const raw = await getSetting("gemini_key_health");
    if (!raw) return;
    const snapshot = JSON.parse(raw) as Record<string, { uses: number; failures: number }>;
    for (const [key, data] of Object.entries(snapshot)) {
      const h = getHealth(key);
      h.uses = data.uses || 0;
      h.failures = data.failures || 0;
    }
  } catch {}
}

function markFailure(key: string, isQuota: boolean, isInvalid = false) {
  const h = getHealth(key);
  h.failures += 1;
  h.lastFailAt = Date.now();
  if (isInvalid) {
    h.cooldownUntil = Date.now() + INVALID_COOLDOWN_MS;
  } else if (isQuota || h.failures >= MAX_FAILURES_BEFORE_COOLDOWN) {
    h.cooldownUntil = Date.now() + COOLDOWN_MS;
  }
}

function isAvailable(key: string): boolean {
  return Date.now() >= getHealth(key).cooldownUntil;
}

function parseKeys(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.filter((k) => typeof k === "string" && k.trim().length > 10);
  } catch {}
  return [];
}

const botKeyName = (botId: string) => `gemini_api_keys@${botId}`;

/**
 * Keys salvas. Sem botId = pool geral; com botId = só as keys EXCLUSIVAS desse robô.
 * (sem cache: usado pelo painel, que precisa ver o que acabou de salvar)
 */
export async function getGeminiKeys(botId?: string | null): Promise<string[]> {
  if (botId) return parseKeys(await getSetting(botKeyName(botId)));
  const raw = await getSetting("gemini_api_keys");
  if (!raw) {
    const single = await getSetting("gemini_api_key");
    return single ? [single] : [];
  }
  return parseKeys(raw);
}

const clean = (keys: string[]) => [...new Set(keys.map((k) => k.trim()).filter((k) => k.length > 10))];
const poolCache = new Map<string, { at: number; keys: string[] }>();

export async function setGeminiKeys(keys: string[], botId?: string | null): Promise<void> {
  const cleaned = clean(keys);
  if (botId) {
    await setSetting(botKeyName(botId), JSON.stringify(cleaned));
    poolCache.delete(botId);
    return;
  }
  await setSetting("gemini_api_keys", JSON.stringify(cleaned));
  await setSetting("gemini_api_key", cleaned[0] || "");
  poolCache.delete("");
}

/** Leitura com cache curto (hot path do atendimento) */
async function getKeysCached(botId?: string | null): Promise<string[]> {
  const id = botId || "";
  const hit = poolCache.get(id);
  if (hit && Date.now() - hit.at < POOL_TTL_MS) return hit.keys;
  const keys = await getGeminiKeys(botId || null).catch(() => hit?.keys || []);
  poolCache.set(id, { at: Date.now(), keys });
  return keys;
}

// Hash estável (FNV-1a) para espalhar leads entre as keys
function hash(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Gira a lista a partir da posição do lead: mesmo lead → mesma key primeiro; leads diferentes → keys diferentes */
function rotateByLead(keys: string[], leadKey?: string): string[] {
  if (keys.length < 2) return keys;
  const start = (leadKey ? hash(leadKey) : Math.floor(Math.random() * keys.length)) % keys.length;
  return [...keys.slice(start), ...keys.slice(0, start)];
}

/**
 * Ordem de tentativa: keys do robô (saudáveis) → pool geral (saudável) → as que estão esfriando.
 * Cada grupo é girado pela afinidade do lead.
 */
export async function getKeyOrder(botId?: string | null, leadKey?: string): Promise<string[]> {
  const own = botId ? await getKeysCached(botId) : [];
  const shared = (await getKeysCached(null)).filter((k) => !own.includes(k));
  const split = (list: string[]) => {
    const rot = rotateByLead(list, leadKey);
    return { ok: rot.filter(isAvailable), cool: rot.filter((k) => !isAvailable(k)) };
  };
  const a = split(own);
  const b = split(shared);
  const cooling = [...a.cool, ...b.cool].sort((x, y) => getHealth(x).cooldownUntil - getHealth(y).cooldownUntil);
  const ordered = [...a.ok, ...b.ok, ...cooling];
  // Robô de saúde: keys em lista de espera/estabilizando saem do fallback (vão pro fim, só como último recurso)
  try {
    const slots = await loadSlots();
    const good = ordered.filter((k) => !slots[slotId(k)] || inRotation(slots[slotId(k)]));
    const waiting = ordered.filter((k) => slots[slotId(k)] && !inRotation(slots[slotId(k)]));
    return [...good, ...waiting];
  } catch {
    return ordered;
  }
}

/** Compat: ordem global (sem robô/lead) */
export async function getAvailableKeysSorted(): Promise<string[]> {
  return getKeyOrder(null);
}

export async function getGeminiApiKey(): Promise<string | null> {
  const keys = await getKeyOrder(null);
  return keys[0] || null;
}

export async function validateGeminiKey(apiKey: string): Promise<{
  ok: boolean;
  models?: string[];
  error?: string;
}> {
  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const { value: usedModel } = await withModelFallback(async (name) => {
      const model = genAI.getGenerativeModel({ model: name });
      const result = await model.generateContent("Responda apenas: OK");
      if (!result.response.text()) throw new Error("Resposta vazia da API");
      return name;
    });
    // não conta como "use" de conversa — só valida
    getHealth(apiKey).lastSuccessAt = Date.now();
    getHealth(apiKey).cooldownUntil = 0;
    return { ok: true, models: [usedModel] };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Chave inválida ou falha de conexão com Gemini";
    // 503/alta demanda ou 429 temporário: key válida, só sobrecarregada/cota
    if (isModelRetryable(message) && !isModelGone(message)) {
      return { ok: true, models: [] };
    }
    markFailure(apiKey, /429|quota|rate|resource/i.test(message));
    return { ok: false, error: message };
  }
}

export async function validateAndFilterKeys(keys: string[]): Promise<{
  valid: string[];
  invalid: { key: string; error: string }[];
}> {
  const valid: string[] = [];
  const invalid: { key: string; error: string }[] = [];

  const results = await Promise.all(
    keys.map(async (key) => {
      const trimmed = key.trim();
      if (!trimmed || trimmed.length < 10) return null;
      const result = await validateGeminiKey(trimmed);
      return { key: trimmed, result };
    })
  );

  for (const item of results) {
    if (!item) continue;
    if (item.result.ok) valid.push(item.key);
    else
      invalid.push({
        key: item.key.slice(0, 10) + "…",
        error: item.result.error || "inválida",
      });
  }

  return { valid, invalid };
}

export async function createGeminiClient(): Promise<GoogleGenerativeAI | null> {
  const key = await getGeminiApiKey();
  if (!key) return null;
  return new GoogleGenerativeAI(key);
}

/**
 * Um identificador + a API menos recentemente usada para cada /start (atômico: starts simultâneos pegam APIs diferentes).
 * A conversa fica presa a essa API enquanto ela estiver saudável.
 */
export async function assignStartKey(convId: string, botId?: string | null): Promise<{ startId: string; api: number } | null> {
  try {
    const slots = await loadSlots();
    const healthy = (list: string[]) => list.filter((k) => isAvailable(k) && (!slots[slotId(k)] || inRotation(slots[slotId(k)])));
    const own = botId ? await getKeysCached(botId) : [];
    const shared = await getKeysCached(null);
    const all = [...new Set([...own, ...shared])];
    const pool = healthy(own).length ? healthy(own) : healthy(shared).length ? healthy(shared) : healthy(all).length ? healthy(all) : all;
    const slot = await claimLeastRecent(pool.map(slotId));
    if (!slot) return null;
    const startId = newStartId();
    await saveAssign(convId, startId, slot);
    return { startId, api: all.findIndex((k) => slotId(k) === slot) + 1 };
  } catch {
    return null;
  }
}

/**
 * Gera resposta num chat novo e isolado (histórico só deste lead).
 * opts.botId  → usa primeiro as keys exclusivas do robô
 * opts.leadKey → afinidade: o mesmo lead começa sempre pela mesma key
 */
export async function generateWithPersona(
  systemPrompt: string,
  history: { role: "user" | "model"; parts: { text: string }[] }[],
  userMessage: string,
  opts?: { botId?: string | null; leadKey?: string; budgetMs?: number; engine?: string; exhaustive?: boolean }
): Promise<string> {
  const t0 = Date.now();
  const events: TraceEv[] = [];
  try {
    return await generateCore(systemPrompt, history, userMessage, opts, events);
  } catch (e) {
    events.push({ at: Date.now(), leadId: opts?.leadKey, botId: opts?.botId, engine: opts?.engine || "ia", step: "call", ok: false, ms: Date.now() - t0, detail: (e instanceof Error ? e.message : String(e)).slice(0, 200) });
    throw e;
  } finally {
    await traceMany(events);
  }
}

async function generateCore(
  systemPrompt: string,
  history: { role: "user" | "model"; parts: { text: string }[] }[],
  userMessage: string,
  opts: { botId?: string | null; leadKey?: string; budgetMs?: number; engine?: string; exhaustive?: boolean } | undefined,
  events: TraceEv[]
): Promise<string> {
  const t0 = Date.now();
  const engine = opts?.engine || "ia";
  // exhaustive: percorre TODAS as APIs × TODOS os chats (7×4) antes de desistir (só a resposta principal ao lead)
  const modelsPerKey = opts?.exhaustive ? GEMINI_MODELS.length : MODELS_PER_KEY;
  const perAttempt = opts?.exhaustive ? 9_000 : PER_ATTEMPT_TIMEOUT_MS;
  const allKeys = [...new Set([...(opts?.botId ? await getKeysCached(opts.botId) : []), ...(await getKeysCached(null))])];
  const apiIdOf = (k: string) => apiIdAt(Math.max(0, allKeys.indexOf(k)));
  const deadline = Date.now() + (opts?.budgetMs ?? DEFAULT_BUDGET_MS);
  const keys = await getKeyOrder(opts?.botId, opts?.leadKey ? `${opts.botId || ""}:${opts.leadKey}` : undefined);
  if (keys.length === 0) {
    throw new Error("Nenhuma Gemini API Key disponível");
  }
  // API reservada para este lead no /start vai primeiro (se estiver saudável); as outras seguem como fallback
  const assigned = opts?.leadKey ? await readAssign(opts.leadKey).catch(() => null) : null;
  if (assigned) {
    const slots = await loadSlots().catch(() => ({} as Awaited<ReturnType<typeof loadSlots>>));
    const mine = keys.find((k) => slotId(k) === assigned.slot && (!slots[assigned.slot] || inRotation(slots[assigned.slot])) && isAvailable(k));
    if (mine) keys.splice(0, keys.length, mine, ...keys.filter((k) => k !== mine));
  }

  const base = { leadId: opts?.leadKey, botId: opts?.botId, startId: assigned?.startId, engine };
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < (opts?.exhaustive ? keys.length : Math.min(keys.length, MAX_ATTEMPTS)); attempt++) {
    const key = keys[attempt];
    if (deadline - Date.now() < 1_500) {
      lastError = new Error("budget_exhausted"); // quem chamou já desistiu: não gasta mais cota nem culpa a key
      break;
    }
    try {
      const client = new GoogleGenerativeAI(key);

      // Histórico normalizado uma única vez por tentativa (Gemini exige começar com "user" e alternar papéis)
      const turns: typeof history = [];
      for (const h of history) {
        if (!turns.length && h.role !== "user") continue;
        if (turns.length && turns[turns.length - 1].role === h.role) {
          turns[turns.length - 1] = { role: h.role, parts: [{ text: `${turns[turns.length - 1].parts[0]?.text ?? ""}\n${h.parts[0]?.text ?? ""}` }] };
        } else turns.push(h);
      }
      if (turns.length && turns[turns.length - 1].role === "user") turns.pop();

      let usedModel = currentModel();
      const startIdx = (await slotFor(key).catch(() => null))?.modelIdx ?? 0;
      const { value: result, idx: usedIdx } = await withModelFallback(async (modelName) => {
        usedModel = modelName;
        const model = client.getGenerativeModel({
          model: modelName,
          systemInstruction: systemPrompt,
          safetySettings: SAFETY,
          generationConfig: { temperature: 0.8, topP: 0.95 },
        });
        const left = deadline - Date.now();
        if (left < 1_500) throw new Error("budget_exhausted");
        const limit = Math.min(perAttempt, left);
        let timer: ReturnType<typeof setTimeout> | undefined;
        const ta = Date.now();
        try {
          const r = await Promise.race([
            model.startChat({ history: turns }).sendMessage(userMessage),
            new Promise<never>((_, reject) => {
              timer = setTimeout(() => reject(new Error(limit < perAttempt ? "budget_exhausted" : "timeout_gemini")), limit);
            }),
          ]);
          events.push({ ...base, at: Date.now(), step: "chat", ok: true, apiId: apiIdOf(key), chatId: chatIdOf(modelName), ms: Date.now() - ta });
          return r;
        } catch (e) {
          const em = e instanceof Error ? e.message : String(e);
          events.push({ ...base, at: Date.now(), step: "chat", ok: false, apiId: apiIdOf(key), chatId: chatIdOf(modelName), ms: Date.now() - ta, detail: `${classify(em)}: ${em.slice(0, 120)}` });
          throw e;
        } finally {
          clearTimeout(timer);
        }
      }, startIdx, modelsPerKey);

      let text = "";
      try {
        text = result.response.text();
      } catch (e) {
        // resposta barrada pelo filtro do Google: não é culpa da key
        throw new Error("safety_block: " + (e instanceof Error ? e.message : String(e)).slice(0, 120));
      }
      if (!text || !text.trim()) {
        markFailure(key, false);
        continue;
      }

      markSuccess(key, usedModel);
      events.push({ ...base, at: Date.now(), step: "call", ok: true, apiId: apiIdOf(key), chatId: chatIdOf(usedModel), ms: Date.now() - t0, detail: `tentativas=${attempt + 1}` });
      void reportSuccess(key, usedIdx).catch(() => {});
      // outra API respondeu no lugar da reservada: a conversa passa a ficar nela
      if (opts?.leadKey && assigned && assigned.slot !== slotId(key)) void saveAssign(opts.leadKey, assigned.startId, slotId(key));
      return text;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      const msg = lastError.message.toLowerCase();

      const isQuota =
        msg.includes("429") ||
        msg.includes("quota") ||
        msg.includes("rate") ||
        msg.includes("resource") ||
        msg.includes("timeout_gemini");

      if (msg.includes("budget_exhausted")) break; // não é falha da key
      if (msg.startsWith("safety_block")) { if (attempt >= 1) break; continue; } // tenta mais uma vez; nunca marca a key como ruim
      const isInvalid = /403|401|api key not valid|api_key_invalid|permission|dormant/i.test(msg);
      markFailure(key, isQuota, isInvalid);
      void reportFailure(key, lastError.message, { allModelsFailed: true }).catch(() => {});
      continue;
    }
  }

  throw lastError || new Error("Todas as APIs Gemini falharam momentaneamente");
}

/** Há alguma API em condição de responder agora? (evita reescritas/chamadas inúteis quando tudo está fora) */
export async function aiAvailable(): Promise<boolean> {
  try {
    const keys = await getKeyOrder(null);
    if (!keys.length) return false;
    const slots = await loadSlots();
    return keys.some((k) => isAvailable(k) && (!slots[slotId(k)] || inRotation(slots[slotId(k)])));
  } catch {
    return true;
  }
}

/** Status detalhado para painel / logs (keys + modelos free usados) */
export function getGeminiHealthStatus() {
  const entries: {
    key: string;
    available: boolean;
    uses: number;
    failures: number;
    cooldownMs: number;
    lastModel?: string;
    modelHits?: Record<string, number>;
  }[] = [];

  for (const [key, h] of healthMap.entries()) {
    entries.push({
      key: key.slice(0, 8) + "…" + key.slice(-4),
      available: Date.now() >= h.cooldownUntil,
      uses: h.uses,
      failures: h.failures,
      cooldownMs: Math.max(0, h.cooldownUntil - Date.now()),
      lastModel: h.lastModel,
      modelHits: h.modelHits,
    });
  }

  const sorted = entries.sort((a, b) => a.uses - b.uses);
  // array compatível com runner.ts (.filter/.map/.length) + metadados
  (sorted as any).models = [...GEMINI_MODELS];
  (sorted as any).preferredModel = currentModel();
  return sorted;
}
