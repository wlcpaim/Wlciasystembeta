/**
 * Motor de psicologia de venda — decide QUANDO mídia, oferta e tom humano.
 * Não gera Pix (isso continua só com pedido explícito). Sincroniza funil + intent + heat.
 */
export type PsychInput = {
  userTurns: number;
  heat: number;
  intent: string;
  askedMedia: boolean;
  sampleSent: boolean;
  sampleAvailable: boolean;
  offerAlreadySent: boolean;
  explicitBuy: boolean;
  isComplaint: boolean;
  isAskAi: boolean;
  paidClaim: boolean;
  hoursSinceLastUser?: number | null;
};

export type PsychDecision = {
  /** 0–10 prontidão comercial (não = empurrar Pix) */
  readiness: number;
  sendMedia: boolean;
  mediaReason: string;
  /** pode citar VIP/conteúdo sem preço */
  softTeaseVip: boolean;
  /** sistema pode abrir checkout se explicitBuy */
  checkoutReady: boolean;
  /** tom se o lead sumiu (remarketing) */
  silenceTone: "none" | "soft" | "tease" | "value";
  /** linha curta pro prompt da IA */
  humanBeat: string;
  phase: "hook" | "rapport" | "tease" | "sample" | "desire" | "close" | "recover" | "silence";
};

const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

export function salesPsychology(i: PsychInput): PsychDecision {
  if (i.paidClaim) {
    return {
      readiness: 9,
      sendMedia: false,
      mediaReason: "aguardando_confirmacao_pagamento",
      softTeaseVip: false,
      checkoutReady: false,
      silenceTone: "none",
      humanBeat: "Lead alega pagamento: só confirme se o sistema confirmou; senão peça um instante.",
      phase: "recover",
    };
  }
  if (i.isComplaint) {
    return {
      readiness: 2,
      sendMedia: false,
      mediaReason: "reclamacao",
      softTeaseVip: false,
      checkoutReady: false,
      silenceTone: "none",
      humanBeat: "Recovery: reconheça o bug, peça o pedido de novo, zero venda.",
      phase: "recover",
    };
  }
  if (i.isAskAi) {
    return {
      readiness: 3,
      sendMedia: false,
      mediaReason: "identidade",
      softTeaseVip: false,
      checkoutReady: false,
      silenceTone: "none",
      humanBeat: "Afirme que é humana de verdade em 1 frase e volte ao assunto dele.",
      phase: "rapport",
    };
  }

  let readiness = 1;
  readiness += clamp(i.heat, 0, 10) * 0.35;
  readiness += Math.min(i.userTurns, 10) * 0.25;
  if (["desire", "ask_content", "ask_price", "ready_to_buy"].includes(i.intent)) readiness += 1.5;
  if (i.sampleSent) readiness += 0.8;
  if (i.explicitBuy) readiness += 3;
  readiness = clamp(Math.round(readiness * 10) / 10, 0, 10);

  // Mídia: pedido explícito OU amostra no momento psicológico (após rapport, heat médio, ainda não enviou)
  const sampleWindow =
    !i.sampleSent &&
    i.sampleAvailable &&
    i.userTurns >= 3 &&
    i.userTurns <= 6 &&
    i.heat >= 3 &&
    !i.explicitBuy;
  const sendMedia = i.askedMedia || sampleWindow;
  const mediaReason = i.askedMedia
    ? "pedido_explicito"
    : sampleWindow
      ? "amostra_psicologica_turno_3_6"
      : "sem_midia";

  const softTeaseVip =
    !i.explicitBuy &&
    !i.offerAlreadySent &&
    i.heat >= 5 &&
    i.userTurns >= 4 &&
    ["desire", "ask_content", "curiosity"].includes(i.intent);

  const checkoutReady = i.explicitBuy;

  // Silêncio (remarketing)
  const h = i.hoursSinceLastUser ?? 0;
  let silenceTone: PsychDecision["silenceTone"] = "none";
  if (h >= 48) silenceTone = "value";
  else if (h >= 12) silenceTone = "tease";
  else if (h >= 3) silenceTone = "soft";

  let phase: PsychDecision["phase"] = "hook";
  if (i.userTurns <= 1) phase = "hook";
  else if (i.userTurns <= 3) phase = "rapport";
  else if (sendMedia && !i.askedMedia) phase = "sample";
  else if (i.heat >= 6 || i.intent === "desire") phase = "desire";
  else if (i.explicitBuy) phase = "close";
  else if (i.userTurns <= 5) phase = "tease";
  else phase = "desire";

  const beats: Record<PsychDecision["phase"], string> = {
    hook: "Abra leve, humana, sem venda. Espelhe o que ele disse.",
    rapport: "Crie conexão; 1 detalhe pessoal/safado no ritmo dele.",
    tease: "Provoque com o que ELE trouxe; ainda sem preço.",
    sample: "Uma frase curta de gostinho — a mídia vai logo em seguida.",
    desire: "Escale a putaria no vocabulário dele; sem inventar preço/Pix.",
    close: "Reconheça o pedido de compra/preço; o sistema manda o menu/Pix.",
    recover: "Recupere confiança; zero pressão.",
    silence: "Volte leve, como quem lembrou dele — sem desespero.",
  };

  return {
    readiness,
    sendMedia,
    mediaReason,
    softTeaseVip,
    checkoutReady,
    silenceTone,
    humanBeat: beats[phase],
    phase,
  };
}

/** Textos de remarketing alinhados ao tom psicológico (sem preço inventado). */
export function silenceCopy(tone: PsychDecision["silenceTone"], name?: string | null): string[] {
  const n = name ? ` ${name}` : "";
  if (tone === "soft")
    return [
      `ei${n}, sumiu?`,
      `ainda tô aqui se quiser continuar`,
      `pensei em você agora`,
    ];
  if (tone === "tease")
    return [
      `tava ficando molhada e você sumiu 😏`,
      `deixa eu te provocar de novo?`,
      `voltei pra te bagunçar um pouco`,
    ];
  if (tone === "value")
    return [
      `se ainda quiser me ver de verdade, é só falar`,
      `quando quiser continuar de onde parou, tô aqui`,
      `não vou te pressionar — mas a porta continua aberta`,
    ];
  return [];
}
