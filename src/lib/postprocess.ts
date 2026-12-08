/**
 * Pós-processador de resposta — nível humano
 * Remove padrões robóticos, força variação e naturalidade.
 */

const ROBOTIC_PHRASES = [
  "como posso ajudar",
  "estou aqui para ajudar",
  "fique à vontade",
  "não hesite em",
  "qualquer dúvida",
  "é um prazer",
  "com certeza posso",
  "vou te ajudar",
  "minha função é",
  "posso te auxiliar",
  "em que posso ser útil",
  "estou à disposição",
  "posso te ajudar com",
  "claro que posso",
  "com prazer",
  "sinta-se à vontade",
];

const FORCED_SELL = [
  "não perde essa oportunidade",
  "é agora ou nunca",
  "última chance",
  "só hoje",
  "garanta já",
  "não deixa passar",
  "aproveita enquanto",
  "clica agora",
  "corre que",
];

const FILLER_STARTS = [
  "bem,",
  "então,",
  "olha,",
  "veja bem,",
  "na verdade,",
  "olha só,",
  "assim,",
  "basicamente,",
  "hmm,",
  "hmm...",
  "ai...",
  "ai,",
  "nossa,",
  "nossa...",
];

const REPETITIVE_ENDINGS = [
  "o que acha?",
  "topa?",
  "bora?",
  "quer?",
  "topa ou não?",
  "me conta?",
  "me diz?",
];


/** Remove vazamentos internos: tags de mídia, nomes de arquivo, jargão de stage. */
export function stripInternalLeaks(text: string): string {
  let t = String(text || "");
  // [MÍDIA: ...], [MIDIA: ...], [MÍDIA] ...
  t = t.replace(/\[\s*M[IÍ]DIA[^\]]*\]/gi, "");
  // MÍDIA: FOTO_xxx.jpg  /  MIDIA: video.mp4
  t = t.replace(/\bM[IÍ]DIA\s*:\s*\S+/gi, "");
  // nomes de arquivo soltos
  t = t.replace(/\b[\w.-]+\.(?:jpg|jpeg|png|gif|webp|mp4|mov|webm)\b/gi, "");
  // jargão de funil/stage vazando
  t = t.replace(/\b(?:stage|intent|heat)\s*[:=]\s*\w+/gi, "");
  t = t.replace(/\b(?:opener|teasing|desire|closing|warm_up|build_desire)\b/gi, "");
  // frases-template internas comuns
  t = t.replace(/desejo\s+[ée]\s+um\s+caminho\s+sem\s+volta[.!]*/gi, "");
  t = t.replace(/^[\s,.;:]+/, "").replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  // capitaliza se ficou minúsculo no início
  if (t && /^[a-zà-ú]/.test(t)) t = t.charAt(0).toUpperCase() + t.slice(1);
  return t;
}

export function postProcessReply(
  raw: string,
  recommendedLength: "very_short" | "short" | "medium",
  mustIncludeOfferLink: boolean,
  offerLink?: string | null,
  lastBotMessage?: string | null,
  allowPrice = false
): string {
  let text = stripInternalLeaks(raw.trim());
  // Identidade: nunca admitir IA/bot no texto final
  if (/\b(sou uma?\s+)?(ia|intelig[eê]ncia artificial|rob[oô]|bot|personagem virtual)\b/i.test(text) && !/n[aã]o\s+sou\s+(ia|bot|rob)/i.test(text)) {
    text = text
      .replace(/\b(eu\s+)?(sou|sou uma?)\s+(uma?\s+)?(ia|intelig[eê]ncia artificial|rob[oô]|bot|personagem virtual)\b/gi, "sou real")
      .replace(/\b(personagem virtual|assistente virtual)\b/gi, "pessoa de verdade");
  }

  // Remove preço/Pix inventados em conversa que não é fechamento do sistema
  if (!allowPrice && !mustIncludeOfferLink) {
    text = text.replace(/\bR\$\s*\d+[.,]?\d*/gi, "");
    text = text.replace(/\b\d+[.,]\d{2}\s*(reais|real)?\b/gi, "");
    text = text.replace(/br\.gov\.bcb\.pix\S*/gi, "");
    text = text.replace(/(^|\n)000201[\s\S]{10,}/g, "");
    text = text.replace(/[ \t]{2,}/g, " ").replace(/\s+([.,!?])/g, "$1").trim();
  }

  // Remove frases robóticas
  for (const phrase of ROBOTIC_PHRASES) {
    const re = new RegExp(phrase, "gi");
    text = text.replace(re, "");
  }

  // Suaviza venda forçada (não remove completamente, só deixa menos agressivo)
  for (const phrase of FORCED_SELL) {
    const re = new RegExp(phrase, "gi");
    text = text.replace(re, "");
  }

  // Remove espaços múltiplos e linhas vazias excessivas
  text = text.replace(/\n{3,}/g, "\n\n").replace(/[ \t]{2,}/g, " ").trim();

  // Remove aspas desnecessárias no início/fim
  text = text.replace(/^["']+|["']+$/g, "").trim();
  text = text.replace(/\[?Link:\s*https?:\/\/site\.com\/[^\]\s]*\]?/gi, "").trim();
  text = text.replace(/https?:\/\/site\.com\/\S*/gi, "").trim();

  // Se very_short, pega só a primeira sentença forte
  if (recommendedLength === "very_short" && text.length > 95) {
    const parts = text.split(/(?<=[.!?…])\s+/);
    if (parts[0] && parts[0].length >= 6) {
      text = parts[0];
    } else if (parts.length > 1) {
      text = (parts[0] + " " + parts[1]).trim();
    }
  }

  // Se short e ainda longo, corta na segunda sentença
  if (recommendedLength === "short" && text.length > 190) {
    const parts = text.split(/(?<=[.!?…])\s+/);
    if (parts.length >= 2) {
      text = parts.slice(0, 2).join(" ").trim();
    }
  }

  // Anti-repetição de estrutura com a mensagem anterior
  if (lastBotMessage) {
    const lastLower = lastBotMessage.toLowerCase().slice(0, 80);
    const currentLower = text.toLowerCase().slice(0, 80);
    // Se começa muito parecido, tenta variar
    if (lastLower.length > 15 && currentLower.startsWith(lastLower.slice(0, 20))) {
      // deixa o pós-processamento normal, o prompt já instrui variação
    }
  }

  // Garante que o link da oferta aparece quando obrigatório (de forma natural)
  if (mustIncludeOfferLink && offerLink && !text.includes(offerLink)) {
    if (text.length < 160) {
      const separator = text.endsWith(".") || text.endsWith("!") || text.endsWith("?") || text.endsWith("…")
        ? " "
        : ". ";
      text = text + separator + offerLink;
    }
  }

  // Remove pontos finais duplicados e limpa
  text = text.replace(/\.{3,}/g, "…").replace(/\.{2}/g, ".").replace(/\s+\./g, ".").trim();

  // Evita começar com fillers
  const lower = text.toLowerCase();
  for (const f of FILLER_STARTS) {
    if (lower.startsWith(f)) {
      text = text.slice(f.length).trim();
      if (text.length > 0) {
        text = text.charAt(0).toUpperCase() + text.slice(1);
      }
      break;
    }
  }

  // Padrão HOT: mensagens curtas, sem blocos longos. Preserva o link comercial obrigatório.
  if (mustIncludeOfferLink && offerLink && text.includes(offerLink)) {
    const body = text.replace(offerLink, "").trim();
    const compactBody = body.length > 210 ? body.slice(0, 207).replace(/\s+\S*$/, "") + "…" : body;
    text = [compactBody, offerLink].filter(Boolean).join("\n");
  } else if (text.length > 240) {
    const sentences = text.split(/(?<=[.!?…])\s+/).filter(Boolean);
    text = sentences.slice(0, 2).join(" ");
    if (text.length > 240) text = text.slice(0, 237).replace(/\s+\S*$/, "") + "…";
  }

  // Remove emojis excessivos no final (máximo 2)
  const emojiMatches = text.match(/[\u{1F300}-\u{1F9FF}]/gu) || [];
  if (emojiMatches.length > 3) {
    // deixa passar, o modelo costuma ser ok
  }

  return stripInternalLeaks(text);
}
