"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const PRIMARY = [
  { href: "/dashboard", label: "Dashboard", icon: "▣" },
  { href: "/bots", label: "Meus Robôs", icon: "🤖" },
  { href: "/fluxos", label: "Meus Fluxos", icon: "⑂" },
  { href: "/gateways", label: "Gateways", icon: "💳" },
];

const OPS = [
  { href: "/auditoria", label: "Auditoria", icon: "◎" },
  { href: "/mais", label: "Clientes", icon: "👤", badge: "10" },
  { href: "/mais", label: "Remarketing", icon: "↻" },
];

const BOTTOM = [
  { href: "/dashboard", label: "Home", icon: "⌂" },
  { href: "/bots", label: "Bots", icon: "🤖" },
  { href: "/fluxos", label: "Fluxos", icon: "⑂" },
  { href: "/gateways", label: "Gateways", icon: "💳" },
  { href: "/mais", label: "Mais", icon: "⋮" },
];

function isActive(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === "/" || pathname.startsWith("/dashboard");
  return pathname.startsWith(href);
}

export default function AppShell({
  children,
  title,
  subtitle,
  actions,
}: {
  children: ReactNode;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  const pathname = usePathname() || "/";

  return (
    <div className="sb-shell">
      <aside className="sb-sidebar">
        <div className="sb-brand">
          <div className="sb-brand-mark">W</div>
          <div>
            <div className="sb-brand-name">WLC IA</div>
            <div className="sb-brand-sub">Vendas no Telegram</div>
          </div>
        </div>

        <nav>
          <div className="sb-nav-section">Principal</div>
          {PRIMARY.map((item) => (
            <Link
              key={item.href + item.label}
              href={item.href}
              className={`sb-nav-item ${isActive(pathname, item.href) ? "active" : ""}`}
            >
              <span aria-hidden>{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          ))}

          <div className="sb-nav-section">Operação</div>
          {OPS.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className={`sb-nav-item ${isActive(pathname, item.href) && item.label !== "Clientes" ? "active" : ""}`}
            >
              <span aria-hidden>{item.icon}</span>
              <span>{item.label}</span>
              {item.badge ? <span className="badge">{item.badge}</span> : null}
            </Link>
          ))}
        </nav>

        <div style={{ marginTop: "auto", padding: "10px" }}>
          <div className="card" style={{ padding: 12 }}>
            <div style={{ fontSize: 12, color: "var(--text-dim)" }}>Créditos / meta</div>
            <div style={{ fontWeight: 700, marginTop: 4 }}>R$ 301,53 / 10k</div>
            <div
              style={{
                marginTop: 8,
                height: 6,
                borderRadius: 99,
                background: "#1a2230",
                overflow: "hidden",
              }}
            >
              <div style={{ width: "3%", height: "100%", background: "linear-gradient(90deg,#22c55e,#3b82f6)" }} />
            </div>
          </div>
        </div>
      </aside>

      <div className="sb-main">
        <header className="sb-topbar">
          <div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{title}</div>
            {subtitle ? (
              <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>{subtitle}</div>
            ) : null}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>{actions}</div>
        </header>
        <div className="sb-content">{children}</div>
      </div>

      <nav className="sb-bottom" aria-label="Navegação inferior">
        {BOTTOM.map((item) => (
          <Link key={item.href} href={item.href} className={isActive(pathname, item.href) ? "active" : ""}>
            <span style={{ fontSize: 16 }}>{item.icon}</span>
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
