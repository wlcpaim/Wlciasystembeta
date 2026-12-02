import { NextRequest, NextResponse } from "next/server";
import { listBots, upsertBot, removeBot, getPrimaryBotToken } from "../../../../lib/bots";
import { prisma } from "../../../../lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const bots = await listBots();
    const primary = await getPrimaryBotToken();
    return NextResponse.json({ ok: true, bots: bots.map(({ token, ...bot }) => ({ ...bot, tokenConfigured: Boolean(token), isPrimary: Boolean(primary) && token === primary })) });
  } catch (error) {
    console.error("List Telegram bots:", error);
    return NextResponse.json({ ok: false, error: "Não foi possível carregar os bots." }, { status: 503 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    if (typeof body.id !== "string" || !body.id) return NextResponse.json({ ok: false, error: "ID do bot obrigatório." }, { status: 400 });
    const data: { name?: string; isActive?: boolean; defaultSpecialist?: string } = {};
    if (typeof body.name === "string" && body.name.trim()) data.name = body.name.trim();
    if (typeof body.isActive === "boolean") data.isActive = body.isActive;
    if (typeof body.defaultSpecialist === "string") data.defaultSpecialist = body.defaultSpecialist;
    const bot = await prisma.bot.update({ where: { id: body.id }, data });
    const { token, ...safeBot } = bot;
    return NextResponse.json({ ok: true, bot: { ...safeBot, tokenConfigured: Boolean(token) } });
  } catch (error) {
    console.error("Update Telegram bot:", error);
    return NextResponse.json({ ok: false, error: "Não foi possível atualizar o bot." }, { status: 503 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const body = await req.json();
    if (typeof body.id !== "string" || !body.id) return NextResponse.json({ ok: false, error: "ID do bot obrigatório." }, { status: 400 });
    await removeBot(body.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Delete Telegram bot:", error);
    return NextResponse.json({ ok: false, error: "Não foi possível remover o bot." }, { status: 503 });
  }
}
