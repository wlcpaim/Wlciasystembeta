/**
 * Motor Cognitivo v3 — Technique memory + anti-repetição de ângulo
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

const ASK_AI = /(?:^|\s)(?:voc[eê]|vc|vce|tu)\s+(?:é|e|eh|és)?\s*(?:uma?\s+)?(?:(?:ia|inteligência artificial|inteligencia artificial|rob[oô]|bot|fake|pessoa real|mulher real|de verdade|humana?)(?![a-zà-ú])|real(?=\s*(?:\?|$)))|(?:^|\s)(?:é|e|eh)\s+(?:ia|rob[oô]|bot|real|fake)\s*\?|tem (?:alguem|alguém|pessoa) (?:ai|aí|real)/i;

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

const PRICE = ["quanto", "preço", "preco", "valor", "custa", "barato", "caro", "preços"];

const READY = [
  "já quero", "manda o link", "quero comprar", "quero assinar", "pode mandar",
  "fecha", "bora", "manda aí", "manda ai", "quero agora", "vou entrar", "vou assinar",
];
// Detecta intenção comercial mesmo quando vem misturada com flerte ou negociação.
const CONDITIONAL_BUY = /\b(?:eu\s+)?(?:entro|assino|compro|pago|fecho)\b.{0,55}\b(?:vip|grupo|pack|conte[uú]do|acesso|\d{1,3}(?:[.,]\d{1,2})?)\b|\bse\b.{0,65}\b(?:entro|assino|compro|pago|fecho)\b/i;

const GREET = ["oi", "olá", "ola", "eae", "e aí", "e ai", "bom dia", "boa tarde", "boa noite", "/start", "olaa", "oii"];

/** Pedido explícito de foto/vídeo/prévia ("fotinha", "manda uma foto sua", "brinde", "mostra aí"...) */
export const MEDIA_ASK =
  /\b(foto|fotos|fotinha|fotinhas|selfie|imagem|imagens|v[ií]deo|v[ií]deos|videozinho|pr[eé]via|amostra|brinde|nude|nudes|pelad[ao]|mostra|mostrar)\b|deixa\s+eu\s+ver|quero\s+ver|me\s+mostra|ver\s+voc[eê]|\bvai\s+(me\s+)?mand(a|ar)\b/i;

export function detectMediaAsk(text: string): { asked: boolean; kind: "photo" | "video" | "any" } {
  if (!MEDIA_ASK.test(text)) return { asked: false, kind: "any" };
  if (/v[ií]deo|videozinho/i.test(text)) return { asked: true, kind: "video" };
  if (/fot(o|inh)|selfie|imagem|nude|pelad/i.test(text)) return { asked: true, kind: "photo" };
  return { asked: true, kind: "any" };
}

/** "me passa o vip", "manda o link", "quero entrar", "como entro": quer comprar/entrar */
export const ACCESS_ASK =
  /\b(passa|manda|envia|libera|cad[eê]|onde|qual|como)\b.{0,18}\b(vip|link|acesso|grupo|privado|pack|entrar|assinar|pagar)\b|\b(quero|vou|bora)\s+(entrar|assinar|pagar|comprar)\b|\bpassa\s+((o|seu|teu)\s+)?pix\b/i;

function containsAny(text: string, list: string[]) {
  return list.some((w) => text.includes(w));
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

  // "já paguei" / confirmação de pagamento: não classificar como smalltalk
  if (/\b(j[aá]\s*paguei|paguei|pagamento\s+feito|pix\s+enviado|já\s+enviei\s+o\s+pix)\b/i.test(text)) {
    intent = "ready_to_buy";
    strategy = "close";
    technique = "direct_ask";
    purchaseIntent = 8;
    mustSell = false;
    notes.push("Lead alega pagamento → sistema confere status real; não inventar confirmação nem reenviar PIX sem checar.");
  } else if (!/(k{3,}|haha|rsrs)/i.test(text) && (/\b(bugou|bugado|bugada|travou|erro|corrigir|não\s+caiu|nao\s+caiu|não\s+recebi|nao\s+recebi|não\s+chegou|nao\s+chegou|problema|falhou|bugadaço|deu\s+ruim)\b/i.test(text) || /bugado\s*[❌x]/i.test(text))) {
    intent = "complaint";
    strategy = "warm_up";
    technique = "curiosity_loop";
    mustSell = false;
    purchaseIntent = Math.min(purchaseIntent, 3);
    heatDelta = -0.5;
    notes.push("Reclamação/bug → recovery: reconheça, peça para repetir o pedido, ZERO venda/PIX nesta mensagem.");
  } else if (ASK_AI.test(text)) {
    intent = "ask_ai";
    strategy = "warm_up";
    technique = "curiosity_loop";
    notes.push("Lead perguntou se é IA/robô/pessoa real → responda com honestidade que é uma assistente virtual de IA (sem negar), mantenha o tom leve e convide a seguir a conversa. Não venda nesta mensagem.");
  } else if (CONDITIONAL_BUY.test(text) || containsAny(text, READY) || ACCESS_ASK.test(text)) {
    intent = "ready_to_buy";
    strategy = "close";
    technique = pickTechnique("ready_to_buy", techniquesUsed);
    purchaseIntent = 9;
    heatDelta = 2;
    mustSell = true;
    notes.push("Condição ou intenção explícita de compra detectada, mesmo misturada ao flerte → reconhecer o valor/condição e encaminhar para o plano real; não ignorar o sinal comercial.");
  } else if (containsAny(text, MONEY)) {
    intent = "objection_money";
    strategy = "handle_objection";
    technique = pickTechnique("objection_money", techniquesUsed);
    purchaseIntent = Math.max(purchaseIntent, 4);
    forceDownsell = true;
    notes.push("Objeção de dinheiro → ângulo NOVO (não repetir technique anterior).");
  } else if (containsAny(text, LATER)) {
    intent = "objection_later";
    strategy = "handle_objection";
    technique = pickTechnique("objection_later", techniquesUsed);
    notes.push("Adiamento → urgência/escassez com technique fresca.");
  } else if (containsAny(text, TRUST)) {
    intent = "objection_trust";
    strategy = "handle_objection";
    technique = pickTechnique("objection_trust", techniquesUsed);
    notes.push("Desconfiança → prova social / empatia.");
  } else if (containsAny(text, PRICE)) {
    intent = "ask_price";
    strategy = "present_offer";
    technique = pickTechnique("ask_price", techniquesUsed);
    purchaseIntent = Math.max(purchaseIntent, 6);
    heatDelta = 1;
    mustSell = true;
    notes.push("Perguntou preço → valor + oferta.");
  } else if (containsAny(text, DESIRE)) {
    intent = "desire";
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
  } else if (containsAny(text, GREET) || text.length < 8) {
    intent = "greeting";
    strategy = "warm_up";
    technique = "curiosity_loop";
    notes.push("Abertura → curiosidade. Não vender ainda.");
  } else if (len < 25) {
    intent = "curiosity";
    strategy = currentHeat >= 4 ? "build_desire" : "tease";
    technique = pickTechnique("default", techniquesUsed);
    heatDelta = 0.6;
  } else {
    intent = "smalltalk";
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
  if (/\b(o\s*que\s+tem|oque\s+tem|quais?\s+conte[uú]dos?|que\s+conte[uú]dos?|tem\s+o\s+que|o\s+que\s+(inclui|vem))\b/i.test(text) && ["greeting", "curiosity", "smalltalk", "unknown", "desire"].includes(intent)) {
    intent = "ask_content";
    strategy = "present_offer";
    technique = pickTechnique("desire", techniquesUsed);
  }

  // Pedido explícito de foto/vídeo: SEMPRE tenta entregar (antes só saía por sorteio e "fotinha" nem era reconhecido)
  const mediaAsk = detectMediaAsk(text);
  if (mediaAsk.asked) {
    heatDelta = Math.max(heatDelta, 1);
    // Não sobrescreve compra, preço, reclamação ou "já paguei"
    if (["greeting", "curiosity", "smalltalk", "unknown", "desire"].includes(intent)) {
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

  const desireCount = recentUser.filter((m) => containsAny(m.content.toLowerCase(), DESIRE)).length;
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
Lead: "é IA?" → "Sou personagem virtual, o conteúdo é real e o acesso também"`,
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
Lead: "vc é ia?" → "Sou personagem virtual — o conteúdo e o VIP são de verdade"
Lead: "é robô?" → "Personagem virtual sim. Quer ver o que tem no VIP ou prefere só papo?"`,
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
  if (cog.mustSell) {
    sellBlock =
      specialistKey === "hot" || specialistKey === "linkhot"
        ? `\nFECHAR: continue na cena (tom sujo se já sexual) e convide pro VIP/Pix a partir do que ELE pediu.`
        : `\nOBRIGATÓRIO: avance a venda com o ângulo da última mensagem.`;
  }
  if (cog.forceDownsell) sellBlock += `\nDOWNSELL: valor/desconto real; não repita o pitch anterior.`;
  if (cog.purchaseIntent >= 7) sellBlock += `\nPurchase Intent ${cog.purchaseIntent}/10 — momento de fechar.`;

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
- Venda só se mustSell / ask_price / ready_to_buy; senão continue a cena.
- Pareça pessoa real no celular BR.
`;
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

  return `[CONTEXT_PACK]
lead_agora: ${opts.leadText.slice(0, 200)}
heat:${opts.heat} stage:${opts.stage} intent_compra:${opts.purchaseIntent}
fatos:${facts.join(",") || "nenhum"}
${opts.profile ? `perfil_do_lead: ${opts.profile}\n` : ""}ultimos_lead: ${opts.recentUser.slice(-6).map((s) => s.slice(0, 140)).join(" || ") || "—"}
ultimos_bot: ${opts.recentBot.slice(-3).map((s) => s.slice(0, 140)).join(" || ") || "—"}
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
