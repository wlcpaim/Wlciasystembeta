import { NextRequest, NextResponse } from "next/server";
import {
  listConversations,
  getConversationById,
  clearConversationHistory,
  deleteConversation,
  clearAllConversationHistories,
} from "@/lib/conversation";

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

/**
 * Limpar conversas:
 *  - scope=history&id=...  → apaga mensagens da conversa e reinicia heat/stage
 *  - scope=conversation&id=... → apaga a conversa inteira
 *  - scope=all → limpa histórico de todas
 */
export async function DELETE(req: NextRequest) {
  try {
    const scope = req.nextUrl.searchParams.get("scope") || "history";
    const id = req.nextUrl.searchParams.get("id");

    if (scope === "all") {
      await clearAllConversationHistories();
      return NextResponse.json({ ok: true, cleared: "all" });
    }
    if (!id) {
      return NextResponse.json({ ok: false, error: "id obrigatório" }, { status: 400 });
    }
    if (scope === "conversation") {
      const deleted = await deleteConversation(id);
      if (!deleted) return NextResponse.json({ ok: false, error: "Conversa não encontrada" }, { status: 404 });
      return NextResponse.json({ ok: true, cleared: "conversation", id });
    }
    // default: history
    const conv = await clearConversationHistory(id);
    if (!conv) return NextResponse.json({ ok: false, error: "Conversa não encontrada" }, { status: 404 });
    return NextResponse.json({ ok: true, cleared: "history", conversation: conv });
  } catch (err) {
    if (err instanceof Error && err.message === "CONVERSATION_HAS_LINKS") {
      return NextResponse.json({ ok: false, error: "Conversa tem pagamentos vinculados; use limpar histórico." }, { status: 409 });
    }
    console.error(err);
    return NextResponse.json({ ok: false, error: "Erro ao limpar" }, { status: 500 });
  }
}
