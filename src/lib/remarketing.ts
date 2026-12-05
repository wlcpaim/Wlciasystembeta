/**
 * Remarketing por fluxo: depois de X sem resposta envia mensagem, repete em loop (opcional)
 * e apaga cada mensagem antes da próxima (opcional) — sem poluir o chat do cliente.
 * Config em Setting `remk:<escopo>`; envios a apagar em RemarketingSend.
 */
import { prisma, getSetting, setSetting } from "./db";
import { activeScope, scopeName } from "./scope";
import { getBotById, getPrimaryBotToken } from "./bots";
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
      .filter((m: any) => m.role === "user" || m.role === "assistant")
      .slice(0, 8).reverse()
      .map((m: any) => ({ role: (m.role === "user" ? "user" : "model") as "user" | "model", parts: [{ text: m.content }] }));
    return await generateWithPersona(
      `${persona.systemPrompt}\n\n[REMARKETING]\nLead parou de responder. Reengaje curto e natural.\n${name ? `Use o nome "${name}" se fizer sentido.` : ""}\n1-2 frases no máximo. Sem desespero. Sem empurrar venda de cara.`,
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

/** Roda 1 ciclo (chamar a cada ~1 min). Loop = infinito até o lead bloquear o bot ou comprar (stage won). Seguro para chamadas concorrentes. */
export async function runRemarketing(): Promise<{ sent: number; deleted: number; checked: number }> {
  const deleted = await processDeletes().catch(() => 0);
  const now = Date.now();
  const convs = await prisma.conversation.findMany({
    where: {
      blockedAt: null,
      stage: { notIn: ["won", "cold"] },
      messages: { some: {} },
      lastMessageAt: { lt: new Date(now - 60_000) },
    },
    // loop infinito: quem espera há mais tempo sai primeiro
    orderBy: { lastFollowUpAt: { sort: "asc", nulls: "first" } },
    take: 200,
    include: { messages: { orderBy: { createdAt: "desc" }, take: 8 } },
  });

  const cfgs = new Map<string, RemarketingCfg>();
  let sent = 0;
  for (const conv of convs) {
    try {
      const scope = await activeScope(conv.botId);
      const sk = scopeName(scope);
      if (!cfgs.has(sk)) cfgs.set(sk, await getRemarketingCfg(scope));
      const cfg = cfgs.get(sk)!;
      if (!cfg.enabled) continue;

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

      const token = await tokenFor(conv.botId);
      if (!token) continue;
      const name = conv.displayName || conv.firstName || "";
      const custom = cfg.messages.length ? cfg.messages[n % cfg.messages.length].replace(/\{nome\}/gi, name || "") : "";
      const text = custom || (await aiText(conv, name));

      let res: any;
      try {
        res = await tg(token, "sendMessage", { chat_id: conv.chatId, text, disable_web_page_preview: true });
      } catch (e) {
        if (/blocked by the user|user is deactivated|chat not found/i.test(String(e))) await setLeadBlocked(conv.telegramUserId, conv.chatId, conv.botId, true);
        continue;
      }
      sent++;
      await prisma.message.create({ data: { conversationId: conv.id, role: "assistant", content: text } }).catch(() => {});
      const mid = res?.result?.message_id;
      if (cfg.autoDelete && mid) {
        const row = { conversationId: conv.id, botId: conv.botId, chatId: conv.chatId, messageId: Number(mid), deleteAt: new Date(now + cfg.deleteAfterMin * 60_000) };
        await prisma.remarketingSend.create({ data: row }).catch(async (e) => {
          if (isSchemaError(e) && (await ensureSchemaOnce())) await prisma.remarketingSend.create({ data: row }).catch(() => {});
        });
      }
    } catch (e) {
      console.error("remarketing:", e);
    }
  }
  return { sent, deleted, checked: convs.length };
}
