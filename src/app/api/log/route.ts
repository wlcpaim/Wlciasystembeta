import { NextRequest, NextResponse } from "next/server";
import { listConversations, getConversationById } from "@/lib/conversation";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");

    if (id) {
      const conv = await getConversationById(id);
      if (!conv) {
        return NextResponse.json({ ok: false, error: "Conversa não encontrada" }, { status: 404 });
      }
      return NextResponse.json({ ok: true, conversation: conv });
    }

    const list = await listConversations(80);
    return NextResponse.json({ ok: true, conversations: list });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ ok: false, error: "Erro ao carregar logs" }, { status: 500 });
  }
}
