/**
 * Detector de intenção ÚNICO (puro, sem banco).
 * Toda regra de "o que o lead quis dizer" vive aqui. cognitive, cognitive-hot, precision-gate,
 * conversation e pix-copy importam daqui — não criar regex de intenção em outros arquivos.
 */

export type Intent =
  | "greeting"
  | "curiosity"
  | "desire"
  | "ask_price"
  | "ask_content"
  | "objection_money"
  | "objection_later"
  | "objection_trust"
  | "objection_other"
  | "ready_to_buy"
  | "smalltalk"
  | "complaint"
  | "ask_ai"
  | "unknown";

/* ───────────── léxicos ───────────── */

const MONEY = [
  "não tenho", "nao tenho", "sem dinheiro", "tá caro", "ta caro", "muito caro",
  "não posso", "nao posso", "sem grana", "quebrado", "depois eu compro",
  "mais barato", "desconto", "parcelar", "caro demais", "não rola", "nao rola",
];
const LATER = [
  "depois", "mais tarde", "agora não", "agora nao", "outro dia",
  "semana que vem", "deixa pra lá", "deixa pra la",
];
const TRUST = ["golpe", "é real", "e real", "confiável", "confiavel", "seguro", "é mentira", "fake", "bot"];
const DESIRE = [
  "quero ver", "me mostra", "mostra", "manda foto", "manda video", "manda vídeo",
  "nudes", "pelada", "vip", "assine", "quero o vip", "quero assinar",
  "me manda", "tem foto", "tem video", "tem vídeo", "gostosa", "delicia", "delícia",
  "safada", "tesão", "tesao", "pack", "conteúdo", "conteudo", "only", "privacy",
];
const PRICE = ["quanto", "preço", "preco", "valor", "custa", "preços", "quanto fica", "quanto sai"];
const READY = [
  "já quero", "manda o link", "quero comprar", "quero assinar", "pode mandar",
  "fecha", "bora", "manda aí", "manda ai", "quero agora", "vou entrar", "vou assinar",
  "quero o vip", "quero vip", "quero entrar", "me passa o pix", "manda o pix", "gera o pix",
  "quero o pack", "quero pack", "quero ver o vip", "quero ver o pack", "fechar agora", "pode fechar", "vou pagar", "quero pagar", "me fala o valor", "qual o valor",
];

function containsAny(text: string, list: string[]): boolean {
  return list.some((w) => text.includes(w));
}

/* ───────────── regex compartilhadas ───────────── */

/** Pergunta se é IA/robô/pessoa real. */
export const ASK_AI =
  /(?:^|\s)(?:voc[eê]|vc|vce|tu)\s+(?:é|e|eh|és)?\s*(?:uma?\s+)?(?:(?:ia|inteligência artificial|inteligencia artificial|rob[oô]|bot|fake|pessoa real|mulher real|de verdade|humana?)(?![a-zà-ú])|real(?=\s*(?:\?|$)))|(?:^|\s)(?:é|e|eh)\s+(?:ia|rob[oô]|bot|real|fake)\s*\?|tem (?:alguem|alguém|pessoa) (?:ai|aí|real)/i;

/** Condição/compra misturada ao flerte ("pago 25 se mandar foto", "entro no vip"). */
export const CONDITIONAL_BUY =
  /\b(?:eu\s+)?(?:entro|assino|compro|pago|fecho)\b.{0,55}\b(?:vip|grupo|pack|conte[uú]do|acesso|\d{1,3}(?:[.,]\d{1,2})?)\b|\bse\b.{0,65}\b(?:entro|assino|compro|pago|fecho)\b/i;

/** "me passa o vip", "manda o link", "quero entrar", "como entro": quer comprar/entrar. */
export const ACCESS_ASK =
  /\b(passa|manda|envia|libera|cad[eê]|onde|qual|como)\b.{0,18}\b(vip|link|acesso|grupo|privado|pack|entrar|assinar|pagar)\b|\b(quero|vou|bora)\s+(entrar|assinar|pagar|comprar)\b|\bpassa\s+((o|seu|teu)\s+)?pix\b/i;

/** Pedido explícito de foto/vídeo/prévia. */
export const MEDIA_ASK =
  /\b(foto|fotos|fotinha|fotinhas|selfie|imagem|imagens|v[ií]deo|v[ií]deos|videozinho|pr[eé]via|amostra|brinde|nude|nudes|pelad[ao]|mostra|mostrar)\b|deixa\s+eu\s+ver|quero\s+ver|me\s+mostra|ver\s+voc[eê]|\bvai\s+(me\s+)?mand(a|ar)\b/i;

const LAUGH = /(k{3,}|haha|rsrs)/i;
const COMPLAINT_STRONG =
  /\b(bug|bugou|bugado|bugada|bugadaço|travou|travado|erro|errado|corrigir|repetindo|não\s+funciona|nao\s+funciona|não\s+caiu|nao\s+caiu|não\s+recebi|nao\s+recebi|não\s+chegou|nao\s+chegou|sumiu|problema|falhou|sistema|deu\s+ruim)\b|bugado\s*[❌x]/i;
const COMPLAINT_WHERE = /\b(cad[eê])\b/i;

const PAID_CLAIM = /\b(j[aá]\s*paguei|paguei|pagamento\s+feito|pix\s+enviado|j[aá]\s+enviei(?:\s+o\s+pix)?)\b/i;
const CONTENT_ASK =
  /\b(o\s*que\s+tem|oque\s+tem|quais?\s+conte[uú]dos?|que\s+conte[uú]dos?|tem\s+o\s+que|o\s+que\s+(inclui|vem))\b/i;
const PRICE_ASK = /\b(quanto|pre[cç]o|valor|custa)\b/i;
/** Pedido de lista de planos/pacotes/menu de preços. */
const PLAN_ASK =
  /\b(planos?|pacotes?|op[cç][oõ]es|menu|valores|pre[cç]os|tabela)\b|quais?\s+(os\s+)?(planos?|pacotes?|valores|op[cç][oõ]es)|me\s+mostra\s+(os\s+)?(planos?|pacotes?)|tem\s+(quais\s+)?(planos?|pacotes?)|lista\s+de\s+planos?/i;
const BUY_SIGNAL =
  /\b(quanto\s+(custa|fica|sai|cobra|[ée]\s+(o\s+)?(valor|pre[cç]o|vip|acesso|pack|plano))|qual\s+(o\s+)?(pre[cç]o|valor)|me\s+passa\s+(o\s+)?(pre[cç]o|valor|pix)|manda\s+(o\s+)?pix|gera\s+(o\s+)?pix|quero\s+(o\s+)?pix|quero\s+(comprar|assinar|entrar)|vou\s+(comprar|assinar|pagar)|comprar|compro|assinar|assino|entro\s+(no\s+)?vip|fechar\s+(o\s+)?(plano|vip|pack))\b/i;
const RESEND_ASK = /\b(reenvia|reenviar|manda de novo|de novo|outro|novo pix|c[oó]digo|copia)\b/i;
const VIP_MENTION = /\b(vip|assinar|entrar|pix|pagar)\b/i;
const GREETING =
  /(?:^|[\s,!.¡])(?:o+i+|oie?|ol[aá]+|eae|e\s+a[ií]|opa|bom\s+dia|boa\s+tarde|boa\s+noite|\/start)(?=$|[\s,!.?…])/i;

/* ───────────── predicados (texto livre do lead) ───────────── */

export function isAskAi(text: string): boolean { return ASK_AI.test(String(text || "").toLowerCase()); }
export function isMediaAsk(text: string): boolean { return MEDIA_ASK.test(String(text || "")); }
export function isAccessAsk(text: string): boolean { return ACCESS_ASK.test(String(text || "")); }
export function isPaidClaim(text: string): boolean { return PAID_CLAIM.test(String(text || "").toLowerCase()); }
export function isContentAsk(text: string): boolean { return CONTENT_ASK.test(String(text || "").toLowerCase()); }
export function isPriceAsk(text: string): boolean { return PRICE_ASK.test(String(text || "")); }
export function isPlanAsk(text: string): boolean { return PLAN_ASK.test(String(text || "")); }
export function isBuySignal(text: string): boolean { return BUY_SIGNAL.test(String(text || "")); }
export function isResendAsk(text: string): boolean { return RESEND_ASK.test(String(text || "")); }
export function isVipMention(text: string): boolean { return VIP_MENTION.test(String(text || "")); }
export function isGreeting(text: string): boolean { return GREETING.test(String(text || "").toLowerCase()); }
export function isDesire(text: string): boolean { return containsAny(String(text || "").toLowerCase(), DESIRE); }

/** Reclamação/bug. Risada ("kkk bugada") nunca é reclamação; "cadê" só conta se não for pedido de acesso. */
export function isComplaint(text: string): boolean {
  const t = String(text || "").toLowerCase();
  if (LAUGH.test(t)) return false;
  if (COMPLAINT_STRONG.test(t)) return true;
  return COMPLAINT_WHERE.test(t) && !ACCESS_ASK.test(t);
}

export function detectMediaAsk(text: string): { asked: boolean; kind: "photo" | "video" | "any" } {
  if (!MEDIA_ASK.test(text)) return { asked: false, kind: "any" };
  if (/v[ií]deo|videozinho/i.test(text)) return { asked: true, kind: "video" };
  if (/fot(o|inh)|selfie|imagem|nude|pelad/i.test(text)) return { asked: true, kind: "photo" };
  return { asked: true, kind: "any" };
}

/* ───────────── classificador principal ───────────── */

export interface IntentResult {
  intent: Intent;
  /** Lead diz que já pagou (intent = ready_to_buy, mas sem empurrar venda) */
  paidClaim: boolean;
  /** Deseja/negocia compra de forma explícita (ready_to_buy "de venda") */
  conditional: boolean;
}

/** Classifica UMA mensagem. Ordem = prioridade. Não olha estágio/calor (isso é estratégia, fica em cognitive). */
export function classifyIntent(rawText: string): IntentResult {
  const text = String(rawText || "").toLowerCase().trim();
  const len = String(rawText || "").length;
  const r = (intent: Intent, extra: Partial<IntentResult> = {}): IntentResult => ({ intent, paidClaim: false, conditional: false, ...extra });

  if (isPaidClaim(text)) return r("ready_to_buy", { paidClaim: true });
  if (isComplaint(text)) return r("complaint");
  if (ASK_AI.test(text)) return r("ask_ai");
  if (CONDITIONAL_BUY.test(text) || containsAny(text, READY) || ACCESS_ASK.test(text)) return r("ready_to_buy", { conditional: true });
  if (containsAny(text, MONEY)) return r("objection_money");
  if (containsAny(text, LATER)) return r("objection_later");
  if (containsAny(text, TRUST)) return r("objection_trust");
  if (PLAN_ASK.test(text) || containsAny(text, PRICE)) return r("ask_price");
  if (containsAny(text, DESIRE)) return r("desire");
  if (isGreeting(text) || text.length < 8) return r("greeting");
  if (len < 25) return r("curiosity");
  return r("smalltalk");
}

/** Intents "neutros" que pedido de conteúdo/mídia pode promover para ask_content. */
export const SOFT_INTENTS: Intent[] = ["greeting", "curiosity", "smalltalk", "unknown", "desire"];

/** Intents que são pergunta direta (a IA precisa responder, o plano B não substitui). */
export const DIRECT_QUESTION_INTENTS: Intent[] = [
  "ask_content", "ask_price", "ask_ai", "complaint", "objection_money", "objection_later", "objection_trust",
];
