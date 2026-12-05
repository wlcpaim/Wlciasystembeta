-- Lead que bloqueou o bot (funil do dia: "Saiu").
ALTER TABLE "Conversation" ADD COLUMN "blockedAt" TIMESTAMP(3);
CREATE INDEX "Conversation_blockedAt_idx" ON "Conversation"("blockedAt");
