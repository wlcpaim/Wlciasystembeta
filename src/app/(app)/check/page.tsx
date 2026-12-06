"use client";

import { Modal } from "@/components/Modal";

import { useCallback, useEffect, useState } from "react";

type Check = { ok: boolean; detail: string };
type Result = { ok: boolean; env: Check; api: Check; db: Check };

const ROWS: { key: keyof Omit<Result, "ok">; label: string }[] = [
  { key: "env", label: "Variáveis de ambiente" },
  { key: "api", label: "API do Supabase" },
  { key: "db", label: "Banco de dados (Postgres)" },
];

function CheckInner() {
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
    <div className="min-h-full">
      <main className="mx-auto flex max-w-2xl flex-col gap-4 p-4 md:p-8">
        <div
          className={`rounded-xl border p-4 text-sm font-medium ${
            !result
              ? "border-ink-700 text-grok-muted"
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
            <div key={key} className="rounded-xl border border-ink-700 p-4">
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

export default function CheckPage() {
  return (
    <Modal title="Status do sistema" subtitle="Variáveis, API do Supabase e banco de dados" size="md">
      <CheckInner />
    </Modal>
  );
}
