/**
 * Remarketing por fluxo: depois de X sem resposta envia mensagem, repete em loop (opcional)
 * e apaga cada mensagem antes da próxima (opcional) — sem poluir o chat do cliente.
 * Config em Setting `remk:<escopo>`; envios a apagar em RemarketingSend.
 */
import { prisma, getSetting, setSetting } from "./db";
import { activeScope, scopeName } from "./scope";
import { getBotById, getPrimaryBotToken, listActiveBots } from "./bots";
import { systemLog } from "./system-log";
import { traceOne } from "./trace";
import { HOT_STYLE } from "./hot-style";
import { silenceCopy } from "./sales-psychology";
import { ensureSchemaOnce, isSchemaError } from "./ensure-schema";
import { setLeadBlocked } from "./conversation";
import { getPersona } from "./agents";
import { generateWithPersona } from "./gemini";
import { cognitiveHotReply } from "./cognitive-hot-store";
import { humanizeText, repeatsRecent, typingDelayMs, stripNamePlaceholders } from "./humanize";
import type { SpecialistKey } from "./agents";

export type RemarketingCfg = {
  enabled: boolean;
  timeoutMin: number; // minutos após a última mensagem
  loop: boolean;
  intervalMin: number; // minutos entre envios (loop)
  autoDelete: boolean;
  deleteAfterMin: number; // minutos até apagar cada mensagem
  messages: string[]; // vazio = a IA escreve
};

export const DEFAULT_REMARKETING: RemarketingCfg = {
  enabled: false, timeoutMin: 20, loop: false, intervalMin: 10,
  autoDelete: false, deleteAfterMin: 9, messages: [],
};

const num = (v: unknown, d: number, min: number, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : d;
};

export function normalizeRemarketing(j: any): RemarketingCfg {
  const d = DEFAULT_REMARKETING;
  const cfg: RemarketingCfg = {
    enabled: !!j?.enabled,
    timeoutMin: num(j?.timeoutMin, d.timeoutMin, 1, 60 * 24 * 7),
    loop: !!j?.loop,
    intervalMin: num(j?.intervalMin, d.intervalMin, 2, 60 * 24 * 7),
    autoDelete: !!j?.autoDelete,
    deleteAfterMin: num(j?.deleteAfterMin, d.deleteAfterMin, 1, 60 * 24 * 2),
    messages: (Array.isArray(j?.messages) ? j.messages : []).map((m: unknown) => String(m).trim().slice(0, 500)).filter(Boolean).slice(0, 20),
  };
  // com loop, apagar tem de acontecer ANTES do próximo envio (ex.: a cada 10 min, apaga com 9)
  if (cfg.loop && cfg.autoDelete && cfg.deleteAfterMin >= cfg.intervalMin) cfg.deleteAfterMin = Math.max(1, cfg.intervalMin - 1);
  return cfg;
}

export async function getRemarketingCfg(scope: string | null | undefined): Promise<RemarketingCfg> {
  try {
    const raw = await getSetting(`remk:${scopeName(scope)}`);
    return normalizeRemarketing(raw ? JSON.parse(raw) : {});
  } catch {
    return { ...DEFAULT_REMARKETING };
  }
}
export async function setRemarketingCfg(scope: string | null | undefined, data: unknown) {
  const cfg = normalizeRemarketing(data);
  await setSetting(`remk:${scopeName(scope)}`, JSON.stringify(cfg));
  return cfg;
}

async function tokenFor(botId: string | null): Promise<string | null> {
  if (!botId) return getPrimaryBotToken();
  const b = await getBotById(botId);
  return b?.isActive ? b.token : null;
}

async function tg(token: string, method: string, body: Record<string, unknown>) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || data?.ok === false) throw new Error(data?.description || `HTTP ${res.status}`);
  return data;
}

/** Última atividade da conversa: o que for mais recente entre a mensagem do lead e a última resposta do bot. */
function lastActivity(conv: any): number {
  const lead = new Date(conv.lastMessageAt).getTime();
  const bot = (conv.messages || []).find((m: any) => m.role === "assistant");
  return Math.max(lead, bot ? new Date(bot.createdAt).getTime() : 0);
}

async function aiText(conv: any, hints: string[] = [], avoid: string[] = []): Promise<string> {
  const spec = (conv.specialistKey || "hot") as SpecialistKey;
  try {
    const persona = await getPersona(spec, conv.botId ?? null);
    const history = (conv.messages || [])
      .filter((m: any) => (m.role === "user" || m.role === "assistant") && !String(m.content).includes("000201"))
      .slice(0, 14).reverse()
      .map((m: any) => ({ role: (m.role === "user" ? "user" : "model") as "user" | "model", parts: [{ text: m.content }] }));
    const idleMin = Math.max(1, Math.round((Date.now() - lastActivity(conv)) / 60000));
    const hotLead = (conv.heatLevel || 0) >= 5;
    const style = spec === "hot" || spec === "linkhot" ? `\n${HOT_STYLE}` : "";
    return await generateWithPersona(
      `${persona.systemPrompt}${style}\n\n[REMARKETING — CONTINUAÇÃO DA CONVERSA]\nO lead parou de responder há ${idleMin >= 120 ? `${Math.round(idleMin / 60)} h` : `${idleMin} min`}. Calor dele: ${conv.heatLevel || 1}/10. Esta é a ${conv.followUpCount + 1}ª vez que você puxa ele de volta.\nEscreva como se a conversa seguisse naturalmente: pegue o ÚLTIMO assunto/cena do papo (o que ele disse ou o que você estava fazendo/prometendo) e continue dali, no mesmo clima e no mesmo nível de safadeza dele. ${hotLead ? "Ele estava quente: continue a cena com um detalhe novo e provocante; NÃO cite preço, Pix nem peça pagamento — só reacenda o desejo." : "Reacenda o clima com um detalhe novo e uma pergunta que ele queira responder."}\nNão use o nome dele nem placeholders como {nome}.\n${hints.length ? `Ideias/argumentos do dono (NÃO copie; reescreva com suas palavras e encaixe no que o papo estava falando): ${hints.join(" | ")}\n` : ""}${avoid.length ? `Mensagens suas recentes que NÃO pode repetir nem parafrasear: ${avoid.map((h) => h.slice(0, 120)).join(" | ")}\n` : ""}1 a 2 frases, tom de celular. NÃO diga "sumiu", "ainda está aí?", "oi de novo" nem nada genérico; não repita nenhuma mensagem sua anterior (veja o histórico). Sem preço e sem link na mensagem.`,
      history,
      "[Lead sumiu. Mensagem curta de reengajamento]",
      { botId: conv.botId ?? null, leadKey: conv.id, engine: "remarketing", budgetMs: 12_000 }
    );
  } catch {
    return "";
  }
}

/** Gera a mensagem a partir do chat (1 retentativa se vier vazia ou repetida). Vazio = não enviar agora. */
function stripPriceLeak(s: string): string {
  return String(s || "")
    .replace(/\bR\$\s*\d+[.,]?\d*/gi, "")
    .replace(/\b\d+[.,]\d{2}\s*(reais|real)?\b/gi, "")
    .replace(/\b(pix|pague|pagamento|plano)\b/gi, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

async function composeText(conv: any, cfg: RemarketingCfg, n: number, name: string): Promise<string> {
  const hints = cfg.messages.length ? [cfg.messages[n % cfg.messages.length], cfg.messages[(n + 1) % cfg.messages.length]].filter((v, i, a) => a.indexOf(v) === i).map((m) => stripNamePlaceholders(m.replace(/\{nome\}/gi, ""))) : [];
  const recent = (conv.messages || []).filter((m: any) => m.role === "assistant").slice(0, 5).map((m: any) => String(m.content));
  for (let i = 0; i < 2; i++) {
    let t = humanizeText(await aiText(conv, hints, recent), { leadName: name, maxChars: 180 });
    t = stripPriceLeak(t || "");
    if (t && !repeatsRecent(t, recent)) return t;
  }
  // fallback psicológico sem IA
  const hours = Math.max(0, (Date.now() - lastActivity(conv)) / 3600000);
  const tone = hours >= 48 ? "value" : hours >= 12 ? "tease" : "soft";
  const pool = silenceCopy(tone as any, null).filter((x) => !repeatsRecent(x, recent));
  if (pool.length) return pool[Math.floor(Math.random() * pool.length)];
  // IA sem resposta nova: o Cognitive HOT escreve a partir do contexto (calor/etapa) em vez de pular o envio
  const spec = conv.specialistKey || "hot";
  if (spec === "hot" || spec === "linkhot") {
    const t = await cognitiveHotReply(conv.botId ?? null, { intent: "remarketing", heat: conv.heatLevel || 1, recentBot: recent, leadName: name });
    if (t) return t;
  }
  return "";
}

/** Apaga as mensagens de remarketing vencidas */
async function processDeletes(): Promise<number> {
  const run = () => prisma.remarketingSend.findMany({ where: { deletedAt: null, deleteAt: { lte: new Date() } }, take: 60, orderBy: { deleteAt: "asc" } });
  let rows;
  try { rows = await run(); } catch (e) {
    if (isSchemaError(e) && (await ensureSchemaOnce())) rows = await run().catch(() => []); else return 0;
  }
  const tokens = new Map<string, string | null>();
  let n = 0;
  for (const r of rows) {
    const k = r.botId || "primary";
    if (!tokens.has(k)) tokens.set(k, await tokenFor(r.botId).catch(() => null));
    const token = tokens.get(k);
    try {
      if (token) await tg(token, "deleteMessage", { chat_id: r.chatId, message_id: r.messageId });
    } catch { /* já apagada pelo lead / expirou (48h): segue */ }
    await prisma.remarketingSend.update({ where: { id: r.id }, data: { deletedAt: new Date() } }).catch(() => {});
    n++;
  }
  return n;
}

export type RemarketingRun = {
  at: string;
  sent: number;
  deleted: number;
  checked: number;
  /** robôs/fluxos com remarketing ligado neste ciclo */
  enabledScopes: number;
  failed: number;
  errors: string[];
};

const LASTRUN_KEY = "remk:lastrun";
const TICK_TOL = 30_000;
export async function getRemarketingLastRun(): Promise<RemarketingRun | null> {
  try {
    const raw = await getSetting(LASTRUN_KEY);
    return raw ? (JSON.parse(raw) as RemarketingRun) : null;
  } catch {
    return null;
  }
}

/**
 * Roda 1 ciclo (a cada ~1 min). Loop = até o lead bloquear o bot ou comprar (stage won).
 * Seguro para chamadas concorrentes (reserva atômica) e limitado por ciclo (maxSends / budgetMs) para não estourar
 * os limites do Worker — o que sobrar sai no próximo minuto.
 */
export async function runRemarketing(opts?: { maxSends?: number; budgetMs?: number }): Promise<RemarketingRun> {
  const t0 = Date.now();
  const maxSends = opts?.maxSends ?? 25;
  const budgetMs = opts?.budgetMs ?? 40_000;
  const run: RemarketingRun = { at: new Date().toISOString(), sent: 0, deleted: 0, checked: 0, enabledScopes: 0, failed: 0, errors: [] };
  const note = (m: string) => { if (run.errors.length < 5) run.errors.push(m.slice(0, 160)); };

  run.deleted = await processDeletes().catch(() => 0);

  // 1) Só os robôs cujo fluxo ATIVO tem remarketing ligado entram na busca
  //    (antes: take 200 de TODAS as conversas, e quem tinha remarketing desligado ocupava as vagas dos demais).
  const botIds = new Set<string | null>([null]);
  try {
    for (const b of await listActiveBots()) botIds.add(b.id === "primary" ? null : b.id);
  } catch { /* segue só com o principal */ }

  const enabled: { botId: string | null; cfg: RemarketingCfg }[] = [];
  for (const botId of botIds) {
    try {
      const cfg = await getRemarketingCfg(await activeScope(botId));
      if (cfg.enabled) enabled.push({ botId, cfg });
    } catch (e) {
      note(`cfg ${botId || "main"}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  run.enabledScopes = enabled.length;

  const finish = async () => {
    await setSetting(LASTRUN_KEY, JSON.stringify(run)).catch(() => {});
    return run;
  };
  if (enabled.length === 0) return finish();

  const now = Date.now();
  const convs = await prisma.conversation.findMany({
    where: {
      blockedAt: null,
      stage: { notIn: ["won", "cold"] },
      messages: { some: {} },
      OR: enabled.map((e) => ({
        botId: e.botId,
        lastMessageAt: { lt: new Date(now - Math.max(1, e.cfg.timeoutMin) * 60_000 + TICK_TOL) },
        ...(e.cfg.loop ? {} : { followUpCount: 0 }),
      })),
    },
    // quem espera há mais tempo sai primeiro
    orderBy: { lastFollowUpAt: { sort: "asc", nulls: "first" } },
    take: 200,
    include: { messages: { orderBy: { createdAt: "desc" }, take: 14 } },
  });
  run.checked = convs.length;

  for (const conv of convs) {
    if (run.sent >= maxSends || Date.now() - t0 > budgetMs) break; // o resto sai no próximo ciclo
    const cfg = enabled.find((e) => e.botId === (conv.botId ?? null))?.cfg;
    if (!cfg) continue;
    // Não faz remarketing se o lead reclamou de bug/erro recentemente
    const recentUser = (conv.messages || []).filter((m: any) => m.role === "user").slice(0, 4);
    const complained = recentUser.some((m: any) =>
      /\b(bug|bugado|bugada|travou|erro|corrigir|não\s+caiu|nao\s+caiu|problema|falhou)\b/i.test(String(m.content || ""))
    );
    if (complained) continue;
    const n = conv.followUpCount;
    // Horário EXATO configurado: 1º envio = última atividade (lead ou bot) + timeout; seguintes = envio anterior + intervalo.
    // O cron roda de 1 em 1 min, então o ciclo dispara quando falta no máximo meio minuto (TICK_TOL): o erro fica em ±30 s.
    // Antes exigia "já passou", e com tick de 1 min um intervalo de 2 min virava 2–3 min (e acumulava atraso a cada envio).
    let scheduled: number | null = null;
    if (n === 0) scheduled = lastActivity(conv) + cfg.timeoutMin * 60_000;
    else if (cfg.loop) scheduled = (conv.lastFollowUpAt ?? conv.lastMessageAt).getTime() + cfg.intervalMin * 60_000;
    if (scheduled === null || now < scheduled - TICK_TOL) continue;

    // reserva atômica: só 1 execução envia. Grava o horário PROGRAMADO (não o real) para o loop não derivar;
    // se o cron ficou parado e já passou de 1 min, ancora em "agora" para não disparar em rajada.
    const anchor = new Date(now - scheduled > 60_000 ? now : Math.max(scheduled, conv.lastFollowUpAt?.getTime() ?? 0));
    const claim = await prisma.conversation.updateMany({
      where: { id: conv.id, followUpCount: n, lastFollowUpAt: conv.lastFollowUpAt },
      data: { followUpCount: n + 1, lastFollowUpAt: anchor },
    });
    if (claim.count !== 1) continue;
    // se o envio falhar por motivo que não seja bloqueio, devolve a vez (antes a tentativa era "queimada" e o lead nunca mais recebia)
    const giveBack = () =>
      prisma.conversation.updateMany({
        where: { id: conv.id, followUpCount: n + 1 },
        data: { followUpCount: n, lastFollowUpAt: conv.lastFollowUpAt },
      }).catch(() => {});

    try {
      const token = await tokenFor(conv.botId);
      if (!token) { await giveBack(); note(`sem token do robô ${conv.botId || "principal"}`); continue; }
      const name = conv.displayName || conv.firstName || "";
      const text = await composeText(conv, cfg, n, name);
      if (!text) { await giveBack(); run.failed++; note("IA não gerou mensagem nova; tenta no próximo ciclo"); await traceOne({ leadId: conv.id, botId: conv.botId ?? null, engine: "remarketing", step: "sem_texto", ok: false, detail: "IA não gerou mensagem nova", data: { envio_n: n + 1 } }); continue; }
      // ritmo humano: "digitando…" antes de enviar (curto, respeitando o orçamento do ciclo)
      const left = budgetMs - (Date.now() - t0);
      if (left > 12_000) {
        await tg(token, "sendChatAction", { chat_id: conv.chatId, action: "typing" }).catch(() => {});
        await new Promise((r) => setTimeout(r, typingDelayMs(text.length, 2500)));
      }

      let res: any;
      try {
        res = await tg(token, "sendMessage", { chat_id: conv.chatId, text, disable_web_page_preview: true });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (/blocked by the user|user is deactivated|chat not found/i.test(msg)) {
          await setLeadBlocked(conv.telegramUserId, conv.chatId, conv.botId, true);
        } else {
          await giveBack();
          run.failed++;
          note(`envio: ${msg}`);
          await traceOne({ leadId: conv.id, botId: conv.botId ?? null, engine: "remarketing", step: "envio_falhou", ok: false, detail: msg.slice(0, 300), data: { envio_n: n + 1, texto: text } });
          if (/too many requests|retry after/i.test(msg)) break; // limite do Telegram: espera o próximo ciclo
        }
        continue;
      }
      run.sent++;
      await traceOne({
        leadId: conv.id, botId: conv.botId ?? null, engine: "remarketing", step: "enviado", ms: Date.now() - t0,
        detail: `follow-up ${n + 1} "${text.slice(0, 50)}"`,
        data: { envio_n: n + 1, texto: text, programado_para: new Date(scheduled).toISOString(), atraso_ms: Date.now() - scheduled, inativo_min: Math.round((now - lastActivity(conv)) / 60000) },
      });
      await prisma.conversation.update({ where: { id: conv.id }, data: { lastRemarketingAt: new Date() } }).catch(() => {});
      await prisma.message.create({ data: { conversationId: conv.id, role: "assistant", content: text } }).catch(() => {});
      const mid = res?.result?.message_id;
      if (cfg.autoDelete && mid) {
        const row = { conversationId: conv.id, botId: conv.botId, chatId: conv.chatId, messageId: Number(mid), deleteAt: new Date(Date.now() + cfg.deleteAfterMin * 60_000) };
        await prisma.remarketingSend.create({ data: row }).catch(async (e) => {
          if (isSchemaError(e) && (await ensureSchemaOnce())) await prisma.remarketingSend.create({ data: row }).catch(() => {});
        });
      }
    } catch (e) {
      await giveBack();
      run.failed++;
      note(e instanceof Error ? e.message : String(e));
      console.error("remarketing:", e);
    }
  }

  if (run.failed > 0) await systemLog("warn", "remarketing", `${run.failed} falha(s) no ciclo: ${run.errors.join(" | ")}`).catch(() => {});
  return finish();
}
