"use client";

import type { CSSProperties } from "react";
import { STATE_COLOR } from "./engine";
import { STATE_LABEL, type AgentInfo, type OfficeStats } from "./types";
import type { FeedStatus } from "./useOfficeFeed";

const PANEL: CSSProperties = {
  background: "rgba(8,14,24,0.82)",
  border: "2px solid #2b4466",
  boxShadow: "0 2px 0 #050a12",
  borderRadius: 4,
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
};

function overall(status: FeedStatus, botCount: number | null, s: OfficeStats): { text: string; color: string } {
  if (status === "offline") return { text: "Reconectando…", color: "#f59e0b" };
  if (status === "loading" || botCount === null) return { text: "Abrindo o escritório…", color: "#9fb3cc" };
  if (botCount === 0) return { text: "Nenhum agente configurado", color: "#9ca3af" };
  if (s.inService > 0) return { text: "Escritório em atendimento", color: "#38bdf8" };
  return { text: "Aguardando novos leads", color: "#4ade80" };
}

function ago(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}min`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

export function OfficeHud(props: {
  stats: OfficeStats;
  status: FeedStatus;
  botCount: number | null;
  selected: AgentInfo | null;
  onClose: () => void;
}) {
  const { stats, status, botCount, selected, onClose } = props;
  const o = overall(status, botCount, stats);
  return (
    <>
      <div
        className="pointer-events-none absolute left-0 right-0 top-0 flex flex-col gap-1.5 px-2"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 8px)" }}
      >
        <div className="flex items-center justify-between gap-2 px-2 py-1" style={PANEL}>
          <span className="text-[11px] font-bold tracking-wider text-[#38e8c6]">WLC IA</span>
          <span className="flex items-center gap-1.5 text-[10px] text-[#d6e2f0]">
            <i className="inline-block h-2 w-2" style={{ background: o.color }} />
            {o.text}
          </span>
        </div>
        <div className="flex gap-1.5 text-[10px] text-[#d6e2f0]">
          <Chip label="Em atendimento" value={String(stats.inService)} />
          <Chip label="Agentes livres" value={`${stats.available}/${stats.total}`} />
          <Chip label="Concluídos" value={String(stats.completed)} />
        </div>
      </div>

      {selected && (
        <div
          className="absolute inset-x-2 z-10 p-2.5 text-[11px] text-[#d6e2f0]"
          style={{ ...PANEL, bottom: "calc(env(safe-area-inset-bottom, 0px) + 10px)" }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-[12px] font-bold text-white">{selected.name}</div>
              <div className="truncate text-[10px] text-[#8aa0bb]">{selected.username ? `@${selected.username}` : "agente"}</div>
            </div>
            <button
              onClick={onClose}
              aria-label="Fechar"
              className="px-2 text-[14px] leading-none text-[#8aa0bb]"
            >
              ×
            </button>
          </div>
          <div className="mt-1.5 flex items-center gap-1.5">
            <i className="inline-block h-2 w-2" style={{ background: STATE_COLOR[selected.state] }} />
            <span>{STATE_LABEL[selected.state]}</span>
            <span className="ml-auto text-[#8aa0bb]">leads: {selected.leads} · concluídos: {selected.completed}</span>
          </div>
          <div className="mt-2 border-t border-[#2b4466] pt-1.5">
            {selected.recent.length === 0 ? (
              <div className="text-[#8aa0bb]">Nenhum atendimento ainda.</div>
            ) : (
              selected.recent.map((r) => (
                <div key={r.leadId} className="flex justify-between gap-2 py-0.5">
                  <span>{r.alias}</span>
                  <span className="truncate text-[#8aa0bb]">{r.stage}</span>
                  <span className="text-[#8aa0bb]">{ago(r.lastMessageAt)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </>
  );
}

function Chip({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-1 items-center justify-between gap-1 px-2 py-1" style={PANEL}>
      <span className="truncate text-[#8aa0bb]">{label}</span>
      <span className="font-bold text-white">{value}</span>
    </div>
  );
}
