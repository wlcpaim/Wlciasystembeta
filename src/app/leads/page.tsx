"use client";

import { useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import Link from "next/link";

interface Funnel {
  leads: number;
  pixGenerated: number;
  pixPaid: number;
  totalRevenue: number;
  conversionToPix: number;
  conversionToPaid: number;
  overallConversion: number;
  avgHeat: number;
}

interface Lead {
  id: string;
  telegramUserId: string;
  displayName: string;
  username?: string | null;
  heatLevel: number;
  stage: string;
  gender?: string | null;
  messagesCount: number;
  lastMessageAt: string;
  createdAt: string;
  hasPaid: boolean;
  hasPendingPix: boolean;
  payments: {
    id: string;
    amount: number;
    status: string;
    planType: string;
    createdAt: string;
    paidAt?: string | null;
  }[];
}

const STAGE_LABELS: Record<string, string> = {
  opener: "Abertura",
  teasing: "Aquecendo",
  desire: "Desejo",
  objection: "Objeção",
  closing: "Fechamento",
  won: "Convertido",
  cold: "Frio",
};

const STAGE_COLORS: Record<string, string> = {
  opener: "bg-slate-500/20 text-slate-300",
  teasing: "bg-amber-500/20 text-amber-300",
  desire: "bg-orange-500/20 text-orange-300",
  objection: "bg-red-500/20 text-red-300",
  closing: "bg-emerald-500/20 text-emerald-300",
  won: "bg-green-500/20 text-green-300",
  cold: "bg-zinc-500/20 text-zinc-400",
};

function FunnelBar({
  label,
  value,
  max,
  color,
  sub,
}: {
  label: string;
  value: number;
  max: number;
  color: string;
  sub?: string;
}) {
  const pct = max > 0 ? Math.max(8, (value / max) * 100) : 8;
  return (
    <div className="space-y-1.5">
      <div className="flex items-end justify-between text-sm">
        <span className="text-grok-muted">{label}</span>
        <div className="text-right">
          <span className="font-semibold text-grok-text">{value.toLocaleString("pt-BR")}</span>
          {sub && <span className="ml-2 text-xs text-grok-muted">{sub}</span>}
        </div>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-grok-border">
        <div
          className={`h-full rounded-full transition-all duration-700 ${color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function HeatBadge({ heat }: { heat: number }) {
  const color =
    heat <= 3
      ? "bg-slate-600/40 text-slate-300"
      : heat <= 6
      ? "bg-amber-600/40 text-amber-200"
      : "bg-rose-600/40 text-rose-200";
  return (
    <span className={`rounded-md px-1.5 py-0.5 text-xs font-medium ${color}`}>
      🔥 {heat}
    </span>
  );
}

export default function LeadsPage() {
  const [funnel, setFunnel] = useState<Funnel | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [stages, setStages] = useState<{ stage: string; count: number }[]>([]);
  const [ranking, setRanking] = useState<{ specialistKey: string; leads: number; paid: number; revenue: number; conversion: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStage, setFilterStage] = useState<string>("");

  useEffect(() => {
    async function load() {
      try {
        const url = filterStage
          ? `/api/leads?stage=${filterStage}&limit=80`
          : "/api/leads?limit=80";
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          setFunnel(data.funnel);
          setLeads(data.leads || []);
          setStages(data.stages || []);
          setRanking(data.ranking || []);
        }
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    }
    load();
    const interval = setInterval(load, 30000);
    return () => clearInterval(interval);
  }, [filterStage]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-grok-bg">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-grok-accent border-t-transparent" />
      </div>
    );
  }

  const maxFunnel = funnel?.leads || 1;

  return (
    <div className="h-full overflow-y-auto bg-grok-bg">
      <header className="sticky top-0 z-10 border-b border-grok-border bg-grok-bg/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <Logo size={32} />
            <div>
              <span className="font-medium text-grok-text">Leads & Funil</span>
              <p className="text-xs text-grok-muted">Visão enterprise em tempo real</p>
            </div>
          </div>
          <div className="flex gap-3 text-sm">
            <Link href="/dashboard" className="text-grok-muted hover:text-grok-text transition">
              Dashboard
            </Link>
            <Link href="/configurar" className="text-grok-muted hover:text-grok-text transition">
              Configurar
            </Link>
            <Link href="/log" className="text-grok-muted hover:text-grok-text transition">
              Logs
            </Link>
            <Link href="/n8n" className="text-grok-muted hover:text-grok-text transition">
              n8n
            </Link>
            <Link href="/check" className="text-grok-muted hover:text-grok-text transition">
              Check
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        {/* KPI Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-grok-border bg-grok-surface p-4">
            <p className="text-xs text-grok-muted">Leads no funil</p>
            <p className="mt-1 text-2xl font-semibold text-grok-text">
              {funnel?.leads.toLocaleString("pt-BR") || 0}
            </p>
          </div>
          <div className="rounded-xl border border-grok-border bg-grok-surface p-4">
            <p className="text-xs text-grok-muted">PIX gerados</p>
            <p className="mt-1 text-2xl font-semibold text-amber-300">
              {funnel?.pixGenerated.toLocaleString("pt-BR") || 0}
            </p>
            <p className="mt-0.5 text-xs text-grok-muted">
              {funnel?.conversionToPix || 0}% dos leads
            </p>
          </div>
          <div className="rounded-xl border border-grok-border bg-grok-surface p-4">
            <p className="text-xs text-grok-muted">PIX pagos</p>
            <p className="mt-1 text-2xl font-semibold text-emerald-400">
              {funnel?.pixPaid.toLocaleString("pt-BR") || 0}
            </p>
            <p className="mt-0.5 text-xs text-grok-muted">
              {funnel?.conversionToPaid || 0}% dos PIX
            </p>
          </div>
          <div className="rounded-xl border border-grok-border bg-grok-surface p-4">
            <p className="text-xs text-grok-muted">Receita</p>
            <p className="mt-1 text-2xl font-semibold text-grok-accent">
              R$ {(funnel?.totalRevenue || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </p>
            <p className="mt-0.5 text-xs text-grok-muted">
              Conv. geral {funnel?.overallConversion || 0}%
            </p>
          </div>
        </div>

        {/* Ranking por agente */}
        {ranking.length > 0 && (
          <section className="rounded-xl border border-grok-border bg-grok-surface p-4">
            <h2 className="mb-3 text-sm font-medium text-grok-text">Ranking de conversão por agente</h2>
            <div className="space-y-2">
              {ranking.map((r) => (
                <div key={r.specialistKey} className="flex items-center justify-between text-sm">
                  <span className="font-medium uppercase text-grok-text">{r.specialistKey}</span>
                  <span className="text-grok-muted">
                    {r.leads} leads · {r.paid} pagos · {r.conversion}% · R$ {Number(r.revenue).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Funil visual */}
        <section className="rounded-xl border border-grok-border bg-grok-surface p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-medium text-grok-text">Funil de Conversão</h2>
              <p className="text-sm text-grok-muted">
                Leads → PIX gerado → PIX pago · Heat médio: {funnel?.avgHeat || 0}/10
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <FunnelBar
              label="1. Leads que entraram no funil"
              value={funnel?.leads || 0}
              max={maxFunnel}
              color="bg-slate-400"
            />
            <FunnelBar
              label="2. PIX gerados"
              value={funnel?.pixGenerated || 0}
              max={maxFunnel}
              color="bg-amber-400"
              sub={`${funnel?.conversionToPix || 0}%`}
            />
            <FunnelBar
              label="3. PIX pagos (conversão final)"
              value={funnel?.pixPaid || 0}
              max={maxFunnel}
              color="bg-emerald-400"
              sub={`${funnel?.overallConversion || 0}% do total`}
            />
          </div>

          <div className="mt-5 grid grid-cols-3 gap-3 border-t border-grok-border pt-4 text-center text-sm">
            <div>
              <p className="text-xs text-grok-muted">Taxa Lead → PIX</p>
              <p className="font-semibold text-amber-300">{funnel?.conversionToPix || 0}%</p>
            </div>
            <div>
              <p className="text-xs text-grok-muted">Taxa PIX → Pago</p>
              <p className="font-semibold text-emerald-300">{funnel?.conversionToPaid || 0}%</p>
            </div>
            <div>
              <p className="text-xs text-grok-muted">Conversão geral</p>
              <p className="font-semibold text-grok-accent">{funnel?.overallConversion || 0}%</p>
            </div>
          </div>
        </section>

        {/* Filtros de stage */}
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setFilterStage("")}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              !filterStage
                ? "bg-grok-accent text-white"
                : "bg-grok-surface text-grok-muted hover:text-grok-text"
            }`}
          >
            Todos
          </button>
          {stages.map((s) => (
            <button
              key={s.stage}
              onClick={() => setFilterStage(s.stage)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                filterStage === s.stage
                  ? "bg-grok-accent text-white"
                  : "bg-grok-surface text-grok-muted hover:text-grok-text"
              }`}
            >
              {STAGE_LABELS[s.stage] || s.stage} ({s.count})
            </button>
          ))}
        </div>

        {/* Lista de leads */}
        <section className="rounded-xl border border-grok-border bg-grok-surface overflow-hidden">
          <div className="border-b border-grok-border px-4 py-3">
            <h2 className="font-medium text-grok-text">Leads recentes</h2>
            <p className="text-xs text-grok-muted">
              Atualiza a cada 30s · Clique para ver detalhes no log
            </p>
          </div>

          <div className="divide-y divide-grok-border">
            {leads.length === 0 && (
              <p className="px-4 py-8 text-center text-sm text-grok-muted">
                Nenhum lead encontrado ainda.
              </p>
            )}
            {leads.map((lead) => (
              <Link
                key={lead.id}
                href={`/log?id=${lead.id}`}
                className="flex items-center gap-3 px-4 py-3 transition hover:bg-grok-bg/60"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium text-grok-text">
                      {lead.displayName}
                    </span>
                    {lead.username && (
                      <span className="truncate text-xs text-grok-muted">
                        @{lead.username}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                    <HeatBadge heat={lead.heatLevel} />
                    <span
                      className={`rounded-md px-1.5 py-0.5 ${
                        STAGE_COLORS[lead.stage] || "bg-zinc-600/30 text-zinc-300"
                      }`}
                    >
                      {STAGE_LABELS[lead.stage] || lead.stage}
                    </span>
                    <span className="text-grok-muted">
                      {lead.messagesCount} msgs
                    </span>
                    {lead.hasPaid && (
                      <span className="rounded-md bg-emerald-600/30 px-1.5 py-0.5 text-emerald-300">
                        ✓ Pago
                      </span>
                    )}
                    {lead.hasPendingPix && !lead.hasPaid && (
                      <span className="rounded-md bg-amber-600/30 px-1.5 py-0.5 text-amber-300">
                        PIX pendente
                      </span>
                    )}
                  </div>
                </div>
                <div className="shrink-0 text-right text-xs text-grok-muted">
                  {new Date(lead.lastMessageAt).toLocaleString("pt-BR", {
                    day: "2-digit",
                    month: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </div>
              </Link>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
