/**
 * Gemini Multi-API — Funil inteligente de keys
 *
 * - Aceita N keys
 * - Escolhe a MENOS usada entre as saudáveis (load balance real)
 * - Failover automático em quota/429/timeout
 * - Cooldown por key
 * - Timeout por tentativa (não deixa lead esperando)
 * - Contadores de uso em memória + snapshot em Setting
 */

import { GoogleGenerativeAI } from "@google/generative-ai";
import { getSetting, setSetting } from "./db";

// Modelos em ordem de preferência. Se um for desligado (404), o próximo é usado automaticamente.
export const GEMINI_MODELS = ["gemini-3.5-flash", "gemini-3.1-flash-lite"];
let modelIdx = 0;
export const GEMINI_MODEL = GEMINI_MODELS[0];
function currentModel() {
  return GEMINI_MODELS[Math.min(modelIdx, GEMINI_MODELS.length - 1)];
}
function isModelGone(msg: string) {
  return /404|not found|no longer|not supported for generatecontent/i.test(msg);
}
// Modelo sobrecarregado/instável (503, "high demand", timeout): tenta o próximo modelo só nesta chamada
function isOverloaded(msg: string) {
  return /503|500|overload|high demand|unavailable|experiencing|internal error|timeout_gemini/i.test(msg);
}

/** Roda a chamada no modelo atual; se estiver desligado (404) ou sobrecarregado (503), tenta o próximo. */
async function withModelFallback<T>(run: (model: string) => Promise<T>): Promise<T> {
  let lastErr: unknown = null;
  for (let i = Math.min(modelIdx, GEMINI_MODELS.length - 1); i < GEMINI_MODELS.length; i++) {
    try {
      return await run(GEMINI_MODELS[i]);
    } catch (e) {
      lastErr = e;
      const m = e instanceof Error ? e.message : String(e);
      if (isModelGone(m)) {
        modelIdx = Math.min(i + 1, GEMINI_MODELS.length - 1); // permanente: modelo não existe mais
      } else if (!isOverloaded(m)) {
        throw e; // erro de key/quota/etc: não é problema de modelo
      }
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
};

const healthMap = new Map<string, KeyHealth>();
const COOLDOWN_MS = 40_000;
const MAX_FAILURES_BEFORE_COOLDOWN = 2;
const PER_ATTEMPT_TIMEOUT_MS = 11_000;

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

function markSuccess(key: string) {
  const h = getHealth(key);
  h.uses += 1;
  h.failures = 0;
  h.lastSuccessAt = Date.now();
  h.lastUsedAt = Date.now();
  h.cooldownUntil = 0;
  // snapshot leve a cada 5 usos
  if (h.uses % 5 === 0) {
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

function markFailure(key: string, isQuota: boolean) {
  const h = getHealth(key);
  h.failures += 1;
  h.lastFailAt = Date.now();
  if (isQuota || h.failures >= MAX_FAILURES_BEFORE_COOLDOWN) {
    h.cooldownUntil = Date.now() + COOLDOWN_MS;
  }
}

function isAvailable(key: string): boolean {
  return Date.now() >= getHealth(key).cooldownUntil;
}

export async function getGeminiKeys(): Promise<string[]> {
  const raw = await getSetting("gemini_api_keys");
  if (!raw) {
    const single = await getSetting("gemini_api_key");
    if (single) return [single];
    return [];
  }
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((k) => typeof k === "string" && k.trim().length > 10);
    }
  } catch {}
  return [];
}

export async function setGeminiKeys(keys: string[]): Promise<void> {
  const cleaned = [...new Set(keys.map((k) => k.trim()).filter((k) => k.length > 10))];
  await setSetting("gemini_api_keys", JSON.stringify(cleaned));
  if (cleaned.length > 0) {
    await setSetting("gemini_api_key", cleaned[0]);
  } else {
    await setSetting("gemini_api_key", "");
  }
}

/**
 * Ordena keys por: disponíveis primeiro → menos usadas → usada há mais tempo
 * = funil inteligente: a mensagem passa pela key menos carregada
 */
export async function getAvailableKeysSorted(): Promise<string[]> {
  const all = await getGeminiKeys();
  if (all.length === 0) return [];

  const available = all.filter(isAvailable);
  const pool = available.length > 0 ? available : all; // se todas em cooldown, usa a que esfria primeiro

  return pool.sort((a, b) => {
    const ha = getHealth(a);
    const hb = getHealth(b);
    // 1) menos usos
    if (ha.uses !== hb.uses) return ha.uses - hb.uses;
    // 2) usada há mais tempo
    return ha.lastUsedAt - hb.lastUsedAt;
  });
}

export async function getGeminiApiKey(): Promise<string | null> {
  const keys = await getAvailableKeysSorted();
  return keys[0] || null;
}

export async function validateGeminiKey(apiKey: string): Promise<{
  ok: boolean;
  models?: string[];
  error?: string;
}> {
  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const usedModel = await withModelFallback(async (name) => {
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
    // 503/alta demanda em todos os modelos: o Google aceitou a key, só está sobrecarregado
    if (isOverloaded(message) && !isModelGone(message)) {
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
 * Gera resposta com funil de keys (menos usada primeiro) + failover total
 */
export async function generateWithPersona(
  systemPrompt: string,
  history: { role: "user" | "model"; parts: { text: string }[] }[],
  userMessage: string
): Promise<string> {
  const keys = await getAvailableKeysSorted();
  if (keys.length === 0) {
    throw new Error("Nenhuma Gemini API Key disponível");
  }

  let lastError: Error | null = null;

  for (let attempt = 0; attempt < keys.length; attempt++) {
    const key = keys[attempt];
    try {
      const client = new GoogleGenerativeAI(key);

      const result = await withModelFallback((modelName) => {
        const model = client.getGenerativeModel({
          model: modelName,
          systemInstruction: systemPrompt,
        });
        return Promise.race([
          (async () => {
            // Gemini exige que o histórico comece com "user" e alterne os papéis
            const clean: typeof history = [];
            for (const h of history) {
              if (!clean.length && h.role !== "user") continue;
              if (clean.length && clean[clean.length - 1].role === h.role) {
                clean[clean.length - 1] = { role: h.role, parts: [{ text: `${clean[clean.length - 1].parts[0]?.text ?? ""}\n${h.parts[0]?.text ?? ""}` }] };
              } else clean.push(h);
            }
            if (clean.length && clean[clean.length - 1].role === "user") clean.pop();
            const chat = model.startChat({ history: clean });
            return chat.sendMessage(userMessage);
          })(),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error("timeout_gemini")), PER_ATTEMPT_TIMEOUT_MS)
          ),
        ]);
      });

      const text = result.response.text();
      if (!text || !text.trim()) {
        markFailure(key, false);
        continue;
      }

      markSuccess(key);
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

      markFailure(key, isQuota);
      continue;
    }
  }

  throw lastError || new Error("Todas as APIs Gemini falharam momentaneamente");
}

/** Status detalhado para painel / logs */
export function getGeminiHealthStatus() {
  const entries: {
    key: string;
    available: boolean;
    uses: number;
    failures: number;
    cooldownMs: number;
  }[] = [];

  for (const [key, h] of healthMap.entries()) {
    entries.push({
      key: key.slice(0, 8) + "…" + key.slice(-4),
      available: Date.now() >= h.cooldownUntil,
      uses: h.uses,
      failures: h.failures,
      cooldownMs: Math.max(0, h.cooldownUntil - Date.now()),
    });
  }

  // ordena por usos (menos usada primeiro)
  return entries.sort((a, b) => a.uses - b.uses);
}
