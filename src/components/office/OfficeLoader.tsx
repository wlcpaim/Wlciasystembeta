"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { LoadState } from "./assets";

const PANEL: CSSProperties = {
  background: "rgba(8,14,24,0.92)",
  border: "2px solid #2b4466",
  borderRadius: 4,
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
};

/** Tela de preload: só libera o escritório quando tudo carregou; se algo falhar, mostra o erro. */
export function OfficeLoader(props: { load: LoadState | null; ready: boolean; onRetry: () => void }) {
  const { load, ready, onRetry } = props;
  const [gone, setGone] = useState(false);

  useEffect(() => {
    if (!ready) {
      setGone(false);
      return;
    }
    const t = setTimeout(() => setGone(true), 450);
    return () => clearTimeout(t);
  }, [ready]);

  if (gone) return null;

  const failed = load?.items.filter((i) => i.status === "error") ?? [];
  const hasError = failed.length > 0;
  const total = load?.total ?? 0;
  const pct = total ? Math.round(((load?.done ?? 0) / total) * 100) : 0;
  const title = hasError
    ? "Falha ao carregar o escritório"
    : load?.phase === "ready"
      ? "Conectando aos agentes…"
      : "Carregando o escritório…";

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-[#05080d] px-4"
      style={{ opacity: ready ? 0 : 1, transition: "opacity 0.4s", pointerEvents: ready ? "none" : "auto" }}
    >
      <div className="w-full max-w-sm p-3 text-[11px] text-[#d6e2f0]" style={PANEL}>
        <div className="mb-2 text-[12px] font-bold" style={{ color: hasError ? "#f87171" : "#38e8c6" }}>
          {title}
        </div>
        <div className="h-2 w-full overflow-hidden bg-[#111a28]">
          <div
            className="h-full"
            style={{ width: `${hasError ? 100 : pct}%`, background: hasError ? "#f87171" : "#38e8c6", transition: "width 0.2s" }}
          />
        </div>
        <div className="mt-1 text-[10px] text-[#8aa0bb]">
          {load?.done ?? 0}/{total} itens
        </div>
        {hasError && (
          <div className="mt-2 space-y-1.5 border-t border-[#2b4466] pt-2">
            {failed.map((f) => (
              <div key={f.name}>
                <div className="font-bold text-[#f87171]">
                  {f.label}: {f.error}
                </div>
                <div className="break-all text-[10px] text-[#8aa0bb]">{f.url}</div>
              </div>
            ))}
            <button
              onClick={onRetry}
              className="mt-1 w-full border border-[#2b4466] py-1.5 text-[11px] font-bold text-white active:bg-[#1a2a42]"
            >
              Tentar novamente
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
