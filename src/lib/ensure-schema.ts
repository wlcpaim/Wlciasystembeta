/**
 * Auto-correção do banco (idempotente). Aplica as migrations pendentes
 * (multi-bot + botões de plano) sem depender de ação manual.
 */
import { prisma } from "./db";

export const SCHEMA_STEPS = [
  `ALTER TABLE "Conversation" DROP CONSTRAINT IF EXISTS "Conversation_telegramUserId_chatId_key"`,
  `DROP INDEX IF EXISTS "Conversation_telegramUserId_chatId_key"`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Conversation_telegramUserId_chatId_botId_key" ON "Conversation"("telegramUserId","chatId","botId")`,
  `CREATE TABLE IF NOT EXISTS "PlanButton" (
    "id" TEXT NOT NULL, "specialistKey" TEXT NOT NULL, "label" TEXT NOT NULL, "price" DOUBLE PRECISION NOT NULL,
    "color" TEXT NOT NULL DEFAULT 'green', "position" INTEGER NOT NULL DEFAULT 0, "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PlanButton_pkey" PRIMARY KEY ("id"))`,
  `CREATE INDEX IF NOT EXISTS "PlanButton_specialistKey_position_idx" ON "PlanButton"("specialistKey","position")`,
  `ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "blockedAt" TIMESTAMP(3)`,
  `CREATE INDEX IF NOT EXISTS "Conversation_blockedAt_idx" ON "Conversation"("blockedAt")`,
  `CREATE TABLE IF NOT EXISTS "RemarketingSend" (
    "id" TEXT NOT NULL, "conversationId" TEXT NOT NULL, "botId" TEXT, "chatId" TEXT NOT NULL, "messageId" INTEGER NOT NULL,
    "deleteAt" TIMESTAMP(3), "deletedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RemarketingSend_pkey" PRIMARY KEY ("id"))`,
  `CREATE INDEX IF NOT EXISTS "RemarketingSend_deleteAt_deletedAt_idx" ON "RemarketingSend"("deleteAt","deletedAt")`,
  // Canal de registro: dados do lead para o relatório de vendas + mídia guardada no canal
  `ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "languageCode" TEXT`,
  `ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "isPremium" BOOLEAN NOT NULL DEFAULT false`,
  `ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "campaign" TEXT`,
  `ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "lastRemarketingAt" TIMESTAMP(3)`,
  `ALTER TABLE "Media" ADD COLUMN IF NOT EXISTS "channelId" TEXT`,
  `ALTER TABLE "Media" ADD COLUMN IF NOT EXISTS "channelMsgId" INTEGER`,
  `CREATE INDEX IF NOT EXISTS "Media_channelId_channelMsgId_idx" ON "Media"("channelId","channelMsgId")`,
];

export async function runSchemaFix() {
  const results: { sql: string; ok: boolean; error?: string }[] = [];
  for (const sql of SCHEMA_STEPS) {
    try {
      await prisma.$executeRawUnsafe(sql);
      results.push({ sql: sql.slice(0, 80), ok: true });
    } catch (e) {
      results.push({ sql: sql.slice(0, 80), ok: false, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return { ok: results.every((r) => r.ok), results };
}

let done = false;
let inflight: Promise<boolean> | null = null;
let lastTry = 0;

/** Roda a correção uma vez por instância (refaz após 60s se falhar). Nunca lança. */
export async function ensureSchemaOnce(): Promise<boolean> {
  if (done) return true;
  if (inflight) return inflight;
  if (Date.now() - lastTry < 60_000) return false;
  lastTry = Date.now();
  inflight = runSchemaFix()
    .then((r) => { done = r.ok; return r.ok; })
    .catch(() => false)
    .finally(() => { inflight = null; });
  return inflight;
}

/** Erro de índice único (P2002) ou tabela/coluna inexistente (P2021/P2022) */
export function isSchemaError(e: unknown): boolean {
  const code = (e as { code?: string })?.code;
  const msg = e instanceof Error ? e.message : String(e);
  return code === "P2002" || code === "P2021" || code === "P2022" || /Unique constraint|does not exist/i.test(msg);
}

/** Coluna/tabela que o banco ainda não tem (deploy novo sem migration). */
export function isMissingSchema(e: unknown): boolean {
  const code = (e as { code?: string })?.code;
  const msg = e instanceof Error ? e.message : String(e);
  return code === "P2021" || code === "P2022" || /does not exist|column .* (of relation|does not)/i.test(msg);
}

/** Falha momentânea de conexão/pool (muita gente ao mesmo tempo). */
export function isTransientDbError(e: unknown): boolean {
  const code = (e as { code?: string })?.code;
  const msg = e instanceof Error ? e.message : String(e);
  return /^P(1001|1002|1008|1017|2024|2034)$/.test(code || "") || /ECONN|ETIMEDOUT|EPIPE|timeout|terminat|connection (closed|ended|terminated)|Can't reach|socket|too many (clients|connections)|deadlock|could not serialize/i.test(msg);
}

/** Corrige o banco agora (ignora a trava de 60 s). Nunca lança. */
export async function healSchema(): Promise<boolean> {
  if (inflight) return inflight;
  lastTry = Date.now();
  inflight = runSchemaFix()
    .then((r) => { done = r.ok; return r.ok; })
    .catch(() => false)
    .finally(() => { inflight = null; });
  return inflight;
}

/**
 * Executa uma operação segura para repetir. Schema desatualizado => corrige o banco e tenta de novo;
 * falha momentânea de conexão => espera um pouco e tenta de novo (até `tries` vezes).
 */
export async function withDbRetry<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      if (isMissingSchema(e)) await healSchema();
      else if (isTransientDbError(e)) await new Promise((r) => setTimeout(r, 250 * (i + 1) + Math.random() * 200));
      else throw e;
    }
  }
  throw last;
}
