import AppShell from "@/components/layout/AppShell";

const FLOWS = [
  { name: "TIKTOK", tag: "N8N", starts: 1, conv: "0%", link: "Aline Branquinha" },
  { name: "Malena Prado", tag: "N8N", starts: 246, conv: "4.6%", link: "Malena Prado" },
  { name: "Aline Bianca", tag: "N8N", starts: 32, conv: "0%", link: "Aline Bianca" },
];

export default function FluxosPage() {
  return (
    <AppShell
      title="Meus Fluxos"
      subtitle="Gerencie seus fluxos de automação e chatbots"
      actions={<button className="btn btn-primary">+ Criar Fluxo (14/50)</button>}
    >
      <div className="grid-metrics" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="metric-label">Vinculados</div>
          <div className="metric-value">12</div>
        </div>
        <div className="card">
          <div className="metric-label">Básicos</div>
          <div className="metric-value">2</div>
        </div>
        <div className="card">
          <div className="metric-label">Fluxos N8N</div>
          <div className="metric-value">12</div>
        </div>
        <div className="card">
          <div className="metric-label">Modo IA</div>
          <div className="metric-value">0</div>
        </div>
      </div>

      <div style={{ display: "grid", gap: 12 }}>
        {FLOWS.map((f) => (
          <article key={f.name} className="card card-hover" style={{ display: "grid", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
              <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    background: "rgba(139,92,246,.15)",
                    display: "grid",
                    placeItems: "center",
                    color: "#c4b5fd",
                    fontWeight: 700,
                  }}
                >
                  ⑂
                </div>
                <div>
                  <div style={{ fontWeight: 700 }}>{f.name}</div>
                  <div style={{ display: "flex", gap: 8, marginTop: 4, alignItems: "center" }}>
                    <span className="pill" style={{ color: "#c4b5fd" }}>
                      {f.tag}
                    </span>
                    <span style={{ fontSize: 12, color: "var(--text-dim)" }}>↳ {f.link}</span>
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <button className="btn btn-ghost">↻</button>
                <button className="btn btn-ghost">🗑</button>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <div className="bot-stat-label">Starts</div>
                <div className="bot-stat-value">{f.starts}</div>
              </div>
              <div>
                <div className="bot-stat-label">Conversão</div>
                <div className="bot-stat-value">{f.conv}</div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn" style={{ flex: 1 }}>
                Remarketing
              </button>
              <button className="btn btn-primary" style={{ flex: 1 }}>
                Editar Fluxo
              </button>
            </div>
          </article>
        ))}
      </div>
    </AppShell>
  );
}
