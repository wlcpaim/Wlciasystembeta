"use client";

import { useCallback, useEffect, useState } from "react";
import { PlanButtonsPanel } from "./PlanButtonsPanel";

type Del = { id: string; text: string; link: string };
const input = "w-full rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-grok-text focus:border-grok-accent focus:outline-none";
const seg = (on: boolean) =>
  `flex-1 rounded-lg px-3 py-2 text-xs font-medium transition ${on ? "bg-grok-accent text-white" : "bg-ink-950 text-grok-muted hover:text-grok-text"}`;
const rid = () => Math.random().toString(36).slice(2, 8);

/** Planos (IA ou manual) + layout dos botões + entregáveis universais. Tudo do fluxo selecionado. */
export function SalesPanel({ specialistKey }: { specialistKey: string }) {
  const [mode, setMode] = useState<"ai" | "manual">("ai");
  const [layout, setLayout] = useState<"list" | "row">("list");
  const [dels, setDels] = useState<Del[]>([]);
  const [ai, setAi] = useState({ minPrice: "9.9", maxPrice: "97", timeoutMinutes: "20" });
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    try {
      const [s, p] = await Promise.all([
        fetch(`/api/sales?specialist=${specialistKey}`, { cache: "no-store" }).then((r) => r.json()),
        fetch(`/api/plan?specialist=${specialistKey}`, { cache: "no-store" }).then((r) => r.json()),
      ]);
      if (s.ok) { setMode(s.mode); setLayout(s.layout); setDels((s.deliverables || []).map((d: Del) => ({ ...d, link: d.link || "" }))); }
      if (p.plan) setAi({ minPrice: String(p.plan.minPrice), maxPrice: String(p.plan.maxPrice), timeoutMinutes: String(p.plan.timeoutMinutes) });
    } catch {}
  }, [specialistKey]);
  useEffect(() => { void load(); }, [load]);

  const post = (url: string, body: Record<string, unknown>) =>
    fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());

  async function choose(next: { mode?: "ai" | "manual"; layout?: "list" | "row" }) {
    if (next.mode) setMode(next.mode);
    if (next.layout) setLayout(next.layout);
    try { const d = await post("/api/sales", { specialistKey, ...next }); setMsg(d.ok ? "Salvo ✓" : d.error || "Falha ao salvar."); } catch { setMsg("Falha de rede."); }
  }
  async function saveAi() {
    try {
      const d = await post("/api/plan", { specialistKey, minPrice: ai.minPrice.replace(",", "."), maxPrice: ai.maxPrice.replace(",", "."), timeoutMinutes: ai.timeoutMinutes });
      setMsg(d.ok ? "Preços salvos ✓" : d.error || "Falha ao salvar.");
    } catch { setMsg("Falha de rede."); }
  }
  async function saveDels() {
    try { const d = await post("/api/sales", { deliverables: dels }); if (d.ok) setDels((d.deliverables || []).map((x: Del) => ({ ...x, link: x.link || "" }))); setMsg(d.ok ? "Entregáveis salvos ✓" : d.error || "Falha ao salvar."); } catch { setMsg("Falha de rede."); }
  }
  const upd = (id: string, k: "text" | "link", v: string) => setDels((l) => l.map((d) => (d.id === id ? { ...d, [k]: v } : d)));

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-ink-700 bg-ink-900 p-4">
        <h2 className="mb-1 text-sm font-medium text-grok-text">Planos</h2>
        <p className="mb-3 text-xs text-grok-muted">Como o bot cobra quando o lead pede o preço.</p>
        <div className="flex gap-1.5 rounded-xl border border-ink-700 bg-ink-950 p-1">
          <button onClick={() => choose({ mode: "ai" })} className={seg(mode === "ai")}>Planos com IA</button>
          <button onClick={() => choose({ mode: "manual" })} className={seg(mode === "manual")}>Planos manuais</button>
        </div>

        {mode === "ai" && (
          <div className="mt-4 space-y-3">
            <p className="text-xs text-grok-muted">A IA monta pacotes sozinha (ex.: VIP 30 dias, pack fotos/vídeos, vídeo-chamada) entre o mínimo e o máximo e cobra via Pix. O que o lead recebe após pagar está em Entregáveis.</p>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="mb-1 block text-xs text-grok-muted">Preço mínimo (R$)</label>
                <input inputMode="decimal" value={ai.minPrice} onChange={(e) => setAi((a) => ({ ...a, minPrice: e.target.value }))} className={input} /></div>
              <div><label className="mb-1 block text-xs text-grok-muted">Preço máximo (R$)</label>
                <input inputMode="decimal" value={ai.maxPrice} onChange={(e) => setAi((a) => ({ ...a, maxPrice: e.target.value }))} className={input} /></div>
            </div>
            <div className="w-1/2 pr-1"><label className="mb-1 block text-xs text-grok-muted">Validade do Pix (min)</label>
              <input inputMode="numeric" value={ai.timeoutMinutes} onChange={(e) => setAi((a) => ({ ...a, timeoutMinutes: e.target.value }))} className={input} /></div>
            <button onClick={saveAi} className="rounded-lg bg-grok-accent px-4 py-2 text-sm font-medium text-white">Salvar preços</button>
          </div>
        )}
      </section>

      {mode === "manual" && (
        <>
          <section className="rounded-2xl border border-ink-700 bg-ink-900 p-4">
            <h2 className="mb-1 text-sm font-medium text-grok-text">Layout dos botões</h2>
            <div className="mt-2 flex gap-1.5 rounded-xl border border-ink-700 bg-ink-950 p-1">
              <button onClick={() => choose({ layout: "list" })} className={seg(layout === "list")}>Lista</button>
              <button onClick={() => choose({ layout: "row" })} className={seg(layout === "row")}>Em linha</button>
            </div>
            <div className="mt-3 rounded-lg border border-ink-700 bg-ink-950 p-3 text-[11px] text-grok-muted">
              {layout === "list" ? (
                <div className="space-y-1">{[1, 2, 3].map((n) => <div key={n} className="rounded bg-ink-800 py-1 text-center text-grok-text">Botão {n}</div>)}</div>
              ) : (
                <div className="flex gap-1">{[1, 2, 3].map((n) => <div key={n} className="flex-1 rounded bg-ink-800 py-1 text-center text-grok-text">Botão {n}</div>)}</div>
              )}
            </div>
          </section>
          <PlanButtonsPanel specialistKey={specialistKey} />
        </>
      )}

      <section className="rounded-2xl border border-ink-700 bg-ink-900 p-4">
        <h2 className="mb-1 text-sm font-medium text-grok-text">Entregável universal</h2>
        <p className="mb-3 text-xs text-grok-muted">Enviado após qualquer compra, uma mensagem para cada item. Vazio = texto padrão.</p>
        <div className="space-y-2">
          {dels.map((d, i) => (
            <div key={d.id} className="space-y-2 rounded-lg border border-ink-700 bg-ink-950 p-3">
              <div className="flex items-center justify-between text-xs text-grok-muted">
                <span>Entregável {i + 1}</span>
                <button onClick={() => setDels((l) => l.filter((x) => x.id !== d.id))} className="text-red-400">Remover</button>
              </div>
              <input value={d.text} onChange={(e) => upd(d.id, "text", e.target.value)} placeholder="Texto (ex.: Pagamento confirmado! Seu acesso:)" className={input} />
              <input value={d.link} onChange={(e) => upd(d.id, "link", e.target.value)} placeholder="Link https://..." className={input} />
            </div>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <button onClick={() => setDels((l) => (l.length >= 10 ? l : [...l, { id: rid(), text: "", link: "" }]))} className="rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-grok-text">＋ Adicionar</button>
          <button onClick={saveDels} className="rounded-lg bg-grok-accent px-4 py-2 text-sm font-medium text-white">Salvar entregáveis</button>
        </div>
      </section>
      {msg && <p className="text-xs text-grok-muted">{msg}</p>}
    </div>
  );
}
