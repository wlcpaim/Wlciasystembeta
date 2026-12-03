"use client";

import { useEffect, useRef, useState } from "react";
import { Cenario, type CenarioData, type Scene } from "./engine";

const POLL_MS = 3000;
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function CenarioView() {
  const box = useRef<HTMLDivElement>(null);
  const [revenue, setRevenue] = useState<number | null>(null);
  const [shown, setShown] = useState(0);
  const from = useRef(0);

  // cena + dados reais (pausa com a aba oculta)
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let eng: Cenario | null = null;
    let ctrl: AbortController | null = null;

    const poll = async () => {
      if (stopped) return;
      let next = POLL_MS;
      try {
        ctrl = new AbortController();
        const res = await fetch("/api/cenario", { cache: "no-store", signal: ctrl.signal });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as CenarioData;
        eng?.update(data);
        setRevenue(data.revenue);
      } catch (e) {
        if (stopped || (e instanceof DOMException && e.name === "AbortError")) return;
        next = 8000;
      }
      if (!stopped) timer = setTimeout(poll, next);
    };

    const onVis = () => {
      clearTimeout(timer);
      if (document.hidden) ctrl?.abort();
      else poll();
    };

    (async () => {
      try {
        const res = await fetch("/cenario/scene-data.json");
        const scene = (await res.json()) as Scene;
        if (stopped) return;
        eng = new Cenario(el, scene);
        document.addEventListener("visibilitychange", onVis);
        poll();
      } catch (e) {
        console.error("cenario:", e);
      }
    })();

    return () => {
      stopped = true;
      clearTimeout(timer);
      ctrl?.abort();
      document.removeEventListener("visibilitychange", onVis);
      eng?.destroy();
    };
  }, []);

  // contagem suave da receita
  useEffect(() => {
    if (revenue === null) return;
    const a = from.current;
    const b = revenue;
    const t0 = performance.now();
    let raf = 0;
    const run = (t: number) => {
      const p = Math.min(1, (t - t0) / 900);
      const v = a + (b - a) * (1 - Math.pow(1 - p, 3));
      setShown(v);
      from.current = v;
      if (p < 1) raf = requestAnimationFrame(run);
    };
    raf = requestAnimationFrame(run);
    return () => cancelAnimationFrame(raf);
  }, [revenue]);

  return (
    <main className="fixed inset-0 bg-[#b9714a]">
      <div ref={box} className="absolute inset-0" aria-label="Escritório virtual WLC IA" />
      <header
        className="pointer-events-none absolute inset-x-0 top-0 flex justify-center px-3"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 10px)" }}
      >
        <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-black/45 px-4 py-2 shadow-[0_8px_30px_rgba(0,0,0,0.35)] backdrop-blur-xl">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-300/30">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 17l6-6 4 4 8-8" />
              <path d="M15 7h6v6" />
            </svg>
          </span>
          <div className="leading-tight">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/55">
              <i className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              Receita
            </div>
            <div className="text-[20px] font-bold tabular-nums tracking-tight text-white">
              {revenue === null ? "—" : brl.format(shown)}
            </div>
          </div>
        </div>
      </header>
    </main>
  );
}
