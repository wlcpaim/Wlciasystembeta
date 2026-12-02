import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

// SQL idempotente das migrations pendentes (multi-bot + botões de plano)
const STEPS = [
  `ALTER TABLE "Conversation" DROP CONSTRAINT IF EXISTS "Conversation_telegramUserId_chatId_key"`,
  `DROP INDEX IF EXISTS "Conversation_telegramUserId_chatId_key"`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Conversation_telegramUserId_chatId_botId_key" ON "Conversation"("telegramUserId","chatId","botId")`,
  `CREATE TABLE IF NOT EXISTS "PlanButton" (
    "id" TEXT NOT NULL, "specialistKey" TEXT NOT NULL, "label" TEXT NOT NULL, "price" DOUBLE PRECISION NOT NULL,
    "color" TEXT NOT NULL DEFAULT 'green', "position" INTEGER NOT NULL DEFAULT 0, "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PlanButton_pkey" PRIMARY KEY ("id"))`,
  `CREATE INDEX IF NOT EXISTS "PlanButton_specialistKey_position_idx" ON "PlanButton"("specialistKey","position")`,
];

export async function POST() {
  const results: { sql: string; ok: boolean; error?: string }[] = [];
  for (const sql of STEPS) {
    try {
      await prisma.$executeRawUnsafe(sql);
      results.push({ sql: sql.slice(0, 80), ok: true });
    } catch (e) {
      results.push({ sql: sql.slice(0, 80), ok: false, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return NextResponse.json({ ok: results.every((r) => r.ok), results });
}
