import { NextRequest, NextResponse } from "next/server";
import { prisma, getSetting } from "@/lib/db";
import { getSystemLogs } from "@/lib/system-log";
import { resolveBotScope } from "@/lib/bot-scope";
import { getGeminiKeys } from "@/lib/gemini";

export const dynamic = "force-dynamic";

type Status = "ok" | "warn" | "error";
type Check = { area: string; name: string; status: Status; message: string };

async function tg(token: string, method: string) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 8000);
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { signal: c.signal, cache: "no-store" });
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

/** Diagnóstico do sistema inteiro (checagens ativas + logs persistentes). */
export async function GET(req: NextRequest) {
  const checks: Check[] = [];
  const add = (area: string, name: string, status: Status, message: string) => checks.push({ area, name, status, message });
  const guard = async (area: string, name: string, fn: () => Promise<[Status, string]>) => {
    try {
      const [s, m] = await fn();
      add(area, name, s, m);
    } catch (e) {
      add(area, name, "error", e instanceof Error ? e.message : String(e));
    }
  };

  // Banco
  await guard("Banco", "Conexão", async () => {
    await prisma.$queryRaw`SELECT 1`;
    return ["ok", "PostgreSQL respondendo"];
  });
  for (const [name, fn] of [
    ["Bot", () => prisma.bot.count()],
    ["Conversation", () => prisma.conversation.count()],
    ["Payment", () => prisma.payment.count()],
    ["Persona", () => prisma.persona.count()],
    ["PlanButton", () => prisma.planButton.count()],
  ] as [string, () => Promise<number>][]) {
    await guard("Banco", `Tabela ${name}`, async () => ["ok", `${await fn()} registros`]);
  }

  await guard("Banco", "Migration multi-bot (índice de conversas)", async () => {
    const rows = (await prisma.$queryRaw`SELECT indexname::text AS indexname FROM pg_indexes WHERE tablename = 'Conversation'`) as { indexname: string }[];
    const names = rows.map((r) => r.indexname);
    if (names.includes("Conversation_telegramUserId_chatId_key")) return ["error", "índice ANTIGO ativo: o mesmo usuário não consegue falar com 2 robôs. Use \"Corrigir banco\"."];
    return names.includes("Conversation_telegramUserId_chatId_botId_key") ? ["ok", "aplicada"] : ["error", "índice multi-bot ausente. Use \"Corrigir banco\"."];
  });

  // Ambiente
  const envs: [string, boolean, Status][] = [
    ["DATABASE_URL", !!process.env.DATABASE_URL, "warn"],
    ["NEXT_PUBLIC_SUPABASE_URL", !!process.env.NEXT_PUBLIC_SUPABASE_URL, "warn"],
    ["SUPABASE_SERVICE_ROLE_KEY (upload de mídia)", !!process.env.SUPABASE_SERVICE_ROLE_KEY, "warn"],
    ["TELEGRAM_WEBHOOK_SECRET", !!process.env.TELEGRAM_WEBHOOK_SECRET, "ok"],
  ];
  for (const [n, has, bad] of envs) add("Ambiente", n, has ? "ok" : bad, has ? "definida" : bad === "ok" ? "não definida (opcional)" : "não definida");

  // Integrações
  await guard("Integrações", "Gemini", async () => {
    const k = await getGeminiKeys();
    return k.length ? ["ok", `${k.length} chave(s)`] : ["error", "nenhuma chave configurada"];
  });
  await guard("Integrações", "SyncPay (Pix)", async () => {
    const ok = !!(await getSetting("syncpay_client_id")) && !!(await getSetting("syncpay_client_secret"));
    return ok ? ["ok", "credenciais salvas"] : ["warn", "credenciais não configuradas"];
  });
  const appUrl = ((await getSetting("app_public_url").catch(() => null)) || process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/$/, "");
  add("Integrações", "URL pública", appUrl.startsWith("https://") ? "ok" : "warn", appUrl);

  // Robôs
  const bots: Record<string, unknown>[] = [];
  try {
    const scope = await resolveBotScope();
    if (!scope.bots.length) add("Robôs", "Cadastro", "error", "nenhum robô configurado");
    for (const b of scope.bots) {
      const label = b.username ? `@${b.username}` : b.name;
      const row: Record<string, unknown> = { id: b.id, name: b.name, username: b.username, active: b.isActive };
      try {
        const me = await tg(b.token, "getMe");
        if (!me.ok) throw new Error(me.description || "getMe falhou");
        const wh = (await tg(b.token, "getWebhookInfo")).result || {};
        const expected = b.id === scope.legacyId ? [`${appUrl}/api/telegram/webhook`, `${appUrl}/api/telegram/webhook/${b.id}`] : [`${appUrl}/api/telegram/webhook/${b.id}`];
        row.webhookUrl = wh.url || null;
        row.pending = wh.pending_update_count ?? 0;
        row.lastError = wh.last_error_message || null;
        row.lastErrorAt = wh.last_error_date ? new Date(wh.last_error_date * 1000).toISOString() : null;
        if (!wh.url) add("Robôs", label, "error", "webhook não configurado");
        else if (!expected.includes(wh.url)) add("Robôs", label, "warn", `webhook em outra URL: ${wh.url}`);
        else if (wh.last_error_message) add("Robôs", label, "warn", `Telegram reportou: ${wh.last_error_message}`);
        else add("Robôs", label, b.isActive ? "ok" : "warn", b.isActive ? `webhook ok · ${wh.pending_update_count || 0} pendente(s)` : "robô desativado");
        if (b.id !== scope.legacyId) {
          const ready = await getSetting(`botcfg:${b.id}`).catch(() => null);
          add("Robôs", `${label} · contêiner`, ready ? "ok" : "warn", ready ? "config própria criada" : "usando config base (será criada no 1º uso)");
        }
      } catch (e) {
        add("Robôs", label, "error", e instanceof Error ? e.message : String(e));
      }
      bots.push(row);
    }
  } catch (e) {
    add("Robôs", "Cadastro", "error", e instanceof Error ? e.message : String(e));
  }

  const logs = await getSystemLogs(200).catch(() => []);
  const since = Date.now() - 3_600_000;
  const recentErrors = logs.filter((l) => l.level === "error" && Date.parse(l.at) > since).length;
  add("Logs", "Erros na última hora", recentErrors === 0 ? "ok" : recentErrors > 5 ? "error" : "warn", `${recentErrors} erro(s)`);

  const overall: Status = checks.some((c) => c.status === "error") ? "error" : checks.some((c) => c.status === "warn") ? "warn" : "ok";
  return NextResponse.json({ ok: true, generatedAt: new Date().toISOString(), origin: req.nextUrl.origin, overall, checks, bots, logs });
}
