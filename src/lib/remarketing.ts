/**
 * Remarketing por fluxo: depois de X sem resposta envia mensagem, repete em loop (opcional)
 * e apaga cada mensagem antes da próxima (opcional) — sem poluir o chat do cliente.
 * Config em Setting `remk:<escopo>`; envios a apagar em RemarketingSend.
 */
import { prisma, getSetting, setSetting } from "./db";
import { activeScope, scopeName } from "./scope";
import { getBotById, getPrimaryBotToken, listActiveBots } from "./bots";
import { systemLog } from "./system-log";
import { ensureSchemaOnce, isSchemaError } from "./ensure-schema";
import { setLeadBlocked } from "./conversation";
import { getPersona } from "./agents";
import { generateWithPersona } from "./gemini";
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

async function aiText(conv: any, name: string): Promise<string> {
  const spec = (conv.specialistKey || "hot") as SpecialistKey;
  try {
    const persona = await getPersona(spec, conv.botId ?? null);
    const history = (conv.messages || [])
      .filter((m: any) => (m.role === "user" || m.role === "assistant") && !String(m.content).includes("000201"))
      .slice(0, 8).reverse()
      .map((m: any) => ({ role: (m.role === "user" ? "user" : "model") as "user" | "model", parts: [{ text: m.content }] }));
    const idleMin = Math.max(1, Math.round((Date.now() - new Date(conv.lastMessageAt).getTime()) / 60000));
    return await generateWithPersona(
      `${persona.systemPrompt}\n\n[REMARKETING]\nO lead parou de responder há ${idleMin >= 120 ? `${Math.round(idleMin / 60)} h` : `${idleMin} min`}. Retome a conversa de onde parou (use o último assunto dele), curto e natural, como alguém que lembrou dele.\n${name ? `Use o nome "${name}" só se soar natural.\n` : ""}1 frase (no máximo 2) e uma pergunta leve no fim. Não repita nenhuma mensagem sua anterior. Sem preço, sem Pix, sem link, sem desespero.`,
      history,
      "[Lead sumiu. Mensagem curta de reengajamento]",
      { botId: conv.botId ?? null, leadKey: conv.id }
    );
  } catch {
    return name ? `Oi ${name}! Ainda tem interesse? Tô por aqui 🙂` : "Oi! Ainda tem interesse? Tô por aqui 🙂";
  }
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
        lastMessageAt: { lt: new Date(now - Math.max(1, e.cfg.timeoutMin) * 60_000) },
        ...(e.cfg.loop ? {} : { followUpCount: 0 }),
      })),
    },
    // quem espera há mais tempo sai primeiro
    orderBy: { lastFollowUpAt: { sort: "asc", nulls: "first" } },
    take: 200,
    include: { messages: { orderBy: { createdAt: "desc" }, take: 8 } },
  });
  run.checked = convs.length;

  for (const conv of convs) {
    if (run.sent >= maxSends || Date.now() - t0 > budgetMs) break; // o resto sai no próximo ciclo
    const cfg = enabled.find((e) => e.botId === (conv.botId ?? null))?.cfg;
    if (!cfg) continue;
    const n = conv.followUpCount;
    let due = false;
    if (n === 0) due = now - conv.lastMessageAt.getTime() >= cfg.timeoutMin * 60_000;
    else if (cfg.loop) {
      const last = (conv.lastFollowUpAt ?? conv.lastMessageAt).getTime();
      due = now - last >= cfg.intervalMin * 60_000;
    }
    if (!due) continue;

    // reserva atômica: só 1 execução envia
    const claim = await prisma.conversation.updateMany({
      where: { id: conv.id, followUpCount: n, lastFollowUpAt: conv.lastFollowUpAt },
      data: { followUpCount: n + 1, lastFollowUpAt: new Date() },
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
      const custom = cfg.messages.length ? cfg.messages[n % cfg.messages.length].replace(/\{nome\}/gi, name || "") : "";
      const text = custom || (await aiText(conv, name));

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
          if (/too many requests|retry after/i.test(msg)) break; // limite do Telegram: espera o próximo ciclo
        }
        continue;
      }
      run.sent++;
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
