/**
 * Logs de sistema persistentes (últimos N eventos) — visíveis em /api/system-log
 * Usa tabela Setting para não exigir migration extra se Bot já está rodando.
 */
import { getSetting, setSetting } from "./db";

const KEY = "system_logs";
const MAX = 200;

export type SystemLogEntry = {
  at: string;
  level: "info" | "warn" | "error";
  source: string;
  message: string;
  meta?: Record<string, unknown>;
};

async function readAll(): Promise<SystemLogEntry[]> {
  try {
    const raw = await getSetting(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeAll(entries: SystemLogEntry[]) {
  await setSetting(KEY, JSON.stringify(entries.slice(0, MAX)));
}

export async function systemLog(
  level: SystemLogEntry["level"],
  source: string,
  message: string,
  meta?: Record<string, unknown>
) {
  const entry: SystemLogEntry = {
    at: new Date().toISOString(),
    level,
    source,
    message: String(message).slice(0, 500),
    meta: meta ? JSON.parse(JSON.stringify(meta, (_k, v) => (typeof v === "bigint" ? String(v) : v))) : undefined,
  };

  // sempre no console do Worker
  const line = `[${entry.level}] ${source}: ${message}`;
  if (level === "error") console.error(line, meta || "");
  else if (level === "warn") console.warn(line, meta || "");
  else console.log(line, meta || "");

  try {
    const all = await readAll();
    all.unshift(entry);
    await writeAll(all);
  } catch (e) {
    console.error("systemLog persist failed:", e);
  }
}

export async function getSystemLogs(limit = 50): Promise<SystemLogEntry[]> {
  const all = await readAll();
  return all.slice(0, limit);
}

export async function clearSystemLogs() {
  await setSetting(KEY, "[]");
}
