/**
 * Telegram Webhook — SEM Telegraf (compatível com Cloudflare Workers)
 * Processa update manualmente e responde via api.telegram.org
 */
import { NextRequest, NextResponse } from "next/server";
import { getBotToken } from "@/lib/telegram";
import { getBotById } from "@/lib/bots";
import { handleIncomingMessage, getOrCreateConversation, appendMediaEvent } from "@/lib/conversation";
import { withLeadLock } from "@/lib/lead-lock";
import { systemLog } from "@/lib/system-log";
import { getActiveSpecialistKey } from "@/lib/agents";
import { plansKeyboard, sendPixBlock, processCallback, type PlanView } from "@/lib/plan-buttons";

export const dynamic = "force-dynamic";

async function tgApi(token: string, method: string, body: Record<string, unknown>) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    throw new Error(`Telegram ${method}: ${data.description || res.status}`);
  }
  return data;
}

function splitMessage(text: string): string[] {
  const cleaned = (text || "").trim();
  if (cleaned.length <= 140) return [cleaned];
  const sentences = cleaned.split(/(?<=[.!?…])\s+/);
  const chunks: string[] = [];
  let current = "";
  for (const s of sentences) {
    if ((current + " " + s).trim().length > 155) {
      if (current) chunks.push(current.trim());
      current = s;
    } else {
      current = current ? current + " " + s : s;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.length ? chunks : [cleaned];
}

async function sendReply(
  token: string,
  chatId: string | number,
  text: string,
  media?: {
    type: string;
    fileId?: string | null;
    localPath?: string | null;
    caption?: string | null;
    mediaId?: string | null;
  } | null,
  pixCode?: string | null,
  conversationId?: string,
  plans?: PlanView[] | null,
  paymentId?: string | null
) {
  const call = (method: string, body: Record<string, unknown>) => tgApi(token, method, body);
  let handled = false;
  // Planos: uma única mensagem com os botões configurados
  if (plans && plans.length > 0) {
    try { await tgApi(token, "sendChatAction", { chat_id: chatId, action: "typing" }); } catch {}
    await new Promise((r) => setTimeout(r, 700 + Math.random() * 400));
    await tgApi(token, "sendMessage", {
      chat_id: chatId,
      text,
      reply_markup: { inline_keyboard: plansKeyboard(plans) },
    });
    handled = true;
  } else if (pixCode) {
    // PIX: texto + código + botões numa única mensagem em bloco
    try { await tgApi(token, "sendChatAction", { chat_id: chatId, action: "typing" }); } catch {}
    await new Promise((r) => setTimeout(r, 900 + Math.random() * 500));
    let code = String(pixCode).trim().replace(/^https?:\/\//i, "").replace(/[`\s]/g, "");
    const emv = code.match(/000201[0-9A-Za-z.\-*]+/);
    if (emv) code = emv[0];
    await sendPixBlock(call, chatId, text, code, paymentId);
    handled = true;
  }

  // Não quebra mensagens com código Pix / payloads longos
  const looksLikePix = /000201|br\.gov\.bcb\.pix|SYNC PAY/i.test(text) || text.length > 220;
  const parts = handled ? [] : looksLikePix || pixCode ? [text] : splitMessage(text);

  for (let i = 0; i < parts.length; i++) {
    try {
      await tgApi(token, "sendChatAction", { chat_id: chatId, action: "typing" });
    } catch {}
    await new Promise((r) => setTimeout(r, i === 0 ? 1200 + Math.random() * 700 : 450 + Math.random() * 350));
    await tgApi(token, "sendMessage", {
      chat_id: chatId,
      text: parts[i],
      disable_web_page_preview: true,
    });
  }

  if (media) {
    const urlOrId = media.localPath?.startsWith("http")
      ? media.localPath
      : media.fileId || null;
    if (urlOrId) {
      try {
        if (media.type === "video") {
          await tgApi(token, "sendVideo", {
            chat_id: chatId,
            video: urlOrId,
            caption: media.caption || undefined,
          });
          if (conversationId) await appendMediaEvent(conversationId, "sent", "video", { caption: media.caption, mediaId: media.mediaId, status: "sent" });
        } else {
          await tgApi(token, "sendPhoto", {
            chat_id: chatId,
            photo: urlOrId,
            caption: media.caption || undefined,
          });
          if (conversationId) await appendMediaEvent(conversationId, "sent", "photo", { caption: media.caption, mediaId: media.mediaId, status: "sent" });
        }
      } catch (e) {
        if (conversationId) await appendMediaEvent(conversationId, "sent", media.type, { caption: media.caption, mediaId: media.mediaId, status: "failed" });
        await systemLog("warn", "webhook.media", String(e));
      }
    }
  }
}

export async function processTelegramWebhook(req: NextRequest, botId?: string) {
  const started = Date.now();
  process.env.WLC_SERVERLESS = "1";

  try {
    const configuredSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (configuredSecret) {
      const suppliedSecret = req.headers.get("x-telegram-bot-api-secret-token");
      if (suppliedSecret !== configuredSecret) return NextResponse.json({ ok: false, error: "Webhook não autorizado" }, { status: 401 });
    }
    const bot = botId ? await getBotById(botId) : null;
    const token = botId ? (bot?.isActive ? bot.token : null) : await getBotToken();
    if (!token) {
      await systemLog("error", "webhook", "Token não configurado");
      return NextResponse.json({ ok: false, error: "Token not configured" }, { status: 503 });
    }

    const update = await req.json();
    if (!update || typeof update.update_id !== "number") {
      return NextResponse.json({ ok: false, error: "Invalid update" }, { status: 400 });
    }

    if (update.callback_query) {
      try {
        await processCallback(
          (method, body) => tgApi(token, method, body),
          update.callback_query,
          { botId: botId || null }
        );
      } catch (err) {
        await systemLog("error", "webhook.callback", err instanceof Error ? err.message : String(err));
      }
      return NextResponse.json({ ok: true, callback: true });
    }

    const msg = update.message || update.edited_message;
    if (!msg) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const from = msg.from;
    const chat = msg.chat;
    if (!from || !chat) {
      return NextResponse.json({ ok: true, ignored: "no from/chat" });
    }

    const chatId = chat.id;
    const leadKey = `${botId || "primary"}:${chatId}:${from.id}`;
    const text: string | undefined = typeof msg.text === "string" ? msg.text : undefined;

    await systemLog("info", "webhook", `update ${update.update_id}`, {
      from: leadKey,
      text: text?.slice(0, 80) || (msg.photo ? "[photo]" : msg.sticker ? "[sticker]" : "[other]"),
    });

    // /start
    if (text === "/start" || (typeof text === "string" && text.startsWith("/start "))) {
      try {
        await withLeadLock(leadKey, async () => {
          const conv = await getOrCreateConversation(String(from.id), String(chatId), {
            username: from.username, firstName: from.first_name, lastName: from.last_name,
            botId: botId || null, defaultSpecialist: bot?.defaultSpecialist,
          });
          const result = await handleIncomingMessage({
            telegramUserId: String(from.id),
            chatId: String(chatId),
            text: "/start",
            username: from.username,
            firstName: from.first_name,
            lastName: from.last_name,
            isStart: true,
            botId: botId || null,
            defaultSpecialist: bot?.defaultSpecialist,
          });
          await sendReply(token, chatId, result.text, result.media, result.pixCode, conv.id, result.plans, result.paymentId);
        });
        await systemLog("info", "webhook", `/start ok ${Date.now() - started}ms`, { lead: leadKey });
      } catch (err) {
        const m = err instanceof Error ? err.message : String(err);
        await systemLog("error", "webhook.start", m, { lead: leadKey });
        try {
          await tgApi(token, "sendMessage", {
            chat_id: chatId,
            text: from.first_name
              ? `Oi ${from.first_name}, tive um probleminha. Me manda de novo?`
              : "Oi, tive um probleminha. Me manda de novo?",
          });
        } catch {}
      }
      return NextResponse.json({ ok: true, ms: Date.now() - started });
    }

    // texto normal
    if (text && !text.startsWith("/")) {
      try {
        await withLeadLock(leadKey, async () => {
          const conv = await getOrCreateConversation(String(from.id), String(chatId), {
            username: from.username, firstName: from.first_name, lastName: from.last_name,
            botId: botId || null, defaultSpecialist: bot?.defaultSpecialist,
          });
          const result = await handleIncomingMessage({
            telegramUserId: String(from.id),
            chatId: String(chatId),
            text,
            username: from.username,
            firstName: from.first_name,
            lastName: from.last_name,
            botId: botId || null,
            defaultSpecialist: bot?.defaultSpecialist,
          });
          await sendReply(token, chatId, result.text, result.media, result.pixCode, conv.id, result.plans, result.paymentId);
        });
        await systemLog("info", "webhook", `text ok ${Date.now() - started}ms`, { lead: leadKey });
      } catch (err) {
        const m = err instanceof Error ? err.message : String(err);
        await systemLog("error", "webhook.text", m, { lead: leadKey });
        try {
          const soft = /gemini|api key|quota|429|timeout/i.test(m)
            ? "Tive um probleminha técnico rapidinho... me manda de novo que eu te respondo?"
            : "Travou aqui. Me manda de novo?";
          await tgApi(token, "sendMessage", { chat_id: chatId, text: soft });
        } catch {}
      }
      return NextResponse.json({ ok: true, ms: Date.now() - started });
    }

    // foto / sticker / animation
    if (msg.photo || msg.sticker || msg.animation) {
      try {
        const name = from.first_name || "";
        const conv = await getOrCreateConversation(String(from.id), String(chatId), {
          username: from.username, firstName: from.first_name, lastName: from.last_name,
          botId: botId || null, defaultSpecialist: bot?.defaultSpecialist,
        });
        const mediaType = msg.photo ? "photo" : msg.animation ? "animation" : "sticker";
        await appendMediaEvent(conv.id, "received", mediaType, { status: "sent" });
        const specialistKey = conv.specialistKey || await getActiveSpecialistKey();
        const reply =
          specialistKey === "hot"
            ? name
              ? `Hmm ${name}... gostei do que vi 😏 Me fala o que você quer.`
              : "Hmm... gostei do que vi 😏 Me fala o que você quer."
            : name
              ? `Recebi, ${name}. Me conta melhor o que você precisa.`
              : "Recebi. Me conta melhor o que você precisa.";
        await tgApi(token, "sendMessage", { chat_id: chatId, text: reply });
      } catch (err) {
        await systemLog("error", "webhook.media", String(err));
      }
      return NextResponse.json({ ok: true, ms: Date.now() - started });
    }

    return NextResponse.json({ ok: true, ignored: "unhandled", ms: Date.now() - started });
  } catch (err) {
    const m = err instanceof Error ? err.message : String(err);
    console.error("[tg-webhook] fatal:", m);
    try {
      await systemLog("error", "webhook.fatal", m);
    } catch {}
    return NextResponse.json({ ok: false, error: m }, { status: 200 });
  }
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "telegram-webhook",
    engine: "native",
    message: "POST updates here. Diagnóstico: GET /api/telegram/status | Logs: GET /api/system-log",
  });
}

