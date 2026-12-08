/**
 * Log de auditoria dos motores — registra CADA etapa depois do /start (webhook, start, IA por API×chat, precisão,
 * contexto real, humanização, mídia, Pix, envio, remarketing, fila de retry) para baixar em JSON e auditar.
 * Tabela própria "EngineTrace" (criada/atualizada sozinha). Nunca lança e nunca atrasa o lead além de 1 insert por lote.
 *
 * Motores: webhook, start, ia, cognitive, precision, realctx, humanize, context, media, pix, plans, send, remarketing, retry, audit
 * Cada evento: motor + etapa + ok + tempo (ms) + API/chat + detalhe curto + data (JSON completo: textos, decisões, flags).
 */
import { prisma } from "./db";

export type TraceEv = {
  at?: number; // epoch ms de quando a etapa aconteceu (preenchido automaticamente)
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
  data?: Record<string, unknown> | null;
};

let ready = false;
let inserts = 0;
let lastWriteError: { at: string; message: string } | null = null;
let writesOk = 0;

async function ensure() {
  if (ready) return;
  await prisma.$executeRawUnsafe(
    `CREATE TABLE IF NOT EXISTS "EngineTrace" ("id" BIGSERIAL PRIMARY KEY, "at" TIMESTAMP(3) NOT NULL DEFAULT now(), "leadId" TEXT, "botId" TEXT, "startId" TEXT, "engine" TEXT NOT NULL, "step" TEXT NOT NULL, "ok" BOOLEAN NOT NULL DEFAULT true, "apiId" TEXT, "chatId" TEXT, "ms" INTEGER, "detail" TEXT)`
  );
  await prisma.$executeRawUnsafe(`ALTER TABLE "EngineTrace" ADD COLUMN IF NOT EXISTS "data" TEXT`);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "EngineTrace_lead_at_idx" ON "EngineTrace"("leadId","at")`);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "EngineTrace_at_idx" ON "EngineTrace"("at")`);
  ready = true;
}

const DATA_MAX = 6000;

function packData(d: Record<string, unknown> | null | undefined): string | null {
  if (!d) return null;
  try {
    const s = JSON.stringify(d, (_k, v) => (typeof v === "string" && v.length > 1200 ? v.slice(0, 1200) + "…" : v));
    return s.length > DATA_MAX ? JSON.stringify({ truncado: true, parcial: s.slice(0, DATA_MAX - 60) }) : s;
  } catch {
    return null;
  }
}

/** Grava vários eventos de uma vez (1 insert). */
export async function traceMany(events: TraceEv[]): Promise<void> {
  if (!events.length) return;
  try {
    await ensure();
    const cols = 12;
    const params: unknown[] = [];
    const now = Date.now();
    const rows = events.map((e, i) => {
      params.push(
        e.at ?? now, e.leadId ?? null, e.botId ?? null, e.startId ?? null, e.engine, e.step, e.ok !== false,
        e.apiId ?? null, e.chatId ?? null, e.ms != null ? Math.round(e.ms) : null,
        e.detail ? String(e.detail).slice(0, 400) : null, packData(e.data)
      );
      const b = i * cols;
      return `(to_timestamp($${b + 1}::double precision/1000.0),$${b + 2},$${b + 3},$${b + 4},$${b + 5},$${b + 6},$${b + 7},$${b + 8},$${b + 9},$${b + 10},$${b + 11},$${b + 12})`;
    });
    await prisma.$executeRawUnsafe(
      `INSERT INTO "EngineTrace"("at","leadId","botId","startId","engine","step","ok","apiId","chatId","ms","detail","data") VALUES ${rows.join(",")}`,
      ...params
    );
    inserts += events.length;
    writesOk += events.length;
    if (inserts >= 300) {
      inserts = 0;
      await prisma.$executeRawUnsafe(`DELETE FROM "EngineTrace" WHERE "at" < now() - interval '7 days'`).catch(() => {});
    }
  } catch (e) {
    // auditoria nunca derruba o atendimento, mas o erro fica visível em /api/trace?format=status
    lastWriteError = { at: new Date().toISOString(), message: (e instanceof Error ? e.message : String(e)).slice(0, 500) };
    ready = false; // tenta recriar/alterar a tabela na próxima vez
  }
}

/** Diagnóstico: o log está sendo gravado? */
export async function traceStatus() {
  const out: Record<string, unknown> = { gravados_nesta_instancia: writesOk, ultimo_erro_de_gravacao: lastWriteError };
  try {
    await ensure();
    const r: any[] = await prisma.$queryRawUnsafe(
      `SELECT count(*)::int AS total,(extract(epoch from max("at"))*1000)::double precision AS ultimo FROM "EngineTrace"`
    );
    out.tabela_ok = true;
    out.total_eventos = r[0]?.total ?? 0;
    out.ultimo_evento = r[0]?.ultimo ? new Date(Number(r[0].ultimo)).toISOString() : null;
  } catch (e) {
    out.tabela_ok = false;
    out.erro_tabela = (e instanceof Error ? e.message : String(e)).slice(0, 500);
  }
  return out;
}

/** Registra um único evento agora (para etapas fora do pipeline principal: webhook, fila, remarketing). */
export function traceOne(e: TraceEv): Promise<void> {
  return traceMany([{ ...e, at: e.at ?? Date.now() }]);
}

/** Acumulador de etapas de um turno: carimba a hora de cada etapa e grava tudo de uma vez no fim. */
export function newTracer(base: { leadId?: string | null; botId?: string | null; startId?: string | null }) {
  const events: TraceEv[] = [];
  const t0 = Date.now();
  return {
    t0,
    events,
    add(engine: string, step: string, x?: { ok?: boolean; ms?: number | null; detail?: string | null; data?: Record<string, unknown> | null; apiId?: string | null; chatId?: string | null }) {
      events.push({ ...base, at: Date.now(), engine, step, ...(x || {}) });
    },
    elapsed: () => Date.now() - t0,
    flush: () => traceMany(events.splice(0, events.length)),
  };
}

export type TraceRow = {
  id: number;
  t: number; // epoch ms
  leadId: string | null;
  botId: string | null;
  startId: string | null;
  engine: string;
  step: string;
  ok: boolean;
  apiId: string | null;
  chatId: string | null;
  ms: number | null;
  detail: string | null;
  data: any | null;
};

const COLS = `"id"::int AS id,(extract(epoch from "at")*1000)::double precision AS t,"leadId","botId","startId","engine","step","ok","apiId","chatId","ms","detail","data"`;

function parseRows(rows: any[]): TraceRow[] {
  return rows.map((r) => {
    let data: any = null;
    if (r.data) {
      try { data = JSON.parse(r.data); } catch { data = r.data; }
    }
    return { ...r, t: Math.round(Number(r.t)), data };
  });
}

/** Lê os eventos crus (ordem cronológica) para exportação/auditoria. */
export async function readTraceRows(opts: { lead?: string; bot?: string; hours?: number; sinceMs?: number; limit?: number }): Promise<TraceRow[]> {
  await ensure();
  const hours = Math.min(Math.max(opts.hours || 24, 0.05), 168);
  const limit = Math.min(Math.max(opts.limit || 5000, 1), 20000);
  const where: string[] = [];
  const params: unknown[] = [];
  if (opts.lead) { params.push(opts.lead); where.push(`"leadId"=$${params.length}`); }
  if (opts.bot === "main") where.push(`"botId" IS NULL`);
  else if (opts.bot) { params.push(opts.bot); where.push(`"botId"=$${params.length}`); }
  if (opts.sinceMs) { params.push(opts.sinceMs); where.push(`"at" >= to_timestamp($${params.length}::double precision/1000.0)`); }
  else where.push(`"at" > now() - interval '${hours} hours'`);
  const rows: any[] = await prisma.$queryRawUnsafe(
    `SELECT ${COLS} FROM (SELECT * FROM "EngineTrace" WHERE ${where.join(" AND ")} ORDER BY "at" DESC,"id" DESC LIMIT ${limit}) x ORDER BY "at" ASC,"id" ASC`,
    ...params
  );
  return parseRows(rows);
}

/** Zera o log para começar uma rodada de testes limpa (opcionalmente só de um lead). */
export async function clearTrace(lead?: string): Promise<number> {
  await ensure();
  const n: number = lead
    ? await prisma.$executeRawUnsafe(`DELETE FROM "EngineTrace" WHERE "leadId"=$1`, lead)
    : await prisma.$executeRawUnsafe(`DELETE FROM "EngineTrace"`);
  return n;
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
