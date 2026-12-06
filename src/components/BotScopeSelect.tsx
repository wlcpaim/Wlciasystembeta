"use client";

import { useEffect, useState } from "react";

type B = { id: string; name: string; isActive: boolean; isPrimary?: boolean };

/** Escolhe qual robô está sendo configurado (cada um tem seu contêiner). Recarrega a página ao trocar. */
export function BotScopeSelect() {
  const [bots, setBots] = useState<B[]>([]);
  const [cur, setCur] = useState("");

  useEffect(() => {
    const m = document.cookie.match(/(?:^|; )wlc_bot=([^;]*)/);
    setCur(m ? decodeURIComponent(m[1]) : "");
    fetch("/api/telegram/bots", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => d.ok && setBots(d.bots))
      .catch(() => {});
  }, []);

  if (bots.length < 2) return null;
  const options = bots.filter((b) => !b.isPrimary);
  const primary = bots.find((b) => b.isPrimary);

  function pick(v: string) {
    document.cookie = `wlc_bot=${encodeURIComponent(v)}; path=/; max-age=31536000; samesite=lax`;
    document.cookie = "wlc_flow=; path=/; max-age=0; samesite=lax"; // fluxo pertence ao robô
    location.reload();
  }

  return (
    <label className="mb-2 flex items-center gap-2 text-sm text-grok-muted">
      Robô
      <select
        value={cur}
        onChange={(e) => pick(e.target.value)}
        className="flex-1 rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-grok-text"
      >
        <option value="">{primary ? primary.name : "Principal"}</option>
        {options.map((b) => (
          <option key={b.id} value={b.id}>{b.name}</option>
        ))}
      </select>
    </label>
  );
}
