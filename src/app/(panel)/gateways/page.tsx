import AppShell from "@/components/layout/AppShell";

export default function GatewaysPage() {
  return (
    <AppShell title="Gateways" subtitle="Pagamentos e integrações de cobrança">
      <div className="grid-metrics" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="metric-label">Ativos</div>
          <div className="metric-value" style={{ color: "#86efac" }}>
            1
          </div>
        </div>
        <div className="card">
          <div className="metric-label">Inativos</div>
          <div className="metric-value">5</div>
        </div>
        <div className="card">
          <div className="metric-label">Brasil</div>
          <div className="metric-value">3</div>
        </div>
        <div className="card">
          <div className="metric-label">Internacional</div>
          <div className="metric-value">1</div>
        </div>
      </div>

      <div style={{ display: "grid", gap: 12 }}>
        <article className="card" style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <div className="bot-avatar" style={{ background: "#1e3a8a", color: "white", fontWeight: 800 }}>
              S
            </div>
            <div>
              <div style={{ fontWeight: 700 }}>Stripe</div>
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Cartão · Malena Prado</div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <span className="pill pill-online">Ativo</span>
            <button className="btn">Config</button>
            <button className="btn btn-ghost">Desativar</button>
          </div>
        </article>

        <div style={{ fontSize: 13, color: "var(--text-dim)", marginTop: 8 }}>Configurados (Inativos)</div>

        <article className="card" style={{ opacity: 0.85 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
            <div>
              <div style={{ fontWeight: 700 }}>SyncPay</div>
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>PIX · Todos os fluxos</div>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span className="pill">Inativo</span>
              <button className="btn btn-primary">Ativar</button>
            </div>
          </div>
        </article>

        <article className="card" style={{ opacity: 0.85 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
            <div>
              <div style={{ fontWeight: 700 }}>SHARK Crypto</div>
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Cripto · Global</div>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span className="pill">Inativo</span>
              <button className="btn">Ativar</button>
            </div>
          </div>
        </article>
      </div>
    </AppShell>
  );
}
