/**
 * Contexto Real — a fala do bot SEMPRE responde ao tipo de fala do lead.
 *  - lead PERGUNTA  → bot RESPONDE primeiro (pode devolver 1 pergunta curta no fim, nunca só pergunta).
 *  - lead RESPONDE a uma pergunta do bot → bot reage ao que ele disse e segue; não repete a pergunta.
 * Módulo puro (sem banco/IA): usa só `intent.ts`. A reescrita fica em `precision-gate.ts`.
 */
import { isAskAi, isPriceAsk, isContentAsk, isAccessAsk } from "./intent";

export type TurnKind = "question" | "answer" | "statement";

export interface TurnContext {
  kind: TurnKind;
  /** Última pergunta que o bot deixou aberta (se houver). */
  botQuestion: string | null;
}

const WH_START =
  /^\s*(?:e\s+)?(?:qual|quais|quem|quando|onde|como|quanto|quantos|quantas|por\s*que|porque|pq|cad[eê]|o\s+que|oq|que\s+horas|ser[aá]\s+que)\b/i;

function sentences(text: string): string[] {
  return String(text || "")
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function words(text: string): string[] {
  return String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);
}

export function isQuestion(text: string): boolean {
  const t = String(text || "").trim();
  if (!t) return false;
  if (t.includes("?")) return true;
  return WH_START.test(t) || isAskAi(t) || isPriceAsk(t) || isContentAsk(t) || isAccessAsk(t);
}

/** Última frase interrogativa da última fala do bot (pergunta ainda "aberta"). */
export function lastBotQuestion(lastBotText: string | null | undefined): string | null {
  const ss = sentences(String(lastBotText || ""));
  const last = ss[ss.length - 1];
  return last && last.includes("?") ? last : null;
}

export function analyzeTurn(leadText: string, lastBotText: string | null | undefined): TurnContext {
  const botQuestion = lastBotQuestion(lastBotText);
  if (isQuestion(leadText)) return { kind: "question", botQuestion };
  return { kind: botQuestion ? "answer" : "statement", botQuestion };
}

/** Bloco de regras injetado no prompt (curto, imperativo, ancorado no turno atual). */
export function realContextBlock(leadText: string, lastBotText: string | null | undefined): string {
  const tc = analyzeTurn(leadText, lastBotText);
  const lines = ["[CONTEXTO_REAL]"];
  if (tc.kind === "question") {
    lines.push("tipo_da_fala_do_lead: PERGUNTA");
    lines.push("regra: responda a pergunta PRIMEIRO com uma afirmação concreta. Só depois, se fizer sentido, devolva UMA pergunta curta. Nunca responda só com pergunta.");
  } else if (tc.kind === "answer") {
    lines.push("tipo_da_fala_do_lead: RESPOSTA à pergunta do bot");
    lines.push(`pergunta_do_bot_que_ele_respondeu: ${tc.botQuestion!.slice(0, 160)}`);
    lines.push("regra: reaja ao que ele disse (use as palavras dele), avance a conversa e NÃO repita nem reformule essa pergunta.");
  } else {
    lines.push("tipo_da_fala_do_lead: AFIRMAÇÃO");
    lines.push("regra: comente o que ele disse e conduza com no máximo UMA pergunta curta.");
  }
  lines.push("proibido: mais de uma pergunta, assunto que ele não trouxe, ignorar valor/condição/pedido dele.");
  return lines.join("\n") + "\n";
}

export interface RealContextCheck {
  ok: boolean;
  reason?: "only_question" | "repeated_question" | "multi_question";
}

const QSTOP = new Set(["que", "qual", "quais", "voce", "você", "vc", "sua", "seu", "tem", "mas", "para", "pra", "por", "com", "uma", "uns", "como", "quer", "esta", "está", "ser", "foi", "são", "meu", "minha"]);

function stems(text: string): Set<string> {
  return new Set(words(text).filter((w) => !QSTOP.has(w)).map((w) => w.slice(0, 5)));
}

function overlap(a: string, b: string): number {
  const A = stems(a);
  const B = stems(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / Math.min(A.size, B.size);
}

/** Valida a resposta contra o tipo de fala do lead. */
export function checkRealContext(opts: {
  reply: string;
  leadText: string;
  lastBotText: string | null | undefined;
}): RealContextCheck {
  const reply = String(opts.reply || "").trim();
  if (!reply) return { ok: false, reason: "only_question" };
  const tc = analyzeTurn(opts.leadText, opts.lastBotText);
  const ss = sentences(reply);
  const questions = ss.filter((s) => s.includes("?"));
  const statements = ss.filter((s) => !s.includes("?") && words(s).length >= 2);

  if (questions.length >= 2) return { ok: false, reason: "multi_question" };

  if (tc.kind === "question" && questions.length > 0 && statements.length === 0) {
    return { ok: false, reason: "only_question" };
  }

  if (tc.kind === "answer" && tc.botQuestion && questions.some((q) => overlap(q, tc.botQuestion!) >= 0.6)) {
    return { ok: false, reason: "repeated_question" };
  }
  return { ok: true };
}

export const REAL_CONTEXT_REWRITE = `[REESCRITA OBRIGATÓRIA — CONTEXTO REAL]
A resposta anterior quebrou o contexto da conversa: {{WHY}}
Fala do lead: «{{LEAD}}»
Última fala do bot: «{{LASTBOT}}»
Resposta rejeitada (não copie): «{{BAD}}»

Regras:
- Lead perguntou → responda com uma afirmação concreta na 1ª frase; no máximo 1 pergunta curta no fim.
- Lead respondeu a uma pergunta sua → reaja ao que ele disse e avance; não repita a pergunta.
- 1–2 frases, tom de celular BR, no mesmo clima da conversa. Sem inventar assunto.
Escreva SÓ a nova mensagem, sem aspas nem explicação.`;

export const REAL_CONTEXT_WHY: Record<NonNullable<RealContextCheck["reason"]>, string> = {
  only_question: "o lead fez uma pergunta e a resposta foi só outra pergunta, sem responder.",
  repeated_question: "o lead já respondeu à pergunta e o bot perguntou a mesma coisa de novo.",
  multi_question: "mais de uma pergunta na mesma mensagem.",
};
