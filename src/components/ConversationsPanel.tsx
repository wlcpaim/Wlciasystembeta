"use client";

import { useEffect, useMemo, useState } from "react";
import { Logo } from "@/components/Logo";

interface Message {
  id: string;
  role: string;
  content: string;
  createdAt: string;
}

interface Conversation {
  id: string;
  telegramUserId: string;
  chatId: string;
  username?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  displayName?: string | null;
  gender?: string | null;
  heatLevel: number;
  stage: string;
  lastMessageAt: string;
  createdAt: string;
  messages: Message[];
  _count?: { messages: number };
}

type Session = {
  index: number;
  startedAt: string;
  messages: Message[];
};

function splitSessions(messages: Message[]): Session[] {
  const sorted = [...messages].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
  const sessions: Session[] = [];
  let current: Message[] = [];
  let startedAt = sorted[0]?.createdAt || new Date().toISOString();

  const push = () => {
    if (current.length === 0) return;
    sessions.push({
      index: sessions.length + 1,
      startedAt,
      messages: current,
    });
    current = [];
  };

  for (const m of sorted) {
    const isStart =
      m.role === "user" &&
      (m.content.trim() === "/start" || m.content.trim().startsWith("/start "));
    if (isStart && current.length > 0) {
      push();
      startedAt = m.createdAt;
    }
    if (current.length === 0) startedAt = m.createdAt;
    current.push(m);
  }
  push();
  return sessions;
}

function toMarkdown(conv: Conversation): string {
  const name =
    conv.displayName ||
    [conv.firstName, conv.lastName].filter(Boolean).join(" ") ||
    conv.username ||
    "Lead";
  const sessions = splitSessions(conv.messages || []);
  const lines: string[] = [
    `# Conversa — ${name}`,
    "",
    `- **Lead ID:** \`${conv.telegramUserId}\``,
    `- **Heat:** ${conv.heatLevel}/10 · **Stage:** ${conv.stage}`,
    `- **Sessões (/start):** ${sessions.length}`,
    "",
  ];

  for (const s of sessions) {
    lines.push(`---`);
    lines.push(`## Sessão ${s.index} · ${new Date(s.startedAt).toLocaleString("pt-BR")}`);
    lines.push("");
    for (const m of s.messages) {
      const who = m.role === "user" ? "**Lead**" : m.role === "system" ? "**Mídia / evento**" : "**Bot**";
      const time = new Date(m.createdAt).toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      });
      lines.push(`### ${who} · ${time}`);
      lines.push("");
      lines.push(m.content);
      lines.push("");
    }
  }
  return lines.join("\n");
}

export function ConversationsPanel({ openId }: { openId?: string | null }) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [loading, setLoading] = useState(true);
  const [showList, setShowList] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/log");
        if (res.ok) {
          const data = await res.json();
          setConversations(data.conversations || []);
        }
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  useEffect(() => {
    if (openId) openConversation(openId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId]);

  async function openConversation(id: string) {
    try {
      const res = await fetch(`/api/log?id=${id}`);
      if (res.ok) {
        const data = await res.json();
        setSelected(data.conversation);
        setShowList(false);
      }
    } catch {
      // ignore
    }
  }

  function downloadMarkdown() {
    if (!selected) return;
    const md = toMarkdown(selected);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `conversa-${selected.telegramUserId}-${selected.id.slice(0, 8)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function clearHistory() {
    if (!selected) return;
    if (!confirm("Limpar histórico desta conversa? As mensagens serão apagadas e o heat/stage reiniciados.")) return;
    try {
      const res = await fetch(`/api/log?id=${encodeURIComponent(selected.id)}&scope=history`, { method: "DELETE" });
      const data = await res.json();
      if (data.ok) {
        setSelected(data.conversation);
        setConversations((list) =>
          list.map((c) => (c.id === selected.id ? { ...c, messages: [], _count: { messages: 0 }, heatLevel: 1, stage: "opener" } : c))
        );
      } else alert(data.error || "Falha ao limpar");
    } catch { alert("Falha de rede"); }
  }

  async function clearDeleteConversation() {
    if (!selected) return;
    if (!confirm("Apagar esta conversa por completo?")) return;
    const id = selected.id;
    try {
      const res = await fetch(`/api/log?id=${encodeURIComponent(id)}&scope=conversation`, { method: "DELETE" });
      const data = await res.json();
      if (data.ok) {
        setSelected(null);
        setConversations((list) => list.filter((c) => c.id !== id));
        setShowList(true);
      } else alert(data.error || "Falha ao apagar");
    } catch { alert("Falha de rede"); }
  }

  async function clearAll() {
    if (!confirm("Limpar o histórico de TODAS as conversas? Esta ação não desfaz.")) return;
    try {
      const res = await fetch(`/api/log?scope=all`, { method: "DELETE" });
      const data = await res.json();
      if (data.ok) {
        setSelected(null);
        setConversations((list) => list.map((c) => ({ ...c, messages: [], _count: { messages: 0 }, heatLevel: 1, stage: "opener" })));
        setShowList(true);
      } else alert(data.error || "Falha ao limpar todas");
    } catch { alert("Falha de rede"); }
  }

  const sessions = useMemo(
    () => (selected ? splitSessions(selected.messages || []) : []),
    [selected]
  );

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Logo size={48} animated />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-1 overflow-hidden">
        {/* Lista — full width no mobile quando showList */}
        <aside
          className={`${
            showList ? "flex" : "hidden"
          } w-full flex-col overflow-y-auto md:flex md:w-80 md:shrink-0 md:border-r md:border-ink-700`}
        >
          <div className="flex items-center justify-between border-b border-ink-700 px-3 py-2">
            <span className="text-[11px] text-grok-muted">{conversations.length} conversa(s)</span>
            <button
              type="button"
              onClick={() => void clearAll()}
              className="rounded-lg border border-red-700/50 px-2.5 py-1 text-[11px] font-medium text-red-300 hover:bg-red-900/30"
            >
              Limpar todas
            </button>
          </div>
          {conversations.length === 0 && (
            <p className="p-4 text-sm text-grok-muted">Nenhuma conversa ainda.</p>
          )}
          {conversations.map((c) => {
            const name =
              c.displayName ||
              [c.firstName, c.lastName].filter(Boolean).join(" ") ||
              c.username ||
              c.telegramUserId;
            return (
              <button
                key={c.id}
                onClick={() => openConversation(c.id)}
                className={`w-full border-b border-ink-700 px-3 py-3 text-left transition active:bg-ink-900 hover:bg-ink-900 ${
                  selected?.id === c.id ? "bg-ink-900" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-grok-text">{name}</span>
                  <span className="shrink-0 rounded-full bg-grok-accent/15 px-1.5 py-0.5 text-[10px] text-grok-accent">
                    H{c.heatLevel}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-grok-muted">
                  <span className="truncate">{c.telegramUserId}</span>
                  <span>{c.stage}</span>
                  <span>{c._count?.messages || c.messages?.length || 0} msgs</span>
                  <span>
                    {new Date(c.lastMessageAt).toLocaleString("pt-BR", {
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              </button>
            );
          })}
        </aside>

        {/* Detalhe */}
        <main
          className={`${
            showList ? "hidden" : "flex"
          } min-w-0 flex-1 flex-col overflow-hidden md:flex`}
        >
          {!selected ? (
            <div className="flex flex-1 items-center justify-center p-4 text-sm text-grok-muted">
              Selecione uma conversa
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2 border-b border-ink-700 px-3 py-2">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => setShowList(true)}
                    className="mb-1 text-[11px] text-grok-accent md:hidden"
                  >
                    ← Lista
                  </button>
                  <p className="truncate text-sm font-medium text-grok-text">
                    {selected.displayName ||
                      [selected.firstName, selected.lastName].filter(Boolean).join(" ") ||
                      selected.username ||
                      "Lead"}
                  </p>
                  <p className="truncate text-[11px] text-grok-muted">
                    {selected.telegramUserId} · {selected.stage} · H{selected.heatLevel} ·{" "}
                    {sessions.length} sessão(ões)
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={downloadMarkdown}
                    className="rounded-lg bg-grok-accent px-2.5 py-1.5 text-[11px] font-medium text-white"
                  >
                    .md
                  </button>
                  <button
                    type="button"
                    onClick={() => void clearHistory()}
                    className="rounded-lg border border-amber-700/50 px-2.5 py-1.5 text-[11px] font-medium text-amber-200 hover:bg-amber-900/30"
                  >
                    Limpar histórico
                  </button>
                  <button
                    type="button"
                    onClick={() => void clearDeleteConversation()}
                    className="rounded-lg border border-red-700/50 px-2.5 py-1.5 text-[11px] font-medium text-red-300 hover:bg-red-900/30"
                  >
                    Apagar conversa
                  </button>
                </div>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-3">
                {sessions.map((s) => (
                  <section key={s.index} className="space-y-2">
                    <div className="sticky top-0 z-10 -mx-1 rounded-lg bg-ink-950/95 px-2 py-1.5 backdrop-blur">
                      <p className="text-[11px] font-medium text-grok-accent">
                        Sessão {s.index} · /start ·{" "}
                        {new Date(s.startedAt).toLocaleString("pt-BR")}
                      </p>
                    </div>
                    {s.messages.map((m) => (
                      <div
                        key={m.id}
                        className={`max-w-[92%] rounded-2xl px-3 py-2 text-sm leading-relaxed ${
                          m.role === "user"
                            ? "ml-auto bg-violet-600/85 text-white"
                            : m.role === "system"
                              ? "mx-auto w-full max-w-[96%] border border-dashed border-grok-accent/40 bg-grok-accent/5 text-grok-muted"
                              : "border border-ink-700 bg-ink-900 text-grok-text"
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">{m.content.startsWith("[MÍDIA") ? `📎 ${m.content.slice(1, -1)}` : m.content}</p>
                        <p className="mt-1 text-[10px] opacity-60">
                          {new Date(m.createdAt).toLocaleTimeString("pt-BR", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    ))}
                  </section>
                ))}
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

