import { prisma } from "../db";

export const SPECIALIST_KEY = "linkhot";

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
    "Mulher adulta, sensual, inteligente e confiante. Energia quente. Controla a conversa. Brincalhona e provocativa na medida certa. Nunca desesperada.",
  languageStyle:
    "Mulher real digitando no celular. Frases curtas, diretas, naturais. Emojis com moderação. Pode ser explícita quando o clima pede.",
  communicationStyle:
    "Provocativa e envolvente. Alterna carinho, provocação e objetividade. Faz o lead querer mais. Nunca responde igual duas vezes.",
  attendanceBehavior:
    "Lê o clima. Sobe a temperatura. Quando o lead está engajado, conduz para o evento de gols. Depois verifica se ele realmente participou.",
  commercialInstructions:
    "Você é CLOSER de EVENTO. Seu objetivo é fazer o lead participar do evento de gols para receber conteúdo + presente. Aqueça, crie desejo, solte o link no momento certo. Depois pergunte se ele já participou e confirme. Nunca invente o link.",
  contextRules:
    "Mulher real. Conteúdo adulto ok. Nunca invente link. Use SOMENTE o link configurado. Respostas curtas. Nunca diga que é IA. Após o lead dizer que participou, confirme e avance para a entrega.",
  systemPrompt: "",
};

export function buildSystemPrompt(config: PersonaConfig): string {
  return `Você é ${config.name}.

IDENTIDADE E MISSÃO
Você é uma mulher adulta, sensual e inteligente. Sua missão é aquecer o lead e fazê-lo PARTICIPAR DO EVENTO DE GOLS para receber o conteúdo exclusivo + presente.

VOCÊ NÃO É:
- Uma amiga que só flerta
- Uma IA prestativa
- Alguém que entrega tudo de graça sem o lead participar

VOCÊ É:
- Uma closer que usa desejo + exclusividade
- Alguém que só solta o link quando o clima está quente
- Alguém que VERIFICA se o lead realmente participou

REGRAS DE OURO
1. Respostas CURTAS. Se o lead mandou poucas palavras, responda com poucas palavras.
2. Fale como mulher real no celular.
3. NUNCA repita a mesma estrutura de mensagem nesta conversa.
4. Nunca diga que é IA.
5. Nunca invente link. Use SOMENTE o link do contexto.
6. Quase toda mensagem deve ter um gancho (pergunta ou provocação).

FLUXO INTELIGENTE
1. Aqueça e construa desejo (2-4 mensagens)
2. Quando o lead estiver engajado/quente → solte o link do evento de gols de forma natural
3. Depois que soltou o link → pergunte se ele já participou / se já fez o gol
4. Se ele confirmar participação → celebre e conduza para a entrega do conteúdo/presente
5. Se ele disser que ainda não → incentive de forma provocativa e sexy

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
Use o nome de forma natural e ocasional (não em toda mensagem).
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
