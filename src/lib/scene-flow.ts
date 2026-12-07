/**
 * scene-flow v3 — contrato + motor puro (sem DOM). IGUAL no Creator e no WlcBot.
 * Creator: edita/valida/exporta e roda o teste (Play/Stop).
 * WlcBot: lê o mesmo JSON e alimenta o motor com leads reais (spawn/signal).
 *
 * v3: spawn configurado, path inteligente (walls + obstáculos), stations (reception/desk/sofa/vip),
 * porta=portal, escada (mudança de andar), sit, timeout, transparência de andares.
 */
export const FLOW_VERSION = 3;

export type Pt = { x: number; y: number };
export type Reason = "blocked" | "purchased" | "idle" | "timeout" | "lost" | "reply";
export const REASONS: Reason[] = ["blocked", "purchased", "idle", "timeout", "lost", "reply"];

export type StationKind = "reception" | "desk" | "sofa" | "vip" | "custom";

export type FlowNode =
  | { id: string; kind: "spawn"; at: Pt; everyMs: number; max: number; route: string; floor?: number }
  | { id: string; kind: "way"; at: Pt; floor?: number }
  | { id: string; kind: "portal"; at: Pt; role: "in" | "out"; pair: string; delayMs?: number; floor?: number }
  | { id: string; kind: "door"; at: Pt; role: "in" | "out"; pair: string; delayMs?: number; floor?: number }
  | { id: string; kind: "stair"; at: Pt; dir: "up" | "down"; targetFloor: number; pair?: string; delayMs?: number; floor?: number }
  | { id: string; kind: "station"; at: Pt; station: StationKind; botId?: string; holdMs?: number; sit?: boolean; floor?: number }
  | { id: string; kind: "exit"; at: Pt; floor?: number };

export type Route = { id: string; steps: string[] };
/** Volta configurável: de qual estação ('*' = qualquer) e por qual motivo ('*' = qualquer), por onde sai. */
export type Back = { id: string; from: string; when: Reason | "*"; via: string[] };
/** NPCs ambientes (secretárias/agentes) que circulam num loop de nós. */
export type Ambient = { id: string; loop: string[]; count: number; speed?: number };

/** Obstáculo estático (footprint de asset) — path não atravessa. */
export type Obstacle = { id: string; at: Pt; cols: number; rows: number; floor?: number };

export type SceneFlow = {
  version: 3;
  speed: number; // px/s
  nodes: FlowNode[];
  routes: Route[];
  backs: Back[];
  ambient: Ambient[];
  walls: [Pt, Pt][]; // segmentos que só podem ser cruzados por portal/door
  obstacles?: Obstacle[];
  floors?: number; // quantos andares (0 = térreo)
};

export const emptyFlow = (): SceneFlow => ({
  version: 3,
  speed: 520,
  nodes: [],
  routes: [],
  backs: [],
  ambient: [],
  walls: [],
  obstacles: [],
  floors: 1,
});

/* ----------------------------- construtores (Creator) ----------------------------- */

/** Cria respawn + saída + rota de ida + TODAS as voltas automaticamente. */
export function addLine(
  flow: SceneFlow,
  o: { id: string; spawn: Pt; exit: Pt; to: string; way?: Pt[]; everyMs?: number; max?: number; floor?: number }
): SceneFlow {
  const fl = o.floor ?? 0;
  const ways = (o.way ?? []).map((at, i) => ({ id: `${o.id}:w${i + 1}`, kind: "way" as const, at, floor: fl }));
  const spawn: FlowNode = {
    id: `${o.id}:spawn`,
    kind: "spawn",
    at: o.spawn,
    everyMs: o.everyMs ?? 1500,
    max: o.max ?? 8,
    route: `${o.id}:go`,
    floor: fl,
  };
  const exit: FlowNode = { id: `${o.id}:exit`, kind: "exit", at: o.exit, floor: fl };
  const back = [...ways].reverse().map((w) => w.id);
  return {
    ...flow,
    nodes: [...flow.nodes, spawn, ...ways, exit],
    routes: [...flow.routes, { id: `${o.id}:go`, steps: [spawn.id, ...ways.map((w) => w.id), o.to] }],
    backs: [
      ...flow.backs,
      { id: `${o.id}:back`, from: "*", when: "*", via: [...back, exit.id] },
    ],
  };
}

/** Porta = portal para atravessar parede. */
export function addDoor(
  flow: SceneFlow,
  o: { id: string; inAt: Pt; outAt: Pt; delayMs?: number; floor?: number }
): SceneFlow {
  const a = `${o.id}:in`;
  const b = `${o.id}:out`;
  const fl = o.floor ?? 0;
  return {
    ...flow,
    nodes: [
      ...flow.nodes,
      { id: a, kind: "door", at: o.inAt, role: "in", pair: b, delayMs: o.delayMs ?? 350, floor: fl },
      { id: b, kind: "door", at: o.outAt, role: "out", pair: a, floor: fl },
    ],
  };
}

/** Portal legado (compat). */
export function addPortal(
  flow: SceneFlow,
  o: { id: string; inAt: Pt; outAt: Pt; delayMs?: number; floor?: number }
): SceneFlow {
  const a = `${o.id}:in`;
  const b = `${o.id}:out`;
  const fl = o.floor ?? 0;
  return {
    ...flow,
    nodes: [
      ...flow.nodes,
      { id: a, kind: "portal", at: o.inAt, role: "in", pair: b, delayMs: o.delayMs ?? 350, floor: fl },
      { id: b, kind: "portal", at: o.outAt, role: "out", pair: a, floor: fl },
    ],
  };
}

/** Escada: sobe/desce de andar. */
export function addStair(
  flow: SceneFlow,
  o: { id: string; at: Pt; dir: "up" | "down"; targetFloor: number; floor?: number; pairAt?: Pt; delayMs?: number }
): SceneFlow {
  const fl = o.floor ?? 0;
  const pairId = o.pairAt ? `${o.id}:land` : undefined;
  const nodes: FlowNode[] = [
    {
      id: o.id,
      kind: "stair",
      at: o.at,
      dir: o.dir,
      targetFloor: o.targetFloor,
      pair: pairId,
      delayMs: o.delayMs ?? 600,
      floor: fl,
    },
  ];
  if (o.pairAt && pairId) {
    nodes.push({
      id: pairId,
      kind: "stair",
      at: o.pairAt,
      dir: o.dir === "up" ? "down" : "up",
      targetFloor: fl,
      pair: o.id,
      floor: o.targetFloor,
    });
  }
  return { ...flow, nodes: [...flow.nodes, ...nodes] };
}

export function addStation(
  flow: SceneFlow,
  o: { id: string; at: Pt; station: StationKind; botId?: string; holdMs?: number; sit?: boolean; floor?: number }
): SceneFlow {
  return {
    ...flow,
    nodes: [
      ...flow.nodes,
      {
        id: o.id,
        kind: "station",
        at: o.at,
        station: o.station,
        botId: o.botId,
        holdMs: o.holdMs ?? (o.sit ? 4000 : 2000),
        sit: o.sit ?? (o.station === "sofa" || o.station === "desk"),
        floor: o.floor ?? 0,
      },
    ],
  };
}

/* ----------------------------- validação ----------------------------- */

function segHit(a: Pt, b: Pt, p: Pt, q: Pt): boolean {
  const cross = (u: Pt, v: Pt, w: Pt) => (v.x - u.x) * (w.y - u.y) - (v.y - u.y) * (w.x - u.x);
  const d1 = cross(p, q, a), d2 = cross(p, q, b), d3 = cross(a, b, p), d4 = cross(a, b, q);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  return false;
}

/** Obstáculo bloqueia se o segmento passa pelo footprint aproximado (caixa). */
function hitsObstacle(a: Pt, b: Pt, obs: Obstacle, tileW = 80, tileH = 40): boolean {
  const hw = (obs.cols * tileW) / 2;
  const hh = (obs.rows * tileH) / 2;
  const box = [
    { x: obs.at.x - hw, y: obs.at.y - hh },
    { x: obs.at.x + hw, y: obs.at.y - hh },
    { x: obs.at.x + hw, y: obs.at.y + hh },
    { x: obs.at.x - hw, y: obs.at.y + hh },
  ];
  for (let i = 0; i < 4; i++) {
    if (segHit(a, b, box[i], box[(i + 1) % 4])) return true;
  }
  // ponto médio dentro
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  return mx >= obs.at.x - hw && mx <= obs.at.x + hw && my >= obs.at.y - hh && my <= obs.at.y + hh;
}

export function validateFlow(f: SceneFlow): string[] {
  const issues: string[] = [];
  const nodes = new Map(f.nodes.map((n) => [n.id, n]));
  const hitsWall = (a: Pt, b: Pt) => f.walls.some(([p, q]) => segHit(a, b, p, q));
  const hitsObs = (a: Pt, b: Pt, floor?: number) =>
    (f.obstacles ?? []).some((o) => (o.floor ?? 0) === (floor ?? 0) && hitsObstacle(a, b, o));

  const checkPath = (label: string, ids: string[]) => {
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      if (!id) continue;
      const n = nodes.get(id);
      if (!n) {
        issues.push(`${label}: nó '${id}' não existe`);
        continue;
      }
      const previousId = ids[i - 1];
      const prev = previousId ? nodes.get(previousId) : undefined;
      if (!prev) continue;
      const isDoorOrPortal =
        (prev.kind === "portal" || prev.kind === "door") &&
        prev.role === "in" &&
        prev.pair === n.id;
      const isStairHop = prev.kind === "stair" && (prev.pair === n.id || n.kind === "stair");
      if ((prev.kind === "portal" || prev.kind === "door") && prev.role === "in" && !isDoorOrPortal) {
        issues.push(`${label}: após '${prev.id}' deve vir '${prev.pair}'`);
      }
      if (!isDoorOrPortal && !isStairHop && hitsWall(prev.at, n.at)) {
        issues.push(`${label}: segmento ${prev.id}→${n.id} atravessa parede (use porta/portal)`);
      }
      if (!isDoorOrPortal && !isStairHop && hitsObs(prev.at, n.at, prev.floor ?? n.floor)) {
        issues.push(`${label}: segmento ${prev.id}→${n.id} atravessa obstáculo/asset`);
      }
    }
  };
  for (const r of f.routes) checkPath(`rota ${r.id}`, r.steps);
  for (const b of f.backs) {
    checkPath(`back ${b.id}`, b.via);
    const last = b.via.at(-1);
    if (!last || nodes.get(last)?.kind !== "exit") issues.push(`back ${b.id}: deve terminar em 'exit'`);
  }
  for (const a of f.ambient) {
    const first = a.loop[0];
    checkPath(`ambient ${a.id}`, first ? [...a.loop, first] : []);
  }
  return issues;
}

/* ----------------------------- motor ----------------------------- */

export type FlowEvent = {
  t: number;
  type: "spawn" | "arrive" | "teleport" | "leave" | "exit" | "sit" | "stand" | "floor";
  id: string;
  leadId?: string | undefined;
  node?: string | undefined;
  reason?: Reason;
  floor?: number;
};

type Agent = {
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
  tp?: string | undefined;
  leaving?: Reason;
  pending?: Reason | undefined;
  visited: Set<string>;
  bornAt: number;
  speed: number;
  loop?: string[];
  floor: number;
  sitting: boolean;
};

export type FlowStats = {
  spawned: number;
  active: number;
  queued: number;
  stages: Record<string, number>;
  exits: Record<Reason, number>;
  exitsByBot: Record<string, Record<Reason, number>>;
  avgLifeMs: number;
};

const zero = (): Record<Reason, number> =>
  Object.fromEntries(REASONS.map((r) => [r, 0])) as Record<Reason, number>;

export class FlowEngine {
  private flow: SceneFlow;
  private nodes: Map<string, FlowNode>;
  private agents = new Map<string, Agent>();
  private queue: { leadId: string; route?: string }[] = [];
  private listeners: ((e: FlowEvent) => void)[] = [];
  private stat: Omit<FlowStats, "active" | "queued" | "avgLifeMs"> & { exits: Record<Reason, number> };
  private lifeSum = 0;
  private lifeN = 0;
  t = 0;

  constructor(flow: SceneFlow) {
    this.flow = { ...flow, version: 3, obstacles: flow.obstacles ?? [], floors: flow.floors ?? 1 };
    this.stat = { spawned: 0, stages: {}, exits: zero(), exitsByBot: {} };
    this.nodes = new Map(this.flow.nodes.map((n) => [n.id, n]));
    for (const a of this.flow.ambient) {
      const firstId = a.loop[0];
      const first = firstId ? this.nodes.get(firstId) : undefined;
      if (!first) continue;
      for (let i = 0; i < a.count; i++) {
        const start = (i * a.loop.length) / Math.max(1, a.count) | 0;
        const loop = [...a.loop.slice(start), ...a.loop.slice(0, start)];
        const loopId = loop[0];
        const node = loopId ? this.nodes.get(loopId) : undefined;
        if (!loopId || !node) continue;
        const at = node.at;
        this.agents.set(`npc:${a.id}:${i}`, {
          id: `npc:${a.id}:${i}`,
          npc: true,
          pos: { ...at },
          hidden: false,
          path: loop.slice(1),
          at: loopId,
          station: null,
          wait: 0,
          visited: new Set(),
          bornAt: 0,
          speed: (a.speed ?? 0.5) * this.flow.speed,
          loop,
          floor: node.floor ?? 0,
          sitting: false,
        });
      }
    }
  }

  on(fn: (e: FlowEvent) => void) {
    this.listeners.push(fn);
  }
  private emit(e: FlowEvent) {
    for (const fn of this.listeners) fn(e);
  }

  /** Entra na fila de respawn. Cadência/limite vêm do nó spawn. */
  spawn(leadId: string, route?: string) {
    if (this.agents.has(`lead:${leadId}`) || this.queue.some((q) => q.leadId === leadId)) return false;
    this.queue.push({ leadId, ...(route ? { route } : {}) });
    return true;
  }

  /** Dispara a VOLTA do lead pelo motivo (reply, timeout, purchased...). */
  signal(leadId: string, reason: Reason) {
    const qi = this.queue.findIndex((q) => q.leadId === leadId);
    if (qi >= 0) {
      this.queue.splice(qi, 1);
      this.stat.exits[reason]++;
      return true;
    }
    const a = this.agents.get(`lead:${leadId}`);
    if (!a || a.leaving) return false;
    if (a.hidden) {
      a.pending = reason;
      return true;
    }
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
    a.sitting = false;
    if (b) a.path = [...b.via];
    else {
      a.path = [];
      this.finish(a);
      return;
    }
    this.emit({ t: this.t, type: "leave", id: a.id, leadId: a.leadId, reason, node: a.station ?? undefined, floor: a.floor });
  }

  private finish(a: Agent) {
    const reason = a.leaving ?? "lost";
    this.agents.delete(a.id);
    this.stat.exits[reason]++;
    if (a.botId) (this.stat.exitsByBot[a.botId] ??= zero())[reason]++;
    this.lifeSum += this.t - a.bornAt;
    this.lifeN++;
    this.emit({ t: this.t, type: "exit", id: a.id, leadId: a.leadId, reason, floor: a.floor });
  }

  private releaseQueue() {
    for (let i = 0; i < this.queue.length; i++) {
      const q = this.queue[i];
      if (!q) continue;
      const spawns = this.flow.nodes.filter((n): n is Extract<FlowNode, { kind: "spawn" }> => n.kind === "spawn");
      const sp = q.route ? spawns.find((s) => s.route === q.route) : spawns[0];
      if (!sp) continue;
      const route = this.flow.routes.find((r) => r.id === sp.route);
      if (!route) continue;
      const active = [...this.agents.values()].filter((x) => !x.npc && x.from === sp.id).length;
      if (active >= sp.max) continue;
      const lastSpawn = this.stat.spawned; // simplificado: cadência global por spawn
      // controla intervalo via everyMs no tick (aproximado)
      this.queue.splice(i, 1);
      i--;
      const a: Agent & { from?: string } = {
        id: `lead:${q.leadId}`,
        leadId: q.leadId,
        npc: false,
        pos: { ...sp.at },
        hidden: false,
        path: [...route.steps.slice(1)],
        at: sp.id,
        station: null,
        wait: 0,
        visited: new Set(),
        bornAt: this.t,
        speed: this.flow.speed,
        from: sp.id,
        floor: sp.floor ?? 0,
        sitting: false,
      };
      this.agents.set(a.id, a);
      this.stat.spawned++;
      this.emit({ t: this.t, type: "spawn", id: a.id, leadId: q.leadId, node: sp.id, floor: a.floor });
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
    if (!n) {
      a.path.shift();
      return;
    }
    const rem = (a.speed * dt) / 1000;
    const dx = n.at.x - a.pos.x,
      dy = n.at.y - a.pos.y,
      d = Math.hypot(dx, dy);
    if (d <= rem) {
      a.pos = { ...n.at };
      a.path.shift();
      this.arrive(a, n);
    } else {
      a.pos = { x: a.pos.x + (dx / d) * rem, y: a.pos.y + (dy / d) * rem };
    }
  }

  private arrive(a: Agent, n: FlowNode) {
    a.at = n.id;
    this.emit({ t: this.t, type: "arrive", id: a.id, leadId: a.leadId, node: n.id, floor: a.floor });

    if ((n.kind === "portal" || n.kind === "door") && n.role === "in") {
      a.hidden = true;
      a.tp = n.pair;
      a.wait = n.delayMs ?? 350;
    } else if (n.kind === "stair") {
      a.hidden = true;
      a.tp = n.pair;
      a.wait = n.delayMs ?? 600;
      const prevFloor = a.floor;
      a.floor = n.targetFloor;
      this.emit({ t: this.t, type: "floor", id: a.id, leadId: a.leadId, node: n.id, floor: a.floor });
      if (prevFloor !== a.floor) {
        // transparência de andares inferiores é responsabilidade do viewer
      }
    } else if (n.kind === "station" && !a.leaving) {
      a.station = n.id;
      if (n.botId) a.botId = n.botId;
      if (!a.npc && !a.visited.has(n.id)) {
        a.visited.add(n.id);
        const bump = (k: string) => (this.stat.stages[k] = (this.stat.stages[k] ?? 0) + 1);
        bump(n.station);
        if (n.station === "desk" && n.botId) bump(`desk:${n.botId}`);
      }
      a.wait = n.holdMs ?? 0;
      if (n.sit) {
        a.sitting = true;
        this.emit({ t: this.t, type: "sit", id: a.id, leadId: a.leadId, node: n.id, floor: a.floor });
      }
    } else if (n.kind === "exit") {
      if (!a.npc) this.finish(a);
    }
  }

  private finishTeleport(a: Agent) {
    const out = a.tp ? this.nodes.get(a.tp) : undefined;
    a.tp = undefined;
    a.hidden = false;
    if (out) {
      a.pos = { ...out.at };
      if (a.path[0] === out.id) a.path.shift();
      a.at = out.id;
      if (out.floor != null) a.floor = out.floor;
      this.emit({ t: this.t, type: "teleport", id: a.id, leadId: a.leadId, node: out.id, floor: a.floor });
    }
    if (a.pending) {
      const r = a.pending;
      a.pending = undefined;
      this.leave(a, r);
    }
  }

  /** Snapshot de agentes (para viewer / depth sort / transparência). */
  agentsSnapshot() {
    return [...this.agents.values()].map((a) => ({
      id: a.id,
      leadId: a.leadId,
      pos: { ...a.pos },
      hidden: a.hidden,
      floor: a.floor,
      sitting: a.sitting,
      station: a.station,
      npc: a.npc,
    }));
  }

  stats(): FlowStats {
    const lead = [...this.agents.values()].filter((x) => !x.npc).length;
    return {
      ...this.stat,
      active: lead,
      queued: this.queue.length,
      avgLifeMs: this.lifeN ? this.lifeSum / this.lifeN : 0,
    };
  }
}

/* --------------------------------- simulador --------------------------------- */

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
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
  weights?: Partial<Record<Reason, number>>;
  thinkMs?: [number, number];
};

/** Roda sem tela: N leads virtuais percorrem o fluxo e decidem a saída. */
export function simulate(flow: SceneFlow, o: SimOptions) {
  const rand = rng(o.seed ?? 1);
  const eng = new FlowEngine(flow);
  const w = { blocked: 0.25, purchased: 0.2, idle: 0.25, timeout: 0.2, lost: 0.05, reply: 0.05, ...o.weights } as Record<Reason, number>;
  const total = REASONS.reduce((s, r) => s + (w[r] ?? 0), 0) || 1;
  const [t0, t1] = o.thinkMs ?? [3000, 15000];
  const decideAt = new Map<string, number>();
  eng.on((e) => {
    if (e.type === "arrive" && e.leadId && e.node && !decideAt.has(e.leadId)) {
      const n = flow.nodes.find((x) => x.id === e.node);
      if (n?.kind === "station" && (n.station === "desk" || n.station === "reception")) {
        decideAt.set(e.leadId, e.t + t0 + rand() * (t1 - t0));
      }
    }
  });
  for (let i = 0; i < o.leads; i++) eng.spawn(`L${i + 1}`, typeof o.route === "function" ? o.route(i) : o.route);
  const dt = o.dtMs ?? 50;
  for (let t = 0; t < o.seconds * 1000; t += dt) {
    eng.tick(dt);
    for (const [id, at] of decideAt) {
      if (eng.t < at) continue;
      decideAt.delete(id);
      let x = rand() * total,
        pick: Reason = "idle";
      for (const r of REASONS) {
        x -= w[r] ?? 0;
        if (x <= 0) {
          pick = r;
          break;
        }
      }
      eng.signal(id, pick);
    }
  }
  return eng.stats();
}
