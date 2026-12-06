"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ComponentType, type ReactNode, type SVGProps } from "react";
import { Logo } from "@/components/Logo";
import {
  IconDashboard,
  IconUsers,
  IconSliders,
  IconLog,
  IconFlow,
  IconPulse,
  IconBot,
  IconSparkle,
  IconPix,
  IconImage,
  IconClose,
} from "@/components/icons";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;
type Item = { href: string; label: string; Icon: Icon };

const MAIN: Item[] = [
  { href: "/dashboard", label: "Dashboard", Icon: IconDashboard },
  { href: "/leads", label: "Leads", Icon: IconUsers },
  { href: "/log", label: "Conversas", Icon: IconLog },
  { href: "/check", label: "Status", Icon: IconPulse },
];

const AUTO: Item[] = [
  { href: "/configurar?tab=conexoes", label: "Conectar bot", Icon: IconBot },
  { href: "/configurar?tab=agentes", label: "Agentes", Icon: IconSparkle },
  { href: "/configurar?tab=planos", label: "Planos e Pix", Icon: IconPix },
  { href: "/configurar?tab=midia", label: "Mídia", Icon: IconImage },
  { href: "/configurar?tab=evolucao", label: "Logs-Chat", Icon: IconLog },
  { href: "/n8n", label: "Fluxo", Icon: IconFlow },
];

// Barra inferior do celular: 4 atalhos diretos + "Mais" (abre o menu completo)
const BOTTOM: Item[] = [
  { href: "/dashboard", label: "Home", Icon: IconDashboard },
  { href: "/leads", label: "Leads", Icon: IconUsers },
  { href: "/configurar", label: "Config", Icon: IconSliders },
  { href: "/log", label: "Logs", Icon: IconLog },
];

const ALL: Item[] = [...MAIN, { href: "/configurar", label: "Configurar", Icon: IconSliders }, { href: "/n8n", label: "Fluxo", Icon: IconFlow }];

function Tile({ href, label, Icon, onClick }: Item & { onClick?: () => void }) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className="flex items-center gap-3 rounded-2xl border border-ink-700 bg-ink-900 px-3.5 py-3 text-sm font-medium transition-colors active:bg-ink-800"
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-grok-accent/10 text-grok-accent">
        <Icon className="h-4 w-4" />
      </span>
      <span className="truncate">{label}</span>
    </Link>
  );
}

export function AppShell({ children, title }: { children: ReactNode; title?: string }) {
  const path = usePathname();
  const [menu, setMenu] = useState(false);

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

  // Fecha o menu ao trocar de rota ou ao apertar Esc
  useEffect(() => { setMenu(false); }, [path]);
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);

  const active = (href: string) => {
    const p = href.split("?")[0];
    return path === p || path.startsWith(p + "/");
  };
  const current = ALL.find((n) => active(n.href));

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
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-2" aria-label="Menu principal">
          {[
            { t: "Principal", items: [...MAIN.slice(0, 3), { href: "/configurar", label: "Configurar", Icon: IconSliders }, MAIN[3]] },
            { t: "Automações", items: AUTO },
          ].map((g) => (
            <div key={g.t} className="space-y-1">
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-grok-muted/70">{g.t}</p>
              {g.items.map(({ href, label, Icon }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={active(href) && !href.includes("?") ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                    active(href) && !href.includes("?")
                      ? "bg-grok-accent/10 text-grok-accent"
                      : "text-grok-muted hover:bg-ink-800 hover:text-grok-text"
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" />
                  {label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="m-3 rounded-xl border border-ink-700 bg-ink-800/60 p-3 text-xs text-grok-muted">
          <span className="mr-2 inline-block h-2 w-2 rounded-full bg-grok-accent align-middle" />
          Sistema operando
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar mobile compacta */}
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-ink-700 bg-ink-900/90 px-3.5 backdrop-blur md:hidden">
          <Link href="/dashboard" className="flex items-center gap-2">
            <Logo size={24} />
            <span className="text-sm font-semibold tracking-tight">{title || current?.label || "WlcBot"}</span>
          </Link>
          <Link
            href="/check"
            aria-label="Status do sistema"
            className="relative grid h-9 w-9 place-items-center rounded-xl text-grok-muted active:bg-ink-800"
          >
            <IconPulse className="h-[18px] w-[18px]" />
            <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-grok-accent" />
          </Link>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {children}
          <footer className="border-t border-ink-700 px-4 py-4 text-xs text-grok-muted md:px-8 md:py-5">
            <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p>© {new Date().getFullYear()} WlcBot · Vendas automatizadas com IA no Telegram</p>
              <nav className="hidden gap-4 sm:flex" aria-label="Rodapé">
                <Link href="/check" className="hover:text-grok-text">Status</Link>
                <Link href="/log" className="hover:text-grok-text">Logs</Link>
                <Link href="/configurar" className="hover:text-grok-text">Configurar</Link>
              </nav>
            </div>
          </footer>
        </div>

        {/* Bottom nav mobile */}
        <nav
          className="grid shrink-0 grid-cols-5 border-t border-ink-700 bg-ink-900 pb-[env(safe-area-inset-bottom)] md:hidden"
          aria-label="Menu principal"
        >
          {BOTTOM.map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={active(href) ? "page" : undefined}
              className={`flex flex-col items-center gap-0.5 py-2 text-[10.5px] font-medium ${
                active(href) ? "text-grok-accent" : "text-grok-muted"
              }`}
            >
              <Icon className="h-[22px] w-[22px]" />
              {label}
            </Link>
          ))}
          <button
            type="button"
            onClick={() => setMenu(true)}
            aria-haspopup="dialog"
            aria-expanded={menu}
            className="flex flex-col items-center gap-0.5 py-2 text-[10.5px] font-medium text-grok-muted"
          >
            <span className="grid h-[22px] w-[22px] place-items-center">
              <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <rect x="3.5" y="3.5" width="7" height="7" rx="2" /><rect x="13.5" y="3.5" width="7" height="7" rx="2" />
                <rect x="3.5" y="13.5" width="7" height="7" rx="2" /><rect x="13.5" y="13.5" width="7" height="7" rx="2" />
              </svg>
            </span>
            Mais
          </button>
        </nav>
      </div>

      {/* Menu completo (folha inferior, só mobile) */}
      {menu && (
        <div className="fixed inset-0 z-40 flex items-end md:hidden">
          <div className="animate-fade absolute inset-0 bg-black/65 backdrop-blur-sm" onClick={() => setMenu(false)} />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="animate-sheet relative max-h-[88dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl border border-ink-700 bg-ink-950 px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-3"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-ink-600" />
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Logo size={26} />
                <span className="text-[15px] font-semibold tracking-tight">WlcBot</span>
              </div>
              <button
                onClick={() => setMenu(false)}
                aria-label="Fechar menu"
                className="grid h-9 w-9 place-items-center rounded-xl border border-ink-600 text-grok-muted active:bg-ink-800"
              >
                <IconClose className="h-4 w-4" />
              </button>
            </div>

            <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-grok-muted/70">Principal</p>
            <div className="grid grid-cols-2 gap-2.5">
              {[...MAIN, { href: "/configurar", label: "Configurar", Icon: IconSliders }].map((i) => (
                <Tile key={i.href} {...i} onClick={() => setMenu(false)} />
              ))}
            </div>

            <p className="mb-2 mt-5 px-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-grok-muted/70">Automações</p>
            <div className="grid grid-cols-2 gap-2.5">
              {AUTO.map((i) => (
                <Tile key={i.href} {...i} onClick={() => setMenu(false)} />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
