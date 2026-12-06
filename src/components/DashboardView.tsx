"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  IconWallet,
  IconPix,
  IconCheck,
  IconTrendUp,
  IconTrendDown,
  IconUsers,
  IconRefresh,
  IconClock,
} from "@/components/icons";

/* ───────── tipos ───────── */
type Funnel = {
  leads: number;
  pixGenerated: number;
  pixPaid: number;
  totalRevenue: number;
  conversionToPix: number;
  conversionToPaid: number;
  overallConversion: number;
  avgHeat: number;
};
type Rank = { specialistKey: string; leads: number; paid: number; revenue: number; conversion: number };
type Day = { date: string; revenue: number; sales: number };
type Recent = { id: string; amount: number; plan: string; agent: string; paidAt: string; name: string };
type Dash = {
  series: Day[];
  today: Day;
  yesterday: Day;
  week: { revenue: number; sales: number };
  prevWeek: { revenue: number; sales: number };
  pending: { count: number; amount: number };
  activeBots: number;
  recent: Recent[];
};
type BotRow = { botId: string; name: string; username: string | null; isActive: boolean; leads: number; paid: number; pending: number; revenue: number; conversion: number };
type LeadsData = {
  byBot: BotRow[];
  funnel: Funnel;
  ranking: Rank[];
  stages: { stage: string; count: number }[];
  heat: { bucket: string; count: number }[];
};

/* ───────── helpers ───────── */
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const brlShort = (v: number) =>
  v >= 10000 ? `R$ ${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}k` : brl(v);
const num = (v: number) => v.toLocaleString("pt-BR");
const delta = (cur: number, prev: number) => (prev > 0 ? ((cur - prev) / prev) * 100 : null);
const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return "agora";
  if (m < 60) return `${m} min`;
  if (m < 1440) return `${Math.floor(m / 60)} h`;
  return `${Math.floor(m / 1440)} d`;
};
const STAGES: Record<string, { label: string; color: string }> = {
  opener: { label: "Abertura", color: "#64748b" },
  teasing: { label: "Aquecendo", color: "#f59e0b" },
  desire: { label: "Desejo", color: "#fb923c" },
  objection: { label: "Objeção", color: "#f43f5e" },
  closing: { label: "Fechamento", color: "#10a37f" },
  won: { label: "Convertido", color: "#22c55e" },
  cold: { label: "Frio", color: "#475569" },
};
const HEAT: Record<string, { label: string; color: string }> = {
  frio: { label: "Frio", color: "#475569" },
  morno: { label: "Morno", color: "#f59e0b" },
  quente: { label: "Quente", color: "#f43f5e" },
};

/* ───────── blocos de UI ───────── */
function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-ink-700 bg-ink-900 p-3.5 sm:p-5 ${className}`}>
      {children}
    </section>
  );
}

function Delta({ value }: { value: number | null }) {
  if (value === null) return <span className="text-xs text-grok-muted">sem base anterior</span>;
  const up = value >= 0;
  const Icon = up ? IconTrendUp : IconTrendDown;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
        up ? "bg-emerald-500/10 text-emerald-400" : "bg-rose-500/10 text-rose-400"
      }`}
    >
      <Icon className="h-3.5 w-3.5" />
      {up ? "+" : ""}
      {value.toFixed(1)}%
    </span>
  );
}

function Kpi({
  label,
  value,
  sub,
  Icon,
  tone,
}: {
  label: string;
  value: string;
  sub: React.ReactNode;
  Icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  tone: string;
}) {
  return (
    <Card className="!p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs text-grok-muted">{label}</p>
        <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${tone}`}>
          <Icon className="h-3.5 w-3.5" />
        </span>
      </div>
      <p className="mt-2 truncate text-xl font-semibold tracking-tight">{value}</p>
      <div className="mt-0.5 truncate text-[11px] text-grok-muted">{sub}</div>
    </Card>
  );
}

/* Gráfico de área SVG com tooltip */
function AreaChart({ data }: { data: Day[] }) {
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = 170, PX = 8, PT = 12, PB = 24;
  const max = Math.max(1, ...data.map((d) => d.revenue)) * 1.15;
  const x = (i: number) => PX + (i * (W - PX * 2)) / Math.max(1, data.length - 1);
  const y = (v: number) => PT + (1 - v / max) * (H - PT - PB);

  const path = useMemo(() => {
    if (data.length < 2) return "";
    let d = `M${x(0)},${y(data[0].revenue)}`;
    for (let i = 1; i < data.length; i++) {
      const cx = (x(i - 1) + x(i)) / 2;
      d += ` C${cx},${y(data[i - 1].revenue)} ${cx},${y(data[i].revenue)} ${x(i)},${y(data[i].revenue)}`;
    }
    return d;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const onMove = (e: React.PointerEvent) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const px = ((e.clientX - r.left) / r.width) * W;
    setHover(Math.min(data.length - 1, Math.max(0, Math.round(((px - PX) / (W - PX * 2)) * (data.length - 1)))));
  };
  const h = hover !== null ? data[hover] : null;
  const label = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

  return (
    <div className="relative">
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-pan-y"
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label="Receita dos últimos 14 dias"
      >
        <defs>
          <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#10a37f" stopOpacity="0.35" />
            <stop offset="1" stopColor="#10a37f" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((g) => (
          <line key={g} x1={PX} x2={W - PX} y1={PT + g * (H - PT - PB)} y2={PT + g * (H - PT - PB)} stroke="#1a212c" />
        ))}
        {path && (
          <>
            <path d={`${path} L${x(data.length - 1)},${H - PB} L${x(0)},${H - PB} Z`} fill="url(#rev)" />
            <path d={path} fill="none" stroke="#10a37f" strokeWidth="2.5" strokeLinecap="round" />
          </>
        )}
        {data.map((d, i) =>
          i % 3 === 0 || i === data.length - 1 ? (
            <text key={d.date} x={x(i)} y={H - 6} textAnchor="middle" fontSize="11" fill="#6b7685">
              {label(d.date)}
            </text>
          ) : null
        )}
        {h && hover !== null && (
          <>
            <line x1={x(hover)} x2={x(hover)} y1={PT} y2={H - PB} stroke="#252e3b" />
            <circle cx={x(hover)} cy={y(h.revenue)} r="5" fill="#06080c" stroke="#10a37f" strokeWidth="2.5" />
          </>
        )}
      </svg>
      {h && hover !== null && (
        <div
          className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-xl border border-ink-600 bg-ink-800 px-3 py-2 text-xs shadow-lg"
          style={{ left: `${Math.min(88, Math.max(12, (x(hover) / W) * 100))}%` }}
        >
          <p className="text-grok-muted">{label(h.date)}</p>
          <p className="font-semibold">{brl(h.revenue)}</p>
          <p className="text-grok-muted">{h.sales} {h.sales === 1 ? "venda" : "vendas"}</p>
        </div>
      )}
    </div>
  );
}

function Donut({ items }: { items: { label: string; color: string; value: number }[] }) {
  const total = items.reduce((a, b) => a + b.value, 0);
  const R = 52, C = 2 * Math.PI * R;
  let acc = 0;
  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 140 140" className="h-28 w-28 shrink-0 -rotate-90" role="img" aria-label="Temperatura dos leads">
        <circle cx="70" cy="70" r={R} fill="none" stroke="#1a212c" strokeWidth="16" />
        {total > 0 &&
          items.map((it) => {
            const len = (it.value / total) * C;
            const el = (
              <circle
                key={it.label}
                cx="70"
                cy="70"
                r={R}
                fill="none"
                stroke={it.color}
                strokeWidth="16"
                strokeDasharray={`${Math.max(0, len - 2)} ${C}`}
                strokeDashoffset={-acc}
                strokeLinecap="round"
              />
            );
            acc += len;
            return el;
          })}
        <text x="70" y="70" transform="rotate(90 70 70)" textAnchor="middle" dominantBaseline="central" fontSize="22" fontWeight="600" fill="#ececec">
          {num(total)}
        </text>
      </svg>
      <ul className="flex-1 space-y-2 text-[13px]">
        {items.map((it) => (
          <li key={it.label} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-grok-muted">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: it.color }} />
              {it.label}
            </span>
            <span className="font-medium">{num(it.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FunnelRow({ label, value, base, color, note }: { label: string; value: number; base: number; color: string; note?: string }) {
  const pct = base > 0 ? Math.max(3, (value / base) * 100) : 3;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between text-sm">
        <span className="text-grok-muted">{label}</span>
        <span>
          <b className="font-semibold">{num(value)}</b>
          {note && <span className="ml-2 text-xs text-grok-muted">{note}</span>}
        </span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-ink-700">
        <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-3 p-3 md:p-8" aria-busy="true">
      <div className="skeleton h-9 w-44" />
      <div className="skeleton h-10" />
      <div className="skeleton h-56" />
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-24" />)}
      </div>
    </div>
  );
}

/* ───────── página ───────── */
type TabKey = "resumo" | "funil" | "robos" | "agentes" | "vendas";
const TABS: { key: TabKey; label: string }[] = [
  { key: "resumo", label: "Resumo" },
  { key: "funil", label: "Funil" },
  { key: "robos", label: "Robôs" },
  { key: "agentes", label: "Agentes" },
  { key: "vendas", label: "Vendas" },
];

export function DashboardView() {
  const [tab, setTab] = useState<TabKey>("resumo");
  const [leads, setLeads] = useState<LeadsData | null>(null);
  const [dash, setDash] = useState<Dash | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [updated, setUpdated] = useState<Date | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [a, b] = await Promise.all([
        fetch("/api/leads?limit=1", { cache: "no-store" }),
        fetch("/api/dashboard", { cache: "no-store" }),
      ]);
      if (!a.ok || !b.ok) throw new Error("api");
      setLeads(await a.json());
      setDash(await b.json());
      setUpdated(new Date());
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(() => document.visibilityState === "visible" && load(), 30000);
    return () => clearInterval(id);
  }, [load]);

  if (!leads || !dash) {
    return error ? (
      <div className="grid min-h-[60vh] place-items-center p-6 text-center">
        <div className="max-w-sm space-y-3">
          <p className="text-lg font-semibold">Não foi possível carregar os dados</p>
          <p className="text-sm text-grok-muted">Verifique a conexão com o banco em Status e tente novamente.</p>
          <div className="flex justify-center gap-2">
            <button onClick={load} className="rounded-xl bg-grok-accent px-4 py-2 text-sm font-medium text-white">Tentar de novo</button>
            <Link href="/check" className="rounded-xl border border-ink-600 px-4 py-2 text-sm">Abrir Status</Link>
          </div>
        </div>
      </div>
    ) : (
      <Skeleton />
    );
  }

  const f = leads.funnel;
  const ticket = f.pixPaid > 0 ? f.totalRevenue / f.pixPaid : 0;
  const weekDelta = delta(dash.week.revenue, dash.prevWeek.revenue);
  const todayDelta = delta(dash.today.revenue, dash.yesterday.revenue);
  const maxRank = Math.max(1, ...leads.ranking.map((r) => r.revenue));
  const stageTotal = leads.stages.reduce((a, b) => a + b.count, 0) || 1;

  return (
    <main className="mx-auto max-w-6xl space-y-3 p-3 pb-6 md:space-y-5 md:p-8">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold tracking-tight sm:text-2xl">Visão geral</h1>
          <p className="flex items-center gap-1.5 text-xs text-grok-muted sm:text-sm">
            <IconClock className="h-3 w-3" />
            {updated ? `Atualizado às ${updated.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "Carregando"}
            {error && <span className="text-amber-400">· falha ao atualizar</span>}
          </p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          aria-label="Atualizar dados"
          className="flex h-9 shrink-0 items-center gap-2 rounded-xl border border-ink-600 bg-ink-800 px-2.5 text-sm hover:bg-ink-700 disabled:opacity-60 sm:px-3.5"
        >
          <IconRefresh className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          <span className="hidden sm:inline">Atualizar</span>
        </button>
      </div>

      {/* Abas: cada painel é independente */}
      <div
        role="tablist"
        aria-label="Painéis do dashboard"
        className="sticky top-0 z-10 -mx-3 flex gap-1 overflow-x-auto bg-ink-950/90 px-3 py-1.5 backdrop-blur [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`shrink-0 rounded-xl px-3.5 py-2 text-[13px] font-medium transition-colors ${
              tab === t.key ? "bg-grok-accent text-white" : "bg-ink-900 text-grok-muted active:bg-ink-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "resumo" && (
        <div className="space-y-3 md:space-y-4" role="tabpanel">
          <Card>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-grok-muted">Receita total</p>
                <p className="mt-0.5 truncate text-2xl font-semibold tracking-tight sm:text-4xl">{brl(f.totalRevenue)}</p>
              </div>
              <div className="shrink-0 text-right">
                <Delta value={weekDelta} />
                <p className="mt-1 text-[11px] text-grok-muted">
                  {brl(dash.week.revenue)} · {dash.week.sales} {dash.week.sales === 1 ? "venda" : "vendas"} em 7d
                </p>
              </div>
            </div>
            <div className="mt-3"><AreaChart data={dash.series} /></div>
          </Card>

          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
            <Kpi label="Hoje" value={brlShort(dash.today.revenue)} Icon={IconWallet} tone="bg-emerald-500/10 text-emerald-400"
              sub={<Delta value={todayDelta} />} />
            <Kpi label="PIX pendentes" value={num(dash.pending.count)} Icon={IconPix} tone="bg-amber-500/10 text-amber-400"
              sub={`${brl(dash.pending.amount)} aguardando`} />
            <Kpi label="Ticket médio" value={brl(ticket)} Icon={IconCheck} tone="bg-sky-500/10 text-sky-400"
              sub={`${num(f.pixPaid)} pagamentos`} />
            <Kpi label="Conversão" value={`${f.overallConversion}%`} Icon={IconUsers} tone="bg-violet-500/10 text-violet-400"
              sub={`${num(f.leads)} leads · ${dash.activeBots} ${dash.activeBots === 1 ? "bot ativo" : "bots ativos"}`} />
          </div>
        </div>
      )}

      {tab === "funil" && (
        <div className="grid gap-3 md:gap-4 lg:grid-cols-2" role="tabpanel">
          <Card>
            <h2 className="text-sm font-semibold">Funil de conversão</h2>
            <p className="mb-3 text-xs text-grok-muted">Da conversa ao pagamento</p>
            <div className="space-y-3.5">
              <FunnelRow label="Leads" value={f.leads} base={f.leads} color="#64748b" />
              <FunnelRow label="PIX gerados" value={f.pixGenerated} base={f.leads} color="#f59e0b" note={`${f.conversionToPix}% dos leads`} />
              <FunnelRow label="PIX pagos" value={f.pixPaid} base={f.leads} color="#10a37f" note={`${f.conversionToPaid}% dos PIX`} />
            </div>
          </Card>

          <Card>
            <h2 className="text-sm font-semibold">Temperatura dos leads</h2>
            <p className="mb-3 text-xs text-grok-muted">Interesse médio {f.avgHeat}/10</p>
            <Donut
              items={["frio", "morno", "quente"].map((k) => ({
                label: HEAT[k].label,
                color: HEAT[k].color,
                value: leads.heat.find((h) => h.bucket === k)?.count || 0,
              }))}
            />
          </Card>

          <Card className="lg:col-span-2">
            <h2 className="text-sm font-semibold">Etapas da conversa</h2>
            <p className="mb-3 text-xs text-grok-muted">Onde os leads estão agora</p>
            <div className="flex h-2.5 overflow-hidden rounded-full bg-ink-700">
              {leads.stages.map((s) => (
                <div key={s.stage} title={`${STAGES[s.stage]?.label || s.stage}: ${s.count}`}
                  style={{ width: `${(s.count / stageTotal) * 100}%`, background: STAGES[s.stage]?.color || "#475569" }} />
              ))}
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px] sm:grid-cols-4">
              {leads.stages.map((s) => (
                <li key={s.stage} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-grok-muted">
                    <span className="h-2 w-2 rounded-full" style={{ background: STAGES[s.stage]?.color || "#475569" }} />
                    {STAGES[s.stage]?.label || s.stage}
                  </span>
                  <span className="font-medium">{num(s.count)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      {tab === "robos" && (
        <Card>
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Robôs</h2>
              <p className="text-xs text-grok-muted">Leads, vendas e conversão por robô</p>
            </div>
            <Link href="/configurar?tab=conexoes" className="text-xs text-grok-accent hover:underline">Gerenciar</Link>
          </div>
          {(leads.byBot || []).length === 0 ? (
            <p className="py-6 text-center text-sm text-grok-muted">Nenhum robô cadastrado.</p>
          ) : (
            <ul className="divide-y divide-ink-700 lg:grid lg:grid-cols-2 lg:gap-x-8 lg:divide-y-0">
              {leads.byBot.map((r) => (
                <li key={r.botId} className="border-ink-700 py-2.5 text-sm lg:border-b">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2 font-medium">
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${r.isActive || r.botId === "none" ? "bg-emerald-400" : "bg-zinc-500"}`} />
                      <span className="truncate">{r.name}</span>
                    </span>
                    <b className="shrink-0 font-semibold">{brl(Number(r.revenue))}</b>
                  </div>
                  <p className="mt-0.5 pl-3.5 text-[11px] text-grok-muted">{num(r.leads)} leads · {num(r.paid)} pagos · {num(r.pending)} pendentes · {r.conversion}%</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {tab === "agentes" && (
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Agentes</h2>
              <p className="text-xs text-grok-muted">Receita e conversão</p>
            </div>
            <Link href="/configurar?tab=agentes" className="text-xs text-grok-accent hover:underline">Configurar</Link>
          </div>
          {leads.ranking.length === 0 ? (
            <p className="py-6 text-center text-sm text-grok-muted">Nenhum agente com leads ainda.</p>
          ) : (
            <ul className="space-y-3.5 lg:grid lg:grid-cols-2 lg:gap-x-8 lg:space-y-0 lg:gap-y-4">
              {leads.ranking.map((r) => (
                <li key={r.specialistKey}>
                  <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium uppercase">{r.specialistKey}</span>
                    <span className="text-grok-muted">
                      <b className="font-semibold text-grok-text">{brl(Number(r.revenue))}</b> · {r.conversion}%
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-ink-700">
                    <div className="h-full rounded-full bg-grok-accent" style={{ width: `${Math.max(2, (Number(r.revenue) / maxRank) * 100)}%` }} />
                  </div>
                  <p className="mt-1 text-[11px] text-grok-muted">{num(r.leads)} leads · {num(r.paid)} pagos</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {tab === "vendas" && (
        <Card>
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Últimas vendas</h2>
              <p className="text-xs text-grok-muted">Pagamentos confirmados</p>
            </div>
            <Link href="/leads" className="text-xs text-grok-accent hover:underline">Ver leads</Link>
          </div>
          {dash.recent.length === 0 ? (
            <p className="py-6 text-center text-sm text-grok-muted">Ainda não há vendas confirmadas.</p>
          ) : (
            <ul className="divide-y divide-ink-700">
              {dash.recent.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-2.5">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-500/10 text-sm font-semibold text-emerald-400">
                    {r.name.charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{r.name}</p>
                    <p className="truncate text-[11px] text-grok-muted">{r.plan} · {r.agent.toUpperCase()}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-emerald-400">+{brl(r.amount)}</p>
                    <p className="text-[11px] text-grok-muted">{ago(r.paidAt)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </main>
  );
}
