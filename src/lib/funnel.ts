/**
 * Funil ativo (nicho HOT): /start → gancho → amostra de mídia → oferta em até ~6 mensagens do lead.
 * Módulo puro. Não empurra oferta em reclamação, objeção, pergunta sobre IA ou quando já houve oferta na sessão.
 */
export const FUNNEL_SAMPLE_TURN = 3; // 1ª amostra de mídia no 3º turno do lead
export const FUNNEL_OFFER_TURN = 5; // oferta no 5º turno (ou 4º, se a amostra já saiu)
export const FUNNEL_OFFER_LAST_TURN = 7; // depois disso não força mais (fluxo normal assume)

export type FunnelPhase = "hook" | "sample" | "offer" | "free";

export interface FunnelStep {
  phase: FunnelPhase;
  sendSample: boolean;
  forceOffer: boolean;
  /** Linha curta para o prompt (vazia em "free"). */
  hint: string;
}

export function funnelStep(o: {
  /** nº do turno do lead na sessão atual (a mensagem atual conta) */
  userTurns: number;
  sampleSent: boolean;
  sampleAvailable: boolean;
  offerSent: boolean;
  /** reclamação, objeção, "é IA?", pagamento já feito etc. */
  blocked: boolean;
}): FunnelStep {
  const free: FunnelStep = { phase: "free", sendSample: false, forceOffer: false, hint: "" };
  if (o.blocked || o.offerSent) return free;
  const t = o.userTurns;

  const offerTurn = o.sampleSent || !o.sampleAvailable ? FUNNEL_OFFER_TURN - 1 : FUNNEL_OFFER_TURN;
  if (t >= offerTurn && t <= FUNNEL_OFFER_LAST_TURN) {
    return {
      phase: "offer",
      sendSample: false,
      forceOffer: false, // PIX/planos só com pedido explícito do lead
      hint: "[FUNIL] Pode aquecer e mencionar o VIP com naturalidade. NÃO envie preço, Pix nem menu de planos a menos que o lead peça valor/pix/comprar.",
    };
  }
  if (t >= FUNNEL_SAMPLE_TURN && !o.sampleSent && o.sampleAvailable && t < offerTurn) {
    return {
      phase: "sample",
      sendSample: true,
      forceOffer: false,
      hint: "[FUNIL] Hora da amostra. Você VAI mandar uma prévia logo depois desta mensagem: escreva 1 frase curta e provocante de gostinho, sem preço e sem descrever o conteúdo.",
    };
  }
  if (t < FUNNEL_SAMPLE_TURN) {
    return {
      phase: "hook",
      sendSample: false,
      forceOffer: false,
      hint: "[FUNIL] Fase do gancho: crie conexão e curiosidade com o que ele disse. Ainda sem preço, sem Pix, sem link.",
    };
  }
  return free;
}
