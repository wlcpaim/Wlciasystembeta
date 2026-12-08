/**
 * Funil de auditoria dos motores — registra cada etapa de cada resposta (API, chat, motor, tempo, resultado, contexto).
 * Tabela própria "EngineTrace" (criada sozinha). Nunca lança e nunca atrasa o lead além de 1 insert.
 * Motores: ia (resposta), start, precision, realctx, pix, remarketing, audit | etapas de pipeline: funnel, reply, humanize, context.
 */
import { prisma } from "./db";

export type TraceEv = {
  leadId?: string | null;
  botId?: string | null;
  startId?: string | null;
  engine: string;
  step: string;
  ok?: boolean;
  apiId?: string | null;
  chatId?: string | null;
  ms?: number | null;
  detail?: string | null;
};

let ready = false;
let inserts = 0;

async function ensure() {
  if (ready) return;
  await prisma.$executeRawUnsafe(
    `CREATE TABLE IF NOT EXISTS "EngineTrace" ("id" BIGSERIAL PRIMARY KEY, "at" TIMESTAMP(3) NOT NULL DEFAULT now(), "leadId" TEXT, "botId" TEXT, "startId" TEXT, "engine" TEXT NOT NULL, "step" TEXT NOT NULL, "ok" BOOLEAN NOT NULL DEFAULT true, "apiId" TEXT, "chatId" TEXT, "ms" INTEGER, "detail" TEXT)`
  );
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "EngineTrace_lead_at_idx" ON "EngineTrace"("leadId","at")`);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "EngineTrace_at_idx" ON "EngineTrace"("at")`);
  ready = true;
}

/** Grava vários eventos de uma vez (1 insert). */
export async function traceMany(events: TraceEv[]): Promise<void> {
  if (!events.length) return;
  try {
    await ensure();
    const cols = 10;
    const params: unknown[] = [];
    const rows = events.map((e, i) => {
      params.push(
        e.leadId ?? null, e.botId ?? null, e.startId ?? null, e.engine, e.step, e.ok !== false,
        e.apiId ?? null, e.chatId ?? null, e.ms != null ? Math.round(e.ms) : null, e.detail ? String(e.detail).slice(0, 300) : null
      );
      const b = i * cols;
      return `($${b + 1},$${b + 2},$${b + 3},$${b + 4},$${b + 5},$${b + 6},$${b + 7},$${b + 8},$${b + 9},$${b + 10})`;
    });
    await prisma.$executeRawUnsafe(
      `INSERT INTO "EngineTrace"("leadId","botId","startId","engine","step","ok","apiId","chatId","ms","detail") VALUES ${rows.join(",")}`,
      ...params
    );
    inserts += events.length;
    if (inserts >= 300) {
      inserts = 0;
      await prisma.$executeRawUnsafe(`DELETE FROM "EngineTrace" WHERE "at" < now() - interval '7 days'`).catch(() => {});
    }
  } catch {
    /* auditoria nunca derruba o atendimento */
  }
}

export async function readTrace(opts: { lead?: string; hours?: number; limit?: number }) {
  await ensure();
  const hours = Math.min(Math.max(opts.hours || 24, 1), 168);
  const limit = Math.min(Math.max(opts.limit || 100, 1), 500);
  const events: any[] = await prisma.$queryRawUnsafe(
    opts.lead
      ? `SELECT "at","leadId","startId","engine","step","ok","apiId","chatId","ms","detail" FROM "EngineTrace" WHERE "leadId"=$1 ORDER BY "at" DESC,"id" DESC LIMIT ${limit}`
      : `SELECT "at","leadId","startId","engine","step","ok","apiId","chatId","ms","detail" FROM "EngineTrace" WHERE "at" > now() - interval '${hours} hours' ORDER BY "at" DESC,"id" DESC LIMIT ${limit}`,
    ...(opts.lead ? [opts.lead] : [])
  );
  const perEngine: any[] = await prisma.$queryRawUnsafe(
    `SELECT "engine","step",count(*)::int AS total,sum(CASE WHEN "ok" THEN 0 ELSE 1 END)::int AS fails,round(avg("ms"))::int AS "avgMs" FROM "EngineTrace" WHERE "at" > now() - interval '${hours} hours' GROUP BY 1,2 ORDER BY 1,2`
  );
  const perApi: any[] = await prisma.$queryRawUnsafe(
    `SELECT "apiId","chatId",count(*)::int AS total,sum(CASE WHEN "ok" THEN 0 ELSE 1 END)::int AS fails,round(avg("ms"))::int AS "avgMs" FROM "EngineTrace" WHERE "step"='chat' AND "at" > now() - interval '${hours} hours' GROUP BY 1,2 ORDER BY 1,2`
  );
  return { hours, perEngine, perApi, events };
}
