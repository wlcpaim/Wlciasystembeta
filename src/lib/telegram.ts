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
    const res = await fetch(`https://api.telegram.org/bot${token}/getMe`);
    const data = (await res.json()) as {
      ok: boolean;
      description?: string;
      result?: { id: number; username?: string; first_name: string };
    };
    if (!data.ok || !data.result) {
      return { ok: false, error: data.description || "Token inválido" };
    }
    return {
      ok: true,
      bot: {
        id: data.result.id,
        username: data.result.username,
        first_name: data.result.first_name,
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
