"use client";

import { useCallback, useEffect, useState } from "react";

type Cfg = { channelId: string; title: string; sales: boolean; funnel: boolean };
type Detected = { id: string; title: string; at: string };

const input = "w-full rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-grok-text focus:border-grok-accent focus:outline-none";

function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button onClick={() => onChange(!on)} role="switch" aria-checked={on} className="flex w-full items-center justify-between gap-3 rounded-lg border border-ink-700 bg-ink-950 px-3 py-2.5 text-left text-sm text-grok-text">
      <span>
        {label}
        {hint && <span className="block text-[11px] text-grok-muted">{hint}</span>}
      </span>
      <span className={`relative h-5 w-9 shrink-0 rounded-full transition ${on ? "bg-grok-accent" : "bg-ink-700"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
      </span>
    </button>
  );
}

/** Canal de registro: HD de mídia + livro-caixa de vendas (por robô selecionado no painel) */
export function RegistryPanel({ onChange }: { onChange?: () => void }) {
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [detected, setDetected] = useState<Detected[]>([]);
  const [channel, setChannel] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await fetch("/api/registry", { cache: "no-store" }).then((r) => r.json());
      if (d.ok) { setCfg(d.cfg); setDetected(d.detected || []); }
    } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function call(body: Record<string, unknown>) {
    setBusy(true);
    setMsg(null);
    try {
      const d = await fetch("/api/registry", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
      if (d.ok) {
        if ("cfg" in d) setCfg(d.cfg);
        if (body.action === "connect") { setChannel(""); setMsg({ ok: true, text: d.tested ? "Conectado! Mandei uma mensagem de teste no canal." : "Conectado, mas não consegui postar o teste. Confira a permissão de postar." }); onChange?.(); }
        if (body.action === "test") setMsg({ ok: true, text: "Teste enviado ao canal ✓" });
        if (body.action === "disconnect") setMsg({ ok: true, text: "Canal desconectado." });
      } else setMsg({ ok: false, text: d.error || "Falha." });
    } catch {
      setMsg({ ok: false, text: "Falha de rede." });
    }
    setBusy(false);
  }

  if (!loaded) return null;

  return (
    <section className="space-y-3 rounded-2xl border border-ink-700 bg-ink-900 p-4">
      <div>
        <h2 className="text-sm font-medium text-grok-text">Canal de registro</h2>
        <p className="mt-0.5 text-xs text-grok-muted">
          Funciona como HD da mídia e como registro de vendas. Crie um canal, adicione o bot como <b>administrador</b> (com permissão de postar) e conecte aqui.
        </p>
      </div>

      {cfg ? (
        <>
          <div className="rounded-lg border border-emerald-700/40 bg-emerald-900/20 px-3 py-2 text-xs text-emerald-300">
            Conectado a <b>{cfg.title}</b>
          </div>
          <Toggle on={cfg.sales} onChange={(v) => call({ action: "settings", sales: v })} label="Registrar pagamentos aprovados" hint="📋 REGISTRO ✅ Pagamento Aprovado! com dados do cliente, plano, valor e campanha" />
          <Toggle on={cfg.funnel} onChange={(v) => call({ action: "settings", funnel: v })} label="Registrar funil" hint="Novo lead e Pix gerado" />
          <div className="flex gap-2">
            <button onClick={() => call({ action: "test" })} disabled={busy} className="rounded-lg border border-ink-700 px-3 py-1.5 text-xs text-grok-text disabled:opacity-50">Enviar teste</button>
            <button onClick={() => call({ action: "disconnect" })} disabled={busy} className="rounded-lg border border-ink-700 px-3 py-1.5 text-xs text-red-400 disabled:opacity-50">Desconectar</button>
          </div>
          <div className="rounded-lg border border-ink-700 bg-ink-950 p-3 text-xs text-grok-muted">
            <p className="mb-1 font-medium text-grok-text">Como adicionar mídia pelo canal</p>
            <p>Poste a foto/vídeo no canal. A 1ª linha da legenda define o cadastro:</p>
            <pre className="mt-1 whitespace-pre-wrap rounded bg-ink-900 p-2 text-[11px] text-grok-text">{"#hot p5 Danoninho\nLegenda que o lead vai ver (opcional)"}</pre>
            <p className="mt-1">Categoria: <code>#hot</code> <code>#mkt</code> <code>#linkhot</code> <code>#freefire</code> · Prioridade: <code>p1</code> a <code>p10</code> · o resto da 1ª linha é o label. Sem tags: vai para a categoria padrão do robô, prioridade 5. Editou a legenda? A mídia atualiza sozinha. O bot reage com 👍 quando registra.</p>
          </div>
        </>
      ) : (
        <>
          {detected.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs text-grok-muted">Canais onde o bot virou admin:</p>
              {detected.map((d) => (
                <button key={d.id} disabled={busy} onClick={() => call({ action: "connect", channel: d.id })} className="flex w-full items-center justify-between rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-left text-sm text-grok-text disabled:opacity-50">
                  {d.title}
                  <span className="text-xs text-grok-accent">Conectar</span>
                </button>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <input value={channel} onChange={(e) => setChannel(e.target.value)} placeholder="@canal ou ID (-100…)" className={input} />
            <button onClick={() => call({ action: "connect", channel })} disabled={busy || !channel.trim()} className="shrink-0 rounded-lg bg-grok-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
              {busy ? "…" : "Conectar"}
            </button>
          </div>
        </>
      )}
      {msg && <p className={`text-xs ${msg.ok ? "text-emerald-400" : "text-red-400"}`}>{msg.text}</p>}
    </section>
  );
}
