import { NextRequest, NextResponse } from "next/server";
import { runtimeKey } from "@/lib/scope";
import { markPaymentPaid, markPaymentDelivered, getPlanConfig } from "@/lib/payment";
import { prisma } from "@/lib/db";
import { getBotToken } from "@/lib/telegram";
import { getBotById } from "@/lib/bots";

export const dynamic = "force-dynamic";

/**
 * Webhook SyncPay — confirma pagamento e entrega
 * Configure a URL pública: https://SEU_DOMINIO/api/webhook/syncpay
 */
export async function POST(req: NextRequest) {
  try {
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

    const isPaid =
      status.includes("paid") ||
      status.includes("completed") ||
      status.includes("approved") ||
      status.includes("confirmed") ||
      status === "success" ||
      body.paid === true;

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

    // Já entregue?
    if (payment.deliveredAt) {
      return NextResponse.json({ ok: true, alreadyDelivered: true });
    }

    const conv = await prisma.conversation.findUnique({
      where: { id: payment.conversationId },
    });
    const cfg = await getPlanConfig(await runtimeKey(payment.specialistKey, conv?.botId));

    const name = conv?.displayName || conv?.firstName || "";
    const deliveryLines = [
      cfg.deliveryText || "Pagamento confirmado! Aqui está o seu acesso:",
    ];
    if (cfg.deliveryLink) {
      deliveryLines.push(cfg.deliveryLink);
    }
    if (name) {
      deliveryLines.unshift(`Pronto${name ? `, ${name}` : ""}! 🔥`);
    }

    const deliveryText = deliveryLines.join("\n\n");

    // Envia no Telegram
    let sent = false;
    try {
      const bot = conv?.botId ? await getBotById(conv.botId) : null;
      const token = bot?.isActive ? bot.token : conv?.botId ? null : await getBotToken();
      if (!token) {
        console.error("Entrega não enviada: bot da conversa indisponível", payment.id);
      } else {
        const tgRes = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: payment.chatId, text: deliveryText }),
        });
        sent = tgRes.ok;
        if (!tgRes.ok) {
          console.error("Telegram sendMessage falhou:", tgRes.status, await tgRes.text());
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
