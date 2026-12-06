import { NextResponse } from "next/server";
import { runSchemaFix } from "@/lib/ensure-schema";

export const dynamic = "force-dynamic";

// SQL idempotente das migrations pendentes (multi-bot + botões de plano)
export async function POST() {
  return NextResponse.json(await runSchemaFix());
}
