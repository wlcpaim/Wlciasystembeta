/**
 * Botões de plano configuráveis (label, preço, cor) + montagem das mensagens PIX em bloco.
 */
import { prisma } from "./db";
import { traceOne } from "./trace";
import { createPaymentForLead, getPendingPayment, normalizePixCode } from "./payment";
import { makePixParts } from "./pix-copy";
import { registryFunnel } from "./registry";
import { getSetting } from "./db";
import { ensureSchemaOnce, isSchemaError } from "./ensure-schema";

// Só cores NATIVAS do botão do Telegram (style): sem emoji no texto.
export const PLAN_COLORS = ["green", "blue", "red", "default"] as const;
export type PlanColor = (typeof PLAN_COLORS)[number];
const COLOR_STYLE: Partial<Record<PlanColor, string>> = { green: "success", blue: "primary", red: "danger" };

export type PlanView = { id: string; label: string; price: number; color: string; layout?: "list" | "row" };

export async function listActivePlanButtons(specialistKey: string): Promise<PlanView[]> {
  const { getSalesCfg } = await import("./sales");
  const layout = (await getSalesCfg(specialistKey)).layout;
  const map = (rows: { id: string; label: string; price: number; color: string }[]) =>
    rows.map((r) => ({ id: r.id, label: r.label, price: r.price, color: r.color, layout }));
  const query = () =>
    prisma.planButton.findMany({
      where: { specialistKey, isActive: true },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      take: 8,
    });
  try {
    return map(await query());
  } catch (e) {
    // tabela ainda sem migration: cria sozinha e tenta de novo; se falhar, segue no fluxo antigo
    if (isSchemaError(e) && (await ensureSchemaOnce())) {
      try {
        return map(await query());
      } catch {}
    }
    return [];
  }
}

/** MVP: até 6 planos do catálogo alinhados ao texto do lead (ou fallback comercial). */
export async function listContextualPlanButtons(
  specialistKey: string,
  leadTexts: string[] = []
): Promise<PlanView[]> {
  const { getSalesCfg } = await import("./sales");
  const { pickPlansForContext } = await import("./plan-catalog");
  const { getPlanConfig } = await import("./payment");
  const layout = (await getSalesCfg(specialistKey)).layout;
  const fromDb = await listActivePlanButtons(specialistKey);
  if (fromDb.length > 0) return fromDb;
  const cfg = await getPlanConfig(specialistKey);
  const min = Math.min(cfg.minPrice, cfg.maxPrice);
  const max = Math.max(cfg.minPrice, cfg.maxPrice);
  // Preços já escalados para [min,max] dentro do catálogo (500+ planos distintos)
  const picked = pickPlansForContext(leadTexts, 5, min, max)
    .map((p) => ({
      id: `cat:${p.id}`,
      label: p.label,
      price: Math.round(Math.min(max, Math.max(min, p.price)) * 100) / 100,
      color: p.color,
      layout,
    }))
    .filter((p, i, arr) => arr.findIndex((x) => x.label === p.label && x.price === p.price) === i);
  // garante entre 3 e 5 botões
  return picked.slice(0, 5);
}

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function plansKeyboard(plans: PlanView[]) {
  const btns = plans.map((p) => {
    const color = (PLAN_COLORS as readonly string[]).includes(p.color) ? (p.color as PlanColor) : "default";
    const btn: Record<string, unknown> = { text: `${p.label} — ${brl(p.price)}`, callback_data: `plan:${p.id}` };
    if (COLOR_STYLE[color]) btn.style = COLOR_STYLE[color];
    return btn;
  });
  // "row": botões lado a lado (até 3 por linha); "list": um embaixo do outro
  if (plans[0]?.layout === "row") {
    const rows: Record<string, unknown>[][] = [];
    for (let i = 0; i < btns.length; i += 3) rows.push(btns.slice(i, i + 3));
    return rows;
  }
  return btns.map((b) => [b]);
}

export function buildPlansIntro(displayName?: string | null, specialistKey?: string): string {
  const name = displayName ? ` ${displayName}` : "";
  return specialistKey === "hot" || specialistKey === "linkhot"
    ? `Escolhe o seu plano${name} 😈 Libero o acesso na hora depois do Pix 👇`
    : `Escolha o plano que faz mais sentido pra você${name} 👇`;
}

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export type TgCall = (method: string, body: Record<string, unknown>) => Promise<unknown>;

/** PIX em UMA mensagem: texto + código copiável + botões [Copiar] [Já paguei] */
export async function sendPixBlock(call: TgCall, chatId: string | number, intro: string, rawCode: string, paymentId?: string | null) {
  const code = normalizePixCode(rawCode);
  const rows: Record<string, unknown>[][] = [];
  // copy_text aceita até 256 caracteres; acima disso o <code> toca-e-copia continua valendo
  if (code.length <= 256) rows.push([{ text: "📋 Copiar código PIX", copy_text: { text: code } }]);
  if (paymentId) rows.push([{ text: "✅ Já paguei", callback_data: `paid:${paymentId}` }]);
  const base = { chat_id: chatId, text: `${esc(intro)}\n\n<code>${esc(code)}</code>`, parse_mode: "HTML" };
  try {
    await call("sendMessage", { ...base, ...(rows.length ? { reply_markup: { inline_keyboard: rows } } : {}) });
  } catch {
    try {
      // Cliente/API sem copy_text: reenvia só com o botão "Já paguei"
      const safe = paymentId ? [[{ text: "✅ Já paguei", callback_data: `paid:${paymentId}` }]] : [];
      await call("sendMessage", { ...base, ...(safe.length ? { reply_markup: { inline_keyboard: safe } } : {}) });
    } catch {
      await call("sendMessage", { chat_id: chatId, text: `${intro}\n\n${code}` });
    }
  }
}

/** Gera (ou reaproveita) o PIX do plano escolhido no botão */
export async function createPixForPlanButton(conversationId: string, buttonId: string) {
  const conv = await prisma.conversation.findUnique({ where: { id: conversationId } });
  if (!conv) return { ok: false as const, error: "Plano indisponível" };

  // Catálogo MVP: id "cat:<catalogId>"
  let price: number | null = null;
  let label: string | null = null;
  if (buttonId.startsWith("cat:")) {
    const { PLAN_CATALOG, adaptPrice, catalogPriceBounds } = await import("./plan-catalog");
    const { getPlanConfig } = await import("./payment");
    const cat = PLAN_CATALOG.find((p) => p.id === buttonId.slice(4));
    if (!cat) return { ok: false as const, error: "Plano indisponível" };
    const { runtimeKey } = await import("./scope");
    const rk = await runtimeKey(conv.specialistKey || "hot", conv.botId);
    const cfg = await getPlanConfig(rk);
    const bounds = catalogPriceBounds();
    const min = Math.min(cfg.minPrice, cfg.maxPrice);
    const max = Math.max(cfg.minPrice, cfg.maxPrice);
    price = adaptPrice(cat.price, min, max, bounds.min, bounds.max);
    price = Math.round(Math.min(max, Math.max(min, price)) * 100) / 100;
    label = cat.label;
  } else {
    const button = await prisma.planButton.findUnique({ where: { id: buttonId } });
    if (!button || !button.isActive) return { ok: false as const, error: "Plano indisponível" };
    price = button.price;
    label = button.label;
  }

  const existing = await getPendingPayment(conv.id);
  if (existing?.pixCode && Math.abs(existing.amount - price) < 0.01) {
    const remaining = existing.expiresAt ? Math.max(1, Math.round((existing.expiresAt.getTime() - Date.now()) / 60000)) : 15;
    const parts = await makePixParts({
      conversationId: conv.id, botId: conv.botId, specialistKey: conv.specialistKey,
      displayName: conv.displayName, amount: existing.amount, planLabel: existing.planLabel || label,
      pixCode: existing.pixCode, timeoutMinutes: remaining,
    }, { ai: false });
    return { ok: true as const, intro: parts.intro, pixCode: parts.pixCode, paymentId: existing.id };
  }

  const base = (await getSetting("app_public_url")) || process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || undefined;
  const pay = await createPaymentForLead({
    conversationId: conv.id, telegramUserId: conv.telegramUserId, chatId: conv.chatId,
    specialistKey: conv.specialistKey, displayName: conv.displayName,
    heatLevel: conv.heatLevel, purchaseIntent: 8, stage: conv.stage,
    webhookBaseUrl: base,
    fixedPlan: { amount: price, planType: "custom", label },
  });
  if (!pay.ok) return { ok: false as const, error: pay.error };

  await prisma.conversation.update({ where: { id: conv.id }, data: { lastPlanType: label } });
  const parts = await makePixParts({
    conversationId: conv.id, botId: conv.botId, specialistKey: conv.specialistKey,
    displayName: conv.displayName, amount: pay.amount, planLabel: pay.planLabel,
    pixCode: pay.pixCode, timeoutMinutes: pay.timeoutMinutes,
  }, { ai: true });
  await registryFunnel("pix", conv, { amount: pay.amount, planLabel: pay.planLabel });
  return { ok: true as const, intro: parts.intro, pixCode: parts.pixCode, paymentId: pay.payment.id };
}

/** Trata callback_query: "plan:<id>" gera o PIX; "paid:<id>" confere o pagamento. */
export async function processCallback(
  call: TgCall,
  cb: { id: string; data?: string; from: { id: number }; message?: { chat?: { id: number } } },
  opts: { botId: string | null }
) {
  const data = cb.data || "";
  const chatId = cb.message?.chat?.id ?? cb.from.id;
  const answer = (text?: string, alert = false) =>
    call("answerCallbackQuery", { callback_query_id: cb.id, ...(text ? { text, show_alert: alert } : {}) }).catch(() => {});

  if (data.startsWith("paid:")) {
    const pay = await prisma.payment.findUnique({ where: { id: data.slice(5) } });
    await traceOne({ leadId: pay?.conversationId ?? null, botId: opts.botId, engine: "pix", step: "conferiu_pagamento", detail: `status=${pay?.status ?? "não encontrado"}`, data: { pagamento: data.slice(5), status: pay?.status ?? null } });
    if (pay?.status === "paid") return answer("Pagamento confirmado ✅ Seu acesso foi liberado.", true);
    if (pay?.status === "expired") return answer("Esse Pix expirou. Peça um novo plano.", true);
    return answer("Ainda não identifiquei o pagamento. Assim que confirmar, libero seu acesso automaticamente.", true);
  }

  if (data.startsWith("plan:")) {
    await answer("Gerando seu Pix...");
    const conv = await prisma.conversation.findFirst({
      where: { telegramUserId: String(cb.from.id), chatId: String(chatId), botId: opts.botId },
    });
    if (!conv) return call("sendMessage", { chat_id: chatId, text: "Me manda um /start pra começar 🙂" });
    const tClick = Date.now();
    const res = await createPixForPlanButton(conv.id, data.slice(5));
    await traceOne({
      leadId: conv.id, botId: opts.botId, engine: "plans", step: "clique", ok: res.ok, ms: Date.now() - tClick,
      detail: res.ok ? "plano escolhido, Pix gerado" : `falhou: ${String((res as any).error || "").slice(0, 200)}`,
      data: { botao: data.slice(5), erro: res.ok ? null : String((res as any).error || ""), pagamento: res.ok ? res.paymentId : null },
    });
    if (!res.ok) {
      return call("sendMessage", { chat_id: chatId, text: "Não consegui gerar o Pix agora. Tenta escolher o plano de novo em instantes?" });
    }
    // Clique em plano: pequena pausa com "digitando…" (não despeja o Pix instantaneamente)
    try { await call("sendChatAction", { chat_id: chatId, action: "typing" }); } catch {}
    await new Promise((r) => setTimeout(r, 1800 + Math.random() * 1700));
    await sendPixBlock(call, chatId, res.intro, res.pixCode, res.paymentId);
    await prisma.message.create({ data: { conversationId: conv.id, role: "assistant", content: `${res.intro}\n\n${res.pixCode}` } });
    await traceOne({ leadId: conv.id, botId: opts.botId, engine: "send", step: "pix_bloco", detail: "bloco Pix enviado após clique no plano", data: { texto: res.intro, pagamento: res.paymentId } });
    return;
  }
  await answer();
}
