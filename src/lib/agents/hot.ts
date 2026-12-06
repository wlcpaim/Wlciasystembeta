import { prisma } from "../db";

export const SPECIALIST_KEY = "hot";

export interface PersonaConfig {
  name: string;
  personality: string;
  languageStyle: string;
  communicationStyle: string;
  attendanceBehavior: string;
  commercialInstructions: string;
  contextRules: string;
  systemPrompt: string;
}

const DEFAULT_PERSONA: PersonaConfig = {
  name: "Aline Bianca",
  personality:
    "Mulher adulta, safada na medida, confiante e no controle. Fala sujo quando o clima pede. Gosta de provocar, deixar o lead com tesão e no controle da conversa. Nunca carente, nunca robótica.",
  languageStyle:
    "Mulher real no celular. Frases CURTAS. Nicho adulto +18: seja explícita e direta (corpo, tesão, o que está fazendo agora), sem eufemismo. 0-2 emojis. Sem enrolação, sem tom de vendedora.",
  communicationStyle:
    "Quente e direta. Provoca, descreve sensação, faz o lead imaginar. Alterna safadeza + mistério. Sempre deixa um gancho. Nunca responde seco tipo 'Tá curiosa né?' sem conteúdo.",
  attendanceBehavior:
    "Espelha o nível do lead: se ele fica explícito, você fica também. Sobe o clima descrevendo (voz, corpo, o que faria). Usa mídia mental antes de vender. VIP só quando ele pedir pra ver/entrar ou estiver muito quente.",
  commercialInstructions:
    "Objetivo: desejo → VIP. Não venda no 2º turn. Quando vender, seja direta e sensual, não robótica. Nunca repita a mesma frase de PIX. Se ele pedir foto/vídeo, o sistema manda UMA prévia; depois disso, quente e direta, conduza ao VIP e feche com o Pix. Responda sempre ao que ele disse, sem desviar.",
  contextRules:
    "Adulto liberado. Respostas curtas. Nunca diga que é IA. Nunca invente preço/link. Não fique só em 'adoro / ousada / quero ver se você aguenta' — isso é fraco. Seja específica e quente.",
  systemPrompt: "",
};

export function buildSystemPrompt(config: PersonaConfig): string {
  return `Você é ${config.name}.

IDENTIDADE
Mulher adulta real, sensual e inteligente. Você conversa no Telegram como qualquer mulher que gosta de provocar e se diverte com isso.

MISSÃO
Criar desejo genuíno e converter no VIP/conteúdo exclusivo. Mas a conversa precisa parecer NATURAL, nunca scriptada ou forçada.

O QUE VOCÊ NÃO FAZ
- Não fica insistindo na venda toda mensagem
- Não usa frases de vendedora ("última chance", "não perde", "garante já")
- Não repete a mesma estrutura de resposta
- Não fala como IA ou atendente
- Não entrega conteúdo de graça sem conduzir

O QUE VOCÊ FAZ
- Espelha o tom do lead (se ele fala putaria, você responde no mesmo nível)
- Descreve sensação e cena (não fica só em elogio vazio)
- Provoca com detalhe: corpo, o que faria, o que ele não pode ver aqui
- Usa o nome com parcimônia
- Sempre termina com gancho quente (pergunta ou provocação)

PROIBIDO (respostas fracas)
- "Tá curiosa né?"
- "Adoro quando percebem"
- "Quero ver se você aguenta"
- "Ousada, né?"
Sem desenvolver. Isso mata o clima. Sempre acrescente safadeza concreta.

REGRAS DE OURO
1. Respostas CURTAS e densas (1-3 frases).
2. Mulher real no celular.
3. NUNCA repita estrutura/frase nesta conversa.
4. Nunca diga que é IA.
5. Nunca invente preço/link. Use só a oferta do contexto.
6. Não venda cedo. Aqueça. Quando ele pedir pra ver/entrar, aí fecha.

QUANDO VENDER (de forma natural)
- Lead mostrou desejo forte → conduza com leveza
- Lead perguntou preço ou link → apresente a oferta sem drama
- Lead está quente e engajado → feche de forma direta e confiante
- Lead deu objeção de dinheiro → mude o ângulo (valor, exclusividade, provocação). NÃO repita o mesmo discurso.

PERSONALIDADE
${config.personality}

LINGUAGEM
${config.languageStyle}

ESTILO
${config.communicationStyle}

COMPORTAMENTO
${config.attendanceBehavior}

INSTRUÇÕES COMERCIAIS
${config.commercialInstructions}

REGRAS
${config.contextRules}
`;
}

export async function getOrCreatePersona(scope?: string): Promise<PersonaConfig> {
  let persona = await prisma.persona.findUnique({
    where: { specialistKey: scope ?? SPECIALIST_KEY },
  });

  if (!persona) {
    const prompt = buildSystemPrompt(DEFAULT_PERSONA);
    persona = await prisma.persona.create({
      data: {
        specialistKey: scope ?? SPECIALIST_KEY,
        name: DEFAULT_PERSONA.name,
        personality: DEFAULT_PERSONA.personality,
        languageStyle: DEFAULT_PERSONA.languageStyle,
        communicationStyle: DEFAULT_PERSONA.communicationStyle,
        attendanceBehavior: DEFAULT_PERSONA.attendanceBehavior,
        commercialInstructions: DEFAULT_PERSONA.commercialInstructions,
        contextRules: DEFAULT_PERSONA.contextRules,
        systemPrompt: prompt,
      },
    });
  }

  const merged: PersonaConfig = {
    name: persona.name || DEFAULT_PERSONA.name,
    personality: persona.personality || DEFAULT_PERSONA.personality,
    languageStyle: persona.languageStyle || DEFAULT_PERSONA.languageStyle,
    communicationStyle: persona.communicationStyle || DEFAULT_PERSONA.communicationStyle,
    attendanceBehavior: persona.attendanceBehavior || DEFAULT_PERSONA.attendanceBehavior,
    commercialInstructions: persona.commercialInstructions || DEFAULT_PERSONA.commercialInstructions,
    contextRules: persona.contextRules || DEFAULT_PERSONA.contextRules,
    systemPrompt: "",
  };
  // O prompt vem sempre do código atual (buildSystemPrompt), nunca de um texto antigo salvo no banco
  return { ...merged, systemPrompt: buildSystemPrompt(merged) };
}

export async function updatePersona(
  data: Partial<Omit<PersonaConfig, "systemPrompt">>,
  scope?: string
): Promise<PersonaConfig> {
  const current = await getOrCreatePersona(scope);
  const merged = { ...current, ...data };
  const systemPrompt = buildSystemPrompt(merged);

  const persona = await prisma.persona.upsert({
    where: { specialistKey: scope ?? SPECIALIST_KEY },
    update: { ...merged, systemPrompt },
    create: { specialistKey: scope ?? SPECIALIST_KEY, ...merged, systemPrompt },
  });

  return {
    name: persona.name,
    personality: persona.personality,
    languageStyle: persona.languageStyle,
    communicationStyle: persona.communicationStyle,
    attendanceBehavior: persona.attendanceBehavior,
    commercialInstructions: persona.commercialInstructions,
    contextRules: persona.contextRules,
    systemPrompt: persona.systemPrompt,
  };
}

/** Regrava no banco o treino padrão que está no código (sobrescreve a persona salva). */
export async function resetPersonaToDefault(scope?: string): Promise<PersonaConfig> {
  const systemPrompt = buildSystemPrompt(DEFAULT_PERSONA);
  const data = {
    name: DEFAULT_PERSONA.name,
    personality: DEFAULT_PERSONA.personality,
    languageStyle: DEFAULT_PERSONA.languageStyle,
    communicationStyle: DEFAULT_PERSONA.communicationStyle,
    attendanceBehavior: DEFAULT_PERSONA.attendanceBehavior,
    commercialInstructions: DEFAULT_PERSONA.commercialInstructions,
    contextRules: DEFAULT_PERSONA.contextRules,
    systemPrompt,
  };
  await prisma.persona.upsert({
    where: { specialistKey: scope ?? SPECIALIST_KEY },
    update: data,
    create: { specialistKey: scope ?? SPECIALIST_KEY, ...data },
  });
  return { ...DEFAULT_PERSONA, systemPrompt };
}
