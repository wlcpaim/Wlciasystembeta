/**
 * Mensagem do Pix humanizada: um único bloco (texto curto escrito com base na conversa + valor + código).
 * A IA escreve só a frase de abertura; valor e código são montados por nós (a IA nunca toca no código).
 * Qualquer falha/demora cai num texto pronto que também considera o que o lead acabou de dizer.
 */
import { prisma } from "./db";
import { getPersona, type SpecialistKey } from "./agents";
import { generateWithPersona } from "./gemini";
import { humanizeText, repeatsRecent } from "./humanize";
import { normalizePixCode } from "./payment";
import { isMediaAsk } from "./intent";
import { HOT_STYLE } from "./hot-style";

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

/** "Oferta especial (-36%)" → "Oferta especial" (a % calculada em cima do preço máximo confunde o lead) */
export function cleanPlanLabel(label: string | null | undefined): string {
  return String(label || "Acesso VIP").replace(/\s*\(\s*-?\d+\s*%\s*\)/g, "").trim() || "Acesso VIP";
}

export type PixCopyInput = {
  conversationId: string;
  botId?: string | null;
  specialistKey: string;
  displayName?: string | null;
  amount: number;
  planLabel?: string | null;
  pixCode: string;
  timeoutMinutes: number;
};

function fallbackIntro(spec: string, name: string, lastUser: string): string {
  const n = name ? `, ${name}` : "";
  const t = lastUser.toLowerCase();
  const ptBr = (s: string) => s;

  if (spec === "freefire") {
    return pick([
      `Fechou${n}! O código tá aqui embaixo, é só copiar e colar no banco 🔥`,
      `Bora${n}! Paga pelo código abaixo que eu libero seu gift na hora`,
    ]);
  }
  if (spec === "mkt") {
    return pick([
      `Perfeito${n}. O código Pix está logo abaixo, é só copiar e pagar no seu banco.`,
      `Combinado${n}! Segue o código Pix aqui embaixo, assim que cair eu libero.`,
    ]);
  }
  if (isMediaAsk(t)) {
    return pick([
      `Aqui no chat eu não mostro${n}… mas lá dentro você vê tudo, sem censura, eu me tocando pra você 😈 copia o código aqui embaixo`,
      `Quer ver de verdade${n}? Lá no VIP eu mostro tudinho 🔥 é só copiar o código aqui embaixo`,
    ]);
  }
  if (/quanto|pre[cç]o|valor|custa/.test(t)) {
    return pick([
      `Fica nesse valor aqui embaixo${n} 😏 é só copiar o código que eu libero na hora`,
      `Te passei o valor logo abaixo${n} 😈 paga pelo código e já entra`,
    ]);
  }
  if (/desconto|barato|caro|sem grana|n[aã]o tenho|menos/.test(t)) {
    return pick([
      `Fiz um preço só pra você${n} 😈 paga o código aqui embaixo e eu te mostro tudo, bem de perto`,
      `Tá bom, baixei pra você${n}… copia o código abaixo que eu tô doida pra te mostrar 🔥`,
    ]);
  }
  return pick([
    `Tô aqui molhada te esperando${n} 😈 copia o código aqui embaixo e vem me ver sem censura`,
    `Paga rapidinho${n} que eu já te libero tudo, tô louca pra você me ver 🔥 o código tá aqui embaixo`,
    `Fechou${n}? Copia o código aqui embaixo e eu te mostro tudo agora 😏`,
  ]);
}

async function aiIntro(i: PixCopyInput, lastUser: string): Promise<string | null> {
  const spec = (i.specialistKey || "hot") as SpecialistKey;
  const persona = await getPersona(spec, i.botId ?? null);
  const rows = await prisma.message.findMany({
    where: { conversationId: i.conversationId, role: { in: ["user", "assistant"] } },
    orderBy: { createdAt: "desc" },
    take: 10,
  });
  const history = rows
    .reverse()
    .filter((m) => !m.content.includes("000201")) // não devolve códigos Pix antigos para a IA
    .map((m) => ({ role: (m.role === "user" ? "user" : "model") as "user" | "model", parts: [{ text: m.content.slice(0, 400) }] }));

  const style = spec === "hot" || spec === "linkhot" ? `\n${HOT_STYLE}` : "";
  const task = `${style}

[TAREFA: MENSAGEM DO PIX]
O lead vai pagar agora. Escreva SÓ a frase que acompanha o código Pix, no seu jeito de falar.
- 1 a 2 frases curtas (no máximo 220 caracteres), português do Brasil, tom de conversa de celular, no mesmo clima quente da conversa (explícita como o lead).
- Responda ao que o lead disse por último ("${lastUser.slice(0, 120)}"): se pediu foto, desconto ou hesitou, mostre que leu e conduza com naturalidade.
- Termine apontando para o código logo abaixo (ex.: "é só copiar o código aqui embaixo").
- NÃO escreva o código Pix, valor, preço, porcentagem, link nem "R$" (o valor aparece em outra linha).
- Sem lista, sem aspas, sem markdown, no máximo 2 emojis. Não prometa foto/vídeo específico.
- Não use o nome do lead nem placeholders como {nome}.
Responda apenas com a mensagem.`;

  const raw = await Promise.race([
    generateWithPersona(persona.systemPrompt + task, history, "[gere só a mensagem que acompanha o Pix]", {
      botId: i.botId ?? null,
      leadKey: i.conversationId,
      engine: "pix", budgetMs: 8_000,
    }),
    new Promise<null>((r) => setTimeout(() => r(null), 8000)),
  ]);
  if (!raw) return null;

  const text = raw
    .replace(/["“”`*_#]/g, "")
    .replace(/\n{2,}/g, "\n")
    .trim();
  if (!text || text.length > 260) return null;
  if (/000201|https?:\/\/|R\$|\d+\s*%/i.test(text)) return null; // IA tentou colocar código/valor/link: descarta
  const clean = humanizeText(text, { leadName: i.displayName, maxChars: 260 });
  const recentBot = rows.filter((m) => m.role === "assistant").slice(0, 4).map((m) => m.content);
  if (!clean || repeatsRecent(clean, recentBot, 0.75)) return null; // igual ao que o bot já disse: tenta de novo / usa outro texto
  return clean;
}

/**
 * Monta o texto completo do bloco Pix (sem o código, que o sendPixBlock coloca em <code>) + o código normalizado.
 * ai=false usa só os textos prontos (reenvio / sem IA).
 */
export async function makePixParts(i: PixCopyInput, opts: { ai: boolean }): Promise<{ intro: string; pixCode: string }> {
  const code = normalizePixCode(i.pixCode);
  const name = ""; // sem nome do lead nas mensagens

  let lastUser = "";
  try {
    const last = await prisma.message.findFirst({
      where: { conversationId: i.conversationId, role: "user" },
      orderBy: { createdAt: "desc" },
    });
    lastUser = last?.content || "";
  } catch {}

  let lead: string | null = null;
  if (opts.ai) {
    for (let attempt = 0; attempt < 2 && !lead; attempt++) {
      try {
        lead = await aiIntro(i, lastUser);
      } catch {
        lead = null;
      }
    }
  }
  if (!lead) lead = fallbackIntro(i.specialistKey, name, lastUser);

  const intro = `${lead}\n\n💰 ${brl(i.amount)} · ${cleanPlanLabel(i.planLabel)}\n⏳ Válido por ${i.timeoutMinutes} min`;
  return { intro, pixCode: code };
}
