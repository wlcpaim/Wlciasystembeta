-- Isola a mesma pessoa/conversa entre diferentes bots Telegram.
DROP INDEX IF EXISTS "Conversation_telegramUserId_chatId_key";
CREATE UNIQUE INDEX "Conversation_telegramUserId_chatId_botId_key"
  ON "Conversation"("telegramUserId", "chatId", "botId");
