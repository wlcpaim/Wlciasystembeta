-- Canal de registro (mídia + vendas), dados do lead e remarketing rastreável
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "languageCode" TEXT;
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "isPremium" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "campaign" TEXT;
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "lastRemarketingAt" TIMESTAMP(3);
ALTER TABLE "Media" ADD COLUMN IF NOT EXISTS "channelId" TEXT;
ALTER TABLE "Media" ADD COLUMN IF NOT EXISTS "channelMsgId" INTEGER;
CREATE INDEX IF NOT EXISTS "Media_channelId_channelMsgId_idx" ON "Media"("channelId","channelMsgId");
