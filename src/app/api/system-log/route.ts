import { NextRequest, NextResponse } from "next/server";
import { systemLog, getSystemLogs, clearSystemLogs } from "@/lib/system-log";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const limit = Math.min(Number(req.nextUrl.searchParams.get("limit") || 50), 100);
    const logs = await getSystemLogs(limit);
    return NextResponse.json({ ok: true, count: logs.length, logs });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}

/** Erros do navegador (window.onerror etc.) */
export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    const msg = String(b?.message || "").slice(0, 400);
    if (!msg) return NextResponse.json({ ok: false }, { status: 400 });
    await systemLog("error", "client", msg, {
      page: String(b?.page || "").slice(0, 200),
      stack: String(b?.stack || "").slice(0, 600),
      ua: String(req.headers.get("user-agent") || "").slice(0, 160),
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}

export async function DELETE() {
  try {
    await clearSystemLogs();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
