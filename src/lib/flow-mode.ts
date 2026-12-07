/**
 * Lê o fluxo visual salvo (Configurar → Fluxo) e decide a ORDEM de atendimento do nicho HOT:
 *  - Start → IA → Cognitive HOT → …   (padrão): a IA conversa; se ela falhar, o Cognitive HOT assume na hora, sem mensagem de erro.
 *  - Start → Cognitive HOT → IA → …   : o Cognitive HOT atende a entrada (conversa leve/aquecimento); a IA assume a conversão;
 *                                        se a IA falhar, o Cognitive HOT também cobre (sem mensagem de erro).
 * Sem fluxo salvo, ou sem o nó Cognitive HOT ligado ao Start, vale o comportamento padrão.
 */
import { prisma } from "./db";
import { activeScope } from "./scope";

export type FlowMode = {
  /** nó Cognitive HOT existe e está ligado ao fluxo → assume na hora quando a IA falha */
  cogConnected: boolean;
  /** Cognitive HOT aparece ANTES da IA no caminho a partir do Start */
  cogFirst: boolean;
};

export const DEFAULT_FLOW_MODE: FlowMode = { cogConnected: false, cogFirst: false };

type RawNode = { id: string; data?: { label?: string } };
type RawEdge = { source: string; target: string };

const norm = (s?: string) => (s || "").trim().toLowerCase();

/** Função pura (testável): ordem dos nós a partir do Start seguindo as setas. */
export function analyzeFlow(nodes: RawNode[], edges: RawEdge[]): FlowMode {
  if (!nodes?.length) return { cogConnected: false, cogFirst: false };
  const isStart = (n: RawNode) => n.id === "start" || norm(n.data?.label) === "start";
  const isIa = (n: RawNode) => n.id === "ia" || norm(n.data?.label).startsWith("ia");
  const isCog = (n: RawNode) => norm(n.data?.label) === "cognitive hot" || n.id === "cog";

  const start = nodes.find(isStart);
  const ia = nodes.find(isIa);
  const cogs = nodes.filter(isCog);
  if (!start || !ia || cogs.length === 0) return { cogConnected: cogs.length > 0, cogFirst: false };

  // distância (em saltos) a partir do Start
  const dist = new Map<string, number>([[start.id, 0]]);
  const queue = [start.id];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const e of edges || []) {
      if (e.source === cur && !dist.has(e.target)) {
        dist.set(e.target, (dist.get(cur) ?? 0) + 1);
        queue.push(e.target);
      }
    }
  }
  const linked = new Set<string>();
  for (const e of edges || []) { linked.add(e.source); linked.add(e.target); }

  const cogReach = cogs.map((c) => dist.get(c.id)).filter((d): d is number => d !== undefined);
  const iaReach = dist.get(ia.id);
  const cogConnected = cogReach.length > 0 || cogs.some((c) => linked.has(c.id));
  const cogFirst = cogReach.length > 0 && iaReach !== undefined && Math.min(...cogReach) < iaReach;
  return { cogConnected, cogFirst };
}

const cache = new Map<string, { at: number; mode: FlowMode }>();
const TTL_MS = 15_000;

export async function getFlowMode(botId?: string | null): Promise<FlowMode> {
  try {
    const scope = await activeScope(botId ?? null);
    const key = scope || "main";
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.mode;
    const flow = scope
      ? await prisma.flow.findFirst({ where: { name: `scope:${scope}` } })
      : await prisma.flow.findFirst({ where: { isActive: true, NOT: { name: { startsWith: "scope:" } } }, orderBy: { updatedAt: "desc" } });
    const mode = flow ? analyzeFlow(JSON.parse(flow.nodes), JSON.parse(flow.edges)) : DEFAULT_FLOW_MODE;
    cache.set(key, { at: Date.now(), mode });
    return mode;
  } catch {
    return DEFAULT_FLOW_MODE;
  }
}

/** Atendimento de entrada pelo Cognitive HOT (modo "cog primeiro"): só conversa leve, nas primeiras mensagens, sem venda. */
export const COG_FIRST_INTENTS = ["greeting", "curiosity", "smalltalk", "unknown", "ask_ai"];
export const COG_FIRST_MAX_TURNS = 4;
