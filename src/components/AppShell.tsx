"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ComponentType, type ReactNode, type SVGProps } from "react";
import { Logo } from "@/components/Logo";
import {
  IconDashboard,
  IconUsers,
  IconSliders,
  IconLog,
  IconFlow,
  IconPulse,
} from "@/components/icons";

type Item = { href: string; label: string; Icon: ComponentType<SVGProps<SVGSVGElement>> };

const NAV: Item[] = [
  { href: "/dashboard", label: "Dashboard", Icon: IconDashboard },
  { href: "/leads", label: "Leads", Icon: IconUsers },
  { href: "/configurar", label: "Configurar", Icon: IconSliders },
  { href: "/log", label: "Logs", Icon: IconLog },
  { href: "/n8n", label: "Fluxo", Icon: IconFlow },
  { href: "/check", label: "Status", Icon: IconPulse },
];

// Itens exibidos na barra inferior do celular (os demais ficam acessíveis pelo topo)
const MOBILE = NAV.filter((n) => ["/dashboard", "/leads", "/configurar", "/log", "/check"].includes(n.href));

export function AppShell({ children, title }: { children: ReactNode; title?: string }) {
  const path = usePathname();
  useEffect(() => {
    let last = "";
    const send = (message: string, stack?: string) => {
      if (!message || message === last) return;
      last = message;
      fetch("/api/system-log", {
        method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
        body: JSON.stringify({ message, stack, page: location.pathname }),
      }).catch(() => {});
    };
    const onErr = (e: ErrorEvent) => send(e.message, e.error?.stack);
    const onRej = (e: PromiseRejectionEvent) => send(`Promise: ${e.reason?.message || String(e.reason)}`, e.reason?.stack);
    window.addEventListener("error", onErr);
    window.addEventListener("unhandledrejection", onRej);
    return () => { window.removeEventListener("error", onErr); window.removeEventListener("unhandledrejection", onRej); };
  }, []);

  const active = (href: string) => path === href || path.startsWith(href + "/");
  const current = NAV.find((n) => active(n.href));

  return (
    <div className="flex h-full bg-ink-950 text-grok-text">
      {/* Sidebar desktop */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-ink-700 bg-ink-900 md:flex">
        <Link href="/dashboard" className="flex items-center gap-3 px-5 py-5">
          <Logo size={34} />
          <div className="leading-tight">
            <p className="text-[15px] font-semibold tracking-tight">WlcBot</p>
            <p className="text-xs text-grok-muted">Vendas com IA</p>
          </div>
        </Link>
        <nav className="flex-1 space-y-1 px-3 py-2" aria-label="Menu principal">
          {NAV.map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={active(href) ? "page" : undefined}
              className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                active(href)
                  ? "bg-grok-accent/10 text-grok-accent"
                  : "text-grok-muted hover:bg-ink-800 hover:text-grok-text"
              }`}
            >
              <Icon className="h-[18px] w-[18px]" />
              {label}
            </Link>
          ))}
        </nav>
        <div className="m-3 rounded-xl border border-ink-700 bg-ink-800/60 p-3 text-xs text-grok-muted">
          <span className="mr-2 inline-block h-2 w-2 rounded-full bg-grok-accent align-middle" />
          Sistema operando
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar mobile */}
        <header className="flex items-center justify-between border-b border-ink-700 bg-ink-900/90 px-4 py-3 backdrop-blur md:hidden">
          <Link href="/dashboard" className="flex items-center gap-2">
            <Logo size={28} />
            <span className="text-sm font-semibold">{title || current?.label || "WlcBot"}</span>
          </Link>
          <Link
            href="/n8n"
            aria-label="Fluxo"
            className="rounded-lg p-2 text-grok-muted hover:bg-ink-800 hover:text-grok-text"
          >
            <IconFlow className="h-5 w-5" />
          </Link>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {children}
          <footer className="border-t border-ink-700 px-4 py-5 text-xs text-grok-muted md:px-8">
            <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p>© {new Date().getFullYear()} WlcBot · Vendas automatizadas com IA no Telegram</p>
              <nav className="flex gap-4" aria-label="Rodapé">
                <Link href="/check" className="hover:text-grok-text">Status</Link>
                <Link href="/log" className="hover:text-grok-text">Logs</Link>
                <Link href="/configurar" className="hover:text-grok-text">Configurar</Link>
              </nav>
            </div>
          </footer>
        </div>

        {/* Bottom nav mobile */}
        <nav
          className="grid grid-cols-5 border-t border-ink-700 bg-ink-900 pb-[env(safe-area-inset-bottom)] md:hidden"
          aria-label="Menu principal"
        >
          {MOBILE.map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={active(href) ? "page" : undefined}
              className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${
                active(href) ? "text-grok-accent" : "text-grok-muted"
              }`}
            >
              <Icon className="h-5 w-5" />
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
