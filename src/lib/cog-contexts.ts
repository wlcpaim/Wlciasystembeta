/**
 * Filtro inteligente de contexto do Cognitive HOT.
 * 3 faixas de calor (frio/morno/quente) × 3300+ tópicos = 10000+ contextos. Usado só como ÚLTIMA OPÇÃO (quando todas as APIs × chats falham).
 * Casa a fala do lead (normalizada) com os tópicos, escolhe o mais específico, evita repetir o que o bot já disse e,
 * se a fala tiver dois assuntos, responde os dois. Módulo puro (sem banco).
 */
import { CTX_A } from "./cog-contexts-a";
import { CTX_B } from "./cog-contexts-b";
import { CTX_C } from "./cog-contexts-c";
import { CTX_D } from "./cog-contexts-d";
import { CTX_E } from "./cog-contexts-e";
import { CTX_F } from "./cog-contexts-f";
import { CTX_G } from "./cog-contexts-g";

type Band = "cold" | "warm" | "hot";
type Topic = { id: string; re: RegExp; cold: string[]; warm: string[]; hot: string[] };

const split = (s: string) => s.split("~").map((x) => x.trim()).filter(Boolean);

let topics: Topic[] | null = null;
function load(): Topic[] {
  if (topics) return topics;
  const out: Topic[] = [];
  for (const raw of [CTX_A, CTX_B, CTX_C, CTX_D, CTX_E, CTX_F, CTX_G]) {
    for (const line of raw.split("\n")) {
      const f = line.trim().split("¦");
      if (f.length < 5) continue;
      try {
        const cold = split(f[2]), warm = split(f[3]), hot = split(f[4]);
        if (!cold.length && !warm.length && !hot.length) continue;
        out.push({ id: f[0].trim(), re: new RegExp(f[1], "i"), cold: cold.length ? cold : warm, warm: warm.length ? warm : cold, hot: hot.length ? hot : warm });
      } catch {
        /* regex inválida: ignora só esse tópico */
      }
    }
  }
  topics = out;
  return out;
}

/** Quantidade de contextos (tópicos × 3 faixas de calor). */
export const contextCount = () => load().length * 3;

export const normalizeLead = (s: string) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/(.)\1{2,}/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

const words = (s: string) => new Set(normalizeLead(s).split(/[^a-z0-9]+/).filter((w) => w.length > 2));
function similar(a: string, b: string): boolean {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return false;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / Math.min(A.size, B.size) >= 0.7;
}

const bandOf = (heat: number): Band => (heat <= 3 ? "cold" : heat <= 6 ? "warm" : "hot");

/** Melhor resposta de contexto para a fala do lead, ou null se nenhum tópico casar. */
export function matchContext(leadText: string, heat: number, recentBot: string[] = []): string | null {
  const t = normalizeLead(leadText);
  if (!t) return null;
  const band = bandOf(heat);
  const leadQ = /[?？]/.test(leadText) || /^(o que|oque|por que|porque|qual|quando|onde|como|quem|quanto|sera|será|topa|quer|pode)\b/i.test(t);
  const hits: { t: Topic; score: number }[] = [];
  for (const tp of load()) {
    const m = tp.re.exec(t);
    if (!m || !m[0]) continue;
    // prioriza match mais específico e no início
    let score = m[0].length * 2 + (m.index === 0 ? 3 : 0);
    // penaliza tópicos genéricos de variação em massa (put_N / x_N / y_N)
    if (/^(put_|x_|y_|z_|var_conv_)/.test(tp.id)) score -= 5;
    hits.push({ t: tp, score });
  }
  if (!hits.length) return null;
  hits.sort((a, b) => b.score - a.score);

  const pickFrom = (tp: Topic): string | null => {
    let pool = tp[band].filter((r) => !recentBot.some((b) => similar(b, r)));
    if (!pool.length) pool = tp[band];
    if (!pool.length) return null;
    // Lead perguntou → prefere afirmação
    if (leadQ) {
      const statements = pool.filter((r) => !/[?？]\s*$/.test(r.trim()));
      if (statements.length) pool = statements;
    }
    return pool[Math.floor(Math.random() * pool.length)];
  };

  let first: string | null = null;
  let firstIdx = -1;
  for (let i = 0; i < hits.length; i++) {
    const r = pickFrom(hits[i].t);
    if (r) { first = r; firstIdx = i; break; }
  }
  if (!first) return null;

  // duas coisas na mesma fala: só combina se nenhuma for pergunta solta
  if (!/[?？]\s*$/.test(first) && !leadQ) {
    for (let i = firstIdx + 1; i < hits.length; i++) {
      if (hits[i].t.id === hits[firstIdx].t.id || hits[i].score < 6) continue;
      const r = pickFrom(hits[i].t);
      if (r && !/[?？]\s*$/.test(r) && !similar(first, r) && first.length + r.length <= 180) return `${first}. ${r}`;
    }
  }
  return first;
}
