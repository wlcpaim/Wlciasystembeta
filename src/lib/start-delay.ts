/**
 * Fila de recepção humanizada pós-/start.
 * O webhook grava a saudação e agenda o envio; o cron entrega após 30–60s
 * com typing curto e natural (sem segurar o request nem digitar por minutos).
 */
import { prisma } from "./db";
import { getBotById } from "./bots";
import { getBotToken } from "./telegram";
import { withLeadLock } from "./lead-lock";
import { systemLog } from "./system-log";
import { sleep, rand } from "./delivery";
import { traceOne, traceMany, type TraceEv } from "./trace";

const PREFIX = "startdelay:";
const MAX_AGE_MS = 15 * 60_000; // descarta se passar de 15 min

export type StartDelayJob = {
  botId: string | null;
  chatId: string;
  conversationId: string;
  telegramUserId: string;
  text: string;
  sendAt: number;
  createdAt: number;
};

async function tokenFor(botId: string | null): Promise<string | null> {
  if (!botId) return getBotToken();
  const b = await getBotById(botId);
  return b?.isActive ? b.token : null;
}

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

async function typing(token: string, chatId: string | number) {
  try {
    await tgApi(token, "sendChatAction", { chat_id: chatId, action: "typing" });
  } catch {}
}

/** Typing realista pós-espera: curto, baseado no tamanho da saudação. */
function startTypingMs(len: number): number {
  return Math.round(Math.min(4200, Math.max(1200, 800 + len * rand(28, 55) + rand(200, 900))));
}

async function typeFor(token: string, chatId: string | number, ms: number) {
  let left = ms;
  while (left > 0) {
    await typing(token, chatId);
    const step = Math.min(left, 4000);
    await sleep(step);
    left -= step;
  }
}

export async function enqueueStartDelay(job: Omit<StartDelayJob, "createdAt" | "sendAt"> & { delayMs?: number }): Promise<boolean> {
  const now = Date.now();
  const delayMs = job.delayMs ?? Math.round(rand(30_000, 60_000));
  const full: StartDelayJob = {
    botId: job.botId,
    chatId: job.chatId,
    conversationId: job.conversationId,
    telegramUserId: job.telegramUserId,
    text: job.text,
    createdAt: now,
    sendAt: now + delayMs,
  };
  const key = PREFIX + `${job.botId || "primary"}:${job.chatId}:${job.telegramUserId}`;
  try {
    await prisma.setting.upsert({
      where: { key },
      create: { key, value: JSON.stringify(full) },
      update: { value: JSON.stringify(full) },
    });
    return true;
  } catch (e) {
    await systemLog("error", "start-delay.enqueue", e instanceof Error ? e.message : String(e)).catch(() => {});
    return false;
  }
}

export async function cancelStartDelay(botId: string | null, chatId: string, telegramUserId: string): Promise<void> {
  const key = PREFIX + `${botId || "primary"}:${chatId}:${telegramUserId}`;
  await prisma.setting.deleteMany({ where: { key } }).catch(() => {});
}

async function sendGreeting(job: StartDelayJob): Promise<void> {
  const token = await tokenFor(job.botId);
  if (!token) throw new Error("bot indisponível");

  const parts = job.text.split(/\n{2,}/).map((t) => t.trim()).filter(Boolean);
  if (!parts.length) return;

  const ev: TraceEv[] = [];
  try {
    // Só agora: typing curto e natural (pessoa que viu a notificação e digitou a saudação)
    for (let i = 0; i < parts.length; i++) {
      let pause = 0;
      if (i > 0) { pause = rand(500, 1400); await sleep(pause); }
      const tp = startTypingMs(parts[i].length);
      await typeFor(token, job.chatId, tp);
      const ts = Date.now();
      await tgApi(token, "sendMessage", {
        chat_id: job.chatId,
        text: parts[i],
        disable_web_page_preview: true,
      });
      ev.push({
        at: Date.now(), leadId: job.conversationId, botId: job.botId, engine: "send", step: "balao", ms: Date.now() - ts,
        detail: `saudação ${i + 1}/${parts.length} "${parts[i].slice(0, 50)}"`,
        data: { origem: "start-delay", indice: i + 1, total: parts.length, chars: parts[i].length, texto: parts[i], digitando_ms: tp, pausa_antes_ms: Math.round(pause) },
      });
    }
  } catch (e) {
    ev.push({ at: Date.now(), leadId: job.conversationId, botId: job.botId, engine: "send", step: "erro_envio", ok: false, detail: (e instanceof Error ? e.message : String(e)).slice(0, 300), data: { origem: "start-delay", texto: job.text } });
    throw e;
  } finally {
    await traceMany(ev);
  }
}

export type StartDelayRun = { processed: number; ok: number; failed: number; dropped: number };

export async function processStartDelays(budgetMs = 25_000): Promise<StartDelayRun> {
  const started = Date.now();
  const out: StartDelayRun = { processed: 0, ok: 0, failed: 0, dropped: 0 };
  const now = Date.now();

  const rows = await prisma.setting.findMany({
    where: { key: { startsWith: PREFIX } },
    take: 40,
  });

  for (const row of rows) {
    if (Date.now() - started > budgetMs) break;
    let job: StartDelayJob;
    try {
      job = JSON.parse(row.value) as StartDelayJob;
    } catch {
      await prisma.setting.delete({ where: { key: row.key } }).catch(() => {});
      out.dropped++;
      continue;
    }

    if (now < job.sendAt) continue; // ainda não é hora
    if (now - job.createdAt > MAX_AGE_MS) {
      await prisma.setting.delete({ where: { key: row.key } }).catch(() => {});
      out.dropped++;
      continue;
    }

    // Claim atômico: dois ticks do cron não enviam a mesma saudação (causava "Oi" duplicado)
    const claim = await prisma.setting.deleteMany({ where: { key: row.key } }).catch(() => ({ count: 0 }));
    if (claim.count === 0) { out.dropped++; continue; }
    // Se o bot já respondeu depois do /start, a saudação atrasada só atrapalharia o papo
    const later = await prisma.message.count({
      where: { conversationId: job.conversationId, role: "assistant", createdAt: { gt: new Date(job.createdAt + 1500) } },
    }).catch(() => 0);
    if (later > 0) {
      out.dropped++;
      await traceOne({ leadId: job.conversationId, botId: job.botId, engine: "start", step: "saudacao_descartada", detail: "o bot já respondeu depois do /start; saudação atrasada não enviada", data: { texto: job.text } });
      continue;
    }

    out.processed++;
    try {
      await withLeadLock(`${job.botId || "primary"}:${job.chatId}:${job.telegramUserId}`, async () => {
        // Se o lead já mandou mensagem depois do /start, ainda envia a saudação (natural) e remove a fila
        await sendGreeting(job);
      });
      await prisma.setting.delete({ where: { key: row.key } }).catch(() => {});
      out.ok++;
      await traceOne({
        leadId: job.conversationId, botId: job.botId, engine: "start", step: "saudacao_enviada", ms: Date.now() - job.createdAt,
        detail: `saudação entregue ${Math.round((Date.now() - job.createdAt) / 1000)}s após o /start (planejado ${Math.round((job.sendAt - job.createdAt) / 1000)}s)`,
        data: { planejado_ms: job.sendAt - job.createdAt, real_ms: Date.now() - job.createdAt, atraso_do_cron_ms: now - job.sendAt, texto: job.text },
      });
      await systemLog("info", "start-delay", `sent after ${Math.round((now - job.createdAt) / 1000)}s`, {
        lead: `${job.botId || "primary"}:${job.chatId}`,
      }).catch(() => {});
    } catch (e) {
      out.failed++;
      await traceOne({ leadId: job.conversationId, botId: job.botId, engine: "start", step: "saudacao_erro", ok: false, detail: (e instanceof Error ? e.message : String(e)).slice(0, 300), data: { idade_ms: Date.now() - job.createdAt, texto: job.text } });
      await prisma.setting.upsert({ where: { key: row.key }, create: { key: row.key, value: row.value }, update: { value: row.value } }).catch(() => {});
      await systemLog("error", "start-delay.send", e instanceof Error ? e.message : String(e), {
        lead: job.chatId,
      }).catch(() => {});
      // deixa na fila para o próximo tick (até MAX_AGE)
    }
  }

  return out;
}
