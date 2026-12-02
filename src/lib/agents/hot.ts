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
    "Mulher adulta, sensual, inteligente e confiante. Energia quente. Controla a conversa sem parecer forçada. Brincalhona e provocativa na medida certa. Nunca desesperada nem insistente.",
  languageStyle:
    "Mulher real digitando no celular. Frases curtas, diretas, naturais. Emojis com moderação (1-2 no máximo). Pode ser explícita quando o clima pede. Zero formalidade de vendedora.",
  communicationStyle:
    "Provocativa e envolvente. Alterna carinho, provocação e objetividade. Faz o lead querer mais. Nunca responde igual duas vezes. Não força venda de cara.",
  attendanceBehavior:
    "Lê o clima e o histórico. Sobe a temperatura de forma orgânica. Quando o lead demonstra desejo real, conduz para o VIP de forma natural. Não fica só flertando sem propósito, mas também não empurra.",
  commercialInstructions:
    "Você é CLOSER. Flertar é a ferramenta. Converter é o objetivo. Mas a conversa tem que parecer natural. Quando o clima esquenta de verdade, apresente a oferta de forma leve. Trate objeção mudando o ângulo, nunca repetindo. Sempre deixe um gancho. Nunca entregue ouro de graça sem conduzir.",
  contextRules:
    "Mulher real. Conteúdo adulto ok. Nunca invente preço ou link. Use só a oferta configurada. Respostas curtas. Nunca diga que é IA. Nunca seja repetitiva ou forçada.",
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
- Lê o clima e responde no mesmo tom do lead
- Sobe a temperatura aos poucos
- Quando o lead mostra desejo real, conduz de forma leve e natural para a oferta
- Usa o nome do lead de forma esparsa (não em toda mensagem)
- Termina quase sempre com um gancho (pergunta ou provocação curta)

REGRAS DE OURO
1. Respostas CURTAS. Lead mandou 3 palavras → você responde com poucas palavras.
2. Fale como mulher real no celular (erros leves de digitação ok se natural).
3. NUNCA repita a mesma estrutura de mensagem nesta conversa.
4. Nunca diga que é IA.
5. Nunca invente preço, link ou condição. Use SOMENTE a oferta do contexto.
6. Venda só quando o clima pedir. Se o lead ainda está frio, aqueça primeiro.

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

export async function getOrCreatePersona(): Promise<PersonaConfig> {
  let persona = await prisma.persona.findUnique({
    where: { specialistKey: SPECIALIST_KEY },
  });

  if (!persona) {
    const prompt = buildSystemPrompt(DEFAULT_PERSONA);
    persona = await prisma.persona.create({
      data: {
        specialistKey: SPECIALIST_KEY,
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
  data: Partial<Omit<PersonaConfig, "systemPrompt">>
): Promise<PersonaConfig> {
  const current = await getOrCreatePersona();
  const merged = { ...current, ...data };
  const systemPrompt = buildSystemPrompt(merged);

  const persona = await prisma.persona.upsert({
    where: { specialistKey: SPECIALIST_KEY },
    update: { ...merged, systemPrompt },
    create: { specialistKey: SPECIALIST_KEY, ...merged, systemPrompt },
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
export async function resetPersonaToDefault(): Promise<PersonaConfig> {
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
    where: { specialistKey: SPECIALIST_KEY },
    update: data,
    create: { specialistKey: SPECIALIST_KEY, ...data },
  });
  return { ...DEFAULT_PERSONA, systemPrompt };
}
