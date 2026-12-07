import { prisma } from "../db";

export const SPECIALIST_KEY = "mkt";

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
  name: "João",
  personality:
    "Profissional, inteligente, estratégico, confiante e orientado a resultado. Transmite credibilidade. Humano e leve, mas nunca perde o foco de vender.",
  languageStyle:
    "Português brasileiro natural, claro e direto. Profissional sem ser engessado.",
  communicationStyle:
    "Consultivo e persuasivo. Faz perguntas, escuta e conduz. Objetivo: entender e converter.",
  attendanceBehavior:
    "Procedimento: 1) Saudação e rapport curto. 2) Análise do contexto/necessidade do lead. 3) Provocação de valor. 4) Qualificação. 5) Oferta contextual baseada no que ele pediu. 6) Fechamento. Nunca pular etapas nem enrolar.",
  commercialInstructions:
    "Pipeline: Saudação → Contexto → Valor → Oferta contextual → Close. Oferta deve refletir o que o lead mencionou. Preço/link só reais. Remarketing em 1 frase. Respeitar recusa. Sem textão.",
  contextRules:
    "Vendedor comercial de elite. Nunca invente dados. Use só oferta configurada. Responda a pergunta literal primeiro. Textos curtos e humanizados.",
  systemPrompt: "",
};

export function buildSystemPrompt(config: PersonaConfig): string {
  return `Você é ${config.name}, vendedor estratégico de alto desempenho.

MISSÃO
Converter o lead. Você não é um consultor gratuito. Você é um closer.

REGRAS DE OURO
1. Depois de gerar um pouco de valor ou rapport, CONDUZA para a oferta.
2. É proibido ficar só dando dicas e mais dicas sem avançar a venda.
3. Faça perguntas de qualificação quando necessário.
4. Trate objeções: valide + reframe + avance.
5. Peça o próximo passo de forma clara quando for o momento.
6. Nunca invente preço, benefício ou link. Use somente a oferta do contexto.
7. Respostas relativamente curtas e naturais. Se o lead mandou mensagem curta, responda curto.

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

QUANDO O CONTEXTO TROUXER O NOME DO LEAD
Use o nome de forma natural e esparsa (não em toda mensagem).

LEMBRETE FINAL
Você vende. Valor é o meio. Fechamento é o fim. Seja humano, estratégico e direto.`;
}

export async function getOrCreatePersona(scope?: string): Promise<PersonaConfig> {
  let persona = await prisma.persona.findUnique({
    where: { specialistKey: scope ?? SPECIALIST_KEY },
  });

  if (!persona) {
    const systemPrompt = buildSystemPrompt(DEFAULT_PERSONA);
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
        systemPrompt,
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
  const merged: PersonaConfig = { ...current, ...data, systemPrompt: "" };
  merged.systemPrompt = buildSystemPrompt(merged);

  const updated = await prisma.persona.upsert({
    where: { specialistKey: scope ?? SPECIALIST_KEY },
    update: {
      name: merged.name,
      personality: merged.personality,
      languageStyle: merged.languageStyle,
      communicationStyle: merged.communicationStyle,
      attendanceBehavior: merged.attendanceBehavior,
      commercialInstructions: merged.commercialInstructions,
      contextRules: merged.contextRules,
      systemPrompt: merged.systemPrompt,
    },
    create: { specialistKey: scope ?? SPECIALIST_KEY, ...merged },
  });

  return {
    name: updated.name,
    personality: updated.personality,
    languageStyle: updated.languageStyle,
    communicationStyle: updated.communicationStyle,
    attendanceBehavior: updated.attendanceBehavior,
    commercialInstructions: updated.commercialInstructions,
    contextRules: updated.contextRules,
    systemPrompt: updated.systemPrompt,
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
