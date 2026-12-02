import { Telegraf } from "telegraf";
import { getSetting } from "./db";

export async function getBotToken(): Promise<string | null> {
  return getSetting("telegram_bot_token");
}

export async function validateTelegramToken(token: string): Promise<{
  ok: boolean;
  bot?: { id: number; username?: string; first_name: string };
  error?: string;
}> {
  try {
    const bot = new Telegraf(token);
    const me = await bot.telegram.getMe();
    return {
      ok: true,
      bot: {
        id: me.id,
        username: me.username,
        first_name: me.first_name,
      },
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Token inválido ou falha de conexão";
    return { ok: false, error: message };
  }
}

export async function createBotInstance(): Promise<Telegraf | null> {
  const token = await getBotToken();
  if (!token) return null;
  return new Telegraf(token);
}
