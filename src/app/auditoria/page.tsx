"use client";

import { useEffect, useState } from "react";
import AppShell from "@/components/layout/AppShell";

export default function AuditoriaPage() {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/trace?hours=24&limit=50")
      .then((r) => r.json())
      .then(setData)
      .catch((e) => setErr(String(e)));
  }, []);

  const t = data?.resumo || data;
  const finds = Array.isArray(data?.achados) ? data.achados : [];

  return (
    <AppShell title="Auditoria" subtitle="Diagnóstico e eventos recentes">
      {err && <p style={{ color: "#fca5a5" }}>{err}</p>}
      <div className="card" style={{ marginBottom: 12 }}>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>Status</div>
        <pre style={{ margin: 0, whiteSpace: "pre-wrap", fontSize: 12, color: "var(--text-muted)" }}>
          {data ? JSON.stringify(data?.status_log || data?.overall || data, null, 2) : "Carregando…"}
        </pre>
      </div>
      {finds.map((f: any, i: number) => (
        <div key={i} className="card" style={{ marginBottom: 8 }}>
          <div style={{ fontWeight: 600 }}>{f.titulo || f.area || "Achado"}</div>
          <div style={{ color: "var(--text-muted)", fontSize: 13 }}>{f.problema || f.message}</div>
          {f.sugestao && <div style={{ color: "#93c5fd", fontSize: 13, marginTop: 4 }}>→ {f.sugestao}</div>}
        </div>
      ))}
      {t && t.eventos === 0 && (
        <p style={{ color: "#fcd34d" }}>Nenhum evento gravado neste período.</p>
      )}
    </AppShell>
  );
}
