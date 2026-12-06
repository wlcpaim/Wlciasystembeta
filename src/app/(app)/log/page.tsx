"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type Status = "ok" | "warn" | "error";
type Check = { area: string; name: string; status: Status; message: string };
type Entry = { at: string; level: "info" | "warn" | "error"; source: string; message: string; meta?: Record<string, unknown> };
type Diag = { generatedAt: string; origin: string; overall: Status; checks: Check[]; bots: Record<string, unknown>[]; logs: Entry[] };

const ICON: Record<string, string> = { ok: "🟢", warn: "🟡", error: "🔴", info: "🔵" };
const LABEL: Record<Status, string> = { ok: "Tudo certo", warn: "Atenção", error: "Problemas" };
const fmt = (iso: string) => new Date(iso).toLocaleString("pt-BR");

function toMarkdown(d: Diag, logs: Entry[]) {
  const l: string[] = [`# Relatório do sistema`, ``, `- Gerado em: ${fmt(d.generatedAt)}`, `- Origem: ${d.origin}`, `- Situação: ${ICON[d.overall]} ${LABEL[d.overall]}`, ``, `## Verificações`];
  for (const c of d.checks) l.push(`- ${ICON[c.status]} **${c.area} · ${c.name}**: ${c.message}`);
  l.push(``, `## Robôs`);
  for (const b of d.bots) l.push("```json", JSON.stringify(b, null, 2), "```");
  l.push(``, `## Logs (${logs.length})`);
  for (const e of logs) {
    l.push(`- ${ICON[e.level]} \`${fmt(e.at)}\` **${e.source}** — ${e.message}`);
    if (e.meta) l.push("  ```json", "  " + JSON.stringify(e.meta), "  ```");
  }
  return l.join("\n");
}

export default function LogPage() {
  const [d, setD] = useState<Diag | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [level, setLevel] = useState<"all" | "error" | "warn" | "info">("all");
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/diagnostics", { cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setD(await r.json());
      setErr("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const logs = useMemo(() => (d?.logs || []).filter((e) => level === "all" || e.level === level), [d, level]);
  const flash = (m: string) => { setNote(m); setTimeout(() => setNote(""), 2000); };
  const md = () => (d ? toMarkdown(d, logs) : "");
  const json = () => (d ? JSON.stringify({ ...d, logs }, null, 2) : "");

  async function copy(text: string, what: string) {
    try { await navigator.clipboard.writeText(text); flash(`${what} copiado`); }
    catch {
      const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select();
      document.execCommand("copy"); t.remove(); flash(`${what} copiado`);
    }
  }
  function download(text: string, name: string, type: string) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
    a.download = name; a.click(); URL.revokeObjectURL(a.href);
  }
  async function fixDb() {
    const r = await fetch("/api/admin/migrate", { method: "POST" });
    const j = await r.json().catch(() => null);
    flash(j?.ok ? "Banco corrigido" : `Falhou: ${j?.results?.find((x: { ok: boolean }) => !x.ok)?.error || r.status}`);
    load();
  }
  async function clearLogs() {
    if (!confirm("Limpar todos os logs e erros antigos?")) return;
    const r = await fetch("/api/system-log", { method: "DELETE" });
    flash(r.ok ? "Logs limpos" : "Não foi possível limpar");
    load();
  }

  const stamp = d ? d.generatedAt.slice(0, 19).replace(/[:T]/g, "-") : "";
  const btn = "rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-sm hover:border-grok-accent disabled:opacity-40";
  const areas = d ? [...new Set(d.checks.map((c) => c.area))] : [];

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 px-4 pb-10 pt-4 md:px-8">
      <div>
        <h1 className="text-xl font-semibold">Logs do sistema</h1>
        <p className="text-sm text-grok-muted">Saúde e erros do site inteiro. Conversas ficam em Leads.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button className={btn} onClick={load} disabled={loading}>{loading ? "Verificando…" : "↻ Atualizar"}</button>
        <button className={`${btn} border-red-500/50 text-red-300 hover:border-red-400`} onClick={clearLogs}>🗑 Limpar logs</button>
        <button className={btn} disabled={!d} onClick={() => copy(md(), "Markdown")}>Copiar MD</button>
        <button className={btn} disabled={!d} onClick={() => copy(json(), "JSON")}>Copiar JSON</button>
        <button className={btn} disabled={!d} onClick={() => download(md(), `relatorio-${stamp}.md`, "text/markdown")}>Baixar .md</button>
        <button className={btn} disabled={!d} onClick={() => download(json(), `relatorio-${stamp}.json`, "application/json")}>Baixar .json</button>
        {d?.checks.some((c) => c.area === "Banco" && c.status === "error") && (
          <button className={`${btn} border-amber-500/50 text-amber-300`} onClick={fixDb}>Corrigir banco</button>
        )}
      </div>
      {note && <p className="text-sm text-grok-accent">{note}</p>}
      {err && <p className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">Falha ao carregar o diagnóstico: {err}</p>}

      {d && (
        <>
          <div className="rounded-xl border border-ink-700 bg-ink-900 p-4">
            <div className="text-lg font-semibold">{ICON[d.overall]} {LABEL[d.overall]}</div>
            <div className="text-xs text-grok-muted">Verificado em {fmt(d.generatedAt)}</div>
          </div>

          {areas.map((a) => (
            <section key={a} className="rounded-xl border border-ink-700 bg-ink-900 p-4">
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-grok-muted">{a}</h2>
              <ul className="divide-y divide-ink-700">
                {d.checks.filter((c) => c.area === a).map((c, i) => (
                  <li key={i} className="flex gap-2 py-2 text-sm">
                    <span>{ICON[c.status]}</span>
                    <span className="font-medium">{c.name}</span>
                    <span className="ml-auto max-w-[60%] break-words text-right text-grok-muted">{c.message}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <section className="rounded-xl border border-ink-700 bg-ink-900 p-4">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-grok-muted">Eventos</h2>
              <div className="ml-auto flex gap-1">
                {(["all", "error", "warn", "info"] as const).map((v) => (
                  <button key={v} onClick={() => setLevel(v)}
                    className={`rounded-md px-2.5 py-1 text-xs ${level === v ? "bg-grok-accent text-white" : "bg-ink-800 text-grok-muted"}`}>
                    {v === "all" ? "Todos" : v}
                  </button>
                ))}
              </div>
            </div>
            {logs.length === 0 ? (
              <p className="py-4 text-center text-sm text-grok-muted">Nenhum evento.</p>
            ) : (
              <ul className="space-y-2">
                {logs.map((e, i) => (
                  <li key={i} className="rounded-lg bg-ink-800 p-2.5 text-sm">
                    <div className="flex items-center gap-2 text-xs text-grok-muted">
                      <span>{ICON[e.level]}</span><b className="text-grok-text">{e.source}</b><span className="ml-auto">{fmt(e.at)}</span>
                    </div>
                    <div className="mt-1 break-words">{e.message}</div>
                    {e.meta && <pre className="mt-1 overflow-x-auto text-xs text-grok-muted">{JSON.stringify(e.meta)}</pre>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
