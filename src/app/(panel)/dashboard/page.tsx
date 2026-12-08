import AppShell from "@/components/layout/AppShell";
import Link from "next/link";

const METRICS = [
  { label: "Total de Starts", value: "0", hint: "leads iniciaram conversa", icon: "◉" },
  { label: "Ticket Médio", value: "R$ 0,00", hint: "por venda aprovada", icon: "◈" },
  { label: "Taxa de Conversão", value: "0,00%", hint: "pagos sobre PIX gerados", icon: "↗" },
];

const SHORTCUTS = [
  { href: "/bots", label: "Meus Robôs", desc: "Tokens, status e leads", icon: "🤖" },
  { href: "/fluxos", label: "Meus Fluxos", desc: "Automações e conversão", icon: "⑂" },
  { href: "/gateways", label: "Gateways", desc: "PIX, cartão e cripto", icon: "💳" },
  { href: "/auditoria", label: "Auditoria", desc: "Diagnóstico do sistema", icon: "◎" },
];

export default function DashboardPage() {
  return (
    <AppShell
      title="Dashboard"
      subtitle="Visão geral das vendas e atendimento"
      actions={<Link href="/dashboard" className="btn btn-primary">Atualizar</Link>}
    >
      <section className="fin-hero">
        <div>
          <div className="fin-hero-label">Vendas aprovadas</div>
          <div className="fin-hero-value">R$ 0,00</div>
          <div className="fin-hero-sub">0 PIX pagos · 0 PIX gerados</div>
        </div>
        <span className="pill pill-online">● Sistema ativo</span>
      </section>

      <div className="grid-metrics" style={{ margin: "14px 0" }}>
        {METRICS.map((m) => (
          <div className="card fin-metric" key={m.label}>
            <span className="fin-metric-icon" aria-hidden>{m.icon}</span>
            <div className="metric-label">{m.label}</div>
            <div className="metric-value">{m.value}</div>
            <div className="fin-metric-hint">{m.hint}</div>
          </div>
        ))}
      </div>

      <div className="fin-section-title">Acesso rápido</div>
      <div className="grid-metrics">
        {SHORTCUTS.map((s) => (
          <Link key={s.href} href={s.href} className="card card-hover fin-shortcut">
            <span className="fin-metric-icon" aria-hidden>{s.icon}</span>
            <div style={{ fontWeight: 700 }}>{s.label}</div>
            <div className="fin-metric-hint">{s.desc}</div>
          </Link>
        ))}
      </div>
    </AppShell>
  );
}
