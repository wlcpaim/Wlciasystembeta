import { NextRequest, NextResponse } from "next/server";
import { validateTelegramToken } from "@/lib/telegram";
import { registerPrimaryToken } from "@/lib/bots";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const token = (body.token as string)?.trim();
    if (!token) {
      return NextResponse.json({ ok: false, error: "Token obrigatório" }, { status: 400 });
    }

    const result = await validateTelegramToken(token);
    if (result.ok) {
      const username = result.bot?.username || result.bot?.first_name;
      await registerPrimaryToken(token, username);
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error(err);
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { ok: false, error: "Erro interno: " + msg },
      { status: 500 }
    );
  }
}
