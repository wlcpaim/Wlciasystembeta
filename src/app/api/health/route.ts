import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { GEMINI_MODELS } from "@/lib/gemini";

function hasHyperdrive(): boolean {
  try {
    const { env } = getCloudflareContext();
    return !!(env as unknown as { HYPERDRIVE?: unknown }).HYPERDRIVE;
  } catch {
    return false;
  }
}

export const dynamic = "force-dynamic";

type Check = { ok: boolean; detail: string };

async function checkEnv(): Promise<Check> {
  const names = hasHyperdrive()
    ? ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]
    : ["DATABASE_URL", "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"];
  const missing = names.filter((n) => !process.env[n]);
  return missing.length === 0
    ? { ok: true, detail: "Todas as variáveis estão preenchidas" }
    : { ok: false, detail: "Faltando: " + missing.join(", ") };
}

async function checkSupabaseApi(): Promise<Check> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return { ok: false, detail: "URL ou publishable key ausente" };
  try {
    const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
    return res.ok
      ? { ok: true, detail: `API do Supabase respondeu (HTTP ${res.status})` }
      : { ok: false, detail: `API respondeu HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : String(err) };
  }
}

function describeDb(): string {
  try {
    if (hasHyperdrive()) return "Hyperdrive ativo";
    const u = new URL(process.env.DATABASE_URL || "");
    return `${u.username}@${u.hostname}:${u.port} (senha ${(process.env.DB_PASSWORD || decodeURIComponent(u.password)).length} caracteres, origem: ${process.env.DB_PASSWORD ? "DB_PASSWORD" : "URL"})`;
  } catch {
    return "DATABASE_URL inválida";
  }
}

async function checkDatabase(): Promise<Check> {
  try {
    const count = await prisma.setting.count();
    return { ok: true, detail: `Banco conectado (${count} configurações salvas)` };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const code = (err as { code?: string })?.code;
    return {
      ok: false,
      detail: `${msg.slice(0, 300)}${code ? " [" + code + "]" : ""} | Usando: ${describeDb()}`,
    };
  }
}

export async function GET() {
  const [env, api, db] = await Promise.all([checkEnv(), checkSupabaseApi(), checkDatabase()]);
  const ok = env.ok && api.ok && db.ok;
  return NextResponse.json(
    { ok, env, api, db, gemini: { models: GEMINI_MODELS } },
    { status: ok ? 200 : 500 }
  );
}
