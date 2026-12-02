"use client";

import { useEffect, useState } from "react";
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

function toMarkdown(conv: Conversation): string {
  const name = conv.displayName || [conv.firstName, conv.lastName].filter(Boolean).join(" ") || conv.username || "Lead";
  const lines: string[] = [
    `# Conversa — ${name}`,
    "",
    `- **Lead ID (Telegram):** \`${conv.telegramUserId}\``,
    `- **Chat ID:** \`${conv.chatId}\``,
    `- **Username:** ${conv.username ? `@${conv.username}` : "—"}`,
    `- **Gênero:** ${conv.gender || "—"}`,
    `- **Heat:** ${conv.heatLevel}/10`,
    `- **Stage:** ${conv.stage}`,
    `- **Início:** ${new Date(conv.createdAt).toLocaleString("pt-BR")}`,
    `- **Última mensagem:** ${new Date(conv.lastMessageAt).toLocaleString("pt-BR")}`,
    "",
    "---",
    "",
  ];

  for (const m of conv.messages) {
    const who = m.role === "user" ? "**Lead**" : "**Bot**";
    const time = new Date(m.createdAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    lines.push(`### ${who} · ${time}`);
    lines.push("");
    lines.push(m.content);
    lines.push("");
  }

  return lines.join("\n");
}

export default function LogPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [loading, setLoading] = useState(true);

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

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-grok-bg">
        <Logo size={48} animated />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-grok-bg">
      <header className="flex items-center justify-between border-b border-grok-border px-4 py-3">
        <div className="flex items-center gap-3">
          <Logo size={28} />
          <span className="font-medium text-grok-text">Logs de Conversas</span>
        </div>
        <div className="flex gap-3 text-sm">
          <Link href="/leads" className="text-grok-muted hover:text-grok-text">
            Leads
          </Link>
          <Link href="/configurar" className="text-grok-muted hover:text-grok-text">
            Configurar
          </Link>
          <Link href="/n8n" className="text-grok-muted hover:text-grok-text">
            n8n
          </Link>
          <Link href="/check" className="text-grok-muted hover:text-grok-text">
            Check
          </Link>
          <Link href="/" className="text-grok-muted hover:text-grok-text">
            Início
          </Link>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Lista */}
        <aside className="w-80 shrink-0 overflow-y-auto border-r border-grok-border">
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
                className={`w-full border-b border-grok-border px-4 py-3 text-left transition hover:bg-grok-surface ${
                  selected?.id === c.id ? "bg-grok-surface" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-grok-text">{name}</span>
                  <span className="shrink-0 text-xs text-grok-muted">
                    H{c.heatLevel}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-2 text-xs text-grok-muted">
                  <span className="truncate">{c.telegramUserId}</span>
                  <span>·</span>
                  <span>{c.stage}</span>
                  <span>·</span>
                  <span>{c._count?.messages || c.messages?.length || 0} msgs</span>
                </div>
              </button>
            );
          })}
        </aside>

        {/* Detalhe */}
        <main className="flex flex-1 flex-col overflow-hidden">
          {!selected ? (
            <div className="flex flex-1 items-center justify-center text-sm text-grok-muted">
              Selecione uma conversa
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between border-b border-grok-border px-4 py-2.5">
                <div className="text-sm text-grok-text">
                  <span className="font-medium">
                    {selected.displayName ||
                      [selected.firstName, selected.lastName].filter(Boolean).join(" ") ||
                      selected.username ||
                      "Lead"}
                  </span>
                  <span className="ml-2 text-grok-muted">
                    ID: {selected.telegramUserId} · {selected.stage} · Heat {selected.heatLevel}
                  </span>
                </div>
                <button
                  onClick={downloadMarkdown}
                  className="rounded-lg bg-grok-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0d8a6a]"
                >
                  Download .md
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {selected.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${
                      m.role === "user"
                        ? "ml-auto bg-violet-600/80 text-white"
                        : "bg-grok-surface text-grok-text border border-grok-border"
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{m.content}</p>
                    <p className="mt-1 text-[10px] opacity-60">
                      {new Date(m.createdAt).toLocaleString("pt-BR")}
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
