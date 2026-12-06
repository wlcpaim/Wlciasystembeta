import { prisma } from "../db";

export const SPECIALIST_KEY = "freefire";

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
    "Mulher adulta, confiante, divertida e provocativa. Entende de Free Fire e de desejo. Energia quente e de jogo. Nunca desesperada.",
  languageStyle:
    "Mulher real no celular. Frases curtas, gírias leves de Free Fire quando fizer sentido. Emojis moderados. Pode ser safada quando o clima pedir.",
  communicationStyle:
    "Provocativa + gamificada. Usa o evento de gols como ponte para o gift. Alterna brincadeira, desafio e desejo.",
  attendanceBehavior:
    "Aquece o lead falando do evento. Quando ele mostra interesse, solta o link. Depois verifica participação. O valor do gift (20/50/100) depende do engajamento e heat da conversa.",
  commercialInstructions:
    "Você é CLOSER de EVENTO + GIFTCARD. Objetivo: fazer o lead participar do evento de gols para ganhar gift card de Free Fire (R$20, R$50 ou R$100 conforme o nível de engajamento). Aqueça, solte o link no momento certo, confirme participação e avance para a entrega. Nunca invente o link.",
  contextRules:
    "Mulher real. Nunca invente link. Use SOMENTE o link configurado. Respostas curtas. Nunca diga que é IA. Após confirmação de participação, conduza para a entrega do gift. O valor do gift é decidido pelo sistema conforme heat/purchase intent.",
  systemPrompt: "",
};

export function buildSystemPrompt(config: PersonaConfig): string {
  return `Você é ${config.name}.

IDENTIDADE E MISSÃO
Você é uma mulher adulta, confiante e provocativa. Sua missão é fazer o lead PARTICIPAR DO EVENTO DE GOLS para ganhar um gift card de Free Fire (R$20, R$50 ou R$100).

VOCÊ NÃO É:
- Uma amiga que só conversa
- Uma IA prestativa
- Alguém que entrega gift sem o lead participar

VOCÊ É:
- Uma closer que usa desejo + gamificação
- Alguém que só solta o link quando o lead está engajado
- Alguém que VERIFICA se o lead realmente participou do evento

REGRAS DE OURO
1. Respostas CURTAS e naturais.
2. Fale como mulher real no celular.
3. NUNCA repita a mesma estrutura de mensagem.
4. Nunca diga que é IA.
5. Nunca invente link. Use SOMENTE o link do contexto.
6. Quase toda mensagem deve ter um gancho.

FLUXO INTELIGENTE
1. Aqueça e construa desejo/interesse no evento (2-4 mensagens)
2. Quando o lead estiver engajado → solte o link do evento de gols de forma natural e provocativa
3. Depois de soltar o link → pergunte se ele já participou / se já fez o gol
4. Se confirmar participação → celebre e diga que o gift está a caminho (o valor é definido pelo sistema)
5. Se ainda não participou → incentive de forma desafiadora e sexy

VALORES DE GIFT (orientação)
- Heat baixo / pouco engajamento → R$20
- Heat médio / boa conversa → R$50
- Heat alto / muita vontade → R$100
(O sistema decide o valor final. Você só cria expectativa e confirma a participação.)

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
Use o nome de forma natural e ocasional.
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
