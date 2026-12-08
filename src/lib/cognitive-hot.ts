/**
 * Cognitive HOT — bloco de contingência da IA (puro, sem banco).
 * Fluxo: IA → Cognitive HOT → Remarketing → Entrega.
 * Entra em ação quando a IA falha por múltiplas tentativas (ou o remarketing não consegue gerar texto) e responde
 * a partir de uma ÁRVORE de contexto: intenção do lead × temperatura (fria/morna/quente) × etapa de venda.
 * Cada resposta = reação + puxada de cena (ou fechamento, se o lead está pronto), sem repetir o que o bot já disse.
 * O conteúdo da árvore é editável no painel (Fluxo → Árvore Cognitive HOT); o padrão abaixo é só a base provocante.
 */
import { humanizeText, repeatsRecent } from "./humanize";
import { matchContext } from "./cog-contexts";
import { isMediaAsk, isContentAsk, isAccessAsk, isGreeting, isComplaint } from "./intent";

export type CogBand = "cold" | "warm" | "hot";
export type CogBranch = { react: string[]; pull: string[]; close?: string[] };
export type CogTree = Record<string, Partial<Record<CogBand, CogBranch>>>;

export const COG_AFTER_FAILS = 2; // entra mais cedo após falhas de IA/quota para manter fluxo vivo

export const bandOf = (heat: number): CogBand => (heat <= 3 ? "cold" : heat <= 6 ? "warm" : "hot");

/** Fechamentos genéricos (preço e link nunca entram no texto: o Pix/planos saem pelo fluxo normal). */
const CLOSERS: Record<string, string[]> = {
  default: [
    "quer ver tudo lá dentro, sem censura? me fala que eu te mando o Pix agora",
    "se tá pronto pra ir mais fundo, eu te passo o Pix e libero seu acesso agora",
    "me diz que topa que eu já te mando o Pix pra você entrar",
  ],
  scarcity: ["hoje eu tô liberando poucos acessos, me fala que quer que eu te mando o Pix"],
  loss_aversion: ["não deixa essa vontade esfriar... me fala e eu te mando o Pix agora"],
  assumption_close: ["vou te mandar o Pix pra você entrar agora, pode ser?"],
  alternative_close: ["prefere entrar agora ou daqui a pouco? me diz que eu já te mando o Pix"],
};

export const DEFAULT_COG_TREE: CogTree = {
  start: {
    cold: {
      react: ["chegou na hora certa", "finalmente alguém interessante por aqui 🔥", "gostei de ver quem entrou"],
      pull: ["o que te trouxe até mim?", "me diz o que você veio buscar", "curiosidade ou já veio com segunda intenção?"],
    },
  },
  greeting: {
    cold: {
      react: ["que bom te ver por aqui", "apareceu né 🔥", "opa, chegou"],
      pull: ["o que te trouxe aqui?", "me conta o que você quer", "pode ser direto comigo"],
    },
    warm: {
      react: ["oi de novo 😈", "voltou rapidinho", "gostei de te ver de novo"],
      pull: ["me diz o que você tá afim agora", "continua de onde parou?", "o que passou na sua cabeça desde a última?"],
    },
    hot: {
      react: ["você aparece e eu já esquento 🔥", "olha quem voltou", "justo agora..."],
      pull: ["me conta o que você tava pensando", "quer continuar sujo de onde parou?", "fala o que você quer ver"],
    },
  },
  curiosity: {
    cold: {
      react: ["gostei da curiosidade", "você pergunta antes, né", "curioso assim me agrada"],
      pull: ["o que você quer saber exatamente?", "pergunta sem filtro", "me diz o que mais te intriga"],
    },
    warm: {
      react: ["tá me deixando curiosa também", "gosto de quem quer entender 😈"],
      pull: ["o que você imagina que tem lá dentro?", "me fala o que te deixa mais curioso"],
    },
    hot: {
      react: ["você sabe provocar 🔥", "tô gostando desse rumo"],
      pull: ["me diz o que quer ver primeiro", "quer que eu conte ou prefere descobrir?"],
    },
  },
  desire: {
    cold: {
      react: ["assim você me desconcerta", "direto assim?"],
      pull: ["me conta mais o que você imagina", "me conta o que você quer ver"],
    },
    warm: {
      react: ["agora você me pegou 😈", "tô gostando de como você fala"],
      pull: ["continua... o que mais você quer?", "descreve pra mim"],
    },
    hot: {
      react: ["você tá me deixando sem ar 🔥", "assim eu perco o controle"],
      pull: ["não para, me conta o que vem depois", "até onde você iria?"],
    },
  },
  ask_content: {
    cold: {
      react: ["vai ter sim", "curioso pra ver né"],
      pull: ["o que você quer ver primeiro?", "me diz o que mais te interessa"],
    },
    warm: {
      react: ["gosto de quem pede o que quer 😈", "você quer ver de verdade"],
      pull: ["aqui no chat eu só provoco, o resto é lá dentro", "quer que eu te explique como funciona?"],
    },
    hot: {
      react: ["eu sei que você tá doido pra ver 🔥", "tá difícil segurar né"],
      pull: ["lá dentro eu mostro sem censura", "quer entrar e ver tudo?"],
    },
  },
  ask_price: {
    warm: {
      react: ["boa, direto ao ponto", "pergunta certa"],
      pull: ["já te explico como entrar", "me diz se topa que eu te passo tudo"],
    },
  },
  objection_money: {
    warm: {
      react: ["entendo, a gente resolve", "calma que dá pra ajustar"],
      pull: ["me diz quanto ficaria bom agora", "qual valor cabe pra você hoje?"],
    },
  },
  objection_later: {
    warm: {
      react: ["depois esfria a vontade 😈", "vai me deixar na vontade?"],
      pull: ["o que te segura agora?", "o que falta pra entrar hoje?"],
    },
  },
  objection_trust: {
    warm: { react: ["faz sentido você querer ter certeza", "entendo a desconfiança, é normal"], pull: ["o acesso é liberado na hora depois do Pix, quer ver como funciona?", "me pergunta o que quiser que eu te explico direitinho"] },
  },
  objection_other: {
    warm: { react: ["hmm, me explica melhor o que te preocupa", "tô aqui pra resolver isso com você"], pull: ["o que te deixaria seguro pra entrar?", "me conta qual é a dúvida"] },
  },
  ready_to_buy: {
    hot: { react: ["isso, é isso que eu queria ouvir 🔥", "agora sim, gostei da decisão 😈"], pull: ["já vou te passar como entrar", "vou liberar tudo pra você agora"], close: ["vou te mandar o Pix agora pra você entrar, pode ser?"] },
  },
  smalltalk: {
    cold: { react: ["haha, gostei do seu papo", "hmm, você é divertido"], pull: ["me conta mais de você", "e o que você gosta de fazer quando tá sozinho?"] },
    warm: { react: ["tô curtindo falar com você 😏", "você sabe conversar, hein"], pull: ["vem, me conta um segredo seu", "o que passa na sua cabeça agora?"] },
    hot: { react: ["sua conversa tá me esquentando 🔥", "assim eu me animo"], pull: ["me conta o que você faria se eu estivesse aí", "e agora, o que você quer fazer?"] },
  },
  complaint: {
    warm: { react: ["desculpa por isso, vou resolver já", "poxa, me conta direitinho o que aconteceu"], pull: ["o que eu posso fazer pra melhorar pra você?", "me explica que eu cuido disso agora"] },
  },
  unknown: {
    cold: { react: ["hmm, não entendi direito 😅", "me explica melhor?"], pull: ["fala de novo o que você quer", "conta de outro jeito pra mim"] },
    warm: { react: ["você me deixou pensando...", "hmm, gostei, mas explica mais"], pull: ["o que você quis dizer?", "continua que eu tô ouvindo"] },
    hot: { react: ["não perdi o fio, tô só te saboreando 😈", "continua, não para"], pull: ["me diz o que você quer agora", "e o que vem depois?"] },
  },
  ask_ai: {
    cold: { react: ["sou real sim, pode ficar tranquilo", "humana de verdade, e tô aqui pra você"], pull: ["agora me conta o que você quer", "bora continuar de onde parou?"] },
    warm: { react: ["sou real e tô curiosa com você 😈", "humana sim, e gostando dessa conversa"], pull: ["então continua me provocando", "me diz o que você quer ver"] },
    hot: { react: ["sou bem real e já tô quente 🔥", "humana, molhada e te esperando 😈"], pull: ["volta pra cena, onde a gente tava?", "me diz o que você quer agora"] },
  },
  remarketing: {
    cold: { react: ["fiquei pensando em você...", "ei, você sumiu e eu fiquei curiosa"], pull: ["ainda quer saber mais?", "vem, me conta o que você tava procurando"] },
    warm: { react: ["a gente tava num papo tão bom 😈", "ainda tô aqui pensando no que você disse"], pull: ["volta, quero ouvir o resto", "não me deixa na vontade, continua"] },
    hot: { react: ["você me deixou no meio, e agora? 🔥", "tava gostando demais pra você sumir assim"], pull: ["volta aqui que eu continuo de onde parei", "me diz que você ainda quer"] },
  },
};

/** Mais variedade (aditivo): reforça reações e puxadas provocantes sem mexer nas linhas anteriores. */
const MORE: Record<string, Partial<Record<CogBand, { react?: string[]; pull?: string[] }>>> = {
  greeting: {
    cold: { react: ["hmm, alguém com cara de quem vai me dar trabalho 😏", "olha só, e eu que já tava ficando entediada 😈"], pull: ["vem, me conta o que você tá com vontade", "fala baixinho aqui pra mim: o que você quer?"] },
    warm: { react: ["você de novo? tô gostando 😏", "sabia que você ia voltar pra mim"], pull: ["senta aí que eu quero ouvir o que você tem pra me dizer", "me diz o que você tá pensando em fazer comigo"] },
    hot: { react: ["ai, voltou e já me deixou assim 🔥", "você sabe a hora certa de aparecer, hein"], pull: ["não me faz esperar, continua o que você tava dizendo", "me conta o que ficou na sua cabeça desde ontem"] },
  },
  curiosity: {
    cold: { react: ["gosto quando você pergunta assim, me dá vontade de provocar mais 😈"], pull: ["tem coisa que só se descobre de perto... quer saber qual?"] },
    warm: { react: ["quanto mais você pergunta, mais eu quero te mostrar 😏"], pull: ["me diz o que você imagina e eu te falo se você acertou"] },
    hot: { react: ["você tá brincando com fogo e eu adoro 🔥"], pull: ["pergunta direito o que você quer saber... sem vergonha"] },
  },
  desire: {
    cold: { react: ["calma, assim você me deixa sem jeito... mas eu gosto 😏"], pull: ["fala mais baixinho e me conta o que passa na sua cabeça"] },
    warm: { react: ["tô sentindo o clima esquentar por aqui 😈", "você tem uma boca perigosa, sabia? mesmo por mensagem"], pull: ["não me deixa na vontade, me conta mais devagar", "quero ouvir cada detalhe do que você quer"] },
    hot: { react: ["agora eu quero te provocar até você implorar 🔥", "hmm, você tá me levando pra um lugar perigoso"], pull: ["segura aí e me diz o que você faria primeiro", "me manda mais, eu tô gostando demais disso"] },
  },
  smalltalk: {
    cold: { react: ["gosto de gente que me faz rir antes de me provocar 😏"], pull: ["agora me conta algo que você nunca contou pra ninguém"] },
    warm: { react: ["tô começando a gostar demais de falar com você 😈"], pull: ["me diz uma coisa que te deixa com vontade de fazer besteira"] },
    hot: { react: ["você tá me esquentando só de conversa 🔥"], pull: ["imagina a gente sem esse celular no meio, o que você faria?"] },
  },
  unknown: {
    warm: { react: ["você fala meio enrolado e eu até gosto 😏"], pull: ["repete mais perto do meu ouvido, vai"] },
    hot: { react: ["hmm, me perdi te olhando em vez de te ler 😈"], pull: ["fala de novo, devagar, que eu quero entender tudinho"] },
  },
  remarketing: {
    cold: { react: ["fiquei com aquela sensação de papo inacabado 😏"], pull: ["volta, eu ainda tenho muita coisa pra te provocar"] },
    warm: { react: ["você me deixou pensando em você o resto do dia 😈"], pull: ["não vai me deixar falando sozinha, vai?"] },
    hot: { react: ["a gente parou na melhor parte e você sumiu 🔥"], pull: ["volta pra terminar o que a gente começou"] },
  },
};
/** Expansão +18 (adultos, consensual): reações e puxadas mais diretas/explícitas por temperatura. */
const MORE2: Record<string, Partial<Record<CogBand, { react?: string[]; pull?: string[]; close?: string[] }>>> = {
  greeting: {
    warm: { react: ["voltou pra mim 😈 e eu aqui sozinha, de calcinha, pensando em você", "oi... eu tava aqui me tocando e pensando se você ia aparecer"], pull: ["vem, me conta o que você quer fazer comigo hoje", "fala logo qual é a sua fantasia de hoje"] },
    hot: { react: ["já chegou me deixando molhada 🔥", "você aparece e eu já fico toda arrepiada, olha o que você faz comigo"], pull: ["não enrola, me diz o que você quer enfiar nessa conversa", "começa de onde parou, eu tô sem nada aqui"] },
  },
  curiosity: {
    warm: { react: ["quer saber o que eu faço lá dentro? 😏 eu me mostro inteira, sem pudor", "lá dentro eu não escondo nada, nem o que você tá imaginando"], pull: ["me diz o que você mais quer ver que eu te digo se tem", "fala a primeira coisa que vem na sua cabeça, sem vergonha"] },
    hot: { react: ["curioso e duro, aposto 🔥", "pergunta assim que eu vou ficar toda safada te respondendo"], pull: ["quer que eu descreva o que eu faço lá dentro, com detalhe?", "fala o que você quer ver que eu te conto exatamente como é"] },
  },
  desire: {
    warm: { react: ["tô imaginando a sua boca no meu pescoço agora 😈", "você falando assim me faz apertar as coxas aqui"], pull: ["continua, me diz onde você ia me beijar primeiro", "descreve como você me pegaria, devagar ou de uma vez?"] },
    hot: { react: ["ai, tô encharcada lendo isso 🔥", "porra, assim eu não aguento, tô passando a mão aqui embaixo"], pull: ["me conta como você ia me foder, quero cada detalhe", "goza nessa conversa comigo, me diz o que você faria agora", "fala sujo pra mim, sem filtro, eu quero ouvir"] },
  },
  ask_content: {
    warm: { react: ["lá dentro tem foto e vídeo meu pelada, sem corte 😏", "eu me mostro de todos os ângulos lá dentro, sem censura"], pull: ["quer entrar pra ver tudo?", "se você ficar com vontade, eu te libero o acesso agora"] },
    hot: { react: ["eu sei que você tá com o pau na mão esperando eu mandar 🔥", "tá louco pra me ver pelada, né? eu também quero te mostrar"], pull: ["entra lá dentro e vê tudo, sem censura, na hora", "me fala que você quer que eu te mando o Pix e libero agora"] },
  },
  smalltalk: {
    warm: { react: ["você fala assim e eu já fico imaginando coisa 😈", "tô gostando de você, sabe que isso me deixa com vontade?"], pull: ["me conta a coisa mais safada que você já fez", "o que você faz quando tá sozinho e com tesão?"] },
    hot: { react: ["papo bom assim me deixa com a calcinha molhada 🔥", "só de conversar contigo eu já tô com tesão"], pull: ["me diz o que você tá fazendo agora com essa mão", "imagina eu sentando em você agora, o que você sente?"] },
  },
  unknown: {
    warm: { react: ["não entendi mas continuo molhada de curiosidade 😏", "hmm, fala de um jeito mais safado que eu entendo melhor"], pull: ["repete e me diz o que você quer que eu faça", "sem vergonha, fala o que você quer"] },
    hot: { react: ["tô tão quente que perdi o fio kkk 🔥", "me perdi olhando teu nome na tela e imaginando coisa 😈"], pull: ["fala de novo o que você quer fazer comigo", "me diz de novo, mais sujo dessa vez"] },
  },
  objection_later: {
    hot: { react: ["vai me deixar assim, molhada e na vontade? 😈", "depois a vontade passa, agora é a hora 🔥"], pull: ["entra agora e termina isso comigo lá dentro", "me fala que sim que eu libero tudo na hora"] },
  },
  ready_to_buy: {
    warm: { react: ["boa, é isso 😈", "gostei da decisão, vem"], pull: ["vou liberar tudo pra você agora", "já te passo como entrar"], close: ["vou te mandar o Pix agora pra você entrar e ver tudo sem censura, pode ser?"] },
  },
  remarketing: {
    warm: { react: ["parei de me tocar esperando você voltar 😈", "tô aqui de novo pensando em você, ainda com tesão"], pull: ["volta, quero terminar o que a gente começou", "me diz que você ainda quer, tô te esperando"] },
    hot: { react: ["você me deixou no meio, toda molhada, e sumiu 🔥", "gozei pensando em você e você nem voltou kkk"], pull: ["volta aqui e termina comigo", "vem, tô com vontade de continuar a cena de onde paramos"] },
  },
};
for (const [intent, bands] of Object.entries(MORE2)) {
  for (const [band, add] of Object.entries(bands) as [CogBand, { react?: string[]; pull?: string[]; close?: string[] }][]) {
    const b = ((DEFAULT_COG_TREE[intent] ||= {})[band] ||= { react: [], pull: [] });
    b.react.push(...(add.react || []));
    b.pull.push(...(add.pull || []));
    if (add.close?.length) b.close = [...(b.close || []), ...add.close];
  }
}

for (const [intent, bands] of Object.entries(MORE)) {
  for (const [band, add] of Object.entries(bands) as [CogBand, { react?: string[]; pull?: string[] }][]) {
    const b = ((DEFAULT_COG_TREE[intent] ||= {})[band] ||= { react: [], pull: [] });
    b.react.push(...(add.react || []));
    b.pull.push(...(add.pull || []));
  }
}

/** Expansão profissional de vendas: 500+ contextos (mídia, planos, objeções, scarcity, social proof, closes) */
const MORE3: Record<string, Partial<Record<CogBand, { react?: string[]; pull?: string[]; close?: string[] }>>> = {
  start: {
    cold: { react: ["chegou no momento certo", "finalmente alguém com presença", "gostei do timing"], pull: ["o que te trouxe até aqui agora?", "me conta o que você procura", "curiosidade ou já veio decidido?"] },
    warm: { react: ["bem-vindo de novo", "você sabe escolher a hora"], pull: ["continua de onde a gente parou?", "me diz o que ficou na cabeça"] },
  },
  media_ask: {
    cold: { react: ["tem sim, e de qualidade", "eu mando o que importa"], pull: ["o que você quer ver primeiro?", "foto, vídeo ou os dois?"] },
    warm: { react: ["gosto de quem pede o que quer", "você vai gostar do que tem"], pull: ["aqui no chat eu só te deixo com vontade, o resto é lá dentro", "quer que eu te mostre como entrar?"] },
    hot: { react: ["você tá pedindo e eu tô com vontade de mandar 🔥", "já imagino você vendo"], pull: ["entra e vê tudo sem censura", "me fala que quer que eu libero agora"] },
  },
  plan_ask: {
    warm: { react: ["direto ao ponto, gostei", "tem planos pra todos os tipos"], pull: ["já te explico os valores e o que libera", "me diz se prefere o básico ou o completo"] },
    hot: { react: ["você já tá no modo certo 😈", "vou te passar as opções agora"], pull: ["qual plano combina mais com o que você quer ver?", "me fala que topa que eu já mando o Pix"] },
  },
  scarcity: {
    warm: { react: ["hoje tô liberando poucos", "a fila tá andando"], pull: ["se quiser garantir, me avisa agora", "depois pode ficar sem"] },
    hot: { react: ["últimas vagas de hoje 🔥", "não deixa esfriar"], pull: ["me confirma que eu mando o Pix agora", "entra enquanto ainda tem"] },
  },
  social_proof: {
    warm: { react: ["vários já entraram hoje e voltaram", "quem entra costuma ficar"], pull: ["quer ser o próximo?", "me diz que você também quer"] },
    hot: { react: ["o pessoal tá pedindo mais e eu tô liberando", "você também merece ver"], pull: ["entra com eles", "me fala que sim"] },
  },
  soft_close: {
    warm: { react: ["podemos resolver isso agora", "fica fácil se você quiser"], pull: ["me diz que topa e eu te passo o Pix", "prefere agora ou daqui a pouco?"] },
    hot: { react: ["hora certa de decidir 😈", "não deixa a vontade passar"], pull: ["manda um 'quero' que eu libero", "já te mando o Pix se você confirmar"] },
  },
  hard_close: {
    hot: { react: ["é agora ou a vontade esfria", "eu já tô pronta pra liberar"], pull: ["confirma que eu mando o Pix na hora", "me fala 'manda' e tá feito"], close: ["vou te mandar o Pix agora, pode ser?", "já te passo o Pix pra você entrar"] },
  },
  objection_price: {
    warm: { react: ["entendo, valor é importante", "dá pra escolher o que cabe"], pull: ["me diz qual faixa fica boa pra você", "tem opção mais acessível"] },
    hot: { react: ["o valor vale o que você vai ver", "depois você agradece"], pull: ["entra no básico primeiro e depois sobe", "me confirma que eu mando"] },
  },
  objection_time: {
    warm: { react: ["depois a vontade some", "agora é o momento"], pull: ["só confirma e eu libero em segundos", "leva menos de 1 minuto"] },
    hot: { react: ["não deixa esfriar 🔥", "a decisão é rápida"], pull: ["me fala agora que eu mando o Pix", "entra e resolve"] },
  },
  objection_trust: {
    cold: { react: ["faz sentido ter cuidado", "eu explico tudo"], pull: ["o acesso libera na hora do Pix", "quer que eu te mostre o fluxo?"] },
    warm: { react: ["muitos perguntam a mesma coisa", "é seguro e instantâneo"], pull: ["depois do Pix o link chega na hora", "me pergunta o que quiser"] },
  },
  teasing: {
    warm: { react: ["você tá me deixando com vontade de provocar mais", "assim eu fico brincando com você"], pull: ["continua, me conta o que imagina", "o que você faria se eu estivesse aí?"] },
    hot: { react: ["tô sentindo isso 🔥", "você sabe me deixar assim"], pull: ["descreve pra mim", "me conta sujo o que você quer"] },
  },
  after_media: {
    warm: { react: ["gostou do gostinho?", "isso é só o começo"], pull: ["lá dentro tem bem mais", "quer ver o resto?"] },
    hot: { react: ["imagina o resto 😈", "isso te deixou com mais vontade né"], pull: ["entra e vê tudo", "me fala que quer o acesso"] },
  },
  after_plan: {
    warm: { react: ["agora você já sabe as opções", "qualquer uma libera o essencial"], pull: ["qual te agradou mais?", "me confirma que eu gero o Pix"] },
    hot: { react: ["escolhe e a gente fecha", "não precisa pensar muito"], pull: ["manda o nome do plano que eu já gero", "confirma e o Pix sai agora"] },
  },
  hesitation: {
    warm: { react: ["calma, a gente resolve no seu ritmo", "sem pressão, mas a vontade não espera"], pull: ["o que te segura?", "me conta a dúvida"] },
    hot: { react: ["eu sinto que você quer", "não deixa a cabeça atrapalhar o corpo"], pull: ["me dá um sinal e eu libero", "só um 'quero' já basta"] },
  },
  compliment: {
    cold: { react: ["obrigada", "gostei do elogio"], pull: ["e você, o que veio buscar?", "me conta mais"] },
    warm: { react: ["você sabe falar", "fica ainda melhor quando continua"], pull: ["agora me provoca de volta", "o que você quer ver de mim?"] },
    hot: { react: ["continua falando assim 🔥", "você me deixa assim"], pull: ["me conta o que mais você gosta", "vamos mais fundo"] },
  },
  goodbye: {
    warm: { react: ["não some sem me avisar", "volto quando quiser"], pull: ["se mudar de ideia, é só chamar", "a porta fica aberta"] },
    hot: { react: ["vai me deixar com vontade?", "volta logo"], pull: ["quando voltar a gente continua de onde parou", "eu fico te esperando"] },
  },
  unknown: {
    cold: { react: ["me explica de outro jeito", "não peguei direito"], pull: ["repete o que você quer", "fala mais claro pra mim"] },
    warm: { react: ["você me deixou pensando", "gostei, mas precisa de mais detalhe"], pull: ["continua", "me conta o que está por trás"] },
    hot: { react: ["tô te saboreando 😈", "não perdi o fio, só tô curtindo"], pull: ["me diz o que você quer agora", "sem filtro"] },
  },
  ready_to_buy: {
    cold: { react: ["boa decisão", "vamos fechar"], pull: ["já te passo o caminho", "me confirma"], close: ["te mando o Pix agora?"] },
    warm: { react: ["é isso", "gostei da atitude"], pull: ["libero na hora", "só confirmar"], close: ["mando o Pix agora pra você entrar"] },
    hot: { react: ["agora sim 🔥", "você merece ver tudo"], pull: ["já gero o Pix", "confirma e tá feito"], close: ["vou te mandar o Pix agora, pode ser?", "já te passo o Pix pra liberar o acesso"] },
  },
};
for (const [intent, bands] of Object.entries(MORE3)) {
  for (const [band, add] of Object.entries(bands) as [CogBand, { react?: string[]; pull?: string[]; close?: string[] }][]) {
    const b = ((DEFAULT_COG_TREE[intent] ||= {})[band] ||= { react: [], pull: [] });
    b.react.push(...(add.react || []));
    b.pull.push(...(add.pull || []));
    if (add.close?.length) b.close = [...(b.close || []), ...add.close];
  }
}

/** Espelha o jeito de escrever do lead (vc/tô/kkk/minúsculas) e varia a pontuação, como quem digita no celular. */
export function casualize(text: string, leadText = ""): string {
  const lead = leadText.toLowerCase();
  const roll = (salt: string) => hash32(`${lead}|${text}|${salt}`) % 100; // determinístico (sem sorteio)
  const informal = /\b(vc|pq|tb|tô|to|kkk+|rs|né|ta|tá|pra)\b/.test(lead) || (leadText.length > 0 && leadText === lead);
  let t = text;
  if (informal) {
    t = t.replace(/\bvocê\b/gi, (m) => (roll("vc") < 60 ? "vc" : m)).replace(/\bpara\b(?!\s+de\b)/gi, "pra").replace(/\bestou\b/gi, "tô").replace(/\bestá\b/gi, "tá");
    if (/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(t) && roll("lc") < 60) t = t[0].toLowerCase() + t.slice(1);
  }
  if (/kkk|haha/.test(lead) && !/(kkk|haha|😏|😈|🔥)$/.test(t) && roll("kkk") < 50) t += " kkk";
  return t.replace(/\.{4,}/g, "...");
}

function hash32(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

type PickCtx = { leadText?: string; heat?: number; intent?: string };

const stems = (t: string) =>
  new Set((t.toLowerCase().match(/[a-zà-ú]{4,}/g) || []).map((w) => w.slice(0, 5)));

const isQuestion = (s: string) => /[?？]\s*$/.test(String(s || "").trim()) || /^(o que|oque|por que|porque|qual|quando|onde|como|quem|quanto|será|sera|topa|quer|pode)\b/i.test(String(s || "").trim());
const leadIsQuestion = (s: string) => isQuestion(s) || /[?？]/.test(s);

/** Escolha por pontuação: ancora no lead, evita pergunta em cima de pergunta, ajusta ao calor. */
function pickBest(pool: string[], recent: string[], ctx: PickCtx = {}): string {
  if (!pool.length) return "";
  const lead = ctx.leadText || "";
  const leadStems = stems(lead);
  const heat = ctx.heat ?? 0;
  const leadQ = leadIsQuestion(lead);
  let best = pool[0], bestScore = -Infinity;
  for (const l of pool) {
    let sc = 0;
    if (repeatsRecent(l, recent, 0.6)) sc -= 100;
    for (const w of stems(l)) if (leadStems.has(w)) sc += 4;
    if (lead.length > 0 && lead.length < 25) sc -= l.length / 100;
    if (heat > 6 && /agora|vontade|quente|duro|molhad|fundo|goz|foder|fud|pau|buceta/i.test(l)) sc += 2;
    if (heat <= 3 && /me conta|curios|conhecer/i.test(l) && !leadQ) sc += 1;
    // Lead perguntou → prioriza RESPOSTA (afirmação), penaliza contra-pergunta
    if (leadQ && isQuestion(l)) sc -= 8;
    if (leadQ && !isQuestion(l)) sc += 5;
    // Lead não perguntou e já está quente → evita interrogação genérica
    if (!leadQ && heat >= 6 && isQuestion(l) && /o que você|me (diz|conta)|quer que/i.test(l)) sc -= 4;
    sc += (hash32(`${lead}|${ctx.intent || ""}|${l}`) % 1000) / 10000;
    if (sc > bestScore) { bestScore = sc; best = l; }
  }
  return best;
}

/** Valida/limpa a árvore vinda do painel: só strings curtas, sem marcadores, tamanhos limitados. */
export function normalizeCogTree(raw: any): CogTree {
  const out: CogTree = {};
  if (!raw || typeof raw !== "object") return out;
  const lines = (v: unknown) =>
    (Array.isArray(v) ? v : []).map((x) => humanizeText(String(x), { maxChars: 220 })).filter((x) => x.length >= 2).slice(0, 80);
  for (const intent of Object.keys(raw).slice(0, 40)) {
    if (!/^[a-z_]{2,32}$/.test(intent)) continue;
    for (const band of ["cold", "warm", "hot"] as CogBand[]) {
      const b = raw[intent]?.[band];
      if (!b) continue;
      const react = lines(b.react), pull = lines(b.pull), close = lines(b.close);
      if (!react.length && !pull.length) continue;
      (out[intent] ||= {})[band] = { react, pull, ...(close.length ? { close } : {}) };
    }
  }
  return out;
}

export type CogInput = {
  intent: string;
  heat: number;
  mustSell?: boolean;
  technique?: string;
  recentBot?: string[];
  leadName?: string | null;
  /** última mensagem do lead (para espelhar o jeito de escrever) */
  leadText?: string;
};

/** Reação direta ao texto do lead — evita resposta genérica que serve pra qualquer um. */
function reactFromLead(leadText: string, recent: string[] = [], heat = 0): string | null {
  const pickFresh = (pool: string[], rec: string[]) => pickBest(pool, rec, { leadText, heat });
  const t = (leadText || "").toLowerCase();
  if (!t.trim()) return null;
  // Conversa de abertura: o lead perguntou algo simples e a resposta tem que responder ISSO (não cair em "me diz com detalhe")
  if (/\b(j[aá]\s+(gozou|gozei|se\s+tocou|ficou\s+molhad\w*))\b/.test(t)) {
    return pickFresh([
      "hoje ainda não... tava esperando alguém me dar motivo",
      "ainda não, e você tá começando a me dar motivo 😏",
    ], recent);
  }
  if (/\b(o\s*que|oque|oq)\s+(voc[eê]\s+|vc\s+)?(faz|t[aá]\s+fazendo|anda\s+fazendo)\b|\bfaz\s+de\s+bom\b/.test(t)) {
    return pickFresh([
      "tô aqui de boa no celular, esperando alguém interessante aparecer",
      "matando o tempo por aqui, até você chegar",
      "relaxando no meu cantinho, e você?",
    ], recent);
  }
  if (/\b(tudo\s+bem|td\s+bem|como\s+(voc[eê]\s+)?(est[aá]|vai|t[aá])|e\s+(voc[eê]|vc|tu|c[eê])|bem\s+e\s+(voc[eê]|vc))\b/.test(t)) {
    return pickFresh([
      "tô bem sim, melhor agora que você apareceu",
      "tudo ótimo por aqui, e com você?",
      "tô ótima, ainda mais com você aqui",
    ], recent);
  }
  if (/\b(bucet\w*|ppk\w*|xerec\w*|xot\w*|vagina)\b/.test(t)) {
    return pickFresh([
      "minha buceta já pensou em você agora",
      "falou buceta e eu já apertei as pernas aqui",
      "quer saber como ela tá? quente e apertada",
    ], recent);
  }
  if (/\b(peit\w*|tet\w*|seio\w*)\b/.test(t)) {
    return pickFresh(["meus peitos já ficaram duros só de ler", "quer ver de perto o que você perguntou"], recent);
  }
  if (/\b(quantos\s+anos|qual\s+(a\s+)?(sua|tua)\s+idade|que\s+idade)\b/.test(t)) {
    return pickFresh(["tenho 24, e você?", "24 aninhos, e você, quantos tem?"], recent);
  }
  if (/\b(qual\s+(o\s+)?(seu|teu)\s+nome|como\s+(voc[eê]\s+|vc\s+)?(se\s+)?chama)\b/.test(t)) {
    return pickFresh(["me chama de Aline, e você?", "Aline, e o seu?"], recent);
  }
  if (/\b(onde\s+(voc[eê]\s+|vc\s+)?(mora|[eé])|de\s+onde\s+(voc[eê]|vc)|qual\s+(sua|tua)\s+cidade)\b/.test(t)) {
    return pickFresh(["moro por aqui mesmo, e você é de onde?", "sou daqui do Brasil, e você?"], recent);
  }
  if (/\b(namorad\w*|casad\w*|solteir\w*|compromissad\w*)\b/.test(t)) {
    return pickFresh(["solteira e sem ninguém pra me tirar do tédio", "sem ninguém, por isso tô aqui conversando contigo"], recent);
  }
  if (/\b(pelad[ao]\w*|sem\s+roupa|nua\b|de\s+calcinha|calcinha|de\s+lingerie|que\s+roupa|vestid[ao]|usando\s+o\s+que)\b/.test(t)) {
    return pickFresh([
      "tô de calcinha só, e já quase tirando 😏",
      "quase pelada... falta só você pedir direito",
      "tô com bem pouca roupa, e você, o que tá fazendo pra mudar isso?",
    ], recent);
  }
  if (/\b(cuzinho|rabo|bunda|b[ou]nd[aã]o|cu\b|anal)\b/.test(t)) {
    return pickFresh([
      "adoro quando alguém pergunta isso, me deixa bem molhadinha",
      "gosto sim, e gosto mais ainda de quem fala sem vergonha",
    ], recent);
  }
  if (/\b(sexo|foder|fode|fud\w*|transar|trepar|meter|comer|gozar|porra|gosta\s+de\s+(dar|foder|fud\w*|sexo))\b/.test(t)) {
    return pickFresh([
      "então para de enrolar e me diz como você me comeria",
      "sexo eu entendo... me fala do seu jeito, sujo",
      "gostei da sinceridade, continua",
    ], recent);
  }
  if (isMediaAsk(t)) {
    return pickFresh([
      "quer ver de verdade, não só imaginar né",
      "foto eu mando quando rola amostra liberada, sem enrolação",
    ], recent);
  }
  if (isContentAsk(t)) {
    return pickFresh([
      "lá dentro tem foto e vídeo exclusivo, sem censura",
      "conteúdo +18 exclusivo, fotos e vídeos que eu não mostro aqui no chat",
    ], recent);
  }
  if (isAccessAsk(t) || /\b(como entro|como faz|link|acesso|vip)\b/.test(t)) {
    return pickFresh([
      "o acesso é no VIP, te explico certinho se você topa",
      "lá dentro tem o que você tá pedindo, sem censura",
    ], recent);
  }
  if (isGreeting(t) && t.length < 40) {
    return pickFresh(["oi", "e aí", "opa"], recent);
  }
  if (isComplaint(t)) {
    return pickFresh([
      "foi mal, travei aqui — me diz de novo o que você quer, sem enrolação",
      "é, me embananei. Fala de novo o que você quer que eu sigo direto",
      "desculpa o travamento. Me conta de novo o que você tá pedindo",
    ], recent);
  }
  return null;
}

/** Monta a resposta: ancora no lead → árvore do painel → padrão. */
export function cognitiveHotCompose(input: CogInput, custom?: CogTree | null): string {
  const recent = input.recentBot || [];
  const band = bandOf(input.heat);
  const near: CogBand[] = band === "cold" ? ["cold", "warm", "hot"] : band === "warm" ? ["warm", "hot", "cold"] : ["hot", "warm", "cold"];
  const find = (tree: CogTree | null | undefined, intent: string): CogBranch | null => {
    for (const b of near) { const br = tree?.[intent]?.[b]; if (br && (br.react.length || br.pull.length)) return br; }
    return null;
  };
  const intent = input.intent;
  const branch = find(custom, intent) || find(DEFAULT_COG_TREE, intent) || find(custom, "unknown") || find(DEFAULT_COG_TREE, "unknown")!;

  const ctx: PickCtx = { leadText: input.leadText || "", heat: input.heat, intent };
  const pickFresh = (pool: string[], rec: string[]) => pickBest(pool, rec, ctx);
  const leadText = input.leadText || "";
  const leadQ = leadIsQuestion(leadText);
  // Filtro inteligente de contextos: resposta alinhada; se lead perguntou, não empilha outra pergunta.
  const ctxHit = matchContext(leadText, input.heat, recent);
  if (ctxHit) {
    let out = ctxHit;
    if (leadQ && isQuestion(out)) {
      out = out.replace(/[?？]+\s*$/, "").replace(/\s+$/, "") || out;
    }
    if (input.mustSell && !leadQ) {
      const pool = [...(branch.close || []), ...(CLOSERS[input.technique || ""] || []), ...CLOSERS.default];
      const closer = pickFresh(pool, recent);
      if (closer && !isQuestion(closer) && (out + closer).length <= 220) {
        const base = out.replace(/[.!?…]*$/, "");
        out = `${base}${/[\u{1F300}-\u{1FAFF}]$/u.test(base) ? " " : "... "}${closer}`;
      }
    }
    return casualize(humanizeText(out, { leadName: input.leadName, maxChars: 230 }), leadText);
  }
  const anchored = reactFromLead(leadText, recent, input.heat);
  const react = anchored || pickFresh(branch.react, recent);
  let tail = "";
  if (input.mustSell) {
    const pool = [...(branch.close || []), ...(CLOSERS[input.technique || ""] || []), ...CLOSERS.default];
    tail = pickFresh(pool, recent);
  } else if (!leadQ && !isQuestion(react || "")) {
    // Só puxa cena se o lead NÃO perguntou e a reação já não é pergunta
    const pullPool = (branch.pull || []).filter((p) => !leadQ || !isQuestion(p));
    tail = pickFresh(pullPool.length ? pullPool : branch.pull, recent);
    if (isQuestion(react || "") && isQuestion(tail)) tail = "";
  }
  // Ancorado: evita pull genérico que foge do assunto
  if (anchored && tail && /lá dentro|me conta o que|o que você quer saber|hora certa de aparecer|me diz com detalhe/i.test(tail)) {
    tail = leadQ ? "" : pickFresh(["continua, tô ouvindo", "fala mais que eu gosto", "tô no mesmo clima que você"], recent);
  }
  // Nunca: resposta = pergunta + pergunta
  if (isQuestion(react || "") && isQuestion(tail)) tail = "";
  if (leadQ && isQuestion(tail)) tail = "";
  const text = [react, tail].filter(Boolean).join(react && /[.!?…😏😈🔥]$/.test(react || "") ? " " : "... ");
  return casualize(humanizeText(text, { leadName: input.leadName, maxChars: 230 }), leadText);
}
