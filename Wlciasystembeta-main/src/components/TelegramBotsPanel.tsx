"use client";

import { useCallback, useEffect, useState } from "react";

type BotCard = {
  id: string;
  name: string;
  username: string | null;
  isActive: boolean;
  tokenConfigured: boolean;
  createdAt: string;
};

export function TelegramBotsPanel() {
  const [bots, setBots] = useState<BotCard[]>([]);
  const [token, setToken] = useState("");
  const [name, setName] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/telegram/bots", { cache: "no-store" });
    const data = await res.json();
    if (data.ok) setBots(data.bots);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function addBot() {
    if (!token.trim()) return;
    setBusy(true); setStatus("Validando token...");
    try {
      const res = await fetch("/api/telegram/validate", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.trim(), name: name.trim(), multi: true }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) { setStatus(data.error || "Não foi possível validar o token."); return; }
      setToken(""); setName("");
      setStatus(`Conectado: ${data.bot.username ? `@${data.bot.username}` : data.bot.first_name}`);
      await load();
    } catch { setStatus("Falha de rede ao validar o token."); }
    finally { setBusy(false); }
  }

  async function activateWebhook(botId: string) {
    setBusy(true); setStatus("Configurando webhook...");
    try {
      const res = await fetch("/api/telegram/bots/webhook", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ botId }),
      });
      const data = await res.json();
      setStatus(data.ok ? `Webhook ativo: ${data.webhookUrl}` : data.error || "Falha no webhook.");
    } catch { setStatus("Falha de rede ao configurar webhook."); }
    finally { setBusy(false); }
  }

  async function updateBot(bot: BotCard, patch: { isActive?: boolean; name?: string }) {
    const res = await fetch("/api/telegram/bots", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: bot.id, ...patch }) });
    const data = await res.json();
    if (!data.ok) setStatus(data.error || "Falha ao atualizar bot.");
    await load();
  }

  async function deleteBot(bot: BotCard) {
    if (!window.confirm(`Remover ${bot.name}?`)) return;
    const res = await fetch("/api/telegram/bots", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: bot.id }) });
    const data = await res.json();
    setStatus(data.ok ? "Bot removido." : data.error || "Falha ao remover bot.");
    await load();
  }

  return <section className="rounded-xl border border-grok-border bg-grok-surface p-4">
    <div className="mb-3"><h2 className="text-sm font-medium text-grok-text">Bots Telegram</h2><p className="text-xs text-grok-muted">Cada bot possui token, webhook e sessão de conversa separados. Os presets existentes continuam compartilhados.</p></div>
    <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
      <input value={name} onChange={e => setName(e.target.value)} placeholder="Nome do card (opcional)" className="min-w-0 rounded-lg border border-grok-border bg-grok-bg px-3 py-2 text-sm text-grok-text" />
      <input type="password" value={token} onChange={e => setToken(e.target.value)} placeholder="Token do BotFather" autoComplete="new-password" className="min-w-0 rounded-lg border border-grok-border bg-grok-bg px-3 py-2 text-sm text-grok-text" />
      <button onClick={addBot} disabled={busy || !token.trim()} className="rounded-lg bg-grok-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50">Adicionar bot</button>
    </div>
    {status && <p className="mt-2 break-all text-xs text-grok-muted">{status}</p>}
    <div className="mt-4 space-y-2">
      {bots.map(bot => <article key={bot.id} className="rounded-lg border border-grok-border bg-grok-bg p-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0"><p className="truncate text-sm font-medium text-grok-text">{bot.name}</p><p className="text-xs text-grok-muted">{bot.username ? `@${bot.username}` : "Bot Telegram"} · {bot.isActive ? "Ativo" : "Desativado"}</p></div><span className="text-[11px] text-grok-muted">Token protegido</span></div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button onClick={() => activateWebhook(bot.id)} disabled={busy || !bot.isActive} className="rounded-md border border-grok-accent px-3 py-1.5 text-xs text-grok-accent disabled:opacity-40">Ativar webhook</button>
          <button onClick={() => updateBot(bot, { isActive: !bot.isActive })} disabled={busy} className="rounded-md border border-grok-border px-3 py-1.5 text-xs text-grok-text">{bot.isActive ? "Desativar" : "Ativar"}</button>
          <button onClick={() => deleteBot(bot)} disabled={busy} className="rounded-md border border-red-500/40 px-3 py-1.5 text-xs text-red-400">Remover</button>
        </div>
      </article>)}
      {bots.length === 0 && <p className="py-3 text-center text-xs text-grok-muted">Nenhum bot cadastrado.</p>}
    </div>
  </section>;
}
