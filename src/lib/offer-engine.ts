/**
 * Motor de Ofertas inteligente — planos coerentes com o contexto da conversa.
 * Catálogo: ao vivo+zap, packs (cuzinho/buceta/foto+vídeo), VIP 7/15/30/60 dias.
 * Desconto só quando o lead pede (objeção) ou após Pix não pago — nunca na abertura.
 */
export type OfferInput = {
  min: number;
  max: number;
  heat: number;
  purchaseIntent: number;
  leadTexts: string[];
  priorPayments: number;
  objection?: boolean;
  recentLabels?: string[];
  product?: string;
};
export type OfferOut = {
  amount: number;
  planType: "base" | "downsell";
  label: string;
  potential: number;
  service: ServiceKind;
  days?: number;
};

export type ServiceKind =
  | "live_whats"
  | "pack_ass"
  | "pack_pussy"
  | "pack_photo_video"
  | "pack_photo"
  | "video"
  | "audio"
  | "custom"
  | "vip_7"
  | "vip_15"
  | "vip_30"
  | "vip_60"
  | "vip";

const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();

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

export function buyingPotential(i: Pick<OfferInput, "heat" | "purchaseIntent" | "leadTexts">): number {
  const all = i.leadTexts.join(" \n ").toLowerCase();
  let p = 0.4;
  p += (clamp(i.heat, 1, 10) / 10) * 0.25;
  p += (clamp(i.purchaseIntent, 0, 10) / 10) * 0.25;
  p += (Math.min(i.leadTexts.length, 12) / 12) * 0.1;
  if (RICH.test(all)) p += 0.1;
  if (POOR.test(all)) p -= 0.15;
  return clamp(p, 0, 1);
}

export function detectService(texts: string[]): ServiceKind {
  const t = norm(texts.slice(-10).join(" \n "));
  if (/ao\s*vivo|video\s*chamada|videochamada|chamada\s*de\s*video|live\s*comigo|whats?app.*ao\s*vivo|ao\s*vivo.*zap/.test(t))
    return "live_whats";
  if (/cuzinho|pack\s*(do\s*)?cu\b|fotos?\s*(do\s*)?cu\b|nudes?\s*(do\s*)?cu\b|bunda\s*aberta/.test(t))
    return "pack_ass";
  if (/buceta|xota|ppk|pack\s*(da\s*)?(buceta|xota)|fotos?\s*(da\s*)?(buceta|xota)/.test(t))
    return "pack_pussy";
  if (/pack\s*(de\s*)?(foto\s*e\s*)?v[ií]deo|combo\s*(foto|video)|fotos?\s*e\s*v[ií]deos?/.test(t))
    return "pack_photo_video";
  if (/60\s*dias|dois\s*meses|2\s*meses/.test(t)) return "vip_60";
  if (/30\s*dias|1\s*m[eê]s|um\s*mes|mensal/.test(t)) return "vip_30";
  if (/15\s*dias|quinze\s*dias|quinzena/.test(t)) return "vip_15";
  if (/7\s*dias|uma\s*semana|1\s*semana|semanal/.test(t)) return "vip_7";
  if (/personalizad|sob\s*medida|feito\s*pra\s*mim|exclusivo\s*pra\s*mim/.test(t)) return "custom";
  if (/[aá]udio|voz|gemido\s*em\s*[aá]udio/.test(t)) return "audio";
  if (/v[ií]deo|filmando|grava/.test(t) && !/chamada|ao\s*vivo/.test(t)) return "video";
  if (/foto|nudes?|pelad|pack\s*de\s*foto/.test(t)) return "pack_photo";
  if (/vip\s*completo|acesso\s*completo|tudo\s*liberado/.test(t)) return "vip_30";
  return "vip";
}

export function servicePriceRange(service: ServiceKind, min: number, max: number): { lo: number; hi: number; days?: number } {
  const base = Math.max(1, min);
  const top = Math.max(base, max);
  const table: Record<ServiceKind, { mul: [number, number]; floor?: number; days?: number }> = {
    pack_photo: { mul: [1.0, 1.8], floor: base },
    pack_ass: { mul: [1.2, 2.2], floor: Math.max(base, 14.9) },
    pack_pussy: { mul: [1.2, 2.2], floor: Math.max(base, 14.9) },
    pack_photo_video: { mul: [1.5, 2.8], floor: Math.max(base, 19.9) },
    video: { mul: [1.4, 2.5], floor: Math.max(base, 17.9) },
    audio: { mul: [1.1, 2.0], floor: base },
    custom: { mul: [2.0, 4.0], floor: Math.max(base, 29.9) },
    live_whats: { mul: [3.5, 6.0], floor: 79.9 },
    vip_7: { mul: [1.0, 1.6], floor: base, days: 7 },
    vip_15: { mul: [1.4, 2.2], floor: Math.max(base, 19.9), days: 15 },
    vip_30: { mul: [2.0, 3.5], floor: Math.max(base, 29.9), days: 30 },
    vip_60: { mul: [3.0, 5.0], floor: Math.max(base, 49.9), days: 60 },
    vip: { mul: [1.0, 1.0] },
  };
  const cfg = table[service];
  if (service === "vip") return { lo: base, hi: top };
  const lo = clamp(Math.round(Math.max(cfg.floor ?? base, base * cfg.mul[0]) * 10) / 10, base, top);
  const hi = clamp(Math.round(Math.max(lo, base * cfg.mul[1]) * 10) / 10, lo, top);
  return { lo, hi, days: cfg.days };
}

const SERVICE_LABEL: Record<ServiceKind, string> = {
  live_whats: "Ao vivo comigo + WhatsApp",
  pack_ass: "Pack fotos do cuzinho",
  pack_pussy: "Pack fotos da buceta",
  pack_photo_video: "Pack fotos e vídeos",
  pack_photo: "Pack de fotos",
  video: "Pack de vídeos",
  audio: "Pack de áudios",
  custom: "Conteúdo personalizado",
  vip_7: "VIP 7 dias",
  vip_15: "VIP 15 dias",
  vip_30: "VIP 30 dias",
  vip_60: "VIP 60 dias",
  vip: "VIP",
};

export function buildOfferLabel(opts: {
  amount: number;
  min: number;
  max: number;
  texts: string[];
  recent: string[];
  downsell: boolean;
  product?: string;
  service?: ServiceKind;
  days?: number;
}): string {
  const service = opts.service || detectService(opts.texts);
  const name = SERVICE_LABEL[service] || opts.product || "VIP";
  const used = new Set((opts.recent || []).map(norm));
  const extras = opts.downsell
    ? ["só pra você", "condição especial", "no precinho"]
    : ["sem censura", "libera na hora", "acesso imediato"];
  const tpls: string[] = [];
  if (service === "live_whats") tpls.push("{n}", "{n} — sessão", "{n} + acesso");
  else if (String(service).startsWith("pack_") || service === "video" || service === "audio")
    tpls.push("{n}", "{n} + {e}", "{n} completo");
  else if (opts.days) tpls.push(`VIP ${opts.days} dias + {e}`, `{n}`, `Acesso ${opts.days} dias`);
  else tpls.push("{n} + {e}", "{n}", "Combo {n}");
  let label = "";
  for (let k = 0; k < 20; k++) {
    label = pick(tpls).replace("{n}", name).replace("{e}", pick(extras));
    if (!used.has(norm(label))) break;
  }
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function buildOffer(i: OfferInput): OfferOut {
  const globalMin = Math.min(i.min, i.max);
  const globalMax = Math.max(i.min, i.max);
  const service = detectService(i.leadTexts);
  const range = servicePriceRange(service, globalMin, globalMax);
  const min = range.lo;
  const max = range.hi;
  const potential = buyingPotential(i);
  const stated = [...i.leadTexts].reverse().map(detectLeadPrice).find((v) => v != null) ?? null;
  let opening = min + (max - min) * Math.max(potential, 0.55);
  let exact = false;
  if (stated != null && stated >= globalMin) {
    opening = clamp(stated, globalMin, max);
    exact = true;
  }
  // Desconto SÓ se objection ou priorPayments
  const wantDiscount = !!(i.objection || i.priorPayments > 0);
  const level = wantDiscount ? Math.min(4, i.priorPayments + (i.objection ? 1 : 0)) : 0;
  const frac = [0, 0.25, 0.45, 0.65, 0.85][level];
  let amount = opening - (opening - min) * frac;
  if (level >= 4) amount = min;
  else if (!(exact && level === 0) && amount > min) amount = Math.floor(amount) + 0.9;
  amount = clamp(Math.round(amount * 100) / 100, globalMin, globalMax);
  const downsell = level > 0;
  const label = buildOfferLabel({
    amount, min, max, texts: i.leadTexts, recent: i.recentLabels || [], downsell,
    product: i.product, service, days: range.days,
  });
  return { amount, planType: downsell ? "downsell" : "base", label, potential, service, days: range.days };
}
