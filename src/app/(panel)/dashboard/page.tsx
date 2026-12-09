import AppShell from "@/components/layout/AppShell";
import Link from "next/link";
import { brl, getDashboardData, timeAgo } from "@/lib/panel-data";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  let d: Awaited<ReturnType<typeof getDashboardData>> | null = null;
  let error = "";
  try {
    d = await getDashboardData();
  } catch (e) {
    console.error("dashboard:", e);
    error = "Não foi possível ler o banco de dados. Verifique a conexão (DATABASE_URL / Hyperdrive).";
  }

  const max = d ? Math.max(1, ...d.days.map((x) => x.revenue)) : 1;

  return (
    <AppShell
      title="Dashboard"
      subtitle="Visão geral das vendas e atendimento"
      actions={<Link href="/dashboard" className="btn btn-primary">Atualizar</Link>}
    >
      {error || !d ? (
        <div className="card">{error}</div>
      ) : (
        <>
          <section className="fin-hero">
            <div>
              <div className="fin-hero-label">Vendas aprovadas</div>
              <div className="fin-hero-value">{brl(d.revenue)}</div>
              <div className="fin-hero-sub">
                {d.paidCount} pagos · {d.pixCount} PIX gerados · {d.pending.count} pendentes ({brl(d.pending.amount)})
              </div>
            </div>
            <span className="pill pill-online">● {d.botsActive}/{d.botsTotal} robôs ativos</span>
          </section>

          <div className="grid-metrics" style={{ margin: "14px 0" }}>
            <div className="card fin-metric">
              <span className="fin-metric-icon" aria-hidden>◉</span>
              <div className="metric-label">Total de Starts</div>
              <div className="metric-value">{d.starts}</div>
              <div className="fin-metric-hint">leads que iniciaram conversa</div>
            </div>
            <div className="card fin-metric">
              <span className="fin-metric-icon" aria-hidden>◈</span>
              <div className="metric-label">Ticket Médio</div>
              <div className="metric-value">{brl(d.ticket)}</div>
              <div className="fin-metric-hint">por venda aprovada</div>
            </div>
            <div className="card fin-metric">
              <span className="fin-metric-icon" aria-hidden>↗</span>
              <div className="metric-label">Taxa de Conversão</div>
              <div className="metric-value">{d.conversion.toFixed(2).replace(".", ",")}%</div>
              <div className="fin-metric-hint">{d.paidCount} pagos de {d.pixCount} PIX</div>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 14 }}>
            <section className="card">
              <div style={{ fontWeight: 700, marginBottom: 12 }}>Receita (7 dias)</div>
              <div className="fin-bars">
                {d.days.map((x) => (
                  <div key={x.date} className="fin-bar-col" title={`${x.date}: ${brl(x.revenue)}`}>
                    <div className="fin-bar" style={{ height: `${Math.max(3, (x.revenue / max) * 100)}%` }} />
                    <span>{x.date.slice(8)}</span>
                  </div>
                ))}
              </div>
            </section>

            <section className="card">
              <div style={{ fontWeight: 700, marginBottom: 6 }}>Atividade recente</div>
              {d.activity.length === 0 ? (
                <div className="fin-metric-hint" style={{ padding: "12px 0" }}>Nenhuma atividade registrada ainda.</div>
              ) : (
                d.activity.map((a) => (
                  <div className="activity-row" key={a.id}>
                    <div className="activity-icon">{a.kind === "lead" ? "＋" : "◆"}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>{a.title}</div>
                      <div style={{ fontSize: 13, color: "var(--text-muted)" }}>{a.detail}</div>
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-dim)" }}>{timeAgo(a.at)}</div>
                  </div>
                ))
              )}
            </section>
          </div>
        </>
      )}
    </AppShell>
  );
}
