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
    const normalized = token.trim();
    if (!/^\d{5,}:[A-Za-z0-9_-]+$/.test(normalized)) {
      return { ok: false, error: "Formato do token inválido. Confira o token copiado do BotFather." };
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    let res: Response;
    try {
      res = await fetch(`https://api.telegram.org/bot${normalized}/getMe`, { signal: controller.signal, cache: "no-store" });
    } finally {
      clearTimeout(timeout);
    }
    const data = (await res.json()) as {
      ok: boolean;
      description?: string;
      result?: { id: number; username?: string; first_name: string };
    };
    if (!res.ok || !data.ok || !data.result) {
      return { ok: false, error: data.description || `Telegram recusou o token (HTTP ${res.status})` };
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
    const message = err instanceof Error && err.name === "AbortError"
      ? "Tempo esgotado ao validar com o Telegram. Tente novamente."
      : err instanceof Error ? err.message : "Falha de conexão com o Telegram";
    return { ok: false, error: message };
  }
}

