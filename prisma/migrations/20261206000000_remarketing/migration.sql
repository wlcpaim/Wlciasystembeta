-- Remarketing: mensagens enviadas que serão apagadas automaticamente.
CREATE TABLE "RemarketingSend" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "botId" TEXT,
    "chatId" TEXT NOT NULL,
    "messageId" INTEGER NOT NULL,
    "deleteAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RemarketingSend_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "RemarketingSend_deleteAt_deletedAt_idx" ON "RemarketingSend"("deleteAt","deletedAt");
