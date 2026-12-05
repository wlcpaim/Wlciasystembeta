"use client";

import { useCallback, useEffect, useState } from "react";

type Audit = {
  id: string;
  at: string;
  specialistKey: string;
  botName: string;
  leads: number;
  summary: string;
  causes: string[];
  mistakes: string[];
  improvements: string[];
  rules: string[];
  status: "pending" | "applied" | "auto" | "dismissed" | "reverted";
  canRevert: boolean;
};
type Snap = {
  ok: boolean;
  batch: number;
  auto: boolean;
  progress: { key: string; agent: string; bot: string; count: number }[];
  audits: Audit[];
  note?: string;
  error?: string;
};

const STATUS: Record<Audit["status"], { t: string; c: string }> = {
  pending: { t: "Pendente", c: "bg-amber-400/15 text-amber-300" },
  applied: { t: "Aplicada", c: "bg-emerald-400/15 text-emerald-300" },
  auto: { t: "Auto", c: "bg-sky-400/15 text-sky-300" },
  dismissed: { t: "Descartada", c: "bg-ink-700 text-grok-muted" },
  reverted: { t: "Revertida", c: "bg-rose-400/15 text-rose-300" },
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function Block({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-grok-muted/80">{title}</p>
      <ul className="space-y-1 text-[13px] leading-snug text-grok-text/90">
        {items.map((x, i) => (
          <li key={i} className="flex gap-2"><span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-grok-muted" />{x}</li>
        ))}
      </ul>
    </div>
  );
}

export function AuditPanel() {
  const [snap, setSnap] = useState<Snap | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState("");

  const call = useCallback(async (body?: Record<string, unknown>, tag = "load") => {
    setBusy(tag);
    try {
      const res = await fetch("/api/audit", body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
      const d = (await res.json()) as Snap;
      if (!d.ok) throw new Error(d.error || "Erro");
      setSnap(d);
      setMsg(d.note || "");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Erro ao carregar");
    } finally {
      setBusy(null);
    }
  }, []);

  useEffect(() => { void call(); }, [call]);

  const top = snap?.progress[0];
  const pct = snap && top ? Math.min(100, Math.round((top.count / snap.batch) * 100)) : 0;

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-ink-700 bg-ink-900 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-grok-text">Auto-evolução dos agentes</h2>
            <p className="mt-1 text-xs leading-relaxed text-grok-muted">
              A cada {snap?.batch ?? 20} leads que conversaram e não compraram, a IA lê os chats, aponta o que travou a venda e propõe regras para o agente.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={!!snap?.auto}
            aria-label="Aplicar melhorias automaticamente"
            disabled={!snap || busy !== null}
            onClick={() => call({ action: "auto", value: !snap?.auto }, "auto")}
            className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors disabled:opacity-50 ${snap?.auto ? "border-emerald-400/60 bg-emerald-400/25" : "border-ink-600 bg-ink-800"}`}
          >
            <span className={`absolute top-0.5 h-5 w-5 rounded-full transition-all ${snap?.auto ? "left-[26px] bg-emerald-300 shadow-[0_0_10px_#34f5a1]" : "left-0.5 bg-grok-muted"}`} />
          </button>
        </div>
        <p className="mt-2 text-[11px] text-grok-muted">
          {snap?.auto ? "Ligada: as regras novas entram sozinhas no agente (dá para reverter)." : "Desligada: você revisa e aplica cada melhoria."}
        </p>

        <div className="mt-4">
          <div className="mb-1 flex items-center justify-between text-[11px] text-grok-muted">
            <span>{top ? `${top.bot} · ${top.agent.toUpperCase()}` : "Leads sem venda"}</span>
            <span className="tabular-nums">{top?.count ?? 0}/{snap?.batch ?? 20}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-ink-800">
            <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-sky-400 transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            onClick={() => call({ action: "run" }, "run")}
            disabled={busy !== null}
            className="rounded-lg bg-grok-accent px-3.5 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {busy === "run" ? "Auditando…" : "Auditar agora"}
          </button>
          {snap && snap.audits.length > 0 && (
            <button
              onClick={() => confirm("Apagar o histórico de auditorias?") && call({ action: "clear" }, "clear")}
              disabled={busy !== null}
              className="rounded-lg border border-ink-600 px-3.5 py-2 text-sm text-grok-muted disabled:opacity-50"
            >
              Limpar histórico
            </button>
          )}
        </div>
        {msg && <p className="mt-2 text-xs text-amber-300">{msg}</p>}
      </section>

      <section className="space-y-2.5" aria-label="Logs-Chat">
        <h2 className="px-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-grok-muted/70">Logs-Chat · auditorias</h2>
        {!snap && <p className="px-1 text-sm text-grok-muted">Carregando…</p>}
        {snap && snap.audits.length === 0 && (
          <p className="rounded-2xl border border-dashed border-ink-700 p-4 text-sm text-grok-muted">
            Nenhuma auditoria ainda. A primeira roda sozinha quando juntar {snap.batch} leads sem venda.
          </p>
        )}
        {snap?.audits.map((a) => {
          const st = STATUS[a.status];
          const isOpen = open === a.id;
          return (
            <article key={a.id} className="rounded-2xl border border-ink-700 bg-ink-900 p-4">
              <button className="flex w-full items-start justify-between gap-3 text-left" onClick={() => setOpen(isOpen ? null : a.id)} aria-expanded={isOpen}>
                <div className="min-w-0">
                  <p className="text-[11px] text-grok-muted">{when(a.at)} · {a.botName} · {a.specialistKey.toUpperCase()} · {a.leads} leads</p>
                  <p className="mt-1 text-sm leading-snug text-grok-text">{a.summary || "Auditoria concluída."}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${st.c}`}>{st.t}</span>
              </button>

              {isOpen && (
                <div className="mt-3 space-y-3 border-t border-ink-700 pt-3">
                  <Block title="Por que não vendeu" items={a.causes} />
                  <Block title="Erros do agente" items={a.mistakes} />
                  <Block title="Melhorias" items={a.improvements} />
                  <Block title="Regras para o agente" items={a.rules} />
                </div>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                {(a.status === "pending" || a.status === "dismissed" || a.status === "reverted") && a.rules.length > 0 && (
                  <button onClick={() => call({ action: "apply", id: a.id }, a.id)} disabled={busy !== null} className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-black disabled:opacity-50">
                    Aplicar regras
                  </button>
                )}
                {a.status === "pending" && (
                  <button onClick={() => call({ action: "dismiss", id: a.id }, a.id)} disabled={busy !== null} className="rounded-lg border border-ink-600 px-3 py-1.5 text-xs text-grok-muted disabled:opacity-50">
                    Descartar
                  </button>
                )}
                {(a.status === "applied" || a.status === "auto") && a.canRevert && (
                  <button onClick={() => call({ action: "revert", id: a.id }, a.id)} disabled={busy !== null} className="rounded-lg border border-rose-400/40 px-3 py-1.5 text-xs text-rose-300 disabled:opacity-50">
                    Reverter
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
