import AppShell from "@/components/layout/AppShell";

const BOTS = [
  {
    name: "PORNFLIX",
    user: "@Yasbabyesbot",
    leads: 501,
    vendas: 15,
    online: true,
    avatar: "🍌",
  },
  {
    name: "Mineiro HOT",
    user: "@Mineirohotbot",
    leads: 2,
    vendas: 0,
    online: true,
    avatar: "🧠",
  },
  {
    name: "Mirela Alvez",
    user: "@Eumyalvezbot",
    leads: 128,
    vendas: 0,
    online: true,
    avatar: "👩",
  },
  {
    name: "Aline Bianca",
    user: "@Alinebiancabot",
    leads: 32,
    vendas: 0,
    online: false,
    tokenInvalid: true,
    avatar: "🤖",
  },
  {
    name: "Aline Branquinha",
    user: "@Alinecasadabot",
    leads: 1,
    vendas: 0,
    online: false,
    tokenInvalid: true,
    avatar: "🤖",
  },
  {
    name: "Plataformas Pagantes",
    user: "@Fazoseuesacabot",
    leads: 0,
    vendas: 0,
    online: true,
    avatar: "📱",
  },
];

export default function BotsPage() {
  return (
    <AppShell
      title="Meus Robôs"
      subtitle="Gerencie seus bots do Telegram"
      actions={
        <>
          <button className="btn">Criar automaticamente</button>
          <button className="btn btn-primary">Conectar Bot (14/50)</button>
        </>
      }
    >
      <div className="grid-metrics" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="metric-label">Total de bots</div>
          <div className="metric-value">14</div>
        </div>
        <div className="card">
          <div className="metric-label">Bots ativos</div>
          <div className="metric-value" style={{ color: "#86efac" }}>
            11
          </div>
        </div>
        <div className="card">
          <div className="metric-label">Bots inativos</div>
          <div className="metric-value" style={{ color: "#fca5a5" }}>
            3
          </div>
        </div>
      </div>

      <div style={{ marginBottom: 14 }}>
        <input
          placeholder="Buscar bot por username..."
          style={{
            width: "100%",
            maxWidth: 420,
            background: "var(--bg-elevated)",
            border: "1px solid var(--border)",
            borderRadius: 12,
            padding: "12px 14px",
            color: "var(--text)",
            outline: "none",
          }}
        />
      </div>

      <div className="grid-bots">
        {BOTS.map((b) => (
          <article key={b.user} className="bot-card">
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
              <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                <div className="bot-avatar">{b.avatar}</div>
                <div>
                  <div style={{ fontWeight: 700 }}>{b.name}</div>
                  <div style={{ fontSize: 13, color: "var(--text-muted)" }}>{b.user}</div>
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-end" }}>
                {b.online ? <span className="pill pill-online">ONLINE</span> : <span className="pill pill-offline">OFF</span>}
                {b.tokenInvalid ? <span className="pill pill-warn">TOKEN INVÁLIDO</span> : null}
              </div>
            </div>
            <div className="bot-stats">
              <div>
                <div className="bot-stat-label">Leads</div>
                <div className="bot-stat-value">{b.leads}</div>
              </div>
              <div>
                <div className="bot-stat-label">Vendas</div>
                <div className="bot-stat-value">{b.vendas}</div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn" style={{ flex: 1 }}>
                Abrir
              </button>
              <button className="btn btn-ghost">Grupos</button>
            </div>
          </article>
        ))}
      </div>
    </AppShell>
  );
}
