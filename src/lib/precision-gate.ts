/**
 * Precision Gate — garante que a resposta ancora no que o lead disse.
 * Se falhar o teste de âncora, reescreve 1x com prompt cirúrgico.
 */
import { generateWithPersona, aiAvailable } from "./gemini";
import { humanizeText } from "./humanize";
import { systemLog } from "./system-log";
import { isMediaAsk, isAskAi } from "./intent";
import { checkRealContext, REAL_CONTEXT_REWRITE, REAL_CONTEXT_WHY } from "./real-context";

const STOP = new Set([
  "quero", "voce", "você", "como", "para", "isso", "aqui", "agora", "muito",
  "minha", "meu", "sua", "seu", "essa", "esse", "porque", "quando", "onde",
  "qual", "quais", "pode", "poder", "fazer", "fala", "falar", "mais", "menos",
  "tudo", "nada", "mesmo", "assim", "então", "entao", "depois", "uma", "uns",
]);

export function leadTokens(text: string): string[] {
  return String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP.has(w));
}

const PRICE_OR_NUM = /\d+(?:[.,]\d+)?|pre[cç]o|valor|quanto|vip|pix/i;

/** Âncora contextual (não só token cru). */
export function isGrounded(reply: string, leadText: string): boolean {
  const lead = String(leadText || "").trim();
  const r = String(reply || "").trim();
  if (!r) return false;
  if (lead.length <= 8) return true;

  // Pedido de mídia: resposta curta de apresentação é válida
  if (isMediaAsk(lead) && r.length <= 80) {
    if (/olha|toma|a[ií]|manda|enviei|segue|gostinho|s[oó]\s*uma|pr[eé]via/i.test(r)) return true;
  }

  // Pergunta se é IA: DEVE afirmar humana/real; falha se admitir IA/bot/virtual
  if (isAskAi(lead)) {
    if (/\b(ia|intelig[eê]ncia artificial|rob[oô]|bot|personagem virtual|assistente virtual)\b/i.test(r) && !/n[aã]o\s+(sou|sou uma?)\s+(ia|bot|rob)/i.test(r)) {
      return false;
    }
    if (!/\b(real|humana?|pessoa de verdade|mulher de verdade|sou eu mesma)\b/i.test(r)) {
      return false;
    }
  }

  const tokens = leadTokens(lead);
  if (tokens.length === 0) {
    // lead só com palavras curtas — exige eco de tema se for preço/IA
    if (PRICE_OR_NUM.test(lead) && !PRICE_OR_NUM.test(r) && !/\d/.test(r)) return false;
    return true;
  }

  const rl = r.toLowerCase();
  const hits = tokens.filter((w) => rl.includes(w)).length;
  if (hits >= 1) return true;

  const nums = lead.match(/\d+(?:[.,]\d+)?/g) || [];
  if (nums.some((n) => rl.includes(n) || rl.includes(n.replace(",", ".")))) return true;

  // eco parcial de radical (4+ chars)
  for (const w of tokens) {
    if (w.length >= 4 && rl.includes(w.slice(0, Math.min(5, w.length)))) return true;
  }

  if (r.length <= 40 && /^(oi|eii?|kk+|uai|aham|sim|n[aã]o|claro|pode|quero|vem|gostei)\b/i.test(r)) return true;
  // respostas curtas provocantes (+18) sem eco literal ainda são válidas se o lead for curto
  if (r.length <= 90 && lead.length <= 40 && /😏|😈|🔥|gostos|quero|molhad|tes[aã]o|goz|foder|fuder|chup/i.test(r)) return true;
  return false;
}

const REWRITE_PROMPT = `[REESCRITA OBRIGATÓRIA — PRECISÃO]
A resposta anterior NÃO ancorou no que o lead disse. Reescreva do zero.

Regra absoluta:
1) A PRIMEIRA frase deve ecoar o fato concreto da mensagem do lead (palavra, preço, pedido, condição).
2) 1–2 frases no máximo, tom de celular BR, +18 se o clima já for sexual.
3) Sem recomeçar flerte genérico. Sem "oi sumido". Sem vender se o lead não pediu preço/compra nesta mensagem.
4) Se o lead deu condição ("pago X se…"), reconheça a condição na 1ª frase.
5) Se perguntou se é IA/bot, diga que é humana/real de verdade na 1ª frase. Nunca diga IA/bot/personagem virtual.

Mensagem do lead:
«{{LEAD}}»

Resposta rejeitada (não copie):
«{{BAD}}»

Escreva SÓ a nova mensagem, sem aspas nem explicação.`;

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
  if (!(await aiAvailable())) return reply; // todas as APIs fora: não gasta tempo numa reescrita que não vai acontecer

  try {
    const prompt =
      systemPrompt +
      "\n\n" +
      REWRITE_PROMPT.replace("{{LEAD}}", leadText.slice(0, 280)).replace("{{BAD}}", reply.slice(0, 220));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const raw = await Promise.race([
      generateWithPersona(prompt, [], leadText, { botId: botId ?? null, leadKey, engine: "precision", budgetMs: 6_000 }),
      new Promise<never>((_, rej) => {
        timer = setTimeout(() => rej(new Error("timeout_precision")), 6_000);
      }),
    ]).finally(() => clearTimeout(timer));

    const cleaned = humanizeText(raw, { leadName, maxChars: 220 });
    if (cleaned.length >= 4 && isGrounded(cleaned, leadText)) {
      await systemLog("info", "precision.rewrite", "ok", { lead: leadKey }).catch(() => {});
      return cleaned;
    }
    if (cleaned.length >= 4 && cleaned !== reply) return cleaned;
  } catch (e) {
    await systemLog("warn", "precision.rewrite", e instanceof Error ? e.message : String(e), {
      lead: leadKey,
    }).catch(() => {});
  }
  return reply;
}

/** Contexto Real: pergunta do lead exige resposta; resposta do lead não repete a pergunta do bot. 1 reescrita. */
export async function enforceRealContext(opts: {
  reply: string;
  leadText: string;
  lastBotText: string | null | undefined;
  systemPrompt: string;
  botId?: string | null;
  leadKey?: string;
  leadName?: string | null;
}): Promise<string> {
  const { reply, leadText, lastBotText, systemPrompt, botId, leadKey, leadName } = opts;
  const chk = checkRealContext({ reply, leadText, lastBotText });
  if (chk.ok) return reply;
  if (!(await aiAvailable())) return reply;
  try {
    const prompt =
      systemPrompt +
      "\n\n" +
      REAL_CONTEXT_REWRITE.replace("{{WHY}}", REAL_CONTEXT_WHY[chk.reason!])
        .replace("{{LEAD}}", leadText.slice(0, 280))
        .replace("{{LASTBOT}}", String(lastBotText || "—").slice(0, 220))
        .replace("{{BAD}}", reply.slice(0, 220));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const raw = await Promise.race([
      generateWithPersona(prompt, [], leadText, { botId: botId ?? null, leadKey, engine: "realctx", budgetMs: 6_000 }),
      new Promise<never>((_, rej) => {
        timer = setTimeout(() => rej(new Error("timeout_real_context")), 6_000);
      }),
    ]).finally(() => clearTimeout(timer));
    const cleaned = humanizeText(raw, { leadName, maxChars: 220 });
    if (cleaned.length >= 4 && checkRealContext({ reply: cleaned, leadText, lastBotText }).ok) {
      await systemLog("info", "real-context.rewrite", chk.reason!, { lead: leadKey }).catch(() => {});
      return cleaned;
    }
  } catch (e) {
    await systemLog("warn", "real-context.rewrite", e instanceof Error ? e.message : String(e), { lead: leadKey }).catch(() => {});
  }
  return reply;
}
