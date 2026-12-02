import { NextRequest, NextResponse } from "next/server";
import { getSystemLogs, clearSystemLogs } from "@/lib/system-log";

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
