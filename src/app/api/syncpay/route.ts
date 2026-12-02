import { NextRequest, NextResponse } from "next/server";
import {
  getSyncPayCredentials,
  clearSyncPayCredentials,
  saveSyncPayCredentials,
  validateSyncPayCredentials,
} from "@/lib/syncpay";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { clientId, clientSecret } = await getSyncPayCredentials();
    return NextResponse.json({
      ok: true,
      configured: !!(clientId && clientSecret),
      clientId: clientId || "",
      // nunca retorna o secret completo
      clientSecret: clientSecret ? "••••••••" : "",
    });
  } catch (err) {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    await clearSyncPayCredentials();
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Erro ao desconectar" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const clientId = String(body.clientId || "").trim();
    const clientSecret = String(body.clientSecret || "").trim();

    if (!clientId || !clientSecret) {
      return NextResponse.json(
        { ok: false, error: "clientId e clientSecret são obrigatórios" },
        { status: 400 }
      );
    }

    const validation = await validateSyncPayCredentials(clientId, clientSecret);
    if (!validation.ok) {
      return NextResponse.json(
        { ok: false, error: validation.error || "Credenciais inválidas" },
        { status: 400 }
      );
    }

    await saveSyncPayCredentials(clientId, clientSecret);
    return NextResponse.json({ ok: true, message: "SyncPay conectado" });
  } catch (err) {
    console.error(err);
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: "Erro ao salvar: " + msg }, { status: 500 });
  }
}
