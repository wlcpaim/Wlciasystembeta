"use client";

import { useEffect, useMemo, useState } from "react";
import { Logo } from "@/components/Logo";
import Link from "next/link";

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

export default function LogPage() {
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

  const sessions = useMemo(
    () => (selected ? splitSessions(selected.messages || []) : []),
    [selected]
  );

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-grok-bg">
        <Logo size={48} animated />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-grok-bg">
      <header className="flex items-center justify-between gap-2 border-b border-grok-border px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Logo size={24} />
          <span className="truncate text-sm font-medium text-grok-text">Logs</span>
        </div>
        <nav className="flex shrink-0 gap-2 overflow-x-auto text-[11px] text-grok-muted">
          <Link href="/leads" className="whitespace-nowrap hover:text-grok-text">
            Leads
          </Link>
          <Link href="/configurar" className="whitespace-nowrap hover:text-grok-text">
            Config
          </Link>
          <Link href="/" className="whitespace-nowrap hover:text-grok-text">
            Início
          </Link>
        </nav>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Lista — full width no mobile quando showList */}
        <aside
          className={`${
            showList ? "flex" : "hidden"
          } w-full flex-col overflow-y-auto md:flex md:w-80 md:shrink-0 md:border-r md:border-grok-border`}
        >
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
                className={`w-full border-b border-grok-border px-3 py-3 text-left transition active:bg-grok-surface hover:bg-grok-surface ${
                  selected?.id === c.id ? "bg-grok-surface" : ""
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
              <div className="flex items-start justify-between gap-2 border-b border-grok-border px-3 py-2">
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
                <button
                  onClick={downloadMarkdown}
                  className="shrink-0 rounded-lg bg-grok-accent px-3 py-1.5 text-[11px] font-medium text-white"
                >
                  .md
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-3">
                {sessions.map((s) => (
                  <section key={s.index} className="space-y-2">
                    <div className="sticky top-0 z-10 -mx-1 rounded-lg bg-grok-bg/95 px-2 py-1.5 backdrop-blur">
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
                              : "border border-grok-border bg-grok-surface text-grok-text"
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
