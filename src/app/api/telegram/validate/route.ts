import { NextRequest, NextResponse } from "next/server";
import { validateTelegramToken } from "@/lib/telegram";
import { registerPrimaryToken, upsertBot } from "@/lib/bots";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const token = typeof body.token === "string" ? body.token.trim() : "";
    if (!token) return NextResponse.json({ ok: false, error: "Token obrigatório" }, { status: 400 });

    const result = await validateTelegramToken(token);
    if (!result.ok || !result.bot) return NextResponse.json(result, { status: 400 });

    try {
      const name = result.bot.username ? `@${result.bot.username}` : result.bot.first_name;
      const saved = body.multi === true
        ? await upsertBot({ name: typeof body.name === "string" && body.name.trim() ? body.name.trim() : name, token, username: result.bot.username, defaultSpecialist: "hot" })
        : await registerPrimaryToken(token, result.bot.username);
      // registerPrimaryToken pode não devolver o bot (versões antigas): busca pelo token.
      const bot = saved || (await prisma.bot.findUniqueOrThrow({ where: { token } }));
      return NextResponse.json({ ok: true, bot: result.bot, saved: true, botId: bot.id, name: bot.name });
    } catch (saveError) {
      console.error("Telegram token validated but database save failed:", saveError);
      return NextResponse.json({ ok: false, validated: true, error: "Token válido no Telegram, mas não foi possível salvar no banco. Verifique a conexão e as permissões do PostgreSQL." }, { status: 503 });
    }
  } catch (err) {
    console.error("Telegram validation error:", err);
    return NextResponse.json({ ok: false, error: "Falha interna ao validar o token." }, { status: 500 });
  }
}
