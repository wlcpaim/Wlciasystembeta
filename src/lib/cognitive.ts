/**
 * Motor Cognitivo v3 — Technique memory + anti-repetição de ângulo
 */

import {
  classifyIntent, detectMediaAsk, isContentAsk, isDesire, SOFT_INTENTS,
  type Intent,
} from "./intent";
export { MEDIA_ASK, ACCESS_ASK, detectMediaAsk } from "./intent";
export type { Intent } from "./intent";


export type Strategy =
  | "warm_up"
  | "tease"
  | "build_desire"
  | "present_offer"
  | "handle_objection"
  | "close"
  | "reengage"
  | "qualify"
  | "create_urgency";

export type Technique =
  | "curiosity_loop"
  | "assumption_close"
  | "alternative_close"
  | "scarcity"
  | "loss_aversion"
  | "social_proof"
  | "value_stack"
  | "feel_felt_found"
  | "reframe_price"
  | "soft_challenge"
  | "tease_and_pull"
  | "direct_ask"
  | "qualify_bant"
  | "pattern_interrupt";

export interface CognitiveResult {
  intent: Intent;
  strategy: Strategy;
  technique: Technique;
  purchaseIntent: number;
  heatDelta: number;
  recommendedLength: "very_short" | "short" | "medium";
  mustSell: boolean;
  shouldSendMedia: boolean;
  /** O lead pediu foto/vídeo/prévia explicitamente */
  askedMedia: boolean;
  mediaKind: "photo" | "video" | "any";
  notes: string[];
  userMessageLength: number;
  forceDownsell?: boolean;
}

/** Técnicas alternativas por intent — evita repetir o mesmo ângulo */
const TECHNIQUE_POOL: Record<string, Technique[]> = {
  objection_money: ["reframe_price", "loss_aversion", "value_stack", "feel_felt_found", "soft_challenge"],
  objection_later: ["scarcity", "loss_aversion", "soft_challenge", "curiosity_loop"],
  objection_trust: ["social_proof", "feel_felt_found", "direct_ask", "value_stack"],
  desire: ["tease_and_pull", "soft_challenge", "curiosity_loop", "assumption_close"],
  ask_price: ["value_stack", "alternative_close", "assumption_close", "direct_ask"],
  ready_to_buy: ["direct_ask", "assumption_close", "alternative_close"],
  default: ["curiosity_loop", "tease_and_pull", "pattern_interrupt", "soft_challenge"],
};

function pickTechnique(intent: string, used: Technique[]): Technique {
  const pool = TECHNIQUE_POOL[intent] || TECHNIQUE_POOL.default;
  const fresh = pool.filter((t) => !used.includes(t));
  const candidates = fresh.length > 0 ? fresh : pool;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function analyzeMessage(
  userText: string,
  history: { role: string; content: string }[],
  currentHeat: number,
  currentStage: string,
  techniquesUsed: Technique[] = [],
  opts?: { forceDownsell?: boolean; pixExpireCount?: number }
): CognitiveResult {
  const text = userText.toLowerCase().trim();
  const len = userText.length;
  const notes: string[] = [];
  const recentUser = history.filter((m) => m.role === "user").slice(-5);

  let intent: Intent = "unknown";
  let strategy: Strategy = "warm_up";
  let technique: Technique = "curiosity_loop";
  let purchaseIntent = Math.min(10, currentHeat * 0.7);
  let heatDelta = 0;
  let mustSell = false;
  let shouldSendMedia = false;
  let forceDownsell = !!opts?.forceDownsell;

  // Intenção vem do detector único (intent.ts); aqui só se decide estratégia/técnica.
  const cls = classifyIntent(text);
  intent = cls.intent;

  if (cls.paidClaim) {
    strategy = "close";
    technique = "direct_ask";
    purchaseIntent = 8;
    mustSell = false;
    notes.push("Lead alega pagamento → sistema confere status real; não inventar confirmação nem reenviar PIX sem checar.");
  } else if (intent === "complaint") {
    strategy = "warm_up";
    technique = "curiosity_loop";
    mustSell = false;
    purchaseIntent = Math.min(purchaseIntent, 3);
    heatDelta = -0.5;
    notes.push("Reclamação/bug → recovery: reconheça, peça para repetir o pedido, ZERO venda/PIX nesta mensagem.");
  } else if (intent === "ask_ai") {
    strategy = "warm_up";
    technique = "curiosity_loop";
    notes.push("Lead perguntou se é IA/robô → afirme que é humana/real de verdade, tom leve, siga a conversa. Nunca diga IA/bot/personagem virtual. Não venda nesta mensagem.");
  } else if (intent === "ready_to_buy") {
    strategy = "close";
    technique = pickTechnique("ready_to_buy", techniquesUsed);
    purchaseIntent = 9;
    heatDelta = 2;
    mustSell = true;
    notes.push("Condição ou intenção explícita de compra detectada, mesmo misturada ao flerte → reconhecer o valor/condição e encaminhar para o plano real; não ignorar o sinal comercial.");
  } else if (intent === "objection_money") {
    strategy = "handle_objection";
    technique = pickTechnique("objection_money", techniquesUsed);
    purchaseIntent = Math.max(purchaseIntent, 4);
    forceDownsell = true;
    notes.push("Objeção de dinheiro → ângulo NOVO (não repetir technique anterior).");
  } else if (intent === "objection_later") {
    strategy = "handle_objection";
    technique = pickTechnique("objection_later", techniquesUsed);
    notes.push("Adiamento → urgência/escassez com technique fresca.");
  } else if (intent === "objection_trust") {
    strategy = "handle_objection";
    technique = pickTechnique("objection_trust", techniquesUsed);
    notes.push("Desconfiança → prova social / empatia.");
  } else if (intent === "ask_price") {
    strategy = "present_offer";
    technique = pickTechnique("ask_price", techniquesUsed);
    purchaseIntent = Math.max(purchaseIntent, 6);
    heatDelta = 1;
    mustSell = true;
    notes.push("Perguntou preço → valor + oferta.");
  } else if (intent === "desire") {
    purchaseIntent = Math.max(purchaseIntent, 4 + (text.length < 30 ? 1 : 0));
    heatDelta = 1.2;
    technique = pickTechnique("desire", techniquesUsed);
    if (currentHeat >= 7 && purchaseIntent >= 8) {
      strategy = "present_offer";
      mustSell = true;
      notes.push("Desejo alto e calor alto → conduzir para oferta.");
    } else {
      strategy = "build_desire";
      mustSell = false;
      notes.push("Desejo → provocar e aquecer. Ainda NÃO vender.");
    }
  } else if (intent === "greeting") {
    strategy = "warm_up";
    technique = "curiosity_loop";
    notes.push("Abertura → curiosidade. Não vender ainda.");
  } else if (intent === "curiosity") {
    strategy = currentHeat >= 4 ? "build_desire" : "tease";
    technique = pickTechnique("default", techniquesUsed);
    heatDelta = 0.6;
  } else {
    strategy = currentHeat >= 5 ? "build_desire" : "tease";
    technique = pickTechnique("default", techniquesUsed);
  }

  // Recovery pós-PIX expirado
  if ((opts?.pixExpireCount || 0) > 0 && !forceDownsell && currentStage !== "won") {
    forceDownsell = true;
    mustSell = true;
    strategy = "handle_objection";
    technique = pickTechnique("objection_money", techniquesUsed);
    notes.push(`Recovery: PIX já expirou ${opts?.pixExpireCount}x → downsell com ângulo novo.`);
  }

  // Só força venda em stage avançado com heat real (evita PIX no começo)
  if (["closing", "objection"].includes(currentStage) && intent !== "greeting" && currentHeat >= 5) {
    mustSell = true;
    if (strategy === "warm_up" || strategy === "tease") {
      strategy = currentStage === "objection" ? "handle_objection" : "present_offer";
      technique = pickTechnique(
        currentStage === "objection" ? "objection_money" : "ask_price",
        techniquesUsed
      );
    }
  }
  if (currentStage === "desire" && currentHeat >= 7 && intent === "desire") {
    // desejo sustentado → ainda aquece, só vende se purchaseIntent alto
    if (purchaseIntent >= 8) {
      mustSell = true;
      strategy = "present_offer";
    }
  }

  // Pergunta sobre o que o VIP/acesso inclui: é pergunta de conteúdo (responder de verdade, sem empurrar Pix)
  if (isContentAsk(text) && SOFT_INTENTS.includes(intent)) {
    intent = "ask_content";
    strategy = "present_offer";
    technique = pickTechnique("desire", techniquesUsed);
  }

  // Pedido explícito de foto/vídeo: SEMPRE tenta entregar (antes só saía por sorteio e "fotinha" nem era reconhecido)
  const mediaAsk = detectMediaAsk(text);
  if (mediaAsk.asked) {
    heatDelta = Math.max(heatDelta, 1);
    // Não sobrescreve compra, preço, reclamação ou "já paguei"
    if (SOFT_INTENTS.includes(intent)) {
      intent = "ask_content";
      strategy = currentHeat >= 4 ? "build_desire" : "tease";
      technique = pickTechnique("desire", techniquesUsed);
    }
    if (intent === "ready_to_buy" || intent === "ask_price") {
      notes.push("Lead misturou pedido de mídia com sinal de compra/preço → reconhecer condição/valor e só então mídia.");
    } else {
      notes.push("Lead pediu foto/vídeo → entregar uma mídia (se houver) e provocar, sem enrolar.");
    }
  }

  const desireCount = recentUser.filter((m) => isDesire(m.content)).length;
  if (desireCount >= 2) purchaseIntent = Math.min(10, purchaseIntent + 1.5);

  if (mediaAsk.asked) {
    shouldSendMedia = true;
  } else if (mustSell && currentHeat >= 4 && Math.random() < 0.55) {
    shouldSendMedia = true;
    notes.push("Momento estratégico para mídia.");
  } else if (strategy === "build_desire" && currentHeat >= 3 && Math.random() < 0.35) {
    shouldSendMedia = true;
  }

  let recommendedLength: "very_short" | "short" | "medium" = "short";
  if (len <= 18) recommendedLength = "very_short";
  else if (len <= 55) recommendedLength = "short";
  else recommendedLength = "medium";

  if (recommendedLength === "very_short") {
    notes.push("Lead mandou mensagem CURTA → responda no máximo 1 frase.");
  }

  if (techniquesUsed.length > 0) {
    notes.push(`Técnicas já usadas nesta conversa: ${techniquesUsed.join(", ")}. NÃO repetir.`);
  }

  purchaseIntent = Math.min(10, Math.max(0, Math.round(purchaseIntent)));

  return {
    intent,
    strategy,
    technique,
    purchaseIntent,
    heatDelta,
    recommendedLength,
    mustSell,
    shouldSendMedia,
    askedMedia: mediaAsk.asked,
    mediaKind: mediaAsk.kind,
    notes,
    userMessageLength: len,
    forceDownsell,
  };
}

/** Few-shots técnicos por intent — modelos de precisão, não exemplos genéricos. */
const INTENT_SHOTS: Record<string, string> = {
  greeting: `Exemplos:
Lead: "oi" → "Oi bb"
Lead: "eae" → "Ei"
Lead: "boa noite" → "Boa noite… tava no celular"`,
  ask_price: `Exemplos:
Lead: "quanto fica o vip?" → "O VIP tá 29,90 — entra e vê tudo sem censura"
Lead: "tem desconto?" → "Consigo encaixar um valor melhor sim, me diz o que você quer ver"
Lead: "pago 15 se mandar foto" → "15 eu não fecho, mas te mando uma amostra e o valor real do VIP"`,
  ready_to_buy: `Exemplos:
Lead: "quero assinar" → "Fecha então — te mando o Pix agora"
Lead: "manda o pix" → "Mandei o Pix aqui embaixo, quando cair libero"`,
  ask_content: `Exemplos:
Lead: "manda foto" → "Olha só…" (+ mídia se houver)
Lead: "quero ver peito" → "Peito eu mando… olha" (+ mídia) ou "Peito completo só no VIP, te mando o valor"`,
  objection_money: `Exemplos:
Lead: "tá caro" → "Entendo — o acesso é completo, mas tem opção mais leve se preferir"
Lead: "não tenho grana" → "Tranquilo, quando der a gente fecha. Quer ver uma amostra antes?"`,
  objection_trust: `Exemplos:
Lead: "é golpe?" → "Não — Pix normal e acesso liberado na hora que confirma"
Lead: "é IA?" → "Sou real sim — o conteúdo e o acesso também"`,
  desire: `Exemplos:
Lead: "nossa que safada" → "Você nem viu o resto ainda…"
Lead: "quero te ver pelada" → "Pelada completa é no VIP — aqui te dou um gostinho"`,
  complaint: `Exemplos:
Lead: "não recebi nada" → "Deixa eu checar — me confirma se o Pix caiu?"
Lead: "bugou" → "Travei aqui, manda de novo o que você queria"`,
  smalltalk: `Exemplos:
Lead: "tudo bem?" → "Tô bem… e você, o que te trouxe aqui?"
Lead: "do que vc gosta" → "De quem manda a real sem rodeio — e você?"`,
  ask_ai: `Exemplos:
Lead: "vc é ia?" → "Sou real sim, pode ficar tranquilo"
Lead: "é robô?" → "Humana de verdade. Quer ver o que tem no VIP ou prefere só papo?"`,
  unknown: `Regra: ecoar 1 palavra-chave do lead na 1ª frase, depois 1 provocação curta. Nunca ignore o texto.`,
};

export function buildCognitiveInstruction(cog: CognitiveResult, specialistKey: string): string {
  const lengthMap = {
    very_short: "1 frase curta (máx. 2), concreta, ancorada no que ele disse. Proibido resposta vazia tipo 'Tão apressada assim?'.",
    short: "1 a 2 frases. Direto, natural, 1 detalhe concreto do lead.",
    medium: "Até 3 frases curtas. Quente, específico, sem textão.",
  };

  const techniqueGuide: Record<Technique, string> = {
    curiosity_loop: "Gere curiosidade e faça UMA pergunta que puxe o lead.",
    assumption_close: "Assuma que ele vai entrar; fale como decisão tomada.",
    alternative_close: "Duas opções (ambas levam à compra).",
    scarcity: "Escassez só se for real no sistema; senão senso de oportunidade.",
    loss_aversion: "O que ele perde se não entrar — sem mentira.",
    social_proof: "Prova social implícita, sem inventar números.",
    value_stack: "Empilhe valor antes do preço.",
    feel_felt_found: "Empatia → outros sentiram → o que descobriram.",
    reframe_price: "Reenquadre preço (valor vs custo cotidiano).",
    soft_challenge: "Desafio leve e provocativo do desejo.",
    tease_and_pull: "Provoque + puxe para a oferta.",
    direct_ask: "Peça o próximo passo com clareza.",
    qualify_bant: "Uma pergunta de qualificação natural.",
    pattern_interrupt: "Quebre o padrão com algo curto e inesperado.",
  };

  let sellBlock = "";
  if (cog.mustSell && (cog.intent === "ask_price" || cog.intent === "ready_to_buy")) {
    sellBlock =
      specialistKey === "hot" || specialistKey === "linkhot"
        ? `\nFECHAR: reconheça o pedido de preço/compra em 1 frase; o sistema envia o menu/Pix — NÃO invente valor nem código.`
        : `\nOBRIGATÓRIO: reconheça a compra; sistema envia preço/Pix real.`;
  } else if (cog.mustSell) {
    sellBlock = `\nPode aquecer/convidar o VIP sem citar preço, Pix ou link inventado.`;
  }
  if (cog.forceDownsell) sellBlock += `\nDOWNSELL: só se o lead pediu desconto/barato; senão não fale de valor.`;

  const shots = INTENT_SHOTS[cog.intent] || INTENT_SHOTS.unknown;

  return `
[MOTOR COGNITIVO v4 — PRECISÃO]
Intent: ${cog.intent}
Estratégia: ${cog.strategy}
Técnica: ${cog.technique} → ${techniqueGuide[cog.technique]}
Purchase Intent: ${cog.purchaseIntent}/10
Tamanho: ${lengthMap[cog.recommendedLength]}
${sellBlock}

[ÂNCORA OBRIGATÓRIA]
A 1ª frase DEVE ecoar fato concreto da última mensagem do lead (palavra, número, pedido, condição).
Se não puder ancorar, a resposta está ERRADA.

[FEW-SHOT — ${cog.intent}]
${shots}

Notas:
${cog.notes.map((n) => `- ${n}`).join("\n")}

REGRAS DURAS:
- Lead curto → resposta curta.
- Proibido robô prestativo, bordão, reabrir flerte do zero.
- Proibido abrir com "hmm", "ai...", "oii 😏", "sumido".
- Nunca invente R$/Pix/link. Menu e Pix só o sistema envia quando o lead pedir preço/compra.
- Pareça pessoa real no celular BR.
`;
}

/** Resumo rolante extrativo das falas mais antigas (sem IA). */
function rollingSummary(msgs: string[], keep: number, maxChars = 180): string {
  if (msgs.length <= keep) return "";
  const older = msgs.slice(0, -keep);
  const bits: string[] = [];
  let used = 0;
  for (const m of older) {
    const bit = m.replace(/\s+/g, " ").trim().slice(0, 40);
    if (!bit || bits.some((b) => b.startsWith(bit.slice(0, 12)))) continue;
    if (used + bit.length + 3 > maxChars) break;
    bits.push(bit);
    used += bit.length + 3;
  }
  return bits.length ? bits.join(" · ") : "";
}

/** Pacote compacto de fatos da sessão para o prompt (não parágrafo solto). */
export function buildContextPack(opts: {
  leadText: string;
  recentUser: string[];
  recentBot: string[];
  heat: number;
  stage: string;
  purchaseIntent: number;
  askedMedia: boolean;
  mediaAvailable: boolean;
  profile?: string;
}): string {
  const facts: string[] = [];
  const t = opts.leadText.toLowerCase();
  const price = opts.leadText.match(/\d+(?:[.,]\d{1,2})?/g);
  if (price) facts.push(`valores_citados:${price.slice(0, 3).join("|")}`);
  if (/pix|pagar|pago|comprar|assinar|vip/i.test(t)) facts.push("sinal_compra:sim");
  if (opts.askedMedia) facts.push("pedido_midia:sim");
  if (opts.mediaAvailable) facts.push("midia_disponivel:sim");
  else if (opts.askedMedia) facts.push("midia_disponivel:nao");
  if (/ia|rob[oô]|bot|é real|e real/i.test(t)) facts.push("perguntou_ia:sim");
  if (/caro|sem grana|não tenho|nao tenho/i.test(t)) facts.push("objecao_dinheiro:sim");

  const keepUser = 6;
  const keepBot = 3;
  const sumUser = rollingSummary(opts.recentUser, keepUser);
  const sumBot = rollingSummary(opts.recentBot, keepBot);

  return `[CONTEXT_PACK]
lead_agora: ${opts.leadText.slice(0, 200)}
heat:${opts.heat} stage:${opts.stage} intent_compra:${opts.purchaseIntent}
fatos:${facts.join(",") || "nenhum"}
${opts.profile ? `perfil_do_lead: ${opts.profile}\n` : ""}${sumUser ? `resumo_lead: ${sumUser}\n` : ""}ultimos_lead: ${opts.recentUser.slice(-keepUser).map((s) => s.slice(0, 140)).join(" || ") || "—"}
${sumBot ? `resumo_bot: ${sumBot}\n` : ""}ultimos_bot: ${opts.recentBot.slice(-keepBot).map((s) => s.slice(0, 140)).join(" || ") || "—"}
`;
}


export function parseTechniquesUsed(raw: string | null | undefined): Technique[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function appendTechnique(raw: string | null | undefined, technique: Technique): string {
  const used = parseTechniquesUsed(raw);
  if (!used.includes(technique)) used.push(technique);
  // mantém só as últimas 12
  return JSON.stringify(used.slice(-12));
}
