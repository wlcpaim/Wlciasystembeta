"use client";

import { useCallback, useEffect, useState } from "react";
import { ConversationsPanel } from "@/components/ConversationsPanel";

type Lead = {
  id: string; telegramUserId: string; displayName: string; username?: string | null;
  botName: string; revenue: number; status: "novo" | "pendente" | "pago" | "expirado";
  createdAt: string; lastMessageAt: string; stage: string; messagesCount: number;
};
type Data = {
  leads: Lead[];
  counts: { total: number; pagos: number; pendentes: number; novos: number };
  botOptions: { id: string; name: string }[];
};

const PERIODS = [["hoje", "Hoje"], ["ontem", "Ontem"], ["semana", "Semana"], ["mes", "Mês"], ["tudo", "Tudo"]] as const;
const STATUS_STYLE: Record<string, string> = {
  novo: "bg-emerald-500/15 text-emerald-300",
  pendente: "bg-amber-500/15 text-amber-300",
  pago: "bg-violet-500/20 text-violet-300",
  expirado: "bg-zinc-500/20 text-zinc-400",
};
const brl = (v: number) => (v ? v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "-");
const fmt = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default function LeadsPage() {
  const [tab, setTab] = useState<"leads" | "conversas">("leads");
  const [openId, setOpenId] = useState<string | null>(null);
  const [period, setPeriod] = useState("tudo");
  const [bot, setBot] = useState("");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams({ period, limit: "100" });
      if (bot) p.set("bot", bot);
      if (status) p.set("status", status);
      if (q.trim()) p.set("q", q.trim());
      const r = await fetch(`/api/leads?${p}`, { cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setData(await r.json());
      setErr("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [period, bot, status, q]);

  useEffect(() => {
    const t = setTimeout(load, q ? 350 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  const c = data?.counts;
  const cards = [
    { k: "NOVOS", v: c?.novos, cls: "text-emerald-300" },
    { k: "PENDENTES", v: c?.pendentes, cls: "text-amber-300" },
    { k: "PAGOS", v: c?.pagos, cls: "text-violet-300" },
    { k: "TOTAL LEADS", v: c?.total, cls: "text-grok-text" },
  ];
  const chip = (on: boolean) => `shrink-0 rounded-lg px-3.5 py-2 text-sm font-medium ${on ? "bg-grok-accent text-white" : "text-grok-muted hover:text-grok-text"}`;
  const field = "rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-sm text-grok-text";

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 px-4 pb-10 pt-4 md:px-8">
      <div>
        <h1 className="text-xl font-semibold">Base de Leads</h1>
        <p className="text-sm text-grok-muted">Gerencie seus leads e conversas</p>
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-xl border border-ink-700 bg-ink-900 p-1">
        <button className={chip(tab === "leads")} onClick={() => setTab("leads")}>Todos os Leads</button>
        <button className={chip(tab === "conversas")} onClick={() => { setOpenId(null); setTab("conversas"); }}>Conversas</button>
      </div>

      {tab === "conversas" ? (
        <div className="overflow-hidden rounded-xl border border-ink-700 bg-ink-900" style={{ minHeight: "70vh" }}>
          <ConversationsPanel openId={openId} />
        </div>
      ) : (
        <>
          <div className="flex gap-1 overflow-x-auto rounded-xl border border-ink-700 bg-ink-900 p-1">
            {PERIODS.map(([k, l]) => (
              <button key={k} className={`${chip(period === k)} flex-1`} onClick={() => setPeriod(k)}>{l}</button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {cards.map((x) => (
              <div key={x.k} className="rounded-xl border border-ink-700 bg-ink-900 p-4">
                <div className="text-xs font-semibold tracking-widest text-grok-muted">{x.k}</div>
                <div className={`mt-1 text-2xl font-bold ${x.cls}`}>{x.v ?? "–"}</div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <select className={field} value={bot} onChange={(e) => setBot(e.target.value)}>
              <option value="">Todos os Bots</option>
              {data?.botOptions.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <select className={field} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Todos os Status</option>
              <option value="novo">Novo</option>
              <option value="pendente">Pendente</option>
              <option value="pago">Pago</option>
              <option value="expirado">Expirado</option>
            </select>
            <input className={`${field} min-w-[160px] flex-1`} placeholder="Buscar nome, @user ou ID" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>

          {err && <p className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">Erro ao carregar: {err}</p>}

          <div className="overflow-x-auto rounded-xl border border-ink-700 bg-ink-900">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-grok-muted">
                <tr>
                  {["Cliente", "ID Telegram", "Faturamento", "Bot", "Status", "Data", ""].map((h) => (
                    <th key={h} className="px-4 py-3 font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-700">
                {loading && !data ? (
                  <tr><td colSpan={7} className="py-8 text-center text-grok-muted">Carregando…</td></tr>
                ) : !data?.leads.length ? (
                  <tr><td colSpan={7} className="py-8 text-center text-grok-muted">Nenhum lead neste filtro.</td></tr>
                ) : (
                  data.leads.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-3">
                        <div className="font-medium">{l.displayName}</div>
                        {l.username && <div className="text-xs text-grok-muted">@{l.username}</div>}
                      </td>
                      <td className="px-4 py-3 text-grok-muted">{l.telegramUserId}</td>
                      <td className="px-4 py-3">{brl(l.revenue)}</td>
                      <td className="px-4 py-3">{l.botName}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[l.status]}`}>{l.status}</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-grok-muted">{fmt(l.createdAt)}</td>
                      <td className="px-4 py-3">
                        <button className="whitespace-nowrap rounded-lg border border-ink-700 px-3 py-1.5 text-xs hover:border-grok-accent"
                          onClick={() => { setOpenId(l.id); setTab("conversas"); }}>
                          Abrir Chat
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
