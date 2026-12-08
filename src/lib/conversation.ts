/**
 * Motor de conversa — orquestração.
 * Persistência: conversation-repo | Recepção: conversation-start | Contratos: conversation-types
 */
import { prisma } from "./db";
import { generateWithPersona } from "./gemini";
import { getPersona, getActiveSpecialistKey, SpecialistKey } from "./agents";
import { pickMedia, countMedia } from "./media";
import { detectMediaAsk, isComplaint as detectComplaint, isPriceAsk, isPlanAsk, isAccessAsk, isVipMention, isAskAi, isBuySignal, isResendAsk, isPaidClaim, DIRECT_QUESTION_INTENTS } from "./intent";
import { runtimeKey, activeScope, cfgKey } from "./scope";
import {
  analyzeMessage,
  buildCognitiveInstruction,
  buildContextPack,
  parseTechniquesUsed,
  appendTechnique,
  Technique,
} from "./cognitive";
import { enforcePrecision, enforceRealContext, isGrounded as precisionGrounded } from "./precision-gate";
import { realContextBlock } from "./real-context";
import { funnelStep } from "./funnel";
import { salesPsychology } from "./sales-psychology";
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
import { newTracer } from "./trace";
import { getSalesCfg } from "./sales";
import { listActivePlanButtons, listContextualPlanButtons, buildPlansIntro, type PlanView } from "./plan-buttons";
import { getSentMediaIds } from "./delivery";
import { getLeadProfile, saveLeadProfile, updateProfile, profileFacts } from "./lead-profile";
import { inferGender, buildDisplayName, genderLabel } from "./identity";

const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

export type { ConversationStage, IncomingMessageParams, ReplyResult, MediaOut, ConversationMeta } from "./conversation-types";
export {
  getOrCreateConversation,
  setLeadBlocked,
  appendMessage,
  appendMediaEvent,
  getInactiveConversations,
  markFollowUpSent,
  listConversations,
  getConversationById,
  clearConversationHistory,
  deleteConversation,
  clearAllConversationHistories,
} from "./conversation-repo";
import { getOrCreateConversation, appendMessage } from "./conversation-repo";
import { processStartMessage } from "./conversation-start";
import type { IncomingMessageParams, ReplyResult, ConversationStage } from "./conversation-types";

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
  // compara por radical sem acento (conteúdos ≈ conteúdo, quanto ≈ quanta)
  const stem = (w: string) => w.normalize("NFD").replace(/[\u0300-\u036f]/g, "").slice(0, 5);
  const r = reply.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const hits = lead.filter((w) => r.includes(stem(w))).length;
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
    if (isPriceAsk(u)) asked.push("preço");
    if (detectMediaAsk(u).asked) asked.push("mídia");
    if (isVipMention(u)) asked.push("vip/pix");
    if (isAskAi(u)) asked.push("se é IA");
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

export async function handleIncomingMessage(params: IncomingMessageParams): Promise<ReplyResult> {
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

  // ===== /start — delegado ao módulo de recepção =====
  if (params.isStart || params.text.trim() === "/start") {
    return processStartMessage({
      conv,
      specialistKey,
      persona,
      displayName,
      gender,
    });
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
  // Todo o restante do turno (memória, anti-repetição, Pix, recentBot) enxerga só a sessão atual.
  conv.messages = sessionMessages;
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
  const isComplaint = cog.intent === "complaint" || detectComplaint(params.text);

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
[VENDA] NÃO invente link, preço nem Pix. O sistema envia planos/Pix só quando o lead pedir. Após pagar, o lead recebe os Entregáveis configurados.
`;
  }

  dynamicContext += offer && offer.isActive && String(offer.description || "").trim()
    ? `\n[CONTEÚDO DO VIP]\nSe perguntarem o que tem no VIP, responda com isto (sem inventar além): ${String(offer.description).slice(0, 600)}\n`
    : `\n[CONTEÚDO DO VIP]\nDetalhes não cadastrados: se perguntarem o que tem, responda de forma geral (conteúdo +18 exclusivo, fotos e vídeos) SEM inventar quantidades, nomes de pack ou promessas, e pergunte o que ele curte.\n`;
  dynamicContext += buildSessionMemory(
    [...(conv.messages || []).map((m) => ({ role: m.role, content: String(m.content) })), { role: "user", content: params.text }]
  );
  dynamicContext += `\n[OBRIGATÓRIO]\nA resposta DEVE reagir ao conteúdo literal da última mensagem do lead ("${params.text.slice(0, 160).replace(/"/g, "'")}"). Se ele perguntou idade, nome, preferência, valor, condição ou fantasia, responda isso NA PRIMEIRA FRASE. Proibido ignorar a pergunta e pular para PIX/VIP. Proibido resposta genérica que serviria para qualquer lead.\n`;

  dynamicContext += `
[PIPELINE DE VENDA — SIGA A ETAPA]
Stage atual: ${newStage} | Heat: ${newHeat}/10 | Estratégia: ${cog.strategy}
1. opener/teasing → saudação + provocação leve + reagir ao que ele disse
2. desire → esquentar no contexto dele + amostra se houver
3. closing → o SISTEMA envia menu/PIX quando o lead pedir preço/pix/comprar; você NÃO inventa valor nem código
Textos: 1-2 frases curtas. Proibido inventar R$, Pix ou “só hoje”.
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
  // Funil ativo (HOT): gancho → amostra → oferta, sem depender do lead pedir
  const PIX_OR_PLANS = /br\.gov\.bcb\.pix|(^|\n)000201|^(Escolhe o seu plano|Escolha o plano)/;
  const sentSample = specialistKey === "hot" ? (await getSentMediaIds(conv.id).catch(() => [])) : [];
  let funnel = funnelStep({
    userTurns: 0, sampleSent: true, sampleAvailable: false, offerSent: true, blocked: true,
  });
  if (specialistKey === "hot") {
    const mediaCount = await countMedia(mediaKeys, conv.botId).catch(() => ({ inKeys: 0, inBot: 0 }));
    funnel = funnelStep({
      userTurns: sessionMessages.filter((m) => m.role === "user").length + 1,
      sampleSent: sentSample.length > 0,
      sampleAvailable: mediaCount.inKeys + mediaCount.inBot > 0,
      offerSent: sessionMessages.some((m) => m.role === "assistant" && PIX_OR_PLANS.test(String(m.content))),
      blocked: isComplaint || ["complaint", "ask_ai", "objection_later", "objection_trust", "objection_other"].includes(cog.intent),
    });
  }
  const FREE_MEDIA_PER_LEAD = 1; // prévia grátis: 1 por lead; depois disso só no VIP (Pix)
  let freeLimitReached = false;
  let mediaPick: Awaited<ReturnType<typeof pickMedia>> = null;
  const psychEarly = salesPsychology({
    userTurns: sessionMessages.filter((m) => m.role === "user").length + 1,
    heat: newHeat,
    intent: String(cog.intent),
    askedMedia: !!cog.askedMedia,
    sampleSent: sentSample.length > 0,
    sampleAvailable: true,
    offerAlreadySent: sessionMessages.some((m) => m.role === "assistant" && PIX_OR_PLANS.test(String(m.content))),
    explicitBuy: cog.intent === "ready_to_buy" || cog.intent === "ask_price",
    isComplaint,
    isAskAi: cog.intent === "ask_ai",
    paidClaim: false,
  });
  if (cog.askedMedia || funnel.sendSample || psychEarly.sendMedia || (cog.shouldSendMedia && newHeat >= 6 && cog.purchaseIntent >= 7)) {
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
      ? `\n[MÍDIA] O lead pediu foto/vídeo. Você VAI enviar ${mediaPick.type === "photo" ? "uma foto" : "um vídeo"} logo depois desta mensagem. Escreva só 1 frase curta e provocante (ex.: um gostinho). PROIBIDO escrever [MÍDIA], nome de arquivo, .jpg, .mp4 ou qualquer tag técnica. Sem preço, sem descrever o conteúdo.\n`
      : `\n[MÍDIA] O lead pediu foto/vídeo, mas não há arquivo disponível agora. Não prometa envio. Avise brevemente e apresente o VIP apenas se houver interesse claro e dados reais da oferta.\n`;
  }

  // Estilo de venda (HOT/LINK HOT): prioridade sobre a persona gravada, que costuma sair fraca/evasiva
  if (specialistKey === "hot" || specialistKey === "linkhot") {
    dynamicContext += "\n" + HOT_STYLE;  }

  // Context pack compacto (fatos + âncora) — depois de mediaPick resolvido
  {
    const recentUserTxt = sessionMessages.filter((m) => m.role === "user").map((m) => m.content);
    const recentBotTxt = sessionMessages.filter((m) => m.role === "assistant").map((m) => m.content);
    // Perfil persistente (sobrevive ao /start): nunca derruba a resposta se falhar
    let profileLine = "";
    try {
      const prof = updateProfile(await getLeadProfile(conv.botId, params.telegramUserId), params.text, { intent: cog.intent, askedMedia: !!cog.askedMedia });
      profileLine = profileFacts(prof);
      void saveLeadProfile(conv.botId, params.telegramUserId, prof);
    } catch {}
    dynamicContext += "\n" + buildContextPack({
      profile: profileLine,
      leadText: params.text,
      recentUser: recentUserTxt,
      recentBot: recentBotTxt,
      heat: newHeat,
      stage: newStage,
      purchaseIntent: cog.purchaseIntent,
      askedMedia: !!cog.askedMedia,
      mediaAvailable: !!mediaPick,
    });
    // Contexto Real: tipo da fala do lead (pergunta/resposta) + pergunta aberta do bot
    dynamicContext += "\n" + realContextBlock(params.text, recentBotTxt[recentBotTxt.length - 1]);
    if (funnel.hint) dynamicContext += "\n" + funnel.hint + "\n";
    dynamicContext += `\n[PSICOLOGIA DE VENDA] fase=${psychEarly.phase} readiness=${psychEarly.readiness}/10\n${psychEarly.humanBeat}\n`;
    if (psychEarly.softTeaseVip) dynamicContext += "\n[TEASE VIP] Pode mencionar o VIP/conteúdo sem citar preço nem Pix.\n";
  }

  // Ordem do fluxo visual (Start → IA → Cognitive HOT, ou Start → Cognitive HOT → IA)
  const isHotSpec = specialistKey === "hot" || specialistKey === "linkhot";
  const flowMode = isHotSpec ? await getFlowMode(conv.botId) : DEFAULT_FLOW_MODE;
  const sessionUserTurns = sessionMessages.filter((m) => m.role === "user").length + 1;
  // Cognitive HOT = ÚLTIMA opção: só entra depois que TODAS as APIs × chats (7×4), precisão e contexto falharem.
  const COG_ONLY_LAST_RESORT = true;
  const cogOwnsTurn =
    !COG_ONLY_LAST_RESORT &&
    isHotSpec &&
    flowMode.cogFirst &&
    sessionUserTurns <= COG_FIRST_MAX_TURNS &&
    COG_FIRST_INTENTS.includes(cog.intent) &&
    !cog.mustSell &&
    !cog.askedMedia &&
    !funnel.sendSample &&
    !funnel.forceOffer &&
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

  const T = newTracer({ leadId: conv.id, botId: conv.botId ?? null });
  const snip = (t: string, n = 70) => String(t || "").replace(/\s+/g, " ").slice(0, n);
  T.add("cognitive", "analise", {
    detail: `intent=${cog.intent} estrategia=${cog.strategy} tecnica=${cog.technique} calor ${conv.heatLevel}→${newHeat}`,
    data: {
      lead_texto: params.text, intent: cog.intent, estrategia: cog.strategy, tecnica: cog.technique, heat_antes: conv.heatLevel, heat_depois: newHeat,
      heat_delta: cog.heatDelta, stage_antes: conv.stage, stage_depois: newStage, intencao_compra: cog.purchaseIntent, deve_vender: cog.mustSell,
      pediu_midia: !!cog.askedMedia, reclamacao: isComplaint, especialista: specialistKey, turno_sessao: sessionUserTurns, flow_cog_primeiro: !!flowMode.cogFirst, flow_cog_conectado: !!flowMode.cogConnected,
    },
  });
  T.add("funnel", funnel.phase, { detail: `turno=${sessionUserTurns} intent=${cog.intent} heat=${newHeat} stage=${newStage} amostra=${funnel.sendSample} oferta=${funnel.forceOffer} cogDono=${cogOwnsTurn} lead="${snip(params.text)}"`, data: { amostra: funnel.sendSample, oferta: funnel.forceOffer, cog_dono: cogOwnsTurn } });
  T.add("media", "decisao", {
    detail: `pediu=${!!cog.askedMedia} escolhida=${!!mediaPick} limite=${freeLimitReached}`,
    data: { pediu: !!cog.askedMedia, enviou: !!mediaPick, tipo: mediaPick?.type ?? null, limite: freeLimitReached, funil_amostra: funnel.sendSample, motivo: mediaPick ? "ok" : cog.askedMedia ? (freeLimitReached ? "limite_amostra" : "sem_midia_disponivel") : "nao_pedida" },
  });
  let rawReply: string;
  let usedCog = false; // resposta pronta do Cognitive HOT: não passa por reescrita via IA (já é contextual e a IA pode estar fora)
  const tIa = Date.now();
  if (cogOwnsTurn) {
    usedCog = true;
    rawReply = await cogReply();
  } else {
    try {
      rawReply = await generateWithPersona(
        persona.systemPrompt + dynamicContext,
        history,
        params.text,
        { botId: conv.botId ?? params.botId ?? null, leadKey: conv.id, exhaustive: false, budgetMs: 28_000 }
      );
    } catch (e) {
      // Nunca deixa o lead esperando com "probleminha técnico": registra o erro e, no nicho HOT, o Cognitive HOT assume na hora
      // (se o nó estiver ligado no fluxo; senão, só após COG_AFTER_FAILS tentativas). Fora do HOT a mensagem volta para a fila.
      const em = e instanceof Error ? e.message : String(e);
      await systemLog("error", "gemini.fallback", em.slice(0, 200), { lead: conv.id }).catch(() => {});
      // HOT + cog ligado: assume imediatamente (sem esperar 2–3 min de retries; lead sempre responde)
      if (isHotSpec && flowMode.cogConnected) {
        usedCog = true;
        rawReply = await cogReply();
        await systemLog("warn", "cognitive-hot", `assumiu (IA falhou; intent=${cog.intent}, heat=${newHeat}, tentativas=${params.failedAttempts ?? 0})`, { lead: conv.id }).catch(() => {});
      } else {
        T.add("reply", "erro", { ok: false, ms: Date.now() - tIa, detail: em.slice(0, 160), data: { erro: em.slice(0, 500) } });
        await T.flush();
        throw e;
      }
    }
  }
  T.add("reply", usedCog ? "cog" : "ia", { ms: Date.now() - tIa, detail: `bruta="${snip(rawReply)}"`, data: { bruta: rawReply, origem: usedCog ? "cog" : "ia", ia_falhou_e_cog_assumiu: usedCog && !cogOwnsTurn } });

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
  if (finalReply !== rawReply) T.add("humanize", "posprocesso", { detail: `de="${snip(rawReply, 50)}" para="${snip(finalReply, 50)}"`, data: { antes: rawReply, depois: finalReply, link_obrigatorio: mustIncludeLink } });
  // Motor de humanização + guardrail de ancoragem/anti-repetição
  {
    const recentBot = [...conv.messages].filter((m) => m.role === "assistant").slice(-5).map((m) => String(m.content));
    const cleaned = humanizeText(finalReply, { leadName: displayName, maxChars: 220 });
    if (cleaned && cleaned !== finalReply) T.add("humanize", "limpeza", { detail: `de="${snip(finalReply, 50)}" para="${snip(cleaned, 50)}"`, data: { antes: finalReply, depois: cleaned } });
    if (cleaned) finalReply = cleaned;
    // No máximo 1 reescrita IA por turno (precision OU real-context) — evita timeout/503 no webhook
    if ((isHotSpec || specialistKey === "mkt") && !usedCog) {
      const before = finalReply;
      const tPrec = Date.now();
      finalReply = await enforcePrecision({
        reply: finalReply,
        leadText: params.text,
        systemPrompt: persona.systemPrompt + "\n" + (isHotSpec ? HOT_STYLE : ""),
        botId: conv.botId ?? null,
        leadKey: conv.id,
        leadName: displayName,
      });
      const precisionChanged = finalReply !== before;
      T.add("precision", precisionChanged ? "reescreveu" : "ok", { ms: Date.now() - tPrec, detail: precisionChanged ? `de="${snip(before, 50)}" para="${snip(finalReply, 50)}"` : null, data: { ancorada_no_lead: precisionGrounded(before, params.text), antes: before, depois: finalReply } });
      // real-context só se precision não reescreveu (orçamento de latência)
      if (!precisionChanged) {
        const beforeRc = finalReply;
        const tRc = Date.now();
        finalReply = await enforceRealContext({
          reply: finalReply,
          leadText: params.text,
          lastBotText: recentBot[recentBot.length - 1],
          systemPrompt: persona.systemPrompt + "\n" + (isHotSpec ? HOT_STYLE : ""),
          botId: conv.botId ?? null,
          leadKey: conv.id,
          leadName: displayName,
        });
        T.add("realctx", finalReply !== beforeRc ? "reescreveu" : "ok", { ms: Date.now() - tRc, detail: finalReply !== beforeRc ? `de="${snip(beforeRc, 50)}" para="${snip(finalReply, 50)}"` : null, data: { pergunta_do_bot: recentBot[recentBot.length - 1] ?? null, antes: beforeRc, depois: finalReply } });
      } else {
        T.add("realctx", "skipped_after_precision", { detail: "1 reescrita já feita neste turno" });
      }
    }
    const repeated = repeatsRecent(finalReply, recentBot, 0.72);
    // Pergunta direta (conteúdo/preço/IA/objeção): nunca troca a resposta da IA por fala pronta do plano B
    const directQuestion = DIRECT_QUESTION_INTENTS.includes(cog.intent);
    const ungrounded = isHotSpec && !isGrounded(finalReply, params.text) && !cog.mustSell && !cog.askedMedia && !directQuestion;
    if (repeated || ungrounded) {
      await systemLog("warn", "humanize", repeated ? "resposta repetida → cog" : "resposta sem âncora no lead → cog", { lead: conv.id }).catch(() => {});
      T.add("humanize", repeated ? "repetida" : "sem_ancora", { ok: false, detail: `resposta="${snip(finalReply, 60)}" lead="${snip(params.text, 50)}"`, data: { resposta: finalReply, lead_texto: params.text, recentes_do_bot: recentBot } });
      if (isHotSpec) {
        try {
          const alt = await cogReply();
          if (alt && !repeatsRecent(alt, recentBot, 0.72)) {
            finalReply = humanizeText(alt, { leadName: displayName, maxChars: 220 }) || alt;
            T.add("cognitive", "substituiu_resposta", { detail: `motivo=${repeated ? "repetida" : "sem_ancora"} nova="${snip(finalReply, 60)}"`, data: { motivo: repeated ? "repetida" : "sem_ancora", nova: finalReply } });
          }
        } catch {}
      }
    }
  }

  // Auditoria de contexto: a resposta final está ancorada no lead e não repete o bot?
  T.add("context", "final", {
    ok: isGrounded(finalReply, params.text) && !repeatsRecent(finalReply, [...conv.messages].filter((m) => m.role === "assistant").slice(-5).map((m) => String(m.content)), 0.72),
    detail: `lead="${snip(params.text, 60)}" resposta="${snip(finalReply, 60)}" origem=${usedCog ? "cog" : "ia"}`,
    data: { lead_texto: params.text, resposta: finalReply, origem: usedCog ? "cog" : "ia", chars: finalReply.length },
  });
  await T.flush();

  // ===== GERAÇÃO DE PIX INTELIGENTE =====
  // LINK HOT prioriza o link do evento; PIX só se o lead pedir preço/pagamento
  // FREE FIRE / HOT / MKT usam PIX normalmente no fechamento
  const isLinkOnlyMode = specialistKey === "linkhot";
  // Contagem de mensagens do lead — evita PIX no 2º turn
  const userMsgCount = (conv.messages || []).filter((m) => m.role === "user").length + 1;
  // PIX/planos SÓ com pedido explícito (preço, pix, comprar, assinar, ready_to_buy, ask_price).
  // Nunca por heat, mustSell, funil forceOffer, pedido de mídia repetido ou turno automático.
  const wantsPlans = isPlanAsk(params.text) || isPriceAsk(params.text) || isBuySignal(params.text) || isAccessAsk(params.text);
  const explicitBuy =
    cog.intent === "ready_to_buy" ||
    cog.intent === "ask_price" ||
    wantsPlans;
  // Mídia primeiro só se NÃO for compra explícita
  const mediaGate = !!mediaPick && cog.askedMedia && !explicitBuy;
  const PIX_MSG = /br\.gov\.bcb\.pix|(^|\n)000201/;
  const allMsgs = conv.messages || [];
  let lastPixIdx = -1;
  for (let i = allMsgs.length - 1; i >= 0; i--) {
    if (allMsgs[i].role === "assistant" && PIX_MSG.test(String(allMsgs[i].content))) { lastPixIdx = i; break; }
  }
  const claimsPaidEarly = isPaidClaim(params.text);
  const shouldCreatePix =
    !isLinkOnlyMode &&
    !mediaGate &&
    !isComplaint &&
    !claimsPaidEarly &&
    explicitBuy;

  T.add("pix", "decisao", {
    detail: `gerar=${shouldCreatePix} compra_explicita=${explicitBuy}`,
    data: {
      gerar: shouldCreatePix, compra_explicita: explicitBuy, oferta_forcada: false, pedido_repetido: false, implicito_permitido: false,
      bloqueado_por_midia: mediaGate, reclamacao: isComplaint, modo_link: isLinkOnlyMode, msgs_lead: userMsgCount,
      deve_vender: cog.mustSell, estrategia: cog.strategy, heat: newHeat,
    },
  });
  const wantsResend = isResendAsk(params.text);
  // Lead digita "já paguei" (em vez de clicar no botão): confere status real, nunca inventa confirmação
  const claimsPaid = isPaidClaim(params.text);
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
    // Menu contextual: painel se houver botões; senão catálogo MVP (100+) alinhado ao texto do lead.
    // Modo "ai" sem botões no painel ainda pode oferecer menu contextual no MVP de testes reais.
    const leadTextsForPlans = allMsgs.filter((m) => m.role === "user").slice(-12).map((m) => String(m.content));
    const fromDb = salesMode === "manual" ? await listActivePlanButtons(rk) : [];
    // Modo IA (ou manual com <3 botões): catálogo contextual 3–5 planos
    const planButtons = existing
      ? []
      : fromDb.length >= 3
        ? fromDb.slice(0, 5)
        : await listContextualPlanButtons(rk, leadTextsForPlans);
    const lastWasPlans = /^(Escolhe o seu plano|Escolha o plano)/.test(lastAssistantMsg?.content || "");
    const pixHead = existing?.pixCode ? normalizePixCode(existing.pixCode).slice(0, 40) : "";
    const pixAlreadySent = !!pixHead && allMsgs.filter((m) => m.role === "assistant").slice(-6).some((m) => String(m.content).includes(pixHead));
    // Se o lead pediu planos de novo, reenvia o menu (não fica só na conversa)
    if (!existing && planButtons.length > 0 && lastWasPlans && !wantsPlans) {
      // menu já na tela e lead não pediu de novo
    } else if (existing && pixAlreadySent && !wantsResend) {
      finalReply = pick([
        "Seu Pix tá aí em cima 👆 É só copiar e colar no banco que eu libero na hora",
        "O Pix já tá na conversa 👆 Assim que cair eu te aviso",
        "Já te mandei o Pix, tá logo acima 👆 Qualquer problema me avisa",
      ]);
    } else if (!existing && planButtons.length > 0) {
      // Planos configurados/catálogo: lead escolhe no botão → PIX no clique
      plansOut = planButtons;
      finalReply = buildPlansIntro(displayName, specialistKey);
      newStage = "closing";
      T.add("plans", "menu", { detail: `${planButtons.length} botão(ões)`, data: { planos: planButtons.map((p) => ({ label: p.label, preco: p.price })), texto: finalReply } });
    } else if (!existing) {
      // Prioridade: URL salva no painel (set-webhook) > env > localhost
      const { getSetting } = await import("./db");
      const storedUrl = await getSetting("app_public_url");
      const webhookBase =
        storedUrl ||
        process.env.NEXT_PUBLIC_APP_URL ||
        process.env.APP_URL ||
        "http://localhost:3000";

      const tPay = Date.now();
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
        newStage = "closing";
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
        T.add("pix", "gerado", { ms: Date.now() - tPay, detail: `valor=${pay.amount} plano=${pay.planLabel}`, data: { valor: pay.amount, plano: pay.planLabel, expira_min: pay.timeoutMinutes, pagamento: pay.payment.id, intro: parts.intro } });
        await registryFunnel("pix", conv, { amount: pay.amount, planLabel: pay.planLabel });
      } else {
        // Antes a resposta da IA prometia o Pix e nada era enviado
        finalReply = "Não consegui gerar o Pix agora. Me manda de novo daqui a pouquinho?";
        T.add("pix", "falhou", { ok: false, ms: Date.now() - tPay, detail: String(pay.error || "erro").slice(0, 300), data: { erro: String(pay.error || "") } });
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
  T.add("reply", "pronta", {
    ms: T.elapsed(),
    detail: `turno gerado em ${T.elapsed()}ms texto="${snip(finalReply, 60)}"`,
    data: { texto_final: finalReply, chars: finalReply.length, pix: !!pixOut, planos: !!plansOut, midia: !!(mediaPick && !pixOut && !plansOut), origem: usedCog ? "cog" : "ia", stage: newStage, heat: newHeat },
  });
  await T.flush();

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

