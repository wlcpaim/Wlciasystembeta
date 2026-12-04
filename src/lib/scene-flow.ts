/**
 * scene-flow v2 — contrato + motor puro (sem DOM). IGUAL no Creator e no WlcBot.
 * Creator: edita/valida/exporta e roda o teste (Play/Stop).
 * WlcBot: lê o mesmo JSON e alimenta o motor com leads reais (spawn/signal).
 */
export const FLOW_VERSION = 2;

export type Pt = { x: number; y: number };
export type Reason = "blocked" | "purchased" | "idle" | "timeout" | "lost";
export const REASONS: Reason[] = ["blocked", "purchased", "idle", "timeout", "lost"];

export type FlowNode =
  | { id: string; kind: "spawn"; at: Pt; everyMs: number; max: number; route: string }
  | { id: string; kind: "way"; at: Pt }
  | { id: string; kind: "portal"; at: Pt; role: "in" | "out"; pair: string; delayMs?: number }
  | { id: string; kind: "station"; at: Pt; station: "reception" | "desk" | "sofa" | "custom"; botId?: string; holdMs?: number }
  | { id: string; kind: "exit"; at: Pt };

export type Route = { id: string; steps: string[] };
/** Volta configurável: de qual estação ('*' = qualquer) e por qual motivo ('*' = qualquer), por onde sai. */
export type Back = { id: string; from: string; when: Reason | "*"; via: string[] };
/** NPCs ambientes (secretárias/agentes) que circulam num loop de nós. */
export type Ambient = { id: string; loop: string[]; count: number; speed?: number };

export type SceneFlow = {
  version: 2;
  speed: number; // px/s
  nodes: FlowNode[];
  routes: Route[];
  backs: Back[];
  ambient: Ambient[];
  walls: [Pt, Pt][]; // segmentos que só podem ser cruzados por portal
};

export const emptyFlow = (): SceneFlow => ({ version: 2, speed: 520, nodes: [], routes: [], backs: [], ambient: [], walls: [] });

/* ----------------------------- construtores (Creator) ----------------------------- */

/** Cria respawn + saída + rota de ida + TODAS as voltas automaticamente (o contrário do respawn vem junto). */
export function addLine(
  flow: SceneFlow,
  o: { id: string; spawn: Pt; exit: Pt; to: string; way?: Pt[]; everyMs?: number; max?: number }
): SceneFlow {
  const ways = (o.way ?? []).map((at, i) => ({ id: `${o.id}:w${i + 1}`, kind: "way" as const, at }));
  const spawn: FlowNode = { id: `${o.id}:spawn`, kind: "spawn", at: o.spawn, everyMs: o.everyMs ?? 1500, max: o.max ?? 8, route: `${o.id}:go` };
  const exit: FlowNode = { id: `${o.id}:exit`, kind: "exit", at: o.exit };
  const back = [...ways].reverse().map((w) => w.id);
  return {
    ...flow,
    nodes: [...flow.nodes, spawn, ...ways, exit],
    routes: [...flow.routes, { id: `${o.id}:go`, steps: [spawn.id, ...ways.map((w) => w.id), o.to] }],
    backs: [...flow.backs, ...REASONS.map((r) => ({ id: `${o.id}:back:${r}`, from: "*", when: r, via: [...back, exit.id] }))],
  };
}

/** Entrada N → saída N. O lead chega na porta, some e reaparece na saída (sem atravessar a parede). */
export function addPortalPair(flow: SceneFlow, o: { id: string; inAt: Pt; outAt: Pt; delayMs?: number }): SceneFlow {
  const a = `${o.id}:in`, b = `${o.id}:out`;
  return {
    ...flow,
    nodes: [
      ...flow.nodes,
      { id: a, kind: "portal", at: o.inAt, role: "in", pair: b, delayMs: o.delayMs ?? 350 },
      { id: b, kind: "portal", at: o.outAt, role: "out", pair: a },
    ],
  };
}

export const setBack = (flow: SceneFlow, b: Back): SceneFlow => ({
  ...flow,
  backs: [...flow.backs.filter((x) => x.id !== b.id), b],
});

/* --------------------------------- validação --------------------------------- */

const cross = (a: Pt, b: Pt, c: Pt) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
function segHit(p: Pt, q: Pt, r: Pt, s: Pt) {
  const d1 = cross(p, q, r), d2 = cross(p, q, s), d3 = cross(r, s, p), d4 = cross(r, s, q);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

export function validateFlow(f: SceneFlow): string[] {
  const issues: string[] = [];
  const nodes = new Map(f.nodes.map((n) => [n.id, n]));
  const hitsWall = (a: Pt, b: Pt) => f.walls.some(([p, q]) => segHit(a, b, p, q));
  const checkPath = (label: string, ids: string[]) => {
    for (let i = 0; i < ids.length; i++) {
      const n = nodes.get(ids[i]);
      if (!n) { issues.push(`${label}: nó '${ids[i]}' não existe`); continue; }
      const prev = nodes.get(ids[i - 1]);
      if (!prev) continue;
      const hop = prev.kind === "portal" && prev.role === "in" && prev.pair === n.id;
      if (prev.kind === "portal" && prev.role === "in" && !hop) issues.push(`${label}: após '${prev.id}' deve vir '${prev.pair}'`);
      if (!hop && hitsWall(prev.at, n.at)) issues.push(`${label}: '${prev.id}'→'${n.id}' atravessa parede (use portal)`);
    }
  };
  for (const n of f.nodes) {
    if (n.kind === "portal" && nodes.get(n.pair)?.kind !== "portal") issues.push(`portal '${n.id}' sem par`);
    if (n.kind === "spawn" && !f.routes.some((r) => r.id === n.route)) issues.push(`spawn '${n.id}' sem rota '${n.route}'`);
  }
  for (const r of f.routes) checkPath(`rota ${r.id}`, r.steps);
  for (const b of f.backs) {
    checkPath(`back ${b.id}`, b.via);
    if (nodes.get(b.via[b.via.length - 1])?.kind !== "exit") issues.push(`back ${b.id}: deve terminar em 'exit'`);
  }
  for (const a of f.ambient) checkPath(`ambient ${a.id}`, [...a.loop, a.loop[0]]);
  return issues;
}

/* ----------------------------------- motor ----------------------------------- */

export type FlowEvent = {
  t: number;
  type: "spawn" | "arrive" | "teleport" | "leave" | "exit";
  id: string;
  leadId?: string;
  node?: string;
  reason?: Reason;
};

export type Agent = {
  id: string;
  leadId?: string;
  npc: boolean;
  pos: Pt;
  hidden: boolean;
  path: string[];
  at: string | null;
  station: string | null;
  botId?: string;
  wait: number;
  tp?: string;
  leaving?: Reason;
  pending?: Reason;
  visited: Set<string>;
  bornAt: number;
  speed: number;
  loop?: string[];
  from?: string;
};

export type FlowStats = {
  spawned: number;
  active: number;
  queued: number;
  stages: Record<string, number>; // funil: quantos leads passaram por cada tipo de estação
  exits: Record<Reason, number>;
  exitsByBot: Record<string, Record<Reason, number>>;
  avgLifeMs: number;
};

const zero = (): Record<Reason, number> => ({ blocked: 0, purchased: 0, idle: 0, timeout: 0, lost: 0 });

export class FlowEngine {
  t = 0;
  agents = new Map<string, Agent>();
  private nodes = new Map<string, FlowNode>();
  private queue: { leadId: string; route?: string }[] = [];
  private lastSpawn = new Map<string, number>();
  private listeners: ((e: FlowEvent) => void)[] = [];
  private stat: FlowStats = { spawned: 0, active: 0, queued: 0, stages: {}, exits: zero(), exitsByBot: {}, avgLifeMs: 0 };
  private lifeSum = 0;
  private lifeN = 0;
  private seq = 0;

  flow: SceneFlow;
  constructor(flow: SceneFlow) {
    this.flow = flow;
    this.reset();
  }

  on(fn: (e: FlowEvent) => void) {
    this.listeners.push(fn);
    return () => (this.listeners = this.listeners.filter((x) => x !== fn));
  }
  private emit(e: Omit<FlowEvent, "t">) {
    const ev = { t: this.t, ...e };
    this.listeners.forEach((fn) => fn(ev));
  }

  /** Volta ao zero e recria os NPCs ambientes. */
  reset() {
    this.t = 0;
    this.seq = 0;
    this.agents.clear();
    this.queue = [];
    this.lastSpawn.clear();
    this.lifeSum = this.lifeN = 0;
    this.stat = { spawned: 0, active: 0, queued: 0, stages: {}, exits: zero(), exitsByBot: {}, avgLifeMs: 0 };
    this.nodes = new Map(this.flow.nodes.map((n) => [n.id, n]));
    for (const a of this.flow.ambient) {
      const first = this.nodes.get(a.loop[0]);
      if (!first) continue;
      for (let i = 0; i < a.count; i++) {
        const start = (i * a.loop.length) / Math.max(1, a.count) | 0;
        const loop = [...a.loop.slice(start), ...a.loop.slice(0, start)];
        const at = this.nodes.get(loop[0])!.at;
        this.agents.set(`npc:${a.id}:${i}`, {
          id: `npc:${a.id}:${i}`, npc: true, pos: { ...at }, hidden: false, path: loop.slice(1), at: loop[0], station: null,
          wait: 0, visited: new Set(), bornAt: 0, speed: (a.speed ?? 0.5) * this.flow.speed, loop,
        });
      }
    }
  }

  /** Entra na fila de respawn. A cadência/limite vêm do nó spawn. Retorna false se não há rota. */
  spawn(leadId: string, route?: string) {
    if (this.agents.has(`lead:${leadId}`) || this.queue.some((q) => q.leadId === leadId)) return false;
    this.queue.push({ leadId, route });
    return true;
  }

  /** Dispara a VOLTA do lead pelo motivo (bloqueou, comprou, sumiu...). */
  signal(leadId: string, reason: Reason) {
    const qi = this.queue.findIndex((q) => q.leadId === leadId);
    if (qi >= 0) { this.queue.splice(qi, 1); this.stat.exits[reason]++; return true; }
    const a = this.agents.get(`lead:${leadId}`);
    if (!a || a.leaving) return false;
    if (a.hidden) { a.pending = reason; return true; }
    this.leave(a, reason);
    return true;
  }

  private findBack(from: string | null, reason: Reason): Back | undefined {
    const bs = this.flow.backs;
    return (
      bs.find((b) => b.from === from && b.when === reason) ??
      bs.find((b) => b.from === from && b.when === "*") ??
      bs.find((b) => b.from === "*" && b.when === reason) ??
      bs.find((b) => b.from === "*" && b.when === "*")
    );
  }

  private leave(a: Agent, reason: Reason) {
    const b = this.findBack(a.station, reason);
    a.leaving = reason;
    a.wait = 0;
    if (b) a.path = [...b.via];
    else { // sem back configurado: some no ponto (nunca trava a cena)
      a.path = [];
      this.finish(a);
      return;
    }
    this.emit({ type: "leave", id: a.id, leadId: a.leadId, reason, node: a.station ?? undefined });
  }

  private finish(a: Agent) {
    const reason = a.leaving ?? "lost";
    this.agents.delete(a.id);
    this.stat.exits[reason]++;
    if (a.botId) (this.stat.exitsByBot[a.botId] ??= zero())[reason]++;
    this.lifeSum += this.t - a.bornAt; this.lifeN++;
    this.emit({ type: "exit", id: a.id, leadId: a.leadId, reason });
  }

  private releaseQueue() {
    for (let i = 0; i < this.queue.length; i++) {
      const q = this.queue[i];
      const spawns = this.flow.nodes.filter((n): n is Extract<FlowNode, { kind: "spawn" }> => n.kind === "spawn");
      const sp = q.route ? spawns.find((s) => s.route === q.route) : spawns[0];
      if (!sp) continue;
      const inLine = [...this.agents.values()].filter((x) => x.from === sp.id).length;
      if (inLine >= sp.max) continue;
      if (this.t - (this.lastSpawn.get(sp.id) ?? -1e9) < sp.everyMs) continue;
      const route = this.flow.routes.find((r) => r.id === (q.route ?? sp.route));
      if (!route) continue;
      this.queue.splice(i--, 1);
      this.lastSpawn.set(sp.id, this.t);
      const a: Agent = {
        id: `lead:${q.leadId}`, leadId: q.leadId, npc: false, pos: { ...sp.at }, hidden: false,
        path: route.steps.slice(1), at: sp.id, station: null, wait: 0, visited: new Set(), bornAt: this.t,
        speed: this.flow.speed, from: sp.id,
      };
      this.agents.set(a.id, a);
      this.stat.spawned++;
      this.emit({ type: "spawn", id: a.id, leadId: q.leadId, node: sp.id });
    }
  }

  tick(dtMs: number) {
    this.t += dtMs;
    this.releaseQueue();
    for (const a of [...this.agents.values()]) this.step(a, dtMs);
  }

  private step(a: Agent, dt: number) {
    if (a.wait > 0) {
      a.wait -= dt;
      if (a.wait > 0) return;
      a.wait = 0;
      if (a.tp) this.finishTeleport(a);
      return;
    }
    const id = a.path[0];
    if (!id) {
      if (a.npc && a.loop) a.path = [...a.loop];
      else if (a.leaving) this.finish(a);
      return;
    }
    const n = this.nodes.get(id);
    if (!n) { a.path.shift(); return; }
    const rem = (a.speed * dt) / 1000;
    const dx = n.at.x - a.pos.x, dy = n.at.y - a.pos.y, d = Math.hypot(dx, dy);
    if (d <= rem) { a.pos = { ...n.at }; a.path.shift(); this.arrive(a, n); }
    else { a.pos = { x: a.pos.x + (dx / d) * rem, y: a.pos.y + (dy / d) * rem }; }
  }

  private arrive(a: Agent, n: FlowNode) {
    a.at = n.id;
    this.emit({ type: "arrive", id: a.id, leadId: a.leadId, node: n.id });
    if (n.kind === "portal" && n.role === "in") {
      a.hidden = true; a.tp = n.pair; a.wait = n.delayMs ?? 350;
    } else if (n.kind === "station" && !a.leaving) {
      a.station = n.id; if (n.botId) a.botId = n.botId;
      if (!a.npc && !a.visited.has(n.id)) {
        a.visited.add(n.id);
        const bump = (k: string) => (this.stat.stages[k] = (this.stat.stages[k] ?? 0) + 1);
        bump(n.station);
        if (n.station === "desk" && n.botId) bump(`desk:${n.botId}`);
      }
      a.wait = n.holdMs ?? 0;
    } else if (n.kind === "exit") {
      if (!a.npc) this.finish(a);
    }
  }

  private finishTeleport(a: Agent) {
    const out = this.nodes.get(a.tp!);
    a.tp = undefined;
    a.hidden = false;
    if (out) {
      a.pos = { ...out.at };
      if (a.path[0] === out.id) a.path.shift();
      a.at = out.id;
      this.emit({ type: "teleport", id: a.id, leadId: a.leadId, node: out.id });
    }
    if (a.pending) { const r = a.pending; a.pending = undefined; this.leave(a, r); }
  }

  stats(): FlowStats {
    const lead = [...this.agents.values()].filter((x) => !x.npc).length;
    return { ...this.stat, active: lead, queued: this.queue.length, avgLifeMs: this.lifeN ? this.lifeSum / this.lifeN : 0 };
  }
}

/* --------------------------------- simulador --------------------------------- */

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type SimOptions = {
  leads: number;
  seconds: number;
  seed?: number;
  dtMs?: number;
  route?: string | ((i: number) => string | undefined);
  /** peso de cada motivo de saída quando o "lead virtual" decide */
  weights?: Partial<Record<Reason, number>>;
  /** tempo (ms) que o lead fica na mesa antes de decidir */
  thinkMs?: [number, number];
};

/** Roda sem tela: N leads virtuais percorrem o fluxo e decidem a saída. Mesmo motor da landing. */
export function simulate(flow: SceneFlow, o: SimOptions) {
  const rand = rng(o.seed ?? 1);
  const eng = new FlowEngine(flow);
  const w = { blocked: 0.3, purchased: 0.2, idle: 0.3, timeout: 0.2, lost: 0, ...o.weights } as Record<Reason, number>;
  const total = REASONS.reduce((s, r) => s + w[r], 0) || 1;
  const [t0, t1] = o.thinkMs ?? [3000, 15000];
  const decideAt = new Map<string, number>();
  eng.on((e) => {
    if (e.type === "arrive" && e.leadId && e.node && !decideAt.has(e.leadId)) {
      const n = flow.nodes.find((x) => x.id === e.node);
      if (n?.kind === "station" && n.station === "desk") decideAt.set(e.leadId, e.t + t0 + rand() * (t1 - t0));
    }
  });
  for (let i = 0; i < o.leads; i++) eng.spawn(`L${i + 1}`, typeof o.route === "function" ? o.route(i) : o.route);
  const dt = o.dtMs ?? 50;
  for (let t = 0; t < o.seconds * 1000; t += dt) {
    eng.tick(dt);
    for (const [id, at] of decideAt) {
      if (eng.t < at) continue;
      decideAt.delete(id);
      let x = rand() * total, pick: Reason = "idle";
      for (const r of REASONS) { x -= w[r]; if (x <= 0) { pick = r; break; } }
      eng.signal(id, pick);
    }
  }
  return eng.stats();
}
