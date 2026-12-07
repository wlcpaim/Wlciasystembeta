/**
 * Motor de humanização — intermedia TODA mensagem automática antes do envio (ex.: remarketing).
 * Limpa marcadores/nome, remove frases de atendente, evita repetir mensagens recentes e calcula o ritmo de digitação.
 */
const ASSISTANT_TICS = [
  /\bcomo posso ajudar\b[^.!?…]*[.!?…]?/gi,
  /\bestou à disposição\b[^.!?…]*[.!?…]?/gi,
  /\bfique à vontade\b[^.!?…]*[.!?…]?/gi,
  /\bsinta-se à vontade\b[^.!?…]*[.!?…]?/gi,
  /\bnão hesite em\b[^.!?…]*[.!?…]?/gi,
];

/** Remove {nome}, [nome] e variações; arruma vírgulas/espaços que sobram ("Oi , tudo" → "Oi, tudo"). */
export function stripNamePlaceholders(t: string): string {
  return t
    .replace(/[\{\[]\s*(nome|name|first_?name|primeiro_?nome)\s*[\}\]]/gi, "")
    .replace(/\s+([,.!?…])/g, "$1")
    .replace(/,\s*([,.!?…])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/** Remove o nome do lead do texto (a IA às vezes insiste em usá-lo). */
export function stripLeadName(t: string, name?: string | null): string {
  const n = (name || "").trim();
  if (n.length < 2) return t;
  const esc = n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return t.replace(new RegExp(`[,\\s]*\\b${esc}\\b`, "gi"), "").replace(/\s+([,.!?…])/g, "$1").replace(/^[,\s]+/, "").trim();
}

const words = (s: string) => new Set(s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w.length > 2));

/** Similaridade (0–1) entre duas mensagens. */
export function similarity(a: string, b: string): number {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / Math.min(A.size, B.size);
}

export function repeatsRecent(text: string, recent: string[], limit = 0.7): boolean {
  return recent.some((r) => similarity(text, r) >= limit);
}

/** Limpeza final: sem marcadores, sem aspas, sem tom de atendente, no máx. 2 frases curtas. */
export function humanizeText(raw: string, opts?: { leadName?: string | null; maxChars?: number }): string {
  let t = String(raw || "").trim().replace(/^["'“”]+|["'“”]+$/g, "");
  // Anti-vazamento: tags de mídia e arquivos nunca vão pro lead
  t = t.replace(/\[\s*M[IÍ]DIA[^\]]*\]/gi, "");
  t = t.replace(/\bM[IÍ]DIA\s*:\s*\S+/gi, "");
  t = t.replace(/\b[\w.-]+\.(?:jpg|jpeg|png|gif|webp|mp4|mov|webm)\b/gi, "");
  t = t.replace(/desejo\s+[ée]\s+um\s+caminho\s+sem\s+volta[.!]*/gi, "");
  t = t.replace(/^[\s,.;:]+/, "").replace(/[ \t]{2,}/g, " ").trim();
  if (t && /^[a-zà-ú]/.test(t)) t = t.charAt(0).toUpperCase() + t.slice(1);
  t = stripNamePlaceholders(t);
  t = stripLeadName(t, opts?.leadName);
  for (const re of ASSISTANT_TICS) t = t.replace(re, "");
  // Aberturas genéricas demais (deixam o bot repetitivo)
  t = t.replace(/^(hmm+|h+m+|ai+\.?|nossa\.?|olha\.?|então\.?)\s*[.…,]*\s*/i, "");
  t = t.replace(/\n{3,}/g, "\n\n").replace(/[ \t]{2,}/g, " ").trim();
  const max = opts?.maxChars ?? 280;
  if (t.length > max) {
    const s = t.split(/(?<=[.!?…])\s+/).slice(0, 2).join(" ");
    t = s.length >= 8 ? s : t.slice(0, max);
  }
  return t;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Tempo de "digitando…" proporcional ao texto, com variação. `cap` limita pelo orçamento do ciclo. */
export function typingDelayMs(len: number, cap = 4000): number {
  return Math.round(Math.min(cap, Math.max(900, 700 + len * rand(35, 60))));
}
