import AppShell from "@/components/layout/AppShell";
import Link from "next/link";
import { getBotsData } from "@/lib/panel-data";

export const dynamic = "force-dynamic";

export default async function BotsPage() {
  let bots: Awaited<ReturnType<typeof getBotsData>> = [];
  let error = "";
  try {
    bots = await getBotsData();
  } catch (e) {
    console.error("bots:", e);
    error = "Não foi possível ler os robôs no banco de dados.";
  }
  const active = bots.filter((b) => b.isActive).length;

  return (
    <AppShell
      title="Meus Robôs"
      subtitle="Seus bots do Telegram cadastrados"
      actions={<Link href="/configurar" className="btn btn-primary">Gerenciar robôs</Link>}
    >
      {error ? <div className="card">{error}</div> : null}
      <div className="grid-metrics" style={{ marginBottom: 16 }}>
        <div className="card"><div className="metric-label">Total de bots</div><div className="metric-value">{bots.length}</div></div>
        <div className="card"><div className="metric-label">Bots ativos</div><div className="metric-value" style={{ color: "#86efac" }}>{active}</div></div>
        <div className="card"><div className="metric-label">Bots inativos</div><div className="metric-value" style={{ color: "#fca5a5" }}>{bots.length - active}</div></div>
      </div>

      {!error && bots.length === 0 ? (
        <div className="card">Nenhum robô cadastrado. Conecte um em Gerenciar robôs.</div>
      ) : (
        <div className="grid-bots">
          {bots.map((b) => (
            <article key={b.id} className="bot-card">
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                  <div className="bot-avatar" style={{ display: "grid", placeItems: "center", fontWeight: 800 }}>
                    {b.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <div style={{ fontWeight: 700 }}>{b.name}</div>
                    <div style={{ fontSize: 13, color: "var(--text-muted)" }}>{b.username ? `@${b.username.replace(/^@/, "")}` : "—"}</div>
                  </div>
                </div>
                {b.isActive ? <span className="pill pill-online">ATIVO</span> : <span className="pill pill-offline">INATIVO</span>}
              </div>
              <div className="bot-stats">
                <div><div className="bot-stat-label">Leads</div><div className="bot-stat-value">{b.leads}</div></div>
                <div><div className="bot-stat-label">Vendas</div><div className="bot-stat-value">{b.sales}</div></div>
              </div>
              <Link href="/leads" className="btn">Ver leads</Link>
            </article>
          ))}
        </div>
      )}
    </AppShell>
  );
}
