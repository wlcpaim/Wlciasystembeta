/**
 * Saneamento de textos exibidos na landing pública do escritório.
 * Nunca deixa passar código PIX, links, e-mails, telefones ou números longos.
 */

const MAX_TEXT = 90;
const MAX_NAME = 10;

export function sanitizeOfficeText(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let t = String(raw).replace(/\s+/g, " ").trim();
  if (!t) return null;
  // Mensagens com PIX copia-e-cola: não expor o código.
  if (/000201|br\.gov\.bcb|pix/i.test(t) && /[A-Za-z0-9]{40,}/.test(t)) return "PIX enviado";
  t = t
    .replace(/https?:\/\/\S+|www\.\S+|t\.me\/\S+/gi, "[link]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]")
    .replace(/\+?\d[\d\s().-]{7,}\d/g, "[número]")
    .replace(/\S{30,}/g, "[código]");
  if (t.length > MAX_TEXT) t = t.slice(0, MAX_TEXT - 1).trimEnd() + "…";
  return t;
}

/** Primeiro nome exibível (sem @, sem símbolos), com fallback seguro. */
export function officeLeadName(
  conv: { displayName?: string | null; firstName?: string | null; username?: string | null },
  id: string
): string {
  const base = conv.displayName || conv.firstName || conv.username || "";
  const first = base.replace(/^@/, "").trim().split(/\s+/)[0] || "";
  const clean = first.replace(/[^\p{L}\p{N}_.-]/gu, "").slice(0, MAX_NAME);
  return clean || `Lead ${id.slice(-4).toUpperCase()}`;
}
