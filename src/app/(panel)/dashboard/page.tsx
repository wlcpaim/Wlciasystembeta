import AppShell from "@/components/layout/AppShell";

const ACTIVITY = [
  { title: "Novo Lead", detail: "Jean — Iniciou conversa", when: "2d", kind: "lead" },
  { title: "Novo Lead", detail: "mailson — Iniciou conversa", when: "3d", kind: "lead" },
  { title: "PIX Gerado", detail: "Jaison — Gerou PIX de R$ 10,92", when: "30/11", kind: "pix" },
  { title: "Novo Lead", detail: "Leonardo David — Iniciou conversa", when: "6d", kind: "lead" },
];

export default function DashboardPage() {
  return (
    <AppShell
      title="Dashboard"
      subtitle="Visão geral das vendas e atendimento"
      actions={
        <>
          <button className="btn btn-ghost">Hoje</button>
          <button className="btn btn-primary">Atualizar</button>
        </>
      }
    >
      <div className="grid-metrics" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="metric-label">Total Starts</div>
          <div className="metric-value">0</div>
          <div style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 6 }}>leads iniciaram conversa</div>
        </div>
        <div className="card">
          <div className="metric-label">Ticket Médio</div>
          <div className="metric-value">R$ 0,00</div>
          <div style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 6 }}>Vendas: R$ 0,00</div>
        </div>
        <div className="card">
          <div className="metric-label">Vendas Aprovadas</div>
          <div className="metric-value">R$ 0,00</div>
          <div style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 6 }}>0% aprov.</div>
        </div>
        <div className="card">
          <div className="metric-label">Taxa de Conversão</div>
          <div className="metric-value">0.00%</div>
          <div style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 6 }}>0 pagos de 0 PIX</div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.4fr) minmax(0, 1fr)", gap: 14 }}>
        <section className="card">
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
            <div>
              <div style={{ fontWeight: 700 }}>Log de Atividades</div>
              <div style={{ fontSize: 12, color: "var(--text-dim)" }}>TEMPO REAL</div>
            </div>
            <span className="pill">AO VIVO</span>
          </div>
          {ACTIVITY.map((a, i) => (
            <div className="activity-row" key={i}>
              <div className="activity-icon">{a.kind === "pix" ? "◆" : "＋"}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{a.title}</div>
                <div style={{ fontSize: 13, color: "var(--text-muted)" }}>{a.detail}</div>
              </div>
              <div style={{ fontSize: 12, color: "var(--text-dim)" }}>{a.when}</div>
            </div>
          ))}
        </section>

        <section className="card">
          <div style={{ fontWeight: 700, marginBottom: 10 }}>Desempenho (7 dias)</div>
          <div
            style={{
              height: 160,
              borderRadius: 12,
              background:
                "linear-gradient(180deg, rgba(59,130,246,.15), transparent), repeating-linear-gradient(90deg, transparent, transparent 40px, rgba(255,255,255,.03) 40px, rgba(255,255,255,.03) 41px)",
              border: "1px solid var(--border)",
              display: "grid",
              placeItems: "center",
              color: "var(--text-dim)",
              fontSize: 13,
            }}
          >
            Receita · gráfico em tempo real
          </div>
          <div style={{ marginTop: 14, display: "grid", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
              <span style={{ color: "var(--text-muted)" }}>PIX gerados</span>
              <strong>0</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
              <span style={{ color: "var(--text-muted)" }}>PIX pagos</span>
              <strong>0</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
              <span style={{ color: "var(--text-muted)" }}>Robôs online</span>
              <strong>11 / 14</strong>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
