"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { OfficeEngine } from "./engine";
import { OfficeHud } from "./OfficeHud";
import { OfficeLoader } from "./OfficeLoader";
import type { LoadState } from "./assets";
import { useOfficeFeed } from "./useOfficeFeed";
import type { AgentInfo, OfficeStats } from "./types";

const EMPTY: OfficeStats = { inService: 0, available: 0, total: 0, completed: 0 };

export function OfficeView() {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<OfficeEngine | null>(null);
  const [stats, setStats] = useState<OfficeStats>(EMPTY);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [info, setInfo] = useState<AgentInfo | null>(null);
  const [load, setLoad] = useState<LoadState | null>(null);
  const { status, botCount } = useOfficeFeed(engine);

  useEffect(() => {
    const cv = canvas.current;
    const box = wrap.current;
    if (!cv || !box) return;
    const eng = new OfficeEngine(cv, setStats, setLoad);
    engine.current = eng;
    const fit = () => eng.resize(box.clientWidth, box.clientHeight, Math.min(window.devicePixelRatio || 1, 3));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    eng.start();
    const onVis = () => (document.hidden ? eng.stop() : eng.start());
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      ro.disconnect();
      eng.stop();
      engine.current = null;
    };
  }, []);

  useEffect(() => {
    engine.current?.select(selectedId);
    if (!selectedId) {
      setInfo(null);
      return;
    }
    const refresh = () => setInfo(engine.current?.getAgentInfo(selectedId) ?? null);
    refresh();
    const iv = setInterval(refresh, 700);
    return () => clearInterval(iv);
  }, [selectedId]);

  const onTap = useCallback((e: ReactPointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const id = engine.current?.pickAgent(e.clientX - r.left, e.clientY - r.top) ?? null;
    setSelectedId((cur) => (id && id !== cur ? id : null));
  }, []);

  return (
    <main className="fixed inset-0 flex items-center justify-center bg-[#05080d]">
      <div
        ref={wrap}
        className="relative overflow-hidden"
        style={{ width: "min(100vw, calc(100dvh * 9 / 16))", height: "100dvh" }}
      >
        <canvas
          ref={canvas}
          onPointerUp={onTap}
          className="absolute inset-0 h-full w-full touch-manipulation"
         
          aria-label="Escritório virtual de agentes de IA"
        />
        <OfficeHud stats={stats} status={status} botCount={botCount} selected={info} onClose={() => setSelectedId(null)} />
        <OfficeLoader load={load} ready={load?.phase === "ready" && status !== "loading"} onRetry={() => engine.current?.retry()} />
      </div>
    </main>
  );
}
