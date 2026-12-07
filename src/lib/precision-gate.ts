/**
 * Precision Gate — garante que a resposta ancora no que o lead disse.
 * Se falhar o teste de âncora, reescreve 1x com prompt cirúrgico.
 */
import { generateWithPersona } from "./gemini";
import { humanizeText } from "./humanize";
import { systemLog } from "./system-log";

const STOP = new Set([
  "quero", "voce", "você", "como", "para", "isso", "aqui", "agora", "muito",
  "minha", "meu", "sua", "seu", "essa", "esse", "porque", "quando", "onde",
  "qual", "quais", "pode", "poder", "fazer", "fala", "falar", "manda", "mandar",
  "mais", "menos", "tudo", "nada", "mesmo", "assim", "então", "entao", "depois",
]);

export function leadTokens(text: string): string[] {
  return String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP.has(w));
}

/** Âncora: compartilha token significativo, OU lead muito curto, OU resposta cita preço/condição numérica do lead. */
export function isGrounded(reply: string, leadText: string): boolean {
  const lead = String(leadText || "").trim();
  if (lead.length <= 10) return true;
  const tokens = leadTokens(lead);
  if (tokens.length === 0) return true;
  const r = reply.toLowerCase();
  const hits = tokens.filter((w) => r.includes(w)).length;
  if (hits >= 1) return true;
  // números/preços do lead
  const nums = lead.match(/\d+(?:[.,]\d+)?/g) || [];
  if (nums.some((n) => r.includes(n.replace(",", ".")) || r.includes(n))) return true;
  // intent-like short acknowledgements
  if (reply.trim().length <= 24 && /^(oi|eii?|hmm|kk+|uai|aham|sim|não|nao)\b/i.test(reply)) return true;
  return false;
}

const REWRITE_PROMPT = `[REESCRITA OBRIGATÓRIA — PRECISÃO]
A resposta anterior NÃO ancorou no que o lead disse. Reescreva do zero.

Regra absoluta:
1) A PRIMEIRA frase deve ecoar o fato concreto da mensagem do lead (palavra, preço, pedido, condição).
2) 1–2 frases no máximo, tom de celular BR, +18 se o clima já for sexual.
3) Sem recomeçar flerte genérico. Sem "oi sumido". Sem vender se o lead não pediu preço/compra nesta mensagem.
4) Se o lead deu condição ("pago X se…"), reconheça a condição na 1ª frase.

Mensagem do lead:
«{{LEAD}}»

Resposta rejeitada (não copie):
«{{BAD}}»

Escreva SÓ a nova mensagem, sem aspas nem explicação.`;

/**
 * Se a resposta não ancora, tenta 1 reescrita. Devolve a melhor versão.
 */
export async function enforcePrecision(opts: {
  reply: string;
  leadText: string;
  systemPrompt: string;
  botId?: string | null;
  leadKey?: string;
  leadName?: string | null;
}): Promise<string> {
  const { reply, leadText, systemPrompt, botId, leadKey, leadName } = opts;
  if (isGrounded(reply, leadText)) return reply;

  try {
    const prompt =
      systemPrompt +
      "\n\n" +
      REWRITE_PROMPT.replace("{{LEAD}}", leadText.slice(0, 280)).replace("{{BAD}}", reply.slice(0, 220));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const raw = await Promise.race([
      generateWithPersona(prompt, [], leadText, { botId: botId ?? null, leadKey }),
      new Promise<never>((_, rej) => {
        timer = setTimeout(() => rej(new Error("timeout_precision")), 6_000);
      }),
    ]).finally(() => clearTimeout(timer));

    const cleaned = humanizeText(raw, { leadName, maxChars: 220 });
    if (cleaned.length >= 4 && isGrounded(cleaned, leadText)) {
      await systemLog("info", "precision.rewrite", "ok", { lead: leadKey }).catch(() => {});
      return cleaned;
    }
    // se a reescrita ainda não ancora mas é usável, prefere ela se mais curta e diferente
    if (cleaned.length >= 4 && cleaned !== reply) return cleaned;
  } catch (e) {
    await systemLog("warn", "precision.rewrite", e instanceof Error ? e.message : String(e), {
      lead: leadKey,
    }).catch(() => {});
  }
  return reply;
}
