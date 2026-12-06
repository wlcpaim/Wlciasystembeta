import { NextRequest, NextResponse } from "next/server";
import { runtimeKey } from "@/lib/scope";
import { getDeliverablesForBot } from "@/lib/sales";
import { markPaymentPaid, markPaymentDelivered, getPlanConfig } from "@/lib/payment";
import { prisma } from "@/lib/db";
import { getBotToken } from "@/lib/telegram";
import { getBotById } from "@/lib/bots";
import { registerSale } from "@/lib/registry";

export const dynamic = "force-dynamic";

/**
 * Webhook SyncPay — confirma pagamento e entrega
 * Configure a URL pública: https://SEU_DOMINIO/api/webhook/syncpay
 */
export async function POST(req: NextRequest) {
  try {
    // Segredo opcional: defina SYNCPAY_WEBHOOK_SECRET e use .../api/webhook/syncpay?secret=SEU_SEGREDO (evita "pago" forjado)
    const secret = process.env.SYNCPAY_WEBHOOK_SECRET;
    if (secret) {
      const got = new URL(req.url).searchParams.get("secret") || req.headers.get("x-webhook-secret");
      if (got !== secret) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }
    const body = await req.json().catch(() => ({}));

    // Aceita vários formatos comuns de payload
    const identifier =
      body.identifier ||
      body.id ||
      body.transaction_id ||
      body.transactionId ||
      body.data?.identifier ||
      body.data?.id;

    const status = String(
      body.status || body.event || body.type || body.data?.status || ""
    ).toLowerCase();

    // "unpaid", "not_paid", "unconfirmed", "failed"... NÃO podem contar como pago (antes "includes('paid')" liberava o acesso)
    const negative = /(^|[^a-z])(un|not|non)[_\s-]?(paid|completed|approved|confirmed)|pending|waiting|expired|cancel|refund|fail|denied|reject/.test(status);
    const isPaid =
      !negative &&
      (status.includes("paid") ||
        status.includes("completed") ||
        status.includes("approved") ||
        status.includes("confirmed") ||
        status === "success" ||
        body.paid === true);

    if (!identifier) {
      console.log("Webhook SyncPay sem identifier:", JSON.stringify(body).slice(0, 300));
      return NextResponse.json({ ok: true, ignored: true });
    }

    if (!isPaid) {
      console.log(`Webhook SyncPay status não-pago: ${status} / ${identifier}`);
      return NextResponse.json({ ok: true, status });
    }

    const payment = await markPaymentPaid(identifier);
    if (!payment) {
      console.log("Payment não encontrado:", identifier);
      return NextResponse.json({ ok: true, notFound: true });
    }

    // Canal de registro: "Pagamento Aprovado" (exatamente uma vez por pagamento; não atrapalha a entrega)
    await registerSale(payment.id);

    // Já entregue?
    if (payment.deliveredAt) {
      return NextResponse.json({ ok: true, alreadyDelivered: true });
    }

    const conv = await prisma.conversation.findUnique({
      where: { id: payment.conversationId },
    });
    const cfg = await getPlanConfig(await runtimeKey(payment.specialistKey, conv?.botId));

    const name = conv?.displayName || conv?.firstName || "";
    // Entregáveis universais do fluxo (1 mensagem cada). Sem nenhum, usa o texto/link antigo do plano.
    const items = await getDeliverablesForBot(conv?.botId);
    const msgs: string[] = items.length
      ? items.map((d) => [d.text, d.link].filter((x) => x && x.trim()).join("\n\n"))
      : [[cfg.deliveryText || "Pagamento confirmado! Aqui está o seu acesso:", cfg.deliveryLink].filter(Boolean).join("\n\n")];
    msgs[0] = `Pronto! 🔥\n\n${msgs[0]}`;
    const deliveryText = msgs.join("\n\n");

    // Envia no Telegram
    let sent = false;
    try {
      const bot = conv?.botId ? await getBotById(conv.botId) : null;
      const token = bot?.isActive ? bot.token : conv?.botId ? null : await getBotToken();
      if (!token) {
        console.error("Entrega não enviada: bot da conversa indisponível", payment.id);
      } else {
        for (let i = 0; i < msgs.length; i++) {
          const tgRes = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: payment.chatId, text: msgs[i] }),
          });
          if (i === 0) sent = tgRes.ok; // 1ª entrega falhou => retry do webhook; as demais são best-effort
          if (!tgRes.ok) {
            console.error("Telegram sendMessage falhou:", tgRes.status, await tgRes.text());
            if (i === 0) break;
          }
        }
      }
    } catch (err) {
      console.error("Erro ao enviar entrega no Telegram:", err);
    }

    // Se não chegou ao cliente, NÃO marca como entregue: o pagamento fica "paid" sem
    // deliveredAt e uma nova chamada do webhook (retry) tenta entregar de novo.
    if (!sent) {
      return NextResponse.json({ ok: false, error: "delivery_failed" }, { status: 500 });
    }

    // Salva no histórico
    await prisma.message.create({
      data: {
        conversationId: payment.conversationId,
        role: "assistant",
        content: deliveryText,
      },
    });

    await markPaymentDelivered(payment.id);

    // Atualiza stage da conversa
    await prisma.conversation.update({
      where: { id: payment.conversationId },
      data: { stage: "won" },
    });

    console.log(`✅ Pagamento ${identifier} entregue para ${payment.telegramUserId}`);

    return NextResponse.json({ ok: true, delivered: true });
  } catch (err) {
    console.error("Webhook SyncPay erro:", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

// Health check
export async function GET() {
  return NextResponse.json({ ok: true, service: "syncpay-webhook" });
}
