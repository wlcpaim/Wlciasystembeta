import AppShell from "@/components/layout/AppShell";
import Link from "next/link";
import { getFlowsData } from "@/lib/panel-data";

export const dynamic = "force-dynamic";

export default async function FluxosPage() {
  let rows: Awaited<ReturnType<typeof getFlowsData>> = [];
  let error = "";
  try {
    rows = await getFlowsData();
  } catch (e) {
    console.error("fluxos:", e);
    error = "Não foi possível ler os fluxos no banco de dados.";
  }

  return (
    <AppShell
      title="Meus Fluxos"
      subtitle="Fluxos de automação de cada robô"
      actions={<Link href="/n8n" className="btn btn-primary">Editar fluxos</Link>}
    >
      {error ? <div className="card">{error}</div> : null}
      <div className="grid-metrics" style={{ marginBottom: 16 }}>
        <div className="card"><div className="metric-label">Fluxos</div><div className="metric-value">{rows.length}</div></div>
        <div className="card"><div className="metric-label">Em uso</div><div className="metric-value" style={{ color: "#86efac" }}>{rows.filter((r) => r.active).length}</div></div>
      </div>
      {!error && rows.length === 0 ? <div className="card">Nenhum fluxo encontrado.</div> : null}
      <div style={{ display: "grid", gap: 12 }}>
        {rows.map((r, i) => (
          <article key={i} className="card card-hover" style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
            <div>
              <div style={{ fontWeight: 700 }}>{r.flowName}</div>
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Robô: {r.botName}</div>
            </div>
            {r.active ? <span className="pill pill-online">EM USO</span> : <span className="pill">Disponível</span>}
          </article>
        ))}
      </div>
    </AppShell>
  );
}
