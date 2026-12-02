"use client";

import { useCallback, useEffect, useState } from "react";

type PlanButton = { id: string; label: string; price: number; color: string; isActive: boolean };

const COLORS: { key: string; name: string; dot: string }[] = [
  { key: "green", name: "Verde", dot: "bg-emerald-500" },
  { key: "blue", name: "Azul", dot: "bg-blue-500" },
  { key: "purple", name: "Roxo", dot: "bg-purple-500" },
  { key: "orange", name: "Laranja", dot: "bg-orange-500" },
  { key: "red", name: "Vermelho", dot: "bg-red-500" },
  { key: "yellow", name: "Amarelo", dot: "bg-yellow-400" },
];

export function PlanButtonsPanel({ specialistKey }: { specialistKey: string }) {
  const [buttons, setButtons] = useState<PlanButton[]>([]);
  const [form, setForm] = useState({ label: "", price: "", color: "green" });
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/plan/buttons?specialist=${specialistKey}`, { cache: "no-store" });
      const data = await res.json();
      if (data.ok) setButtons(data.buttons);
    } catch {}
  }, [specialistKey]);

  useEffect(() => { void load(); }, [load]);

  async function save(payload: Record<string, unknown>, okMsg: string) {
    setBusy(true);
    try {
      const res = await fetch("/api/plan/buttons", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ specialistKey, ...payload }),
      });
      const data = await res.json();
      setStatus(data.ok ? okMsg : data.error || "Falha ao salvar.");
      if (data.ok) await load();
      return data.ok as boolean;
    } catch { setStatus("Falha de rede."); return false; }
    finally { setBusy(false); }
  }

  async function add() {
    const ok = await save({ label: form.label, price: Number(String(form.price).replace(",", ".")), color: form.color }, "Plano adicionado.");
    if (ok) setForm({ label: "", price: "", color: form.color });
  }

  async function remove(b: PlanButton) {
    if (!window.confirm(`Excluir o plano "${b.label}"?`)) return;
    setBusy(true);
    try {
      const res = await fetch("/api/plan/buttons", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: b.id }) });
      const data = await res.json();
      setStatus(data.ok ? "Plano excluído." : data.error || "Falha ao excluir.");
      await load();
    } finally { setBusy(false); }
  }

  const dot = (c: string) => COLORS.find((x) => x.key === c)?.dot || "bg-emerald-500";

  return (
    <section className="rounded-xl border border-grok-border bg-grok-surface p-4">
      <h2 className="mb-1 text-sm font-medium text-grok-text">Botões de plano (Telegram)</h2>
      <p className="mb-3 text-xs text-grok-muted">
        Quando o lead pede o preço, o bot mostra estes botões. Ao tocar, o Pix sai em bloco com “Copiar código” e “Já paguei”.
        Sem nenhum plano ativo, vale o fluxo automático acima.
      </p>

      <div className="space-y-2">
        {buttons.length === 0 && <p className="text-xs text-grok-muted">Nenhum plano criado.</p>}
        {buttons.map((b) => (
          <div key={b.id} className="flex items-center gap-2 rounded-lg border border-grok-border bg-grok-bg px-3 py-2">
            <span className={`h-3 w-3 shrink-0 rounded-full ${dot(b.color)}`} />
            <div className="min-w-0 flex-1 truncate text-sm text-grok-text">
              {b.label} <span className="text-grok-muted">· R$ {b.price.toFixed(2).replace(".", ",")}</span>
            </div>
            <button
              onClick={() => save({ id: b.id, label: b.label, price: b.price, color: b.color, isActive: !b.isActive }, b.isActive ? "Plano desativado." : "Plano ativado.")}
              disabled={busy}
              className={`rounded-md px-2 py-1 text-[11px] ${b.isActive ? "bg-grok-accent/20 text-grok-accent" : "bg-grok-border text-grok-muted"}`}
            >
              {b.isActive ? "Ativo" : "Inativo"}
            </button>
            <button onClick={() => remove(b)} disabled={busy} className="text-xs text-red-400 hover:text-red-300">Excluir</button>
          </div>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-[1fr_96px] gap-2">
        <input value={form.label} onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))} placeholder="Nome (ex.: VIP 30 dias)" maxLength={40}
          className="min-w-0 rounded-lg border border-grok-border bg-grok-bg px-3 py-2 text-sm text-grok-text focus:border-grok-accent focus:outline-none" />
        <input value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))} placeholder="R$" inputMode="decimal"
          className="min-w-0 rounded-lg border border-grok-border bg-grok-bg px-3 py-2 text-sm text-grok-text focus:border-grok-accent focus:outline-none" />
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {COLORS.map((c) => (
            <button key={c.key} onClick={() => setForm((f) => ({ ...f, color: c.key }))} title={c.name} aria-label={c.name}
              className={`h-6 w-6 rounded-full ${c.dot} ${form.color === c.key ? "ring-2 ring-white ring-offset-2 ring-offset-black" : "opacity-60"}`} />
          ))}
        </div>
        <button onClick={add} disabled={busy || !form.label.trim() || !form.price}
          className="rounded-lg bg-grok-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50">Adicionar plano</button>
      </div>
      {status && <p className="mt-2 text-xs text-grok-muted">{status}</p>}
    </section>
  );
}
