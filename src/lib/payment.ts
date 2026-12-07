/**
 * Motor de planos inteligentes + criação de PIX + timeout
 */

import { runtimeKey } from "./scope";
import { buildOffer } from "./offer-engine";
import { prisma } from "./db";
import { createPixCharge } from "./syncpay";

export type PlanType = "base" | "downsell" | "upsell" | "custom";

export interface PlanConfigData {
  minPrice: number;
  maxPrice: number;
  basePrice: number;
  maxDiscountPct: number;
  downsellPrice: number;
  upsellPrice: number;
  timeoutMinutes: number;
  deliveryText: string;
  deliveryLink?: string | null;
}

const DEFAULT_PLAN: PlanConfigData = {
  minPrice: 9.9,
  maxPrice: 97,
  basePrice: 29.9,
  maxDiscountPct: 35,
  downsellPrice: 14.9,
  upsellPrice: 49.9,
  timeoutMinutes: 20,
  deliveryText: "Pagamento confirmado! Aqui está o seu acesso:",
  deliveryLink: null,
};

export async function getPlanConfig(specialistKey: string): Promise<PlanConfigData> {
  const row = await prisma.planConfig.findUnique({ where: { specialistKey } });
  if (!row) return { ...DEFAULT_PLAN };

  return {
    minPrice: row.minPrice,
    maxPrice: row.maxPrice,
    basePrice: row.basePrice,
    maxDiscountPct: row.maxDiscountPct,
    downsellPrice: row.downsellPrice,
    upsellPrice: row.upsellPrice,
    timeoutMinutes: row.timeoutMinutes,
    deliveryText: row.deliveryText,
    deliveryLink: row.deliveryLink,
  };
}

export async function upsertPlanConfig(
  specialistKey: string,
  data: Partial<PlanConfigData>
) {
  const current = await getPlanConfig(specialistKey);
  const merged = { ...current, ...data };

  return prisma.planConfig.upsert({
    where: { specialistKey },
    update: {
      minPrice: merged.minPrice,
      maxPrice: merged.maxPrice,
      basePrice: merged.basePrice,
      maxDiscountPct: merged.maxDiscountPct,
      downsellPrice: merged.downsellPrice,
      upsellPrice: merged.upsellPrice,
      timeoutMinutes: merged.timeoutMinutes,
      deliveryText: merged.deliveryText,
      deliveryLink: merged.deliveryLink || null,
    },
    create: {
      specialistKey,
      ...merged,
      deliveryLink: merged.deliveryLink || null,
    },
  });
}

/**
 * Escolhe plano com inteligência de conversa
 * - heat alto / purchaseIntent alto → pode upsell
 * - objeção de dinheiro → downsell
 * - default → base (com leve variação)
 */
export function pickIntelligentPlan(
  cfg: PlanConfigData,
  opts: {
    heatLevel: number;
    purchaseIntent: number;
    stage: string;
    isObjectionMoney?: boolean;
    forceType?: PlanType;
  }
): { amount: number; planType: PlanType; label: string } {
  if (opts.forceType === "downsell") {
    return {
      amount: clamp(cfg.downsellPrice, cfg.minPrice, cfg.maxPrice),
      planType: "downsell",
      label: "Oferta especial",
    };
  }
  if (opts.forceType === "upsell") {
    return {
      amount: clamp(cfg.upsellPrice, cfg.minPrice, cfg.maxPrice),
      planType: "upsell",
      label: "Acesso completo",
    };
  }

  if (opts.isObjectionMoney || opts.stage === "objection") {
    // downsell inteligente com desconto
    const discount = Math.min(cfg.maxDiscountPct, 15 + Math.random() * 20);
    const raw = cfg.basePrice * (1 - discount / 100);
    const amount = clamp(Math.round(raw * 100) / 100, cfg.minPrice, cfg.downsellPrice);
    return {
      amount,
      planType: "downsell",
      label: `Oferta especial (-${Math.round(discount)}%)`,
    };
  }

  if (opts.purchaseIntent >= 8 || opts.heatLevel >= 8) {
    // chance de upsell
    if (Math.random() < 0.45) {
      return {
        amount: clamp(cfg.upsellPrice, cfg.minPrice, cfg.maxPrice),
        planType: "upsell",
        label: "Acesso premium",
      };
    }
  }

  // base com micro-variação
  const jitter = 1 + (Math.random() * 0.06 - 0.03);
  const amount = clamp(
    Math.round(cfg.basePrice * jitter * 100) / 100,
    cfg.minPrice,
    cfg.maxPrice
  );

  return {
    amount,
    planType: "base",
    label: "Acesso VIP",
  };
}

/**
 * Plano com IA: o dono só define MÍNIMO e MÁXIMO. Abre no máximo e cede por tentativa/objeção
 * até o mínimo (cada novo Pix do mesmo lead ou objeção de dinheiro desce um degrau).
 */
export function negotiatePlan(
  cfg: PlanConfigData,
  opts: { priorPayments: number; objection?: boolean; forceDownsell?: boolean }
): { amount: number; planType: PlanType; label: string } {
  const min = Math.min(cfg.minPrice, cfg.maxPrice);
  const max = Math.max(cfg.minPrice, cfg.maxPrice);
  const level = Math.min(4, opts.priorPayments + (opts.objection || opts.forceDownsell ? 1 : 0));
  const frac = [0, 0.4, 0.7, 0.9, 1][level];
  let amount = max - (max - min) * frac;
  // preço "psicológico" (x,90) sem sair do intervalo
  if (level > 0 && level < 4) amount = Math.floor(amount) + 0.9;
  amount = clamp(Math.round(amount * 100) / 100, min, max);
  if (level >= 4) amount = min;
  const pct = max > 0 ? Math.round((1 - amount / max) * 100) : 0;
  return {
    amount,
    planType: level === 0 ? "base" : "downsell",
    label: level === 0 ? "Acesso VIP" : `Oferta especial${pct > 0 ? ` (-${pct}%)` : ""}`,
  };
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

export async function createPaymentForLead(params: {
  conversationId: string;
  telegramUserId: string;
  chatId: string;
  specialistKey: string;
  displayName?: string | null;
  heatLevel: number;
  purchaseIntent: number;
  stage: string;
  isObjectionMoney?: boolean;
  forceType?: PlanType;
  webhookBaseUrl?: string;
  /** Plano escolhido pelo lead num botão: ignora a escolha automática de preço */
  fixedPlan?: { amount: number; planType: PlanType; label: string };
}) {
  const convBot = await prisma.conversation.findUnique({ where: { id: params.conversationId }, select: { botId: true } });
  const cfg = await getPlanConfig(await runtimeKey(params.specialistKey, convBot?.botId));
  let priorPayments = 0;
  if (!params.fixedPlan) {
    // só conta Pix não pagos da sessão atual (desde o último /start); sessões antigas não rebaixam a oferta
    const startMsg = await prisma.message.findFirst({
      where: { conversationId: params.conversationId, role: "user", content: { startsWith: "/start" } },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    priorPayments = await prisma.payment.count({
      where: { conversationId: params.conversationId, status: { not: "paid" }, ...(startMsg ? { createdAt: { gte: startMsg.createdAt } } : {}) },
    });
  }
  let plan: { amount: number; planType: PlanType; label: string } | undefined = params.fixedPlan;
  if (!plan) {
    const objection = params.isObjectionMoney || params.stage === "objection" || params.forceType === "downsell";
    try {
      const [userMsgs, recent] = await Promise.all([
        prisma.message.findMany({ where: { conversationId: params.conversationId, role: "user" }, orderBy: { createdAt: "desc" }, take: 12, select: { content: true } }),
        prisma.payment.findMany({ orderBy: { createdAt: "desc" }, take: 15, select: { planLabel: true } }),
      ]);
      plan = buildOffer({
        min: cfg.minPrice,
        max: cfg.maxPrice,
        heat: params.heatLevel,
        purchaseIntent: params.purchaseIntent,
        leadTexts: userMsgs.map((m) => m.content).reverse(),
        priorPayments,
        objection,
        recentLabels: recent.map((r) => r.planLabel || "").filter(Boolean),
      });
    } catch {
      plan = negotiatePlan(cfg, { priorPayments, objection, forceDownsell: params.forceType === "downsell" });
    }
  }

  const webhookUrl = params.webhookBaseUrl
    ? `${params.webhookBaseUrl.replace(/\/$/, "")}/api/webhook/syncpay`
    : undefined;

  // Dados fictícios completos (SyncPay exige name + document + email + phone)
  // O que importa é gerar o PIX; os dados do "cliente" são só preenchimento obrigatório.
  const charge = await createPixCharge({
    amount: plan.amount,
    description: `${plan.label} — ${params.specialistKey.toUpperCase()}`,
    webhookUrl,
    client: {
      name: params.displayName || `Cliente ${params.telegramUserId.slice(-6)}`,
      email: `tg${params.telegramUserId}@telegram.local`,
      phone: "11999999999",
      document: undefined, // syncpay.ts preenche CPF válido automaticamente
    },
  });

  if (!charge.ok || !charge.pixCode) {
    return {
      ok: false as const,
      error: charge.error || "Falha ao gerar PIX",
    };
  }

  const expiresAt = new Date(Date.now() + cfg.timeoutMinutes * 60 * 1000);

  const payment = await prisma.payment.create({
    data: {
      conversationId: params.conversationId,
      telegramUserId: params.telegramUserId,
      chatId: params.chatId,
      specialistKey: params.specialistKey,
      amount: plan.amount,
      planType: plan.planType,
      planLabel: plan.label,
      status: "pending",
      syncIdentifier: charge.identifier || null,
      pixCode: charge.pixCode,
      description: plan.label,
      expiresAt,
    },
  });

  return {
    ok: true as const,
    payment,
    pixCode: charge.pixCode,
    amount: plan.amount,
    planLabel: plan.label,
    timeoutMinutes: cfg.timeoutMinutes,
  };
}

/** Mensagem PIX em 2 partes: intro curta + código puro (fácil de copiar) */
export function buildPixMessage(opts: {
  displayName?: string | null;
  amount: number;
  planLabel: string;
  pixCode: string;
  timeoutMinutes: number;
  specialistKey: string;
}): string {
  // Mantido por compat — preferir buildPixParts
  const parts = buildPixParts(opts);
  return `${parts.intro}\n\n${parts.pixCode}`;
}

/**
 * Normaliza o Pix copia-e-cola SEM destruir o EMV.
 * O EMV pode conter espaços (nome do recebedor), "/", ":", "@" etc. e é protegido por CRC16:
 * remover qualquer caractere interno invalida o Pix. Só tiramos lixo AO REDOR do código.
 */
export function normalizePixCode(raw: string | null | undefined): string {
  let c = String(raw ?? "").replace(/[`\r\n\t]/g, "").trim();
  c = c.replace(/^["'“”]+|["'“”]+$/g, "").trim();
  const start = c.indexOf("000201");
  if (start > 0) c = c.slice(start); // descarta prefixo (ex.: "Pix: ")
  const crc = c.lastIndexOf("6304");
  if (crc > 0 && /^[0-9A-Fa-f]{4}/.test(c.slice(crc + 4, crc + 8))) c = c.slice(0, crc + 8); // descarta sufixo após o CRC
  return c;
}

/** Intro + código separado (webhook envia em 1 ou 2 msgs sem quebrar o código) */
export function buildPixParts(opts: {
  displayName?: string | null;
  amount: number;
  planLabel: string;
  pixCode: string;
  timeoutMinutes: number;
  specialistKey: string;
}): { intro: string; pixCode: string } {
  const name = ""; // sem nome do lead nas mensagens
  const value = opts.amount.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
  const code = normalizePixCode(opts.pixCode);

  if (opts.specialistKey === "hot" || opts.specialistKey === "linkhot") {
    const intros = [
      `Pronto${name} 🔥 ${opts.planLabel} — ${value}\nCopia o Pix e cola no banco (libero na hora, ${opts.timeoutMinutes} min):`,
      `Liberei pra você${name} 😈 ${opts.planLabel} — ${value}\nPix copia e cola:`,
      `Fecha comigo${name}: ${opts.planLabel} ${value}\nManda o Pix abaixo 👇`,
    ];
    return { intro: intros[Math.floor(Math.random() * intros.length)], pixCode: code };
  }

  if (opts.specialistKey === "freefire") {
    return {
      intro: `Fechou${name}! ${opts.planLabel} — ${value} 🔥\nPix copia e cola (gift após o pagamento, ${opts.timeoutMinutes} min):`,
      pixCode: code,
    };
  }

  return {
    intro: `Perfeito${name}. ${opts.planLabel} — ${value}\nPix copia e cola (válido ${opts.timeoutMinutes} min):`,
    pixCode: code,
  };
}

export async function markPaymentPaid(identifier: string) {
  const payment = await prisma.payment.findFirst({
    where: { syncIdentifier: identifier },
  });
  if (!payment) return null;
  if (payment.status === "paid") return payment;

  return prisma.payment.update({
    where: { id: payment.id },
    data: {
      status: "paid",
      paidAt: new Date(),
    },
  });
}

export async function markPaymentDelivered(paymentId: string) {
  return prisma.payment.update({
    where: { id: paymentId },
    data: { deliveredAt: new Date() },
  });
}

export async function expireOldPayments() {
  const now = new Date();
  const expired = await prisma.payment.findMany({
    where: {
      status: "pending",
      expiresAt: { lt: now },
    },
    select: { id: true, conversationId: true },
  });

  if (expired.length === 0) return 0;

  await prisma.payment.updateMany({
    where: { id: { in: expired.map((e) => e.id) } },
    data: { status: "expired" },
  });

  // Recovery: marca conversa para downsell na próxima interação
  const convIds = [...new Set(expired.map((e) => e.conversationId))];
  for (const conversationId of convIds) {
    try {
      await prisma.conversation.update({
        where: { id: conversationId },
        data: {
          pixExpireCount: { increment: 1 },
          stage: "objection",
        },
      });
    } catch {}
  }

  return expired.length;
}

export async function getPendingPayment(conversationId: string) {
  return prisma.payment.findFirst({
    where: {
      conversationId,
      status: "pending",
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });
}
