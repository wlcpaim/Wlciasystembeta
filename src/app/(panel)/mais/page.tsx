import AppShell from "@/components/layout/AppShell";
import Link from "next/link";

const ITEMS = [
  { href: "/dashboard", label: "Dashboard", desc: "Métricas e atividade" },
  { href: "/bots", label: "Meus Robôs", desc: "Tokens, status e leads" },
  { href: "/fluxos", label: "Meus Fluxos", desc: "Automações e conversão" },
  { href: "/gateways", label: "Gateways", desc: "PIX, cartão e cripto" },
  { href: "/auditoria", label: "Auditoria", desc: "Diagnóstico do sistema" },
];

export default function MaisPage() {
  return (
    <AppShell title="Mais" subtitle="Atalhos e configurações">
      <div style={{ display: "grid", gap: 10 }}>
        {ITEMS.map((item) => (
          <Link key={item.href + item.label} href={item.href} className="card card-hover" style={{ display: "block" }}>
            <div style={{ fontWeight: 700 }}>{item.label}</div>
            <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 4 }}>{item.desc}</div>
          </Link>
        ))}
      </div>
    </AppShell>
  );
}
