import { prisma } from "./db";
import { ensureSchemaOnce, isSchemaError, withDbRetry } from "./ensure-schema";
import { generateWithPersona } from "./gemini";
import { getPersona, getActiveSpecialistKey, SpecialistKey } from "./agents";
import { pickMedia, countMedia } from "./media";
import { detectMediaAsk } from "./cognitive";
import { runtimeKey, activeScope, cfgKey } from "./scope";
import {
  analyzeMessage,
  buildCognitiveInstruction,
  parseTechniquesUsed,
  appendTechnique,
  Technique,
} from "./cognitive";
import { postProcessReply } from "./postprocess";
import { humanizeText, repeatsRecent } from "./humanize";
import { HOT_STYLE } from "./hot-style";
import { cognitiveHotReply } from "./cognitive-hot-store";
import { getFlowMode, DEFAULT_FLOW_MODE, COG_FIRST_INTENTS, COG_FIRST_MAX_TURNS } from "./flow-mode";
import { COG_AFTER_FAILS } from "./cognitive-hot";
import { createPaymentForLead, getPendingPayment, normalizePixCode } from "./payment";
import { makePixParts } from "./pix-copy";
import { registryFunnel, warnRegistry } from "./registry";
import { systemLog } from "./system-log";
import { getSalesCfg } from "./sales";
import { listActivePlanButtons, buildPlansIntro, type PlanView } from "./plan-buttons";
import { getSentMediaIds } from "./delivery";
import { inferGender, buildDisplayName, genderLabel } from "./identity";

export type ConversationStage =
  | "opener"
  | "teasing"
  | "desire"
  | "objection"
  | "closing"
  | "won"
  | "cold";

// As 50 mensagens MAIS RECENTES (desc + take) devolvidas em ordem cronológica.
// Antes era "asc + take 50", que congelava o contexto nas 50 primeiras mensagens.
const recentMessages = { orderBy: { createdAt: "desc" as const }, take: 50 };
function chronological<T extends { messages: unknown[] }>(conv: T): T {
  return { ...conv, messages: [...conv.messages].reverse() };
}

export const HOT_FALLBACKS = [
  "fala de novo, travei aqui olhando você 😈",
  "me distraí... repete o que disse",
  "kkk perdi o fio. fala de novo vai",
  "a net caiu aqui. me conta de novo o que você quer",
];

/** Tokens úteis da mensagem do lead (para checar se a resposta ancorou no que ele disse). */
function leadTokens(text: string): string[] {
  return String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !/^(quero|voce|você|como|para|isso|aqui|agora|muito|minha|meu|sua|seu|essa|esse|porque|quando)$/i.test(w));
}

/** Resposta “ancorada”: compartilha token com o lead OU é curta demais para exigir (ex.: “manda”). */
function isGrounded(reply: string, leadText: string): boolean {
  const lead = leadTokens(leadText);
  if (lead.length === 0) return true;
  const r = reply.toLowerCase();
  const hits = lead.filter((w) => r.includes(w)).length;
  if (hits >= 1) return true;
  // sinais sexuais/comerciais genéricos ok se o lead foi genérico
  if (leadText.trim().length <= 12) return true;
  return false;
}

/** Memória curta da sessão: o que já foi perguntado/enviado, para o prompt não repetir. */
function buildSessionMemory(messages: { role: string; content: string }[]): string {
  const user = messages.filter((m) => m.role === "user").slice(-6).map((m) => m.content);
  const bot = messages.filter((m) => m.role === "assistant").slice(-5).map((m) => m.content);
  const asked: string[] = [];
  for (const u of user) {
    if (/quanto|pre[cç]o|valor|custa/i.test(u)) asked.push("preço");
    if (detectMediaAsk(u).asked) asked.push("mídia");
    if (/vip|assinar|entrar|pix|pagar/i.test(u)) asked.push("vip/pix");
    if (/ia|rob[oô]|bot|é real|e real/i.test(u)) asked.push("se é IA");
  }
  const uniq = [...new Set(asked)];
  const mediaSent = bot.filter((b) => /\[MÍDIA ENVIADA/i.test(b)).length;
  const lines = [
    uniq.length ? `Tópicos já levantados pelo lead: ${uniq.join(", ")}.` : null,
    mediaSent > 0 ? `Amostras de mídia já enviadas nesta conversa: ${mediaSent}.` : "Nenhuma amostra de mídia enviada ainda.",
    bot[0] ? `Última fala do bot (não repita estrutura/pergunta): ${String(bot[bot.length - 1]).slice(0, 120)}` : null,
  ].filter(Boolean);
  return lines.length ? `\n[MEMÓRIA DA SESSÃO]\n${lines.join("\n")}\n- Responda ao que ele disse AGORA. Não repita pergunta já feita. Não reinicie o flerte do zero.\n` : "";
}

export async function getOrCreateConversation(
  telegramUserId: string,
  chatId: string,
  meta?: { username?: string; firstName?: string; lastName?: string; botId?: string | null; defaultSpecialist?: string; languageCode?: string; isPremium?: boolean; campaign?: string }
) {
  // Se o banco estiver desatualizado (coluna nova) ou a conexão oscilar, corrige/tenta de novo em vez de falhar o /start.
  const found = await withDbRetry(() =>
    prisma.conversation.findFirst({
      where: { telegramUserId, chatId, botId: meta?.botId ?? null },
      include: { messages: recentMessages },
    })
  );
  let conv = found ? chronological(found) : null;

  const displayName = buildDisplayName(meta?.firstName, meta?.username);
  const gender = inferGender(meta?.firstName);

  if (!conv) {
    const defaultSpecialist = await getActiveSpecialistKey();
    const data = {
      telegramUserId,
      chatId,
      botId: meta?.botId ?? null,
      username: meta?.username,
      firstName: meta?.firstName,
      lastName: meta?.lastName,
      displayName: displayName || null,
      gender,
      specialistKey: meta?.defaultSpecialist || defaultSpecialist,
      languageCode: meta?.languageCode || null,
      isPremium: !!meta?.isPremium,
      campaign: meta?.campaign || null,
      heatLevel: 1,
      stage: "opener",
      techniquesUsed: "[]",
      pixExpireCount: 0,
      lastMessageAt: new Date(),
    };
    try {
      conv = await prisma.conversation.create({ data, include: { messages: true } });
    } catch (e) {
      // Corrida entre webhooks (retentativa do Telegram / outra instância): a conversa
      // deste robô já foi criada por outra requisição, então só reaproveita.
      if (!isSchemaError(e)) throw e;
      const again = await prisma.conversation.findFirst({
        where: { telegramUserId, chatId, botId: meta?.botId ?? null },
        include: { messages: recentMessages },
      });
      if (again) {
        conv = chronological(again);
      } else {
        // Não existe de fato: é índice antigo/tabela faltando. Corrige o banco e recria.
        await ensureSchemaOnce();
        conv = await prisma.conversation.create({ data, include: { messages: true } });
      }
    }
  } else {
    // Atualiza nome/gênero se ainda não tinha
    const updates: any = {};
    if (!conv.displayName && displayName) updates.displayName = displayName;
    if ((!conv.gender || conv.gender === "unknown") && gender !== "unknown") {
      updates.gender = gender;
    }
    if (meta?.firstName && !conv.firstName) updates.firstName = meta.firstName;
    if (meta?.username && !conv.username) updates.username = meta.username;
    if (meta?.languageCode && conv.languageCode !== meta.languageCode) updates.languageCode = meta.languageCode;
    if (meta?.isPremium !== undefined && conv.isPremium !== meta.isPremium) updates.isPremium = meta.isPremium;
    if (meta?.campaign && !conv.campaign) updates.campaign = meta.campaign;
    // Lead voltou a falar: não está mais bloqueado.
    if (conv.blockedAt) updates.blockedAt = null;

    if (Object.keys(updates).length > 0) {
      conv = chronological(
        await prisma.conversation.update({
          where: { id: conv.id },
          data: updates,
          include: { messages: recentMessages },
        })
      );
    }
  }

  return conv;
}

/** Marca/limpa o bloqueio do bot pelo lead (funil: "Saiu"). Nunca lança. */
export async function setLeadBlocked(telegramUserId: string, chatId: string, botId: string | null | undefined, blocked: boolean) {
  const run = () =>
    prisma.conversation.updateMany({
      where: { telegramUserId, chatId, botId: botId ?? null, blockedAt: blocked ? null : { not: null } },
      data: { blockedAt: blocked ? new Date() : null },
    });
  try {
    await run();
  } catch (e) {
    if (!isSchemaError(e)) return;
    try { await ensureSchemaOnce(); await run(); } catch { /* best-effort */ }
  }
}

export async function appendMessage(
  conversationId: string,
  role: "user" | "assistant" | "system",
  content: string
) {
  return prisma.message.create({
    data: { conversationId, role, content },
  });
}

export async function appendMediaEvent(
  conversationId: string,
  direction: "received" | "sent",
  type: string,
  details?: { label?: string | null; caption?: string | null; mediaId?: string | null; status?: "sent" | "failed" }
) {
  const status = details?.status || "sent";
  const label = details?.label ? ` · ${details.label}` : "";
  const caption = details?.caption ? ` · legenda: ${details.caption.slice(0, 180)}` : "";
  const mediaId = details?.mediaId ? ` · id: ${details.mediaId}` : "";
  return appendMessage(
    conversationId,
    "system",
    `[MÍDIA ${direction === "sent" ? "ENVIADA" : "RECEBIDA"} · ${type.toUpperCase()} · ${status.toUpperCase()}${mediaId}${label}${caption}]`
  );
}

function mapStrategyToStage(strategy: string, current: string): ConversationStage {
  const map: Record<string, ConversationStage> = {
    warm_up: "opener",
    tease: "teasing",
    build_desire: "desire",
    present_offer: "desire",
    handle_objection: "objection",
    close: "closing",
    create_urgency: "closing",
    reengage: "teasing",
    qualify: "teasing",
  };
  return map[strategy] || (current as ConversationStage) || "opener";
}

async function getOffer(specialistKey: string) {
  return prisma.offer.findUnique({
    where: { specialistKey },
  });
}

/**
 * Recepção natural por agente. Devolve mensagens CURTAS separadas por "\n\n";
 * o envio aplica pausa + "digitando" entre cada uma (como alguém real que acabou de ver a notificação).
 */
function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function buildStartReply(
  specialistKey: string,
  displayName: string,
  gender: string,
  personaName: string
): string {
  const n = ""; // sem nome do lead na saudação (mais natural)
  const nc = "";
  const first = personaName.split(" ")[0];

  if (specialistKey === "freefire") {
    return pick([
      `E aí${n} 🔥\n\nSou a ${first}... cuido do evento de gols com gift de Free Fire\n\nVocê joga ou veio só curiosar? 😏`,
      `Oii${n} 😈\n\nChegou na hora certa, o evento tá rolando\n\nMe diz: você joga Free Fire?`,
      `Opa${n} 🎮\n\nEu sou a ${first}\n\nQuer ganhar gift de verdade ou só tá olhando?`,
    ]);
  }

  if (specialistKey === "hot" || specialistKey === "linkhot") {
    // Feminino só com gênero CONFIRMADO. Unknown → homem (nicho real do produto).
    if (gender === "female") {
      return pick([
        `Oi...\n\nNão esperava uma mulher por aqui 😏\n\nO que te trouxe até mim?`,
        `Ei 🔥\n\nGostei de te ver por aqui\n\nMe conta o que você tá buscando`,
        `Oii\n\nFinalmente alguém com bom gosto 😈\n\nMe diz o que você quer ver`,
      ]);
    }
    return pick([
      `Oii...\n\nDemorou pra aparecer 😏\n\nSou a ${first}. O que te trouxe até mim?`,
      `Ei 😈\n\nTava torcendo pra alguém assim aparecer\n\nMe conta o que você veio buscar`,
      `Oi 🔥\n\nSou a ${first}\n\nChegou e o clima já mudou... me diz o que você quer`,
      `Você chegou na hora certa\n\nCuriosidade ou já veio com segundas intenções? 😏`,
      `Gostei de ver quem entrou\n\nMe fala o que tá passando na sua cabeça agora`,
      `Opa\n\nSou a ${first} 🔥\n\nPode falar sem vergonha: o que você quer ver primeiro?`,
      `Eii...\n\nNão costumo responder todo mundo assim\n\nMe provoca ou me conta o que te trouxe`,
      `Oi\n\nJá que você veio até aqui, não vou fingir que sou certinha 😈\n\nO que você imagina que eu faço?`,
      `Chegou...\n\nEu tava meio quieta e você apareceu 🔥\n\nMe diz: só olhar ou quer mais?`,
      `Oii 😏\n\nPode ser direto comigo\n\nO que você tá afim de ver hoje?`,
    ]);
  }

  // MKT
  return pick([
    `Oi${n}! Tudo bem?\n\nSou o ${first}\n\nMe conta o que você está buscando que eu vejo como posso te ajudar`,
    `E aí${n}, tudo certo?\n\nSou o ${first}\n\nQual é o seu objetivo agora?`,
  ]);
}

/** Recepção pós-/start gerada pela IA (contexto da persona + estilo HOT). Retorna null se não for HOT ou se a IA falhar/demorar. */
async function aiStartReply(specialistKey: string, persona: any, conv: any, gender: string, displayName: string): Promise<string | null> {
  if (specialistKey !== "hot" && specialistKey !== "linkhot") return null;
  try {
    const prompt = `${persona.systemPrompt}\n${HOT_STYLE}\n\n[RECEPÇÃO — PRIMEIRA MENSAGEM APÓS /START]\nLead adulto acabou de abrir o chat (gênero: ${genderLabel(gender as any)}). Escreva 2 balões curtos separados por LINHA EM BRANCO, como mensagem de celular safada e natural. Já entre no clima sem vender, sem preço, sem link, sem nome dele e sem placeholders. Proibido abrir com "hmm", "ai..." ou "oii 😏" sempre iguais. Termine com UMA pergunta aberta que puxe resposta. Varie totalmente a cada geração.`;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const raw = await Promise.race([
      generateWithPersona(prompt, [], "/start", { botId: conv.botId ?? null, leadKey: conv.id }),
      new Promise<never>((_, rej) => { timer = setTimeout(() => rej(new Error("timeout_start_ai")), 5_000); }),
    ]).finally(() => clearTimeout(timer));
    const t = humanizeText(raw, { leadName: displayName, maxChars: 420 });
    return t.length >= 6 ? t : null;
  } catch (e) {
    await systemLog("warn", "start.ai", (e instanceof Error ? e.message : String(e)).slice(0, 160), { lead: conv.id }).catch(() => {});
    return null;
  }
}

export async function handleIncomingMessage(params: {
  telegramUserId: string;
  chatId: string;
  text: string;
  username?: string;
  firstName?: string;
  lastName?: string;
  isStart?: boolean;
  /** reprocessamento da fila: a mensagem do lead já pode estar salva */
  retry?: boolean;
  /** quantas vezes a IA já falhou para esta mensagem (a partir de COG_AFTER_FAILS o Cognitive HOT assume) */
  failedAttempts?: number;
  botId?: string | null;
  defaultSpecialist?: string;
  languageCode?: string;
  isPremium?: boolean;
  campaign?: string;
}): Promise<{
  text: string;
  heatLevel: number;
  stage: string;
  purchaseIntent: number;
  media?: {
    type: string;
    fileId?: string | null;
    localPath?: string | null;
    caption?: string | null;
    mediaId?: string | null;
    channelId?: string | null;
    channelMsgId?: number | null;
  } | null;
  /** Se presente, enviar como 2ª mensagem pura (sem quebra) para copiar o Pix */
  pixCode?: string | null;
  /** Id do pagamento do PIX enviado (botão "Já paguei") */
  paymentId?: string | null;
  /** Botões de plano a exibir (quando configurados) em vez de gerar o PIX direto */
  plans?: PlanView[] | null;
}> {
  const conv = await getOrCreateConversation(
    params.telegramUserId,
    params.chatId,
    {
      username: params.username,
      firstName: params.firstName,
      lastName: params.lastName,
      botId: params.botId,
      defaultSpecialist: params.defaultSpecialist,
      languageCode: params.languageCode,
      isPremium: params.isPremium,
      campaign: params.campaign,
    }
  );

  const displayName = conv.displayName || buildDisplayName(params.firstName, params.username);
  const gender = conv.gender || inferGender(params.firstName);
  // Specialist POR LEAD — fixo na conversa (não muda se painel trocar o global)
  const specialistKey = (conv.specialistKey || (await getActiveSpecialistKey())) as SpecialistKey;
  const [persona, rk] = await Promise.all([getPersona(specialistKey, conv.botId), runtimeKey(specialistKey, conv.botId)]);
  const techniquesUsed = parseTechniquesUsed((conv as any).techniquesUsed);
  const pixExpireCount = (conv as any).pixExpireCount || 0;

  // ===== /start — recepção curta e personalizada =====
  if (params.isStart || params.text.trim() === "/start") {
    const isNewLead = conv.messages.length === 0;
    await appendMessage(conv.id, "user", "/start");
    if (isNewLead) await registryFunnel("lead", conv);

    // /start: template rico é o caminho principal (rápido e estável). IA só tempera ~35% das vezes, com timeout curto.
    const startFlow = specialistKey === "hot" || specialistKey === "linkhot" ? await getFlowMode(conv.botId) : DEFAULT_FLOW_MODE;
    const baseStart = buildStartReply(specialistKey, displayName, gender, persona.name);
    let startText = baseStart;
    if (!startFlow.cogFirst && (specialistKey === "hot" || specialistKey === "linkhot") && Math.random() < 0.35) {
      const ai = await aiStartReply(specialistKey, persona, conv, gender, displayName);
      if (ai && ai.length >= 12 && !repeatsRecent(ai, [baseStart], 0.75)) startText = ai;
    }

    await appendMessage(conv.id, "assistant", startText);

    await prisma.conversation.update({
      where: { id: conv.id },
      data: {
        stage: "opener",
        heatLevel: 1,
        techniquesUsed: "[]",
        pixExpireCount: 0,
        lastMessageAt: new Date(),
        followUpCount: 0,
        displayName: displayName || conv.displayName,
        gender: gender !== "unknown" ? gender : conv.gender,
      },
    });

    return {
      text: startText,
      heatLevel: 1,
      stage: "opener",
      purchaseIntent: 1,
      media: null,
      pixCode: null,
    };
  }

  if (params.retry) {
    // reprocessamento: se a mensagem do lead já foi salva na tentativa que falhou, não duplica
    const lastM = conv.messages[conv.messages.length - 1];
    if (lastM && lastM.role === "user" && lastM.content === params.text) conv.messages = conv.messages.slice(0, -1);
    else await appendMessage(conv.id, "user", params.text);
  } else {
    await appendMessage(conv.id, "user", params.text);
  }

  // Cada /start abre uma sessão lógica nova. O histórico anterior permanece
  // visível no painel, mas não contamina contexto, calor ou técnicas da sessão atual.
  const lastStartIndex = conv.messages.reduce(
    (last, message, index) =>
      message.role === "user" && /^\/start(?:\s|$)/.test(message.content.trim()) ? index : last,
    -1
  );
  const sessionMessages = conv.messages.slice(lastStartIndex + 1);
  const allMessages = [
    ...sessionMessages.map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: params.text },
  ];

  const cog = analyzeMessage(
    params.text,
    allMessages,
    conv.heatLevel,
    conv.stage,
    techniquesUsed,
    { forceDownsell: pixExpireCount > 0 && pixExpireCount <= 2, pixExpireCount }
  );

  // Detecção de reclamação / bug / frustração: força modo recuperação profissional
  const leadLower = params.text.toLowerCase();
  const isComplaint =
    /\b(bug|bugado|bugada|travou|travado|erro|errado|corrigir|não\s+funciona|nao\s+funciona|não\s+caiu|nao\s+caiu|sumiu|cadê|cade|não\s+recebi|nao\s+recebi|problema|falhou|sistema|bugadaço)\b/i.test(
      leadLower
    ) ||
    /bugado\s*[❌x]/i.test(leadLower);

  let newHeat = Math.min(10, Math.max(1, Math.round(conv.heatLevel + cog.heatDelta)));
  let newStage = mapStrategyToStage(cog.strategy, conv.stage);
  if (isComplaint) {
    // Não empurra venda nem sobe heat; estabiliza para recuperação de contexto
    newHeat = Math.max(2, Math.min(newHeat, conv.heatLevel));
    if (newStage === "closing" || newStage === "desire") newStage = "teasing";
    cog.mustSell = false;
    cog.purchaseIntent = Math.min(cog.purchaseIntent, 4);
  }

  const newTechniques = appendTechnique((conv as any).techniquesUsed, cog.technique as Technique);

  await prisma.conversation.update({
    where: { id: conv.id },
    data: {
      heatLevel: newHeat,
      stage: newStage,
      lastMessageAt: new Date(),
      followUpCount: 0,
      techniquesUsed: newTechniques,
      specialistKey, // garante persistência
    },
  });

  const history = sessionMessages
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({
      role: (m.role === "user" ? "user" : "model") as "user" | "model",
      parts: [{ text: m.content }],
    }));
  // O Gemini rejeita histórico que não começa com "user". Após o /start (que fica
  // fora da sessão) o primeiro item é a saudação do bot (model) — reinsere o /start.
  if (history.length > 0 && history[0].role !== "user") {
    history.unshift({ role: "user", parts: [{ text: "/start" }] });
  }

  const offer = await getOffer(rk);

  let dynamicContext = `
[IDENTIDADE DO LEAD]
Nome: ${displayName || "não informado"}
Gênero: ${genderLabel(gender)}
Lead ID: ${params.telegramUserId}

[ESTADO]
Heat: ${newHeat}/10
Stage: ${newStage}
Purchase Intent: ${cog.purchaseIntent}/10
Especialista: ${specialistKey.toUpperCase()}
`;

  if (displayName) {
    dynamicContext += `
[USO DO NOME]
NÃO use o nome do lead nas respostas (nem placeholders como {nome}). 
Trate de acordo com o gênero (${genderLabel(gender)}).
`;
  }

  const offerLinkOk = !!(offer?.isActive && offer.link && /^https?:\/\//i.test(offer.link) && !/site\.com/i.test(offer.link));
  if (offer && offer.isActive && (specialistKey === "linkhot" || specialistKey === "freefire") && offerLinkOk) {
    dynamicContext += `
[OFERTA]
Título: ${offer.title}
Preço: ${offer.price}
Link: ${offer.link}
Recebe: ${offer.description}
${offer.scarcityText ? `Escassez: ${offer.scarcityText}` : ""}
`;
  } else {
    dynamicContext += `
[VENDA] NÃO invente link. Use apenas Pix/planos reais do sistema. Pacotes possíveis: VIP 30 dias, pack fotos+vídeos, vídeo-chamada — preço entre min e max cadastrados. Após pagar, o lead recebe os Entregáveis configurados.
`;
  }

  dynamicContext += buildSessionMemory(
    [...(conv.messages || []).map((m) => ({ role: m.role, content: String(m.content) })), { role: "user", content: params.text }]
  );
  dynamicContext += `\n[OBRIGATÓRIO]\nA resposta DEVE reagir ao conteúdo literal da última mensagem do lead ("${params.text.slice(0, 160).replace(/"/g, "'")}"). Se ele perguntou idade, nome, preferência, valor, condição ou fantasia, responda isso NA PRIMEIRA FRASE. Proibido ignorar a pergunta e pular para PIX/VIP. Proibido resposta genérica que serviria para qualquer lead.\n`;

  dynamicContext += `
[PIPELINE DE VENDA — SIGA A ETAPA]
Stage atual: ${newStage} | Heat: ${newHeat}/10 | Estratégia: ${cog.strategy}
1. opener/teasing → saudação + provocação leve + análise do que ele disse
2. desire → esquentar no contexto dele (use o que ele pediu) + amostra se houver
3. closing → oferta contextual (ex: se pediu peito/bunda, foque nisso) + PIX só com sinal claro
Textos: 1-2 frases curtas, humanizados, sem textão. Oferta nasce do contexto do lead.
`;

  if (isComplaint) {
    dynamicContext += `
[MODO RECUPERAÇÃO — PRIORIDADE MÁXIMA]
O lead reclamou de bug/erro/sistema. 
1. Reconheça o problema de forma breve e humana (ex: "foi mal, travei aqui" / "é, me embananei").
2. NÃO empurre PIX, VIP, preço ou link nesta resposta.
3. NÃO continue o pitch de venda.
4. Peça que ele repita o que quer de forma clara e siga o contexto anterior.
5. Seja profissional, calma e objetiva. Máximo 1-2 frases curtas.
`;
  }

  const lastAssistant = [...conv.messages].reverse().find((m) => m.role === "assistant");
  if (lastAssistant) {
    dynamicContext += `\n[ANTI-REPETIÇÃO]
Última resposta sua: "${lastAssistant.content.slice(0, 150)}"
Não repita estrutura nem frases.
`;
  }

  dynamicContext += buildCognitiveInstruction(cog, specialistKey);

  // Mídia: decidida ANTES da IA (ela precisa saber se vai mandar algo para não prometer o que não tem)
  // Procura a mídia em TODAS as chaves possíveis (fluxo ativo, robô, base) e, se nada, em qualquer mídia do robô.
  // Antes só olhava a chave do contêiner; se o clone da config falhasse, caía na base vazia e "tinha foto cadastrada e não enviava".
  const scopeNow = await activeScope(conv.botId);
  const mediaKeys = Array.from(new Set([rk, ...(scopeNow ? [cfgKey(specialistKey, scopeNow)] : []), ...(conv.botId ? [cfgKey(specialistKey, conv.botId)] : []), specialistKey]));
  const FREE_MEDIA_PER_LEAD = 1; // prévia grátis: 1 por lead; depois disso só no VIP (Pix)
  let freeLimitReached = false;
  let mediaPick: Awaited<ReturnType<typeof pickMedia>> = null;
  if (cog.askedMedia || (cog.shouldSendMedia && newHeat >= 6 && cog.purchaseIntent >= 7)) {
    try {
      const sent = await getSentMediaIds(conv.id);
      freeLimitReached = sent.length >= FREE_MEDIA_PER_LEAD;
      if (!(cog.askedMedia && freeLimitReached)) {
        mediaPick = await pickMedia(mediaKeys, newHeat, sent, cog.askedMedia ? cog.mediaKind : "any", conv.botId);
      }
      if (!mediaPick && cog.askedMedia && !freeLimitReached) {
        const c = await countMedia(mediaKeys, conv.botId);
        const why = c.inKeys + c.inBot === 0 ? "nenhuma mídia cadastrada para este robô/categoria" : `todas as ${c.inKeys + c.inBot} mídia(s) já foram enviadas a este lead`;
        await systemLog("warn", "media.pick", `Lead pediu mídia e nada foi enviado: ${why}. Chaves: ${mediaKeys.join(", ")}`, { botId: conv.botId || "main" });
        if (c.inKeys + c.inBot === 0) await warnRegistry(conv.botId, "media-none", `Lead pediu foto/vídeo mas não há mídia cadastrada (categoria ${specialistKey.toUpperCase()}). Poste no canal com #${specialistKey} p5 Nome.`);
      }
    } catch (e) {
      console.error("pickMedia:", e);
      await systemLog("error", "media.pick", e instanceof Error ? e.message : String(e)).catch(() => {});
    }
  }
  if (cog.askedMedia) {
    dynamicContext += freeLimitReached && !mediaPick
      ? `\n[MÍDIA] O limite de amostra gratuita já foi usado. Não envie outra prévia nem prometa. Responda ao pedido e explique com naturalidade que o catálogo completo está no VIP; informe preço e acesso somente se estiverem cadastrados.\n`
      : mediaPick
      ? `\n[MÍDIA] O lead pediu foto/vídeo. Você VAI enviar ${mediaPick.type === "photo" ? "uma foto" : "um vídeo"} logo depois desta mensagem. Escreva só 1 frase curta e provocante apresentando (ex.: um gostinho), sem dizer que não pode, sem falar de preço e sem descrever o conteúdo.\n`
      : `\n[MÍDIA] O lead pediu foto/vídeo, mas não há arquivo disponível agora. Não prometa envio. Avise brevemente e apresente o VIP apenas se houver interesse claro e dados reais da oferta.\n`;
  }

  // Estilo de venda (HOT/LINK HOT): prioridade sobre a persona gravada, que costuma sair fraca/evasiva
  if (specialistKey === "hot" || specialistKey === "linkhot") {
    dynamicContext += "\n" + HOT_STYLE;  }

  // Ordem do fluxo visual (Start → IA → Cognitive HOT, ou Start → Cognitive HOT → IA)
  const isHotSpec = specialistKey === "hot" || specialistKey === "linkhot";
  const flowMode = isHotSpec ? await getFlowMode(conv.botId) : DEFAULT_FLOW_MODE;
  const sessionUserTurns = sessionMessages.filter((m) => m.role === "user").length + 1;
  const cogOwnsTurn =
    isHotSpec &&
    flowMode.cogFirst &&
    sessionUserTurns <= COG_FIRST_MAX_TURNS &&
    COG_FIRST_INTENTS.includes(cog.intent) &&
    !cog.mustSell &&
    !cog.askedMedia &&
    cog.purchaseIntent < 6;
  if (cogOwnsTurn) mediaPick = null; // texto pronto não apresenta mídia

  const recentBotForCog = () => [...conv.messages].filter((m) => m.role === "assistant").slice(-5).map((m) => String(m.content));
  const cogReply = async () => {
    try {
      return await cognitiveHotReply(conv.botId ?? null, {
        intent: cog.intent, heat: newHeat, mustSell: cog.mustSell, technique: cog.technique, recentBot: recentBotForCog(), leadName: displayName, leadText: params.text,
      });
    } catch {
      return HOT_FALLBACKS[Math.floor(Math.random() * HOT_FALLBACKS.length)];
    }
  };

  let rawReply: string;
  if (cogOwnsTurn) {
    rawReply = await cogReply();
  } else {
    try {
      rawReply = await generateWithPersona(
        persona.systemPrompt + dynamicContext,
        history,
        params.text,
        { botId: conv.botId ?? params.botId ?? null, leadKey: conv.id }
      );
    } catch (e) {
      // Nunca deixa o lead esperando com "probleminha técnico": registra o erro e, no nicho HOT, o Cognitive HOT assume na hora
      // (se o nó estiver ligado no fluxo; senão, só após COG_AFTER_FAILS tentativas). Fora do HOT a mensagem volta para a fila.
      const em = e instanceof Error ? e.message : String(e);
      await systemLog("error", "gemini.fallback", em.slice(0, 200), { lead: conv.id }).catch(() => {});
      const takeover = isHotSpec && flowMode.cogConnected && (params.failedAttempts ?? 0) >= COG_AFTER_FAILS;
      if (takeover) {
        rawReply = await cogReply();
        await systemLog("warn", "cognitive-hot", `assumiu (IA falhou; intent=${cog.intent}, heat=${newHeat}, tentativas=${params.failedAttempts ?? 0})`, { lead: conv.id }).catch(() => {});
      } else {
        throw e;
      }
    }
  }

  const mustIncludeLink =
    specialistKey === "linkhot" &&
    cog.mustSell &&
    (cog.strategy === "close" || cog.strategy === "present_offer" || cog.purchaseIntent >= 7) &&
    !!(offer?.link && /^https?:\/\//i.test(offer.link) && !/site\.com/i.test(offer.link));

  const lastAssistantMsg = [...conv.messages].reverse().find((m) => m.role === "assistant");
  let pixOut: string | null = null;
  let paymentIdOut: string | null = null;
  let plansOut: PlanView[] | null = null;
  let finalReply = postProcessReply(
    rawReply,
    cog.recommendedLength,
    mustIncludeLink,
    offer?.link,
    lastAssistantMsg?.content
  );
  // Motor de humanização + guardrail de ancoragem/anti-repetição
  {
    const recentBot = [...conv.messages].filter((m) => m.role === "assistant").slice(-5).map((m) => String(m.content));
    const cleaned = humanizeText(finalReply, { leadName: displayName, maxChars: 600 });
    if (cleaned) finalReply = cleaned;
    const repeated = repeatsRecent(finalReply, recentBot, 0.72);
    const ungrounded = isHotSpec && !isGrounded(finalReply, params.text) && !cog.mustSell && !cog.askedMedia;
    if (repeated || ungrounded) {
      await systemLog("warn", "humanize", repeated ? "resposta repetida → cog" : "resposta sem âncora no lead → cog", { lead: conv.id }).catch(() => {});
      if (isHotSpec) {
        try {
          const alt = await cogReply();
          if (alt && !repeatsRecent(alt, recentBot, 0.72)) finalReply = humanizeText(alt, { leadName: displayName, maxChars: 600 }) || alt;
        } catch {}
      }
    }
  }

  // ===== GERAÇÃO DE PIX INTELIGENTE =====
  // LINK HOT prioriza o link do evento; PIX só se o lead pedir preço/pagamento
  // FREE FIRE / HOT / MKT usam PIX normalmente no fechamento
  const isLinkOnlyMode = specialistKey === "linkhot";
  // Contagem de mensagens do lead — evita PIX no 2º turn
  const userMsgCount = (conv.messages || []).filter((m) => m.role === "user").length + 1;
  const explicitBuy =
    cog.intent === "ready_to_buy" ||
    cog.intent === "ask_price" ||
    /\b(quanto\s+(custa|fica|sai|cobra|[ée]\s+(o\s+)?(valor|pre[cç]o|vip|acesso|pack|plano))|pre[cç]o|valor|pix|pagar|pago|comprar|compro|assinar|assino|entro\s+(no\s+)?vip)\b/i.test(params.text);
  // Só gera PIX se: pediu preço/compra OU (já conversou o bastante + heat alto + mustSell)
  // Lead condicionou ("sem foto sem pix", "manda foto antes") e há mídia para enviar: entrega a mídia primeiro,
  // em vez de empurrar um Pix com desconto maior.
  const mediaGate = !!mediaPick && cog.askedMedia && cog.intent !== "ready_to_buy" && cog.intent !== "ask_price";
  // Lead quente que já pediu para ver 3x (ou 2x sem ter mídia para mandar) deve ir para o Pix, não ficar sendo enrolado
  // Anti-spam de Pix: depois de enviar um Pix, gatilhos IMPLÍCITOS (pedidos repetidos, estágio "closing", heat alto)
  // só voltam a valer depois de um intervalo e de algumas mensagens do lead. Pedido EXPLÍCITO (preço/pix/comprar) sempre vale.
  const PIX_MSG = /br\.gov\.bcb\.pix|(^|\n)000201/;
  const allMsgs = conv.messages || [];
  let lastPixIdx = -1;
  for (let i = allMsgs.length - 1; i >= 0; i--) {
    if (allMsgs[i].role === "assistant" && PIX_MSG.test(String(allMsgs[i].content))) { lastPixIdx = i; break; }
  }
  const lastPixAt = lastPixIdx >= 0 ? new Date(allMsgs[lastPixIdx].createdAt as any).getTime() : 0;
  const userMsgsSincePix = lastPixIdx >= 0 ? allMsgs.slice(lastPixIdx + 1).filter((m) => m.role === "user").length + 1 : Infinity;
  const PIX_COOLDOWN_MS = 10 * 60_000;
  const MIN_USER_MSGS_AFTER_PIX = 4;
  const implicitAllowed = lastPixIdx < 0 || (Date.now() - lastPixAt >= PIX_COOLDOWN_MS && userMsgsSincePix >= MIN_USER_MSGS_AFTER_PIX);

  // Pedidos de mídia contam só os feitos DEPOIS do último Pix e só se a mensagem atual também pede (não dispara em "oi")
  const sinceBase = lastPixIdx >= 0 ? allMsgs.slice(lastPixIdx + 1) : allMsgs;
  const recentAsks = sinceBase.filter((m) => m.role === "user").slice(-8).filter((m) => detectMediaAsk(m.content).asked).length + (cog.askedMedia ? 1 : 0);
  const repeatedAsk = cog.askedMedia && newHeat >= 5 && (recentAsks >= 3 || (recentAsks >= 2 && !mediaPick));
  const shouldCreatePix =
    !isLinkOnlyMode &&
    !mediaGate &&
    !isComplaint &&
    (explicitBuy ||
      (implicitAllowed &&
        (repeatedAsk ||
          (cog.mustSell &&
            userMsgCount >= 5 &&
            newHeat >= 6 &&
            (cog.strategy === "close" || cog.purchaseIntent >= 8)))));

  const wantsResend = /\b(reenvia|reenviar|manda de novo|de novo|outro|novo pix|c[oó]digo|copia)\b/i.test(params.text);
  // Lead digita "já paguei" (em vez de clicar no botão): confere status real, nunca inventa confirmação
  const claimsPaid = /\b(j[aá]\s*paguei|paguei|pagamento\s+feito|pix\s+enviado|já\s+enviei)\b/i.test(params.text);
  if (claimsPaid && !shouldCreatePix) {
    const pending = await getPendingPayment(conv.id);
    if (pending?.status === "paid") {
      finalReply = "Pagamento confirmado ✅ Seu acesso já está liberado. Me diz o que você quer ver primeiro.";
      newStage = "won";
    } else if (pending) {
      finalReply = "Ainda não identifiquei o pagamento aqui. Assim que o banco confirmar eu libero automaticamente. Pode demorar alguns segundos.";
    } else {
      finalReply = "Não achei um Pix pendente nessa conversa. Me pede o valor de novo que eu gero um novo código pra você.";
    }
  } else if (shouldCreatePix) {
    const existing = await getPendingPayment(conv.id);
    const salesMode = (await getSalesCfg(rk)).mode;
    // Modo "IA": ignora botões e negocia entre mínimo e máximo; "manual": usa os botões criados
    const planButtons = existing || salesMode === "ai" ? [] : await listActivePlanButtons(rk);
    const lastWasPlans = /^(Escolhe o seu plano|Escolha o plano)/.test(lastAssistantMsg?.content || "");
    const pixHead = existing?.pixCode ? normalizePixCode(existing.pixCode).slice(0, 40) : "";
    const pixAlreadySent = !!pixHead && allMsgs.filter((m) => m.role === "assistant").slice(-6).some((m) => String(m.content).includes(pixHead));
    if (!existing && planButtons.length > 0 && lastWasPlans) {
      // menu de planos já está na tela: não repete, só responde
    } else if (existing && pixAlreadySent && !wantsResend) {
      finalReply = pick([
        "Seu Pix tá aí em cima 👆 É só copiar e colar no banco que eu libero na hora",
        "O Pix já tá na conversa 👆 Assim que cair eu te aviso",
        "Já te mandei o Pix, tá logo acima 👆 Qualquer problema me avisa",
      ]);
    } else if (!existing && planButtons.length > 0) {
      // Planos configurados: o lead escolhe no botão e o PIX sai em bloco no clique
      plansOut = planButtons;
      finalReply = buildPlansIntro(displayName, specialistKey);
    } else if (!existing) {
      // Prioridade: URL salva no painel (set-webhook) > env > localhost
      const { getSetting } = await import("./db");
      const storedUrl = await getSetting("app_public_url");
      const webhookBase =
        storedUrl ||
        process.env.NEXT_PUBLIC_APP_URL ||
        process.env.APP_URL ||
        "http://localhost:3000";

      const pay = await createPaymentForLead({
        conversationId: conv.id,
        telegramUserId: params.telegramUserId,
        chatId: params.chatId,
        specialistKey,
        displayName,
        heatLevel: newHeat,
        purchaseIntent: cog.purchaseIntent,
        stage: newStage,
        isObjectionMoney: cog.intent === "objection_money" || !!cog.forceDownsell,
        forceType: cog.forceDownsell ? "downsell" : undefined,
        webhookBaseUrl: webhookBase,
      });

      if (pay.ok) {
        await prisma.conversation.update({
          where: { id: conv.id },
          data: { lastPlanType: pay.planLabel || "base" },
        });
        const parts = await makePixParts(
          {
            conversationId: conv.id,
            botId: conv.botId,
            specialistKey,
            displayName,
            amount: pay.amount,
            planLabel: pay.planLabel,
            pixCode: pay.pixCode,
            timeoutMinutes: pay.timeoutMinutes,
          },
          { ai: true }
        );
        finalReply = parts.intro;
        pixOut = parts.pixCode;
        paymentIdOut = pay.payment.id;
        await registryFunnel("pix", conv, { amount: pay.amount, planLabel: pay.planLabel });
      } else {
        // Antes a resposta da IA prometia o Pix e nada era enviado
        finalReply = "Não consegui gerar o Pix agora. Me manda de novo daqui a pouquinho?";
        console.error("Falha ao gerar PIX:", pay.error);
      }
    } else if (existing.pixCode) {
      const remainingMin = existing.expiresAt
        ? Math.max(1, Math.round((existing.expiresAt.getTime() - Date.now()) / 60000))
        : 15;
      const parts = await makePixParts(
        {
          conversationId: conv.id,
          botId: conv.botId,
          specialistKey,
          displayName,
          amount: existing.amount,
          planLabel: existing.planLabel || "Acesso",
          pixCode: existing.pixCode,
          timeoutMinutes: remainingMin,
        },
        { ai: false }
      );
      finalReply = parts.intro;
      pixOut = parts.pixCode;
      paymentIdOut = existing.id;
    }
  }

  const assistantLog = pixOut ? `${finalReply}\n\n${pixOut}` : finalReply;
  await appendMessage(conv.id, "assistant", assistantLog);

  // Mídia: no máximo 1 por resposta, NUNCA junto de Pix/planos e nunca repetida para o mesmo lead
  const media = mediaPick && !pixOut && !plansOut ? mediaPick : null;

  return {
    text: finalReply,
    heatLevel: newHeat,
    stage: newStage,
    purchaseIntent: cog.purchaseIntent,
    media: media
      ? {
          type: media.type,
          fileId: media.fileId,
          localPath: media.localPath,
          caption: media.caption,
          mediaId: media.id,
          channelId: media.channelId,
          channelMsgId: media.channelMsgId,
        }
      : null,
    pixCode: pixOut,
    paymentId: paymentIdOut,
    plans: plansOut,
  };
}

export async function getInactiveConversations(minutesInactive = 45, maxFollowUps = 2) {
  const cutoff = new Date(Date.now() - minutesInactive * 60 * 1000);
  return prisma.conversation.findMany({
    where: {
      lastMessageAt: { lt: cutoff },
      followUpCount: { lt: maxFollowUps },
      stage: { notIn: ["won", "cold"] },
      messages: { some: {} },
    },
    include: {
      messages: { orderBy: { createdAt: "desc" }, take: 8 },
    },
    take: 15,
  });
}

export async function markFollowUpSent(conversationId: string) {
  await prisma.conversation.update({
    where: { id: conversationId },
    data: {
      followUpCount: { increment: 1 },
      lastFollowUpAt: new Date(),
      lastMessageAt: new Date(),
    },
  });
}

export async function listConversations(limit = 50) {
  return prisma.conversation.findMany({
    orderBy: { lastMessageAt: "desc" },
    take: limit,
    include: {
      messages: { orderBy: { createdAt: "asc" } },
      _count: { select: { messages: true } },
    },
  });
}

export async function getConversationById(id: string) {
  return prisma.conversation.findUnique({
    where: { id },
    include: {
      messages: { orderBy: { createdAt: "asc" } },
    },
  });
}


/** Apaga só as mensagens e reinicia estágio/heat da conversa. */
export async function clearConversationHistory(id: string) {
  await prisma.message.deleteMany({ where: { conversationId: id } });
  return prisma.conversation.update({
    where: { id },
    data: {
      stage: "opener",
      heatLevel: 1,
      techniquesUsed: "[]",
      followUpCount: 0,
      pixExpireCount: 0,
      lastMessageAt: new Date(),
    },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
}

/** Apaga a conversa inteira (mensagens em cascade). */
export async function deleteConversation(id: string) {
  await prisma.conversation.delete({ where: { id } });
  return true;
}

/** Apaga histórico de TODAS as conversas (mantém leads/registros vazios reiniciados). */
export async function clearAllConversationHistories() {
  await prisma.message.deleteMany({});
  await prisma.conversation.updateMany({
    data: {
      stage: "opener",
      heatLevel: 1,
      techniquesUsed: "[]",
      followUpCount: 0,
      pixExpireCount: 0,
      lastMessageAt: new Date(),
    },
  });
  return true;
}
