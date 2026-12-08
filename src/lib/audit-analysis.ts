/**
 * Análise pura (sem banco) do log de auditoria: monta o JSON de exportação por lead → sessão (/start) → turno,
 * resume por motor e aponta problemas com sugestão de correção. Usado por /api/trace?format=json e pelos testes.
 */
import type { TraceRow } from "./trace";

export type Finding = {
  code: string;
  severidade: "alta" | "media" | "baixa";
  motor: string;
  lead?: string | null;
  sessao?: string | null;
  turno?: number | null;
  mensagem: string;
  sugestao: string;
};

const iso = (t: number) => new Date(t).toISOString();
const avg = (a: number[]) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null);
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

/** Limites de humanização/desempenho usados no diagnóstico (ajustáveis num lugar só). */
export const LIMITS = {
  startDelayMinMs: 25_000, // saudação deve sair entre ~30–60s após /start
  startDelayMaxMs: 75_000,
  startNoGreetingMs: 150_000,
  replyLatencyWarnMs: 20_000, // lead → 1º balão
  replyLatencyBadMs: 45_000,
  iaCallWarnMs: 15_000,
  apiFailRatePct: 30,
  apiSlowAvgMs: 6_000,
  rewriteRatePct: 40,
  cogRatePct: 30,
  balloonMaxChars: 220,
};

type Turn = { n: number; inicio: string; eventos: any[]; lead_texto: string | null };
type Session = {
  sessao: string;
  startId: string | null;
  inicio: string;
  fim: string;
  resumo: Record<string, unknown>;
  turnos: Turn[];
  eventos_sem_turno: any[];
};

function slim(r: TraceRow, base: number) {
  return {
    t: iso(r.t),
    mais_ms: r.t - base,
    motor: r.engine,
    etapa: r.step,
    ok: r.ok,
    ms: r.ms,
    api: r.apiId,
    chat: r.chatId,
    detalhe: r.detail,
    dados: r.data,
  };
}

export function buildAudit(rows: TraceRow[], meta: Record<string, unknown> = {}) {
  const findings: Finding[] = [];
  const byLead = new Map<string, TraceRow[]>();
  for (const r of rows) {
    const k = r.leadId || "(sem-lead)";
    if (!byLead.has(k)) byLead.set(k, []);
    byLead.get(k)!.push(r);
  }

  const leads: any[] = [];
  const allSessionSummaries: any[] = [];

  for (const [leadId, lrows] of byLead) {
    const sessions: Session[] = [];
    let cur: { rows: TraceRow[] } | null = null;
    const groups: TraceRow[][] = [];
    for (const r of lrows) {
      if (r.engine === "start" && r.step === "recebido") {
        cur = { rows: [r] };
        groups.push(cur.rows);
      } else if (cur) cur.rows.push(r);
      else {
        cur = { rows: [r] };
        groups.push(cur.rows);
      }
    }

    groups.forEach((g, gi) => {
      const base = g[0].t;
      const startId = g.find((r) => r.startId)?.startId ?? null;
      const sid = startId || `S${gi + 1}`;
      // separa em turnos: novo turno a cada texto recebido do lead
      const turns: Turn[] = [];
      const loose: any[] = [];
      let curTurn: Turn | null = null;
      for (const r of g) {
        if (r.engine === "webhook" && r.step === "texto_recebido") {
          curTurn = { n: turns.length + 1, inicio: iso(r.t), eventos: [], lead_texto: (r.data && r.data.texto) || null };
          turns.push(curTurn);
        }
        (curTurn ? curTurn.eventos : loose).push(slim(r, base));
      }

      // ===== métricas da sessão =====
      const rec = g.find((r) => r.engine === "start" && r.step === "recebido");
      const agendado = g.find((r) => r.engine === "start" && r.step === "delay_agendado");
      const enviada = g.find((r) => r.engine === "start" && r.step === "saudacao_enviada");
      const startErro = g.filter((r) => r.engine === "start" && !r.ok);
      const realDelay = rec && enviada ? enviada.t - rec.t : null;
      const chats = g.filter((r) => r.step === "chat");
      const chatFails = chats.filter((r) => !r.ok);
      const replies = g.filter((r) => r.engine === "reply");
      const cogUsed = replies.filter((r) => r.step === "cog").length;
      const iaUsed = replies.filter((r) => r.step === "ia").length;
      const humanizeBad = g.filter((r) => r.engine === "humanize" && !r.ok).length;
      const ctxBad = g.filter((r) => r.engine === "context" && !r.ok).length;
      const rewrites = g.filter((r) => (r.engine === "precision" || r.engine === "realctx") && r.step === "reescreveu").length;
      const latencies: number[] = [];
      for (const t of turns) {
        const rcv = t.eventos[0];
        const firstBalloon = t.eventos.find((e) => e.motor === "send" && e.etapa === "balao");
        if (rcv && firstBalloon) latencies.push(firstBalloon.mais_ms - rcv.mais_ms);
      }

      const resumo = {
        lead: leadId,
        bot: g[0].botId,
        startId,
        api_reservada: agendado?.apiId || g.find((r) => r.engine === "start" && r.step === "api_reservada")?.apiId || null,
        saudacao_planejada_ms: agendado?.data?.delayMs ?? null,
        saudacao_real_ms: realDelay,
        turnos: turns.length,
        respostas_ia: iaUsed,
        respostas_cog: cogUsed,
        chamadas_chat: chats.length,
        chamadas_chat_falhas: chatFails.length,
        reescritas_precisao_contexto: rewrites,
        humanize_alertas: humanizeBad,
        contexto_final_falhou: ctxBad,
        latencia_media_lead_ate_1o_balao_ms: avg(latencies),
        latencia_max_ms: latencies.length ? Math.max(...latencies) : null,
        erros: g.filter((r) => !r.ok).length,
      };

      // ===== achados =====
      const F = (f: Omit<Finding, "lead" | "sessao">) => findings.push({ ...f, lead: leadId, sessao: sid });
      if (rec && agendado && enviada && realDelay != null && (realDelay < LIMITS.startDelayMinMs || realDelay > LIMITS.startDelayMaxMs))
        F({ code: "start_delay_fora", severidade: "media", motor: "start", mensagem: `Saudação saiu ${Math.round(realDelay / 1000)}s após o /start (esperado 30–60s).`, sugestao: "Cron do start-delay roda 1x/min: confira o cron e o tempo de typing; reduza o tick ou ajuste a faixa." });
      if (rec && !enviada && Date.now() - rec.t > LIMITS.startNoGreetingMs && !g.some((r) => r.engine === "reply" || (r.engine === "send" && r.step === "balao")))
        F({ code: "start_sem_saudacao", severidade: "alta", motor: "start", mensagem: "/start recebido e nenhuma saudação foi enviada.", sugestao: "Verifique o cron /api/cron/tick, a fila startdelay e o token do bot." });
      for (const e of startErro) F({ code: "start_erro", severidade: "alta", motor: "start", mensagem: `Falha no /start: ${e.step} ${e.detail || ""}`.slice(0, 300), sugestao: "Veja o evento no JSON (dados) e o erro no system-log." });

      turns.forEach((t) => {
        const T = (f: Omit<Finding, "lead" | "sessao" | "turno">) => findings.push({ ...f, lead: leadId, sessao: sid, turno: t.n });
        const ev = t.eventos;
        const lat = (() => {
          const rcv = ev[0];
          const fb = ev.find((e) => e.motor === "send" && e.etapa === "balao");
          return rcv && fb ? fb.mais_ms - rcv.mais_ms : null;
        })();
        if (lat != null && lat > LIMITS.replyLatencyWarnMs)
          T({ code: "latencia_alta", severidade: lat > LIMITS.replyLatencyBadMs ? "alta" : "media", motor: "send", mensagem: `Lead esperou ${Math.round(lat / 1000)}s até o 1º balão.`, sugestao: "Veja no turno qual etapa consumiu mais tempo (ia/chat, precisão, contexto real, digitação) e ajuste orçamento ou ordem." });
        const noReply = ev.length && !ev.some((e) => e.motor === "reply" || e.motor === "send") && !ev.some((e) => !e.ok);
        if (noReply && Date.now() - new Date(t.inicio).getTime() > 120_000)
          T({ code: "turno_sem_resposta", severidade: "alta", motor: "reply", mensagem: "Mensagem do lead sem resposta registrada.", sugestao: "Pode ter caído na fila de retry; veja os eventos retry/webhook e o system-log." });
        for (const e of ev) {
          if (e.motor === "humanize" && !e.ok) T({ code: `humanize_${e.etapa}`, severidade: "media", motor: "humanize", mensagem: `Resposta ${e.etapa === "repetida" ? "repetida" : "sem âncora no que o lead disse"}: ${e.detalhe || ""}`.slice(0, 300), sugestao: "Reforçar contexto/anti-repetição no prompt ou ampliar o tópico correspondente no Cognitive HOT." });
          if (e.motor === "context" && !e.ok) T({ code: "contexto_final_falhou", severidade: "alta", motor: "context", mensagem: `Resposta final fora de contexto ou repetida: ${e.detalhe || ""}`.slice(0, 300), sugestao: "Revisar a etapa anterior (IA/precisão/contexto real); considerar novo tópico no Cognitive HOT." });
          if (e.motor === "send" && e.etapa === "balao" && typeof e.dados?.chars === "number" && e.dados.chars > LIMITS.balloonMaxChars)
            T({ code: "balao_longo", severidade: "baixa", motor: "send", mensagem: `Balão com ${e.dados.chars} caracteres (humano escreve curto).`, sugestao: "Reduzir maxChars no humanizeText ou quebrar em mais balões." });
          if (e.motor === "send" && !e.ok) T({ code: "envio_falhou", severidade: "alta", motor: "send", mensagem: `Falha ao enviar (${e.etapa}): ${e.detalhe || ""}`.slice(0, 300), sugestao: "Verifique token, bloqueio do lead e limites do Telegram." });
          if (e.motor === "pix" && !e.ok) T({ code: "pix_falhou", severidade: "alta", motor: "pix", mensagem: `Pix não gerado: ${e.detalhe || ""}`.slice(0, 300), sugestao: "Conferir SyncPay (credenciais, valor, webhook público)." });
          if (e.motor === "media" && e.etapa === "decisao" && e.dados?.pediu && !e.dados?.enviou && !e.dados?.limite)
            T({ code: "midia_pedida_nao_enviada", severidade: "media", motor: "media", mensagem: `Lead pediu mídia e nada foi enviado (${e.dados?.motivo || "sem motivo"}).`, sugestao: "Cadastrar mídia para a categoria/robô ou revisar o limite de amostras." });
        }
      });

      sessions.push({
        sessao: sid,
        startId,
        inicio: iso(g[0].t),
        fim: iso(g[g.length - 1].t),
        resumo,
        turnos: turns,
        eventos_sem_turno: loose,
      });
      allSessionSummaries.push({ ...resumo, sessao: sid, inicio: iso(g[0].t) });
    });

    leads.push({ lead: leadId, bot: lrows[0].botId, sessoes: sessions });
  }

  // ===== por motor =====
  const engines = new Map<string, TraceRow[]>();
  for (const r of rows) {
    if (!engines.has(r.engine)) engines.set(r.engine, []);
    engines.get(r.engine)!.push(r);
  }
  const motores: Record<string, unknown> = {};
  for (const [name, er] of engines) {
    const steps = new Map<string, TraceRow[]>();
    for (const r of er) {
      if (!steps.has(r.step)) steps.set(r.step, []);
      steps.get(r.step)!.push(r);
    }
    motores[name] = {
      eventos: er.length,
      falhas: er.filter((r) => !r.ok).length,
      etapas: Object.fromEntries(
        [...steps].map(([s, sr]) => [
          s,
          { total: sr.length, falhas: sr.filter((r) => !r.ok).length, ms_medio: avg(sr.map((r) => r.ms).filter((x): x is number => x != null)), ms_max: sr.reduce((m, r) => Math.max(m, r.ms ?? 0), 0) || null },
        ])
      ),
      ultimas_falhas: er.filter((r) => !r.ok).slice(-10).map((r) => ({ t: iso(r.t), lead: r.leadId, etapa: r.step, detalhe: r.detail, dados: r.data })),
    };
  }

  // ===== por API × chat (funil dos 7×4) =====
  const apiMap = new Map<string, TraceRow[]>();
  for (const r of rows.filter((r) => r.step === "chat")) {
    const k = `${r.apiId || "?"}|${r.chatId || "?"}`;
    if (!apiMap.has(k)) apiMap.set(k, []);
    apiMap.get(k)!.push(r);
  }
  const apis = [...apiMap].map(([k, ar]) => {
    const [api, chat] = k.split("|");
    const fails = ar.filter((r) => !r.ok);
    const motivos: Record<string, number> = {};
    for (const f of fails) {
      const m = (f.detail || "erro").split(":")[0];
      motivos[m] = (motivos[m] || 0) + 1;
    }
    const ms = ar.map((r) => r.ms).filter((x): x is number => x != null);
    const a = { api, chat, chamadas: ar.length, falhas: fails.length, falha_pct: pct(fails.length, ar.length), ms_medio: avg(ms), motivos_falha: motivos };
    if (a.chamadas >= 3 && a.falha_pct >= LIMITS.apiFailRatePct)
      findings.push({ code: "api_instavel", severidade: a.falha_pct >= 60 ? "alta" : "media", motor: "ia", mensagem: `${api}/${chat}: ${a.falha_pct}% de falha em ${a.chamadas} chamadas (${Object.keys(motivos).join(", ") || "?"}).`, sugestao: "Trocar a key, reduzir a carga ou descer a versão do chat; veja o robô de saúde." });
    if (a.chamadas >= 3 && a.ms_medio && a.ms_medio > LIMITS.apiSlowAvgMs)
      findings.push({ code: "api_lenta", severidade: "baixa", motor: "ia", mensagem: `${api}/${chat}: média ${a.ms_medio}ms.`, sugestao: "Priorizar APIs/chats mais rápidos na ordem do funil." });
    return a;
  });

  // ===== taxas globais =====
  const rep = rows.filter((r) => r.engine === "reply");
  const cog = rep.filter((r) => r.step === "cog").length;
  const ia = rep.filter((r) => r.step === "ia").length;
  if (cog + ia >= 5 && pct(cog, cog + ia) >= LIMITS.cogRatePct)
    findings.push({ code: "cog_muito_usado", severidade: "media", motor: "cognitive", mensagem: `Cognitive HOT respondeu ${pct(cog, cog + ia)}% dos turnos (${cog}/${cog + ia}) — a IA está falhando/lenta.`, sugestao: "Resolver instabilidade das APIs (ver api_instavel) antes de ampliar o Cognitive HOT." });
  const rw = rows.filter((r) => (r.engine === "precision" || r.engine === "realctx") && r.step === "reescreveu").length;
  if (cog + ia >= 5 && pct(rw, cog + ia) >= LIMITS.rewriteRatePct)
    findings.push({ code: "muitas_reescritas", severidade: "media", motor: "precision", mensagem: `${pct(rw, cog + ia)}% das respostas precisaram de reescrita (precisão/contexto real).`, sugestao: "O prompt base está gerando respostas fora de contexto: reforçar [OBRIGATÓRIO]/âncora no HOT_STYLE." });

  const sevOrder = { alta: 0, media: 1, baixa: 2 } as const;
  findings.sort((a, b) => sevOrder[a.severidade] - sevOrder[b.severidade]);
  const porCodigo: Record<string, number> = {};
  for (const f of findings) porCodigo[f.code] = (porCodigo[f.code] || 0) + 1;

  return {
    gerado_em: new Date().toISOString(),
    ...meta,
    totais: {
      eventos: rows.length,
      leads: leads.length,
      sessoes_start: allSessionSummaries.length,
      falhas: rows.filter((r) => !r.ok).length,
      achados: findings.length,
      achados_por_codigo: porCodigo,
    },
    diagnostico: findings,
    sessoes_resumo: allSessionSummaries,
    motores,
    apis_x_chats: apis,
    leads,
  };
}
