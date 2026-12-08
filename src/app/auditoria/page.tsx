"use client";
import { useCallback, useEffect, useState, type CSSProperties } from "react";

type Finding = { code: string; severidade: string; motor: string; lead?: string; turno?: number; mensagem: string; sugestao: string };

export default function AuditoriaPage() {
  const [hours, setHours] = useState(24);
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    setErr("");
    try {
      const r = await fetch(`/api/trace?format=json&hours=${hours}`, { cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setData(await r.json());
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [hours]);

  useEffect(() => { load(); }, [load]);

  const clear = async () => {
    if (!confirm("Zerar o log de auditoria e começar uma nova rodada de testes?")) return;
    await fetch("/api/trace", { method: "DELETE" });
    load();
  };

  const t = data?.totais;
  const finds: Finding[] = data?.diagnostico || [];
  const btn: CSSProperties = { padding: "10px 16px", borderRadius: 8, border: "1px solid #444", background: "#1b1b1b", color: "#eee", cursor: "pointer", textDecoration: "none", fontSize: 14 };

  return (
    <main style={{ maxWidth: 900, margin: "0 auto", padding: 16, color: "#eee", background: "#111", minHeight: "100vh", fontFamily: "system-ui, sans-serif" }}>
      <h1 style={{ fontSize: 20 }}>Auditoria dos motores</h1>
      <p style={{ color: "#aaa", fontSize: 14 }}>Registra cada passo após o /start. Faça os testes, baixe o JSON e envie para ajustar.</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "12px 0" }}>
        <a style={{ ...btn, background: "#0a5", borderColor: "#0a5" }} href={`/api/trace?format=json&download=1&hours=${hours}`}>Baixar JSON</a>
        <button style={btn} onClick={load} disabled={busy}>{busy ? "Atualizando…" : "Atualizar"}</button>
        <button style={btn} onClick={clear}>Zerar log (nova rodada)</button>
        <select style={btn} value={hours} onChange={(e) => setHours(Number(e.target.value))}>
          {[1, 6, 24, 72, 168].map((h) => <option key={h} value={h}>últimas {h}h</option>)}
        </select>
      </div>
      {err && <p style={{ color: "#f66" }}>Erro: {err}</p>}
      {t && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 8, margin: "12px 0" }}>
          {[["Eventos", t.eventos], ["Leads", t.leads], ["/start", t.sessoes_start], ["Falhas", t.falhas], ["Achados", t.achados]].map(([k, v]) => (
            <div key={String(k)} style={{ background: "#1b1b1b", borderRadius: 8, padding: 12 }}>
              <div style={{ color: "#aaa", fontSize: 12 }}>{k}</div>
              <div style={{ fontSize: 22 }}>{String(v)}</div>
            </div>
          ))}
        </div>
      )}
      {finds.length > 0 && <h2 style={{ fontSize: 16 }}>Problemas encontrados</h2>}
      {finds.slice(0, 40).map((f, i) => (
        <div key={i} style={{ background: "#1b1b1b", borderLeft: `4px solid ${f.severidade === "alta" ? "#f55" : f.severidade === "media" ? "#fa0" : "#888"}`, borderRadius: 6, padding: 10, margin: "8px 0", fontSize: 14 }}>
          <b>{f.code}</b> · {f.motor}{f.turno ? ` · turno ${f.turno}` : ""}
          <div>{f.mensagem}</div>
          <div style={{ color: "#8ad" }}>→ {f.sugestao}</div>
        </div>
      ))}
      {t && t.eventos === 0 && (
        <p style={{ color: "#fa0" }}>
          Nenhum evento gravado neste período. Confira se o build 42 foi publicado e mande um /start no bot.
          {data?.status_log?.ultimo_erro_de_gravacao ? ` Erro de gravação: ${data.status_log.ultimo_erro_de_gravacao.message}` : ""}
          {data?.status_log?.tabela_ok === false ? ` Erro na tabela: ${data.status_log.erro_tabela}` : ""}
        </p>
      )}
      {data?.status_log && <p style={{ color: "#888", fontSize: 12 }}>Log: {data.status_log.total_eventos ?? "?"} eventos no banco · último: {data.status_log.ultimo_evento || "—"} · conversas no JSON: {Array.isArray(data.historico_conversas) ? data.historico_conversas.length : 0}</p>}
      {t && finds.length === 0 && <p style={{ color: "#6c6" }}>Nenhum problema detectado neste período.</p>}
    </main>
  );
}
