/**
 * Motor de Ofertas — detecta serviço desejado + potencial de compra e monta oferta (valor + nome).
 * - Serviço: videochamada, áudio, vídeo, foto/pack, personalizado, VIP genérico (identificação avançada).
 * - Valor: low-ticket (min) como base; multiplica por serviço; abre no potencial do lead; desce em objeção/Pix.
 * - Se o lead cita valor ("pago 20"), abre nele (dentro do intervalo do serviço).
 * - Nome contextual ao serviço, sem repetir recentes. Sem restrições de conteúdo (+18).
 */
export type OfferInput = {
  min: number;
  max: number;
  heat: number; // 1-10
  purchaseIntent: number; // 0-10
  leadTexts: string[]; // mensagens do lead (mais antigas → mais recentes)
  priorPayments: number; // Pix já gerados nesta conversa
  objection?: boolean;
  recentLabels?: string[]; // nomes de ofertas já usados
  product?: string; // "VIP"
};
export type OfferOut = {
  amount: number;
  planType: "base" | "downsell";
  label: string;
  potential: number;
  service: ServiceKind;
};

export type ServiceKind =
  | "video_call"
  | "audio"
  | "video"
  | "photo"
  | "pack"
  | "custom"
  | "vip";

const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Valor que o lead disse que paga/tem. */
export function detectLeadPrice(text: string): number | null {
  const t = String(text || "").toLowerCase();
  const m =
    t.match(
      /(?:pago|pagaria|pagar|tenho|entro\s+por|dou|posso\s+pagar|ate|até)\s*(?:uns?\s*)?(?:r\$\s*)?(\d{1,4}(?:[.,]\d{1,2})?)/
    ) ||
    t.match(/r\$\s*(\d{1,4}(?:[.,]\d{1,2})?)/) ||
    t.match(/(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:reais|real|conto|pila)\b/);
  if (!m) return null;
  const v = parseFloat(m[1].replace(",", "."));
  return Number.isFinite(v) && v > 0 ? v : null;
}

const RICH =
  /(sem limite|quanto quiser|pago bem|pago o que for|tudo que tiver|premium|completo|o mais caro|vip completo)/;
const POOR =
  /(sem grana|sem dinheiro|desempregad|so tenho|só tenho|t[oô] liso|caro|barato|desconto|menos|n[aã]o tenho)/;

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

/** Detecção avançada do serviço desejado (última fala pesa mais). */
export function detectService(texts: string[]): ServiceKind {
  const recent = texts.slice(-8).join(" \n ");
  const t = norm(recent);
  // ordem: mais específico primeiro
  if (
    /video\s*chamada|videochamada|chamada\s*de\s*video|chamada\s*video|video\s*call|ligar|me\s*liga|call\s*de\s*video|face\s*time|facetime|meet\s*ao\s*vivo|ao\s*vivo\s*comigo|ver\s*voce\s*ao\s*vivo|te\s*ver\s*ao\s*vivo/.test(
      t
    )
  )
    return "video_call";
  if (
    /audio|mensagem\s*de\s*voz|manda\s*voz|ouvir\s*(sua|tua)?\s*voz|sua\s*voz|audio\s*sujo|audio\s*gemendo|gemido\s*em\s*audio/.test(
      t
    )
  )
    return "audio";
  if (
    /personalizad[oa]|sob\s*medida|do\s*jeito\s*que\s*eu\s*quero|pedido\s*especial|custom|exclusiv[oa]\s*pra\s*mim|so\s*pra\s*mim|feito\s*pra\s*mim/.test(
      t
    )
  )
    return "custom";
  if (/pack|combo|tudo\s*junto|conteudo\s*completo|acesso\s*completo|full\s*pack|pacote/.test(t)) return "pack";
  if (
    /v[ií]deo|video\s*sujo|video\s*se\s*tocando|video\s*gozando|filmando|grava|grava[cç][aã]o/.test(t) &&
    !/chamada|ligar|ao\s*vivo/.test(t)
  )
    return "video";
  if (/foto|nudes?|pelad|selfie|pack\s*de\s*foto|imagens?|mostra\s*(o\s*)?(corpo|peitos|bunda)/.test(t)) return "photo";
  return "vip";
}

/**
 * Faixa de preço realista a partir do low-ticket (min) e do serviço.
 * Multiplicadores pensados para +18: videochamada bem acima do pack básico.
 */
export function servicePriceRange(
  service: ServiceKind,
  min: number,
  max: number
): { lo: number; hi: number } {
  const base = Math.max(1, min);
  const top = Math.max(base, max);
  // multiplicadores sobre o low-ticket
  const table: Record<ServiceKind, [number, number]> = {
    photo: [1.0, 2.2],
    audio: [1.3, 2.8],
    video: [1.6, 3.5],
    pack: [1.4, 3.0],
    custom: [2.0, 4.5],
    video_call: [3.0, 6.5],
    vip: [1.0, 1.0], // usa min/max crus
  };
  const [a, b] = table[service];
  if (service === "vip") return { lo: base, hi: top };
  const lo = clamp(Math.round(base * a * 10) / 10, base, top);
  const hi = clamp(Math.round(base * b * 10) / 10, lo, top);
  return { lo, hi };
}

const SERVICE_LABEL: Record<ServiceKind, string> = {
  video_call: "Videochamada",
  audio: "Áudios VIP",
  video: "Vídeos",
  photo: "Fotos",
  pack: "Pack completo",
  custom: "Conteúdo personalizado",
  vip: "VIP",
};

function durationFor(t: number, service: ServiceKind): string {
  if (service === "video_call") return pick(["15 min", "20 min", "30 min"]);
  if (service === "audio") return pick(["pack de áudios", "áudios exclusivos", "voz + gemidos"]);
  if (service === "custom") return pick(["pedido sob medida", "feito pra você", "exclusivo"]);
  if (t >= 0.75) return pick(["30 dias", "1 mês"]);
  if (t >= 0.4) return "15 dias";
  return pick(["7 dias", "1 semana"]);
}

export function buildOfferLabel(opts: {
  amount: number;
  min: number;
  max: number;
  texts: string[];
  recent: string[];
  downsell: boolean;
  product?: string;
  service?: ServiceKind;
}): string {
  const service = opts.service || detectService(opts.texts);
  const prod = service === "vip" ? opts.product || "VIP" : SERVICE_LABEL[service];
  const t = opts.max > opts.min ? (opts.amount - opts.min) / (opts.max - opts.min) : 1;
  const dur = durationFor(t, service);
  const bonuses = [
    "presentinho",
    "mimo",
    "bônus surpresa",
    "brinde",
    "presente extra",
    "bônus especial",
    "sem censura",
  ];
  const tpl =
    service === "video_call"
      ? opts.downsell
        ? ["{p} {d} só pra você", "{p} {d} no precinho", "Sessão {p} {d}"]
        : ["{p} {d} + {b}", "Sessão {p} {d}", "{p} ao vivo {d}"]
      : service === "audio"
        ? opts.downsell
          ? ["{p} só pra você + {b}", "{p} no precinho"]
          : ["{p} + {b}", "Pack {p} + {b}", "{p} exclusivos"]
        : opts.downsell
          ? ["{d} de {p} só pra você + {b}", "Oferta {d} de {p} + {b}", "{d} de {p} no precinho + {b}"]
          : ["{d} de {p} + {b}", "{p} de {d} + {b}", "{d} de acesso {p} + {b}", "Combo {d} {p} + {b}"];

  const used = new Set(opts.recent.map(norm));
  let label = "";
  for (let k = 0; k < 30; k++) {
    label = pick(tpl)
      .replace("{d}", dur)
      .replace(/\{p\}/g, prod)
      .replace("{b}", pick(bonuses));
    label = label.charAt(0).toUpperCase() + label.slice(1);
    if (!used.has(norm(label))) break;
  }
  return label;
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

  let opening = min + (max - min) * potential;
  let exact = false;
  if (stated != null && stated >= globalMin) {
    // respeita o que o lead disse, mas não abaixo do mínimo global
    opening = clamp(stated, globalMin, max);
    exact = true;
  }

  const level = Math.min(4, i.priorPayments + (i.objection ? 1 : 0));
  const frac = [0, 0.35, 0.65, 0.85, 1][level];
  let amount = opening - (opening - min) * frac;
  if (level >= 4) amount = min;
  else if (!(exact && level === 0) && amount > min) amount = Math.floor(amount) + 0.9;
  amount = clamp(Math.round(amount * 100) / 100, globalMin, globalMax);

  const downsell = level > 0;
  const label = buildOfferLabel({
    amount,
    min,
    max,
    texts: i.leadTexts,
    recent: i.recentLabels || [],
    downsell,
    product: i.product,
    service,
  });
  return { amount, planType: downsell ? "downsell" : "base", label, potential, service };
}
