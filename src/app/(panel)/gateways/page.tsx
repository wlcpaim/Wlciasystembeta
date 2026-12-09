import AppShell from "@/components/layout/AppShell";
import Link from "next/link";
import { getGatewaysData } from "@/lib/panel-data";

export const dynamic = "force-dynamic";

export default async function GatewaysPage() {
  let syncpay = false;
  let error = "";
  try {
    syncpay = (await getGatewaysData()).syncpay;
  } catch (e) {
    console.error("gateways:", e);
    error = "Não foi possível ler as credenciais no banco de dados.";
  }

  return (
    <AppShell title="Gateways" subtitle="Pagamentos e integrações de cobrança">
      {error ? <div className="card" style={{ marginBottom: 12 }}>{error}</div> : null}
      <article className="card" style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
        <div>
          <div style={{ fontWeight: 700 }}>SyncPay</div>
          <div style={{ fontSize: 13, color: "var(--text-muted)" }}>PIX</div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {syncpay ? <span className="pill pill-online">Conectado</span> : <span className="pill">Não configurado</span>}
          <Link href="/configurar" className="btn">Configurar</Link>
        </div>
      </article>
    </AppShell>
  );
}
