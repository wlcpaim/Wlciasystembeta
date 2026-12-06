"use client";

import { useEffect, useState } from "react";

type F = { id: string; name: string };

const setFlowCookie = (v: string) => {
  document.cookie = v
    ? `wlc_flow=${encodeURIComponent(v)}; path=/; max-age=31536000; samesite=lax`
    : "wlc_flow=; path=/; max-age=0; samesite=lax";
};

/** Fluxo do robô: escolhe qual está em edição, mostra qual está ATIVO (em uso) e permite criar/renomear/excluir. */
export function FlowSelect() {
  const [flows, setFlows] = useState<F[]>([]);
  const [active, setActive] = useState("");
  const [cur, setCur] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const d = await (await fetch("/api/flows", { cache: "no-store" })).json();
      if (!d.ok) return;
      setFlows(d.flows); setActive(d.active); setCur(d.current);
      const m = document.cookie.match(/(?:^|; )wlc_flow=([^;]*)/);
      if (m && decodeURIComponent(m[1]) !== d.current) { setFlowCookie(d.current); location.reload(); } // cookie órfão
    } catch {}
  }
  useEffect(() => { void load(); }, []);

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    try {
      const d = await (await fetch("/api/flows", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
      if (!d.ok) { window.alert(d.error || "Falha"); return null; }
      return d;
    } catch { window.alert("Falha de rede"); return null; }
    finally { setBusy(false); }
  }

  function pick(v: string) { setFlowCookie(v); location.reload(); }
  async function create() {
    const name = window.prompt("Nome do novo fluxo (ex.: Fluxo 2)", `Fluxo ${flows.length + 1}`);
    if (!name?.trim()) return;
    const d = await act({ action: "create", name });
    if (d) pick(d.id);
  }
  async function rename() {
    const f = flows.find((x) => x.id === cur);
    const name = window.prompt("Novo nome", f?.name || "");
    if (name?.trim() && (await act({ action: "rename", id: cur, name }))) await load();
  }
  async function remove() {
    const f = flows.find((x) => x.id === cur);
    if (!window.confirm(`Excluir "${f?.name}"? Persona, oferta, planos, mídia e remarketing deste fluxo serão apagados.`)) return;
    if (await act({ action: "delete", id: cur })) pick("");
  }
  async function activate() {
    if (await act({ action: "activate", id: cur })) await load();
  }

  const isActive = cur === active;
  const btn = "shrink-0 rounded-lg border border-ink-700 bg-ink-900 px-2.5 py-2 text-xs text-grok-text disabled:opacity-50";

  return (
    <div className="mb-2 flex items-center gap-2 text-sm text-grok-muted">
      <span>Fluxo</span>
      <select value={cur} onChange={(e) => pick(e.target.value)}
        className="min-w-0 flex-1 rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-grok-text">
        {flows.map((f) => (
          <option key={f.id} value={f.id}>{f.name}{f.id === active ? " ● ativo" : ""}</option>
        ))}
        {flows.length === 0 && <option value="">Fluxo 1</option>}
      </select>
      {isActive ? (
        <span className="shrink-0 rounded-md bg-grok-accent/20 px-2 py-1 text-[11px] text-grok-accent">Ativo</span>
      ) : (
        <button onClick={activate} disabled={busy} className="shrink-0 rounded-md bg-grok-accent px-2 py-1 text-[11px] font-medium text-white disabled:opacity-50">Ativar</button>
      )}
      <button onClick={create} disabled={busy} className={btn} title="Novo fluxo">＋</button>
      {cur && <button onClick={rename} disabled={busy} className={btn} title="Renomear">✎</button>}
      {cur && <button onClick={remove} disabled={busy} className={`${btn} text-red-400`} title="Excluir">🗑</button>}
    </div>
  );
}
