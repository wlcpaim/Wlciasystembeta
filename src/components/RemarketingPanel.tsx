"use client";

import { useEffect, useState } from "react";

type Cfg = {
  enabled: boolean; timeoutMin: number; loop: boolean; intervalMin: number;
  autoDelete: boolean; deleteAfterMin: number; messages: string[];
};
const input = "w-full rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-grok-text focus:border-grok-accent focus:outline-none";

/** minutos <-> valor + unidade (min/h) */
function TimeField({ label, min, onChange }: { label: string; min: number; onChange: (m: number) => void }) {
  const hours = min >= 60 && min % 60 === 0;
  const [unit, setUnit] = useState<"min" | "h">(hours ? "h" : "min");
  const val = unit === "h" ? min / 60 : min;
  return (
    <div>
      <label className="mb-1 block text-xs text-grok-muted">{label}</label>
      <div className="flex gap-2">
        <input type="number" min={1} value={val} onChange={(e) => onChange(Math.max(1, Math.round((parseFloat(e.target.value) || 1) * (unit === "h" ? 60 : 1))))} className={input} />
        <select value={unit} onChange={(e) => setUnit(e.target.value as "min" | "h")} className="rounded-lg border border-ink-700 bg-ink-950 px-2 text-sm text-grok-text">
          <option value="min">min</option>
          <option value="h">horas</option>
        </select>
      </div>
    </div>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button onClick={() => onChange(!on)} role="switch" aria-checked={on} className="flex w-full items-center justify-between rounded-lg border border-ink-700 bg-ink-950 px-3 py-2.5 text-sm text-grok-text">
      {label}
      <span className={`relative h-5 w-9 rounded-full transition ${on ? "bg-grok-accent" : "bg-ink-700"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
      </span>
    </button>
  );
}

type LastRun = { at: string; sent: number; deleted: number; checked: number; enabledScopes: number; failed: number; errors: string[] };

function RunStatus({ lastRun, serverNow }: { lastRun: LastRun | null; serverNow: number }) {
  if (!lastRun) {
    return <p className="rounded-lg border border-red-700/40 bg-red-900/20 px-3 py-2 text-xs text-red-300">Nenhum ciclo de remarketing rodou ainda. Faça o deploy com o Cron Trigger (custom-worker.ts) ou chame /api/cron/tick.</p>;
  }
  const ageS = Math.max(0, Math.round((serverNow - new Date(lastRun.at).getTime()) / 1000));
  const stale = ageS > 180;
  const when = ageS < 90 ? `${ageS}s` : `${Math.round(ageS / 60)} min`;
  return (
    <div className={`rounded-lg border px-3 py-2 text-xs ${stale ? "border-red-700/40 bg-red-900/20 text-red-300" : "border-emerald-700/40 bg-emerald-900/20 text-emerald-300"}`}>
      {stale ? `⚠ Último ciclo há ${when} — o cron parou de chamar o remarketing.` : `Cron ativo · último ciclo há ${when}`}
      <span className="block text-[11px] opacity-80">
        {lastRun.enabledScopes === 0 ? "Nenhum robô/fluxo com remarketing ligado no último ciclo." : `${lastRun.checked} lead(s) analisado(s) · ${lastRun.sent} enviada(s)${lastRun.failed ? ` · ${lastRun.failed} falha(s)` : ""}`}
        {lastRun.errors?.length ? ` · ${lastRun.errors[0]}` : ""}
      </span>
    </div>
  );
}

const fmt = (m: number) => (m >= 60 && m % 60 === 0 ? `${m / 60} h` : `${m} min`);

export function RemarketingPanel() {
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const [lastRun, setLastRun] = useState<LastRun | null>(null);
  const [serverNow, setServerNow] = useState(Date.now());

  useEffect(() => {
    fetch("/api/remarketing", { cache: "no-store" }).then((r) => r.json()).then((d) => { if (d.ok) { setCfg(d.cfg); setText((d.cfg.messages || []).join("\n")); setLastRun(d.lastRun || null); setServerNow(d.serverNow || Date.now()); } }).catch(() => {});
  }, []);
  if (!cfg) return <p className="text-xs text-grok-muted">Carregando…</p>;
  const set = (p: Partial<Cfg>) => setCfg((c) => (c ? { ...c, ...p } : c));
  const bad = cfg.loop && cfg.autoDelete && cfg.deleteAfterMin >= cfg.intervalMin;

  async function save() {
    try {
      const d = await fetch("/api/remarketing", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...cfg, messages: text.split("\n").map((l) => l.trim()).filter(Boolean) }) }).then((r) => r.json());
      if (d.ok) { setCfg(d.cfg); setMsg("Salvo ✓"); } else setMsg(d.error || "Falha ao salvar.");
    } catch { setMsg("Falha de rede."); }
  }

  const summary = !cfg.enabled ? "Remarketing desligado."
    : `Envia após ${fmt(cfg.timeoutMin)} sem resposta${cfg.loop ? `, repete a cada ${fmt(cfg.intervalMin)} até o lead comprar ou bloquear o bot` : ""}${cfg.autoDelete ? ` e apaga cada mensagem ${fmt(cfg.deleteAfterMin)} depois` : ""}.`;

  return (
    <section className="space-y-3 rounded-2xl border border-ink-700 bg-ink-900 p-4">
      <h2 className="text-sm font-medium text-grok-text">Remarketing</h2>
      <RunStatus lastRun={lastRun} serverNow={serverNow} />
      <p className="text-xs text-grok-muted">{summary}</p>
      <Toggle on={cfg.enabled} onChange={(v) => set({ enabled: v })} label="Ativar remarketing" />
      <TimeField label="Timeout — tempo após a última mensagem" min={cfg.timeoutMin} onChange={(m) => set({ timeoutMin: m })} />

      <Toggle on={cfg.loop} onChange={(v) => set({ loop: v })} label="Loop (repetir)" />
      {cfg.loop && (
        <>
          <TimeField label="Repetir a cada" min={cfg.intervalMin} onChange={(m) => set({ intervalMin: m })} />
        </>
      )}

      <Toggle on={cfg.autoDelete} onChange={(v) => set({ autoDelete: v })} label="Apagar mensagem automaticamente" />
      {cfg.autoDelete && (
        <>
          <TimeField label="Apagar após enviar (ex.: 9 min com loop de 10)" min={cfg.deleteAfterMin} onChange={(m) => set({ deleteAfterMin: m })} />
          {bad && <p className="text-xs text-amber-400">Com loop, apagar deve ser antes do próximo envio. Ao salvar vira {Math.max(1, cfg.intervalMin - 1)} min.</p>}
        </>
      )}

      <div>
        <label className="mb-1 block text-xs text-grok-muted">Mensagens (uma por linha, use {"{nome}"}). Vazio = a IA escreve.</label>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} className={input} placeholder={"Oi {nome}, ainda tá por aí?"} />
      </div>
      <button onClick={save} className="rounded-lg bg-grok-accent px-4 py-2 text-sm font-medium text-white">Salvar remarketing</button>
      {msg && <p className="text-xs text-grok-muted">{msg}</p>}
      <p className="text-[11px] text-grok-muted">Roda sozinho a cada 1 min pelo Cron do Cloudflare (também aceita /api/telegram/keepalive ou /api/remarketing/run).</p>
    </section>
  );
}
