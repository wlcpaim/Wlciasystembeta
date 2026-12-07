/**
 * Distribuição por /start: cada /start recebe um identificador (startId) e a API MENOS recentemente usada.
 * A reserva é atômica no Postgres (FOR UPDATE SKIP LOCKED): /starts simultâneos pegam APIs diferentes.
 * A conversa fica presa à API reservada (ApiAssign) e só troca se essa API falhar.
 * Módulo só de banco (as keys chegam por parâmetro). Nunca lança.
 */
import { prisma } from "./db";

let ready = false;
async function ensure() {
  if (ready) return;
  await prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "ApiUse" ("slot" TEXT PRIMARY KEY, "lastAssignedAt" TIMESTAMP(3) NOT NULL DEFAULT to_timestamp(0), "assigns" INTEGER NOT NULL DEFAULT 0)`);
  await prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "ApiAssign" ("convId" TEXT PRIMARY KEY, "startId" TEXT NOT NULL, "slot" TEXT NOT NULL, "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT now())`);
  ready = true;
}

export const newStartId = () => `ST-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

/** Reserva a API usada há mais tempo entre `slotIds`. Devolve o slot ou null. */
export async function claimLeastRecent(slotIds: string[]): Promise<string | null> {
  if (!slotIds.length) return null;
  try {
    await ensure();
    await prisma.$executeRawUnsafe(
      `INSERT INTO "ApiUse"("slot") SELECT unnest($1::text[]) ON CONFLICT DO NOTHING`, slotIds
    );
    for (let i = 0; i < 3; i++) {
      const rows: { slot: string }[] = await prisma.$queryRawUnsafe(
        `WITH pick AS (
           SELECT "slot" FROM "ApiUse" WHERE "slot" = ANY($1::text[])
           ORDER BY "lastAssignedAt" ASC, "assigns" ASC, "slot" ASC
           LIMIT 1 FOR UPDATE SKIP LOCKED)
         UPDATE "ApiUse" u SET "lastAssignedAt" = clock_timestamp(), "assigns" = u."assigns" + 1
         FROM pick WHERE u."slot" = pick."slot" RETURNING u."slot"`, slotIds
      );
      if (rows[0]?.slot) return rows[0].slot;
    }
  } catch {
    /* sem banco: o chamador usa a afinidade por hash */
  }
  return null;
}

const cache = new Map<string, { at: number; v: { startId: string; slot: string } | null }>();

export async function saveAssign(convId: string, startId: string, slot: string): Promise<void> {
  cache.set(convId, { at: Date.now(), v: { startId, slot } });
  try {
    await ensure();
    await prisma.$executeRawUnsafe(
      `INSERT INTO "ApiAssign"("convId","startId","slot","assignedAt") VALUES ($1,$2,$3,now())
       ON CONFLICT ("convId") DO UPDATE SET "startId"=EXCLUDED."startId","slot"=EXCLUDED."slot","assignedAt"=now()`,
      convId, startId, slot
    );
  } catch {
    /* best-effort */
  }
}

export async function readAssign(convId: string): Promise<{ startId: string; slot: string } | null> {
  const hit = cache.get(convId);
  if (hit && Date.now() - hit.at < 60_000) return hit.v;
  try {
    await ensure();
    const rows: { startId: string; slot: string }[] = await prisma.$queryRawUnsafe(
      `SELECT "startId","slot" FROM "ApiAssign" WHERE "convId"=$1`, convId
    );
    const v = rows[0] || null;
    cache.set(convId, { at: Date.now(), v });
    return v;
  } catch {
    return hit?.v ?? null;
  }
}
