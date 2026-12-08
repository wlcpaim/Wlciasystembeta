/**
 * Fila de reprocessamento: se a resposta a um lead falhar (IA fora, banco oscilando, Telegram), a mensagem entra aqui
 * e o cron (a cada ~1 min) tenta de novo com espera crescente. Sem tabela nova: usa a tabela Setting (chaves "retryq:*").
 * O lead não recebe "travou, manda de novo": a resposta simplesmente chega alguns instantes depois.
 */
import { prisma } from "./db";
import { getBotById } from "./bots";
import { getBotToken } from "./telegram";
import { withLeadLock } from "./lead-lock";
import { systemLog } from "./system-log";
import { traceOne } from "./trace";
import { handleIncomingMessage, setLeadBlocked } from "./conversation";

const PREFIX = "retryq:";
const BACKOFF_S = [45, 120, 300]; // depois repete a cada 5 min até estabilizar
const MAX_AGE_MS = 6 * 3600_000; // para de tentar após 6 h (resposta tão antiga já não faz sentido)
const LEASE_S = 150;

export type RetryJob = {
  kind: "text" | "start";
  botId: string | null;
  chatId: string;
  telegramUserId: string;
  text: string;
  username?: string;
  firstName?: string;
  lastName?: string;
  defaultSpecialist?: string;
  languageCode?: string;
  isPremium?: boolean;
  createdAt: number;
  nextAt: number;
  attempts: number;
  lastError?: string;
};

export async function enqueueRetry(uid: string, job: Omit<RetryJob, "createdAt" | "nextAt" | "attempts" | "lastError">, error: string): Promise<boolean> {
  const now = Date.now();
  const full: RetryJob = { ...job, createdAt: now, nextAt: now + BACKOFF_S[0] * 1000, attempts: 0, lastError: error.slice(0, 200) };
  try {
    await prisma.setting.create({ data: { key: PREFIX + uid, value: JSON.stringify(full) } });
    return true;
  } catch (e) {
    // chave já existe (mesmo update reenviado pelo Telegram) = já está na fila
    const msg = e instanceof Error ? e.message : String(e);
    return /unique|duplicate/i.test(msg);
  }
}

async function tokenFor(botId: string | null): Promise<string | null> {
  if (!botId) return getBotToken();
  const b = await getBotById(botId);
  return b?.isActive ? b.token : null;
}

async function runJob(job: RetryJob): Promise<"done" | "stale"> {
  const token = await tokenFor(job.botId);
  if (!token) throw new Error("bot indisponível");
  const conv = await prisma.conversation.findFirst({ where: { telegramUserId: job.telegramUserId, chatId: job.chatId, botId: job.botId } });
  if (conv?.blockedAt) return "stale";
  if (conv) {
    // se o lead já escreveu de novo depois da falha, essa nova mensagem é respondida normalmente: não responde em dobro
    const newer = await prisma.message.findFirst({ where: { conversationId: conv.id, role: "user", content: { notIn: job.kind === "start" ? [job.text, "/start"] : [job.text] }, createdAt: { gt: new Date(job.createdAt + 2000) } } });
    if (newer) return "stale";
  }
  await traceOne({ leadId: conv?.id ?? null, botId: job.botId, engine: "retry", step: "reprocessando", detail: `${job.kind} tentativa ${job.attempts + 1} (erro anterior: ${(job.lastError || "—").slice(0, 100)})`, data: { tipo: job.kind, tentativa: job.attempts + 1, idade_s: Math.round((Date.now() - job.createdAt) / 1000), erro_anterior: job.lastError || null, texto: job.text } });
  const { sendReply } = await import("./telegram-webhook-handler");
  await withLeadLock(`${job.botId || "primary"}:${job.chatId}:${job.telegramUserId}`, async () => {
    const result = await handleIncomingMessage({
      telegramUserId: job.telegramUserId, chatId: job.chatId, text: job.text,
      username: job.username, firstName: job.firstName, lastName: job.lastName,
      botId: job.botId, defaultSpecialist: job.defaultSpecialist, languageCode: job.languageCode, isPremium: job.isPremium,
      isStart: job.kind === "start", retry: true, failedAttempts: job.attempts + 1,
    });
    const c = await prisma.conversation.findFirst({ where: { telegramUserId: job.telegramUserId, chatId: job.chatId, botId: job.botId } });
    await sendReply(token, job.chatId, result.text, result.media, result.pixCode, c?.id, result.plans, result.paymentId, { botId: job.botId, isStart: job.kind === "start", readLen: (job.text || "").length });
  });
  return "done";
}

export type RetryRun = { processed: number; ok: number; failed: number; dropped: number; pending: number };

export async function processRetryQueue(opts?: { max?: number; budgetMs?: number }): Promise<RetryRun> {
  const t0 = Date.now();
  const max = opts?.max ?? 3;
  const budget = opts?.budgetMs ?? 25_000;
  const out: RetryRun = { processed: 0, ok: 0, failed: 0, dropped: 0, pending: 0 };
  let rows: { key: string; value: string }[] = [];
  try {
    rows = await prisma.setting.findMany({ where: { key: { startsWith: PREFIX } }, orderBy: { key: "asc" }, take: 50, select: { key: true, value: true } });
  } catch { return out; }
  out.pending = rows.length;

  for (const row of rows) {
    if (out.processed >= max || Date.now() - t0 > budget) break;
    let job: RetryJob;
    try { job = JSON.parse(row.value); } catch { await prisma.setting.deleteMany({ where: { key: row.key } }).catch(() => {}); continue; }
    if (job.nextAt > Date.now()) continue;

    // lease atômico: só 1 execução pega o job; se o worker morrer no meio, ele volta a ficar disponível após LEASE_S
    const leased = JSON.stringify({ ...job, nextAt: Date.now() + LEASE_S * 1000 });
    const claim = await prisma.setting.updateMany({ where: { key: row.key, value: row.value }, data: { value: leased } }).catch(() => ({ count: 0 }));
    if (claim.count !== 1) continue;
    out.processed++;

    try {
      const r = await runJob(job);
      await prisma.setting.deleteMany({ where: { key: row.key } }).catch(() => {});
      await traceOne({ leadId: (await prisma.conversation.findFirst({ where: { telegramUserId: job.telegramUserId, chatId: job.chatId, botId: job.botId }, select: { id: true } }).catch(() => null))?.id ?? null, botId: job.botId, engine: "retry", step: r === "done" ? "concluido" : "descartado", detail: r === "done" ? `respondido após ${job.attempts + 1} tentativa(s)` : "lead já escreveu de novo ou bloqueou: descartado", data: { tentativas: job.attempts + 1, idade_s: Math.round((Date.now() - job.createdAt) / 1000) } });
      if (r === "done") { out.ok++; await systemLog("info", "retry", `reprocessado após ${job.attempts + 1} tentativa(s)`, { lead: `${job.botId || "primary"}:${job.chatId}` }).catch(() => {}); }
      else out.dropped++;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const attempts = job.attempts + 1;
      const lead = `${job.botId || "primary"}:${job.chatId}`;
      await traceOne({ leadId: (await prisma.conversation.findFirst({ where: { telegramUserId: job.telegramUserId, chatId: job.chatId, botId: job.botId }, select: { id: true } }).catch(() => null))?.id ?? null, botId: job.botId, engine: "retry", step: "falhou", ok: false, detail: msg.slice(0, 300), data: { tentativa: attempts, idade_s: Math.round((Date.now() - job.createdAt) / 1000), erro: msg.slice(0, 800), tipo: job.kind } });
      if (/blocked by the user|user is deactivated|chat not found/i.test(msg)) {
        // lead bloqueou o bot: encerra o job e marca no funil
        await setLeadBlocked(job.telegramUserId, job.chatId, job.botId, true).catch(() => {});
        await prisma.setting.deleteMany({ where: { key: row.key } }).catch(() => {});
        out.dropped++;
      } else if (Date.now() - job.createdAt > MAX_AGE_MS) {
        // venceu o prazo: encerra SEM mandar nada ao lead (nunca texto de erro) e deixa o registro no log
        out.failed++;
        await prisma.setting.deleteMany({ where: { key: row.key } }).catch(() => {});
        await systemLog("error", "retry", `desistiu após ${attempts} tentativas / 6 h: ${msg.slice(0, 160)}`, { lead }).catch(() => {});
      } else {
        out.failed++;
        const next: RetryJob = { ...job, attempts, nextAt: Date.now() + BACKOFF_S[Math.min(attempts, BACKOFF_S.length - 1)] * 1000, lastError: msg.slice(0, 200) };
        await prisma.setting.updateMany({ where: { key: row.key }, data: { value: JSON.stringify(next) } }).catch(() => {});
      }
    }
  }
  return out;
}
