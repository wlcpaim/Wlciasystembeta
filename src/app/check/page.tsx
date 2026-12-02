"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Logo } from "@/components/Logo";

type Check = { ok: boolean; detail: string };
type Result = { ok: boolean; env: Check; api: Check; db: Check };

const ROWS: { key: keyof Omit<Result, "ok">; label: string }[] = [
  { key: "env", label: "Variáveis de ambiente" },
  { key: "api", label: "API do Supabase" },
  { key: "db", label: "Banco de dados (Postgres)" },
];

export default function CheckPage() {
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [fatal, setFatal] = useState("");

  const run = useCallback(async () => {
    setLoading(true);
    setFatal("");
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      setResult((await res.json()) as Result);
    } catch (err) {
      setFatal(err instanceof Error ? err.message : "Falha ao testar");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    run();
  }, [run]);

  return (
    <div className="min-h-full bg-grok-bg">
      <header className="flex items-center justify-between border-b border-grok-border px-4 py-3">
        <div className="flex items-center gap-3">
          <Logo size={28} />
          <span className="text-sm font-medium text-grok-text">Check do Supabase</span>
        </div>
        <nav className="flex gap-2.5 text-xs sm:text-sm">
          <Link href="/configurar" className="text-grok-muted hover:text-grok-text">Configurar</Link>
          <Link href="/n8n" className="text-grok-muted hover:text-grok-text">n8n</Link>
          <Link href="/leads" className="text-grok-muted hover:text-grok-text">Leads</Link>
          <Link href="/log" className="text-grok-muted hover:text-grok-text">Logs</Link>
        </nav>
      </header>

      <main className="mx-auto flex max-w-xl flex-col gap-4 p-4">
        <div
          className={`rounded-xl border p-4 text-sm font-medium ${
            !result
              ? "border-grok-border text-grok-muted"
              : result.ok
              ? "border-green-600 text-green-400"
              : "border-red-600 text-red-400"
          }`}
        >
          {loading && !result
            ? "Testando..."
            : result
            ? result.ok
              ? "Tudo funcionando ✓"
              : "Há problemas, veja abaixo"
            : fatal || "—"}
        </div>

        {result &&
          ROWS.map(({ key, label }) => (
            <div key={key} className="rounded-xl border border-grok-border p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-grok-text">{label}</span>
                <span className={result[key].ok ? "text-green-400" : "text-red-400"}>
                  {result[key].ok ? "OK ✓" : "Erro ✗"}
                </span>
              </div>
              <p className="mt-2 break-words text-xs text-grok-muted">{result[key].detail}</p>
            </div>
          ))}

        <button
          onClick={run}
          disabled={loading}
          className="rounded-lg bg-grok-accent px-4 py-2 text-sm font-medium text-white hover:bg-[#0d8a6a] transition disabled:opacity-50"
        >
          {loading ? "Testando..." : "Testar novamente"}
        </button>
      </main>
    </div>
  );
}
