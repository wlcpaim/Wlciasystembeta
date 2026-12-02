"use client";

import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { IconClose } from "@/components/icons";

const SIZES = { md: "md:max-w-2xl", lg: "md:max-w-4xl", xl: "md:max-w-6xl" } as const;

function useCloseToDashboard() {
  const router = useRouter();
  return useCallback(() => router.push("/dashboard"), [router]);
}

function useEscape(close: () => void, ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    ref.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [close, ref]);
}

/** Janela sobre o dashboard (folha inferior no celular, centralizada no desktop) */
export function Modal({
  title,
  subtitle,
  size = "lg",
  flush = false,
  children,
}: {
  title: string;
  subtitle?: string;
  size?: keyof typeof SIZES;
  /** sem rolagem/padding próprios: o conteúdo controla o próprio layout */
  flush?: boolean;
  children: ReactNode;
}) {
  const close = useCloseToDashboard();
  const ref = useRef<HTMLDivElement>(null);
  useEscape(close, ref);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6">
      <div className="animate-fade absolute inset-0 bg-black/65 backdrop-blur-sm" onClick={close} />
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`animate-sheet relative flex h-[94dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-ink-700 bg-ink-950 shadow-2xl outline-none md:h-[88vh] md:rounded-3xl ${SIZES[size]}`}
      >
        <header className="flex items-center justify-between gap-3 border-b border-ink-700 bg-ink-900 px-5 py-4">
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold tracking-tight sm:text-lg">{title}</h1>
            {subtitle && <p className="truncate text-xs text-grok-muted sm:text-sm">{subtitle}</p>}
          </div>
          <button
            onClick={close}
            aria-label="Fechar e voltar ao dashboard"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-ink-600 text-grok-muted transition-colors hover:bg-ink-800 hover:text-grok-text"
          >
            <IconClose className="h-4 w-4" />
          </button>
        </header>
        <div className={`min-h-0 flex-1 ${flush ? "overflow-hidden" : "overflow-y-auto overscroll-contain"}`}>
          {children}
        </div>
      </div>
    </div>
  );
}

/** Tela cheia (ex.: editor de fluxo). O botão Voltar fica dentro do conteúdo. */
export function FullScreen({ children, label }: { children: ReactNode; label: string }) {
  const close = useCloseToDashboard();
  const ref = useRef<HTMLDivElement>(null);
  useEscape(close, ref);
  return (
    <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label} className="animate-fade fixed inset-0 z-50 bg-ink-950 outline-none">
      {children}
    </div>
  );
}
