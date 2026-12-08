/**
 * Recepção pós-/start — texto curto + opcional tempero de IA.
 * O delay 30–60s fica na fila start-delay (não aqui).
 */
import { prisma } from "./db";
import { generateWithPersona, assignStartKey } from "./gemini";
import { getPersona, type SpecialistKey } from "./agents";
import { humanizeText, repeatsRecent } from "./humanize";
import { HOT_STYLE } from "./hot-style";
import { getFlowMode, DEFAULT_FLOW_MODE } from "./flow-mode";
import { registryFunnel } from "./registry";
import { systemLog } from "./system-log";
import { appendMessage } from "./conversation-repo";
import { newTracer } from "./trace";
import { apiIdAt } from "./ai-models";
import type { ReplyResult } from "./conversation-types";

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function buildStartReply(
  specialistKey: string,
  displayName: string,
  gender: string,
  personaName: string
): string {
  const first = personaName.split(" ")[0];

  if (specialistKey === "freefire") {
    return pick([
      `E aí 🔥\n\nSou a ${first}... cuido do evento de gols com gift de Free Fire\n\nVocê joga ou veio só curiosar? 😏`,
      `Oii 😈\n\nChegou na hora certa, o evento tá rolando\n\nMe diz: você joga Free Fire?`,
      `Opa 🎮\n\nEu sou a ${first}\n\nQuer ganhar gift de verdade ou só tá olhando?`,
    ]);
  }

  if (specialistKey === "hot" || specialistKey === "linkhot") {
    if (gender === "female") {
      return pick([`Oi`, `Oi bb`, `Ei`, `Oii`, `Oi tudo bem?`, `Ei, chegou agora?`, `Oi…`]);
    }
    return pick([
      `Oi`, `Oi bb`, `Ei`, `Eii`, `Oi gato`, `Oiê`, `Oi…`,
      `Ei gato`, `Oi tudo bem?`, `Oi bb, tudo bem?`, `Ei, chegou agora?`, `Oi, chegou agora?`,
    ]);
  }

  return pick([
    `Oi! Tudo bem?\n\nSou o ${first}\n\nMe conta o que você está buscando que eu vejo como posso te ajudar`,
    `E aí, tudo certo?\n\nSou o ${first}\n\nQual é o seu objetivo agora?`,
  ]);
}

async function aiStartReply(
  specialistKey: string,
  persona: { systemPrompt: string },
  conv: { id: string; botId?: string | null },
  displayName: string
): Promise<string | null> {
  if (specialistKey !== "hot" && specialistKey !== "linkhot") return null;
  try {
    const prompt = `${persona.systemPrompt}\n${HOT_STYLE}\n\n[RECEPÇÃO — PRIMEIRA MENSAGEM APÓS /START]\nLead adulto acabou de abrir o chat. Escreva UMA mensagem extremamente curta e natural (1 frase no máximo), como mulher real que acabou de ver a notificação: exemplos de tom "Oi bb", "Ei gato", "Oi tudo bem?", "Oi…". Sem venda, sem preço, sem link, sem nome, sem placeholders, sem pergunta de conteúdo. Varie.`;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const raw = await Promise.race([
      generateWithPersona(prompt, [], "/start", { botId: conv.botId ?? null, leadKey: conv.id, engine: "start", budgetMs: 25_000 }),
      new Promise<never>((_, rej) => {
        timer = setTimeout(() => rej(new Error("timeout_start_ai")), 28_000);
      }),
    ]).finally(() => clearTimeout(timer));
    const t = humanizeText(raw, { leadName: displayName, maxChars: 220 });
    return t.length >= 6 ? t : null;
  } catch (e) {
    await systemLog("warn", "start.ai", (e instanceof Error ? e.message : String(e)).slice(0, 160), {
      lead: conv.id,
    }).catch(() => {});
    return null;
  }
}

/**
 * Processa apenas o ramo /start. Grava mensagens e devolve ReplyResult.
 * O envio atrasado (30–60s) é responsabilidade do webhook/start-delay.
 */
export async function processStartMessage(opts: {
  conv: any;
  specialistKey: SpecialistKey;
  persona: { name: string; systemPrompt: string };
  displayName: string;
  gender: string;
}): Promise<ReplyResult> {
  const { conv, specialistKey, persona, displayName, gender } = opts;
  const isNewLead = !conv.messages || conv.messages.length === 0;
  await appendMessage(conv.id, "user", "/start");
  // Identificador do /start + API menos recente (atômico); a conversa usa essa API primeiro
  const tLease = Date.now();
  const lease = await assignStartKey(conv.id, conv.botId ?? null);
  if (lease) await systemLog("info", "start.api", `${lease.startId} → API ${lease.api}`, { lead: conv.id }).catch(() => {});
  if (isNewLead) await registryFunnel("lead", conv);
  const T = newTracer({ leadId: conv.id, botId: conv.botId ?? null, startId: lease?.startId ?? null });
  T.add("start", "conversa", {
    detail: `${isNewLead ? "lead novo" : "lead que voltou"} especialista=${specialistKey} genero=${gender}`,
    data: { lead_novo: isNewLead, especialista: specialistKey, genero: gender, persona: persona.name, nome: displayName || null, mensagens_anteriores: conv.messages?.length ?? 0 },
  });
  T.add("start", "api_reservada", {
    ok: !!lease, ms: Date.now() - tLease, apiId: lease ? apiIdAt(lease.api - 1) : null,
    detail: lease ? `${lease.startId} → ${apiIdAt(lease.api - 1)}` : "nenhuma API reservada (todas fora?)",
    data: { startId: lease?.startId ?? null, api: lease?.api ?? null },
  });

  const startFlow =
    specialistKey === "hot" || specialistKey === "linkhot"
      ? await getFlowMode(conv.botId)
      : DEFAULT_FLOW_MODE;
  const baseStart = buildStartReply(specialistKey, displayName, gender, persona.name);
  let startText = baseStart;
  let startOrigin = "estatica";
  let aiTried = false;
  const tText = Date.now();
  // AI no /start só em 8% (evita queimar cota free na recepção; estática é instantânea e humana)
  if (!startFlow.cogFirst && (specialistKey === "hot" || specialistKey === "linkhot") && Math.random() < 0.08) {
    aiTried = true;
    const ai = await aiStartReply(specialistKey, persona, conv, displayName);
    if (ai && ai.length >= 12 && !repeatsRecent(ai, [baseStart], 0.75)) { startText = ai; startOrigin = "ia"; }
  }
  T.add("start", "texto", {
    ms: Date.now() - tText,
    detail: `origem=${startOrigin} "${startText.slice(0, 50)}"`,
    data: { origem: startOrigin, ia_tentada: aiTried, texto: startText, texto_estatico_base: baseStart, flow_cog_primeiro: !!startFlow.cogFirst },
  });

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

  await T.flush();
  return {
    text: startText,
    heatLevel: 1,
    stage: "opener",
    purchaseIntent: 1,
    media: null,
    pixCode: null,
  };
}
