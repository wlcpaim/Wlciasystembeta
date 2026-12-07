/**
 * Motor de Ofertas — detecta o potencial de compra pela conversa e monta a oferta (valor + nome).
 * - Valor: abre no ponto que o lead aparenta pagar (entre mínimo e máximo) e desce até o mínimo a cada objeção/novo Pix.
 * - Se o lead cita um valor ("pago 20 se..."), a oferta abre exatamente nele (dentro do intervalo).
 * - Nome: sempre contextual e variado (duração conforme o valor + bônus + tema do que o lead pediu), sem repetir os recentes.
 */
export type OfferInput = {
  min: number;
  max: number;
  heat: number; // 1-10
  purchaseIntent: number; // 0-10
  leadTexts: string[]; // mensagens do lead (mais antigas → mais recentes)
  priorPayments: number; // Pix já gerados nesta conversa
  objection?: boolean;
  recentLabels?: string[]; // nomes de ofertas já usados (conversa + recentes)
  product?: string; // "VIP"
};
export type OfferOut = { amount: number; planType: "base" | "downsell"; label: string; potential: number };

const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();

/** Valor que o lead disse que paga/tem ("pago 20", "tenho 15", "20 reais", "r$ 25"). */
export function detectLeadPrice(text: string): number | null {
  const t = String(text || "").toLowerCase();
  const m =
    t.match(/(?:pago|pagaria|pagar|tenho|entro\s+por|dou|posso\s+pagar|ate|até)\s*(?:uns?\s*)?(?:r\$\s*)?(\d{1,4}(?:[.,]\d{1,2})?)/) ||
    t.match(/r\$\s*(\d{1,4}(?:[.,]\d{1,2})?)/) ||
    t.match(/(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:reais|real|conto|pila)\b/);
  if (!m) return null;
  const v = parseFloat(m[1].replace(",", "."));
  return Number.isFinite(v) && v > 0 ? v : null;
}

const RICH = /(sem limite|quanto quiser|pago bem|pago o que for|tudo que tiver|premium|completo|o mais caro|vip completo)/;
const POOR = /(sem grana|sem dinheiro|desempregad|so tenho|só tenho|t[oô] liso|caro|barato|desconto|menos|n[aã]o tenho)/;

/** 0..1 — quanto maior, mais alto o valor de abertura. */
export function buyingPotential(i: Pick<OfferInput, "heat" | "purchaseIntent" | "leadTexts">): number {
  const all = i.leadTexts.join(" \n ").toLowerCase();
  let p = 0.35;
  p += (clamp(i.heat, 1, 10) / 10) * 0.25;
  p += (clamp(i.purchaseIntent, 0, 10) / 10) * 0.25;
  p += (Math.min(i.leadTexts.length, 12) / 12) * 0.1;
  if (RICH.test(all)) p += 0.1;
  if (POOR.test(all)) p -= 0.2;
  return clamp(p, 0, 1);
}

const THEMES: [RegExp, string][] = [
  [/v[ií]deo/, "vídeos"],
  [/foto|nude|pelad/, "fotos"],
  [/[aá]udio|voz/, "áudios"],
  [/pack|conte[uú]do|tudo/, "conteúdo extra"],
];
const detectTheme = (texts: string[]): string | null => {
  const t = texts.slice(-6).join(" ").toLowerCase();
  for (const [re, name] of THEMES) if (re.test(t)) return name;
  return null;
};

function durationFor(t: number): string {
  if (t >= 0.75) return pick(["30 dias", "1 mês"]);
  if (t >= 0.4) return "15 dias";
  return pick(["7 dias", "1 semana"]);
}

export function buildOfferLabel(opts: { amount: number; min: number; max: number; texts: string[]; recent: string[]; downsell: boolean; product?: string }): string {
  const prod = opts.product || "VIP";
  const t = opts.max > opts.min ? (opts.amount - opts.min) / (opts.max - opts.min) : 1;
  const theme = detectTheme(opts.texts);
  const bonuses = ["presentinho", "mimo", "bônus surpresa", "brinde", "presente extra", "bônus especial"];
  const bonusList = theme ? [...bonuses, `presentinho de ${theme}`, `bônus de ${theme}`, `${theme} de brinde`] : bonuses;
  const tpl = opts.downsell
    ? ["{d} de {p} só pra você + {b}", "Oferta {d} de {p} + {b}", "{d} de {p} no precinho + {b}"]
    : ["{d} de {p} + {b}", "{p} de {d} + {b}", "{d} de acesso {p} + {b}", "Combo {d} {p} + {b}"];
  const used = new Set(opts.recent.map(norm));
  let label = "";
  for (let k = 0; k < 25; k++) {
    label = pick(tpl).replace("{d}", durationFor(t)).replace(/\{p\}/g, prod).replace("{b}", pick(bonusList));
    label = label.charAt(0).toUpperCase() + label.slice(1);
    if (!used.has(norm(label))) break;
  }
  return label;
}

export function buildOffer(i: OfferInput): OfferOut {
  const min = Math.min(i.min, i.max);
  const max = Math.max(i.min, i.max);
  const potential = buyingPotential(i);
  const stated = [...i.leadTexts].reverse().map(detectLeadPrice).find((v) => v != null) ?? null;

  let opening = min + (max - min) * potential;
  let exact = false;
  if (stated != null && stated >= min) {
    opening = clamp(stated, min, max);
    exact = true;
  }

  const level = Math.min(4, i.priorPayments + (i.objection ? 1 : 0));
  const frac = [0, 0.4, 0.7, 0.9, 1][level];
  let amount = opening - (opening - min) * frac;
  if (level >= 4) amount = min;
  else if (!(exact && level === 0) && amount > min) amount = Math.floor(amount) + 0.9; // preço "psicológico" x,90
  amount = clamp(Math.round(amount * 100) / 100, min, max);

  const downsell = level > 0;
  const label = buildOfferLabel({ amount, min, max, texts: i.leadTexts, recent: i.recentLabels || [], downsell, product: i.product });
  return { amount, planType: downsell ? "downsell" : "base", label, potential };
}
