/**
 * Motor da landpage (cena PNG do Cenário Studio + mecânica real de bots/leads).
 * Tudo que aparece vem de /api/cenario (dados reais). Movimento é em linha reta (atravessa tudo) por enquanto.
 */

export type SceneLayer = {
  path: string;
  name?: string;
  /** Pasta de origem do PNG (ex.: "lead de pé"). */
  category: string;
  /** Papel no motor do Cenário Studio (formatVersion 2). */
  role?: "lead" | "agent" | "bot" | "asset";
  worldX: number;
  worldY: number;
  displayWidth: number;
  displayHeight: number;
  originalWidth: number;
  originalHeight: number;
  bbox: [number, number, number, number];
  zIndex: number;
};
export type SceneConnection = {
  enabled: boolean;
  endpoint: string;
  pollMs: number;
  retryMs: number;
  pauseWhenHidden: boolean;
};
export type Scene = {
  formatVersion?: number;
  name?: string;
  world: { width: number; height: number };
  zoom: { min: number; max: number };
  /** path ausente = chão isométrico procedural do Cenário Studio (sem bitmap). */
  floor: { path?: string | null; width: number; height: number };
  connection?: Partial<SceneConnection>;
  layers: SceneLayer[];
};

export const DEFAULT_CONNECTION: SceneConnection = { enabled: true, endpoint: "/api/cenario", pollMs: 3000, retryMs: 8000, pauseWhenHidden: true };
export const resolveConnection = (scene: Scene): SceneConnection => ({ ...DEFAULT_CONNECTION, ...(scene.connection ?? {}) });

/** Arquivos que a mecânica da landing precisa encontrar no cenário (nome do PNG, sem prefixo numérico). */
export const REQUIRED_ASSETS = [
  "lead_de_p_s.png",
  "lead_de_p_nw.png",
  "lead_sentado_n_3.png",
  "lead_sentado_n_4.png",
  "agent_male_sitting_n_2.png",
  "persona_feminina_de_p_n.png",
  "2241.png",
] as const;
export const findLayer = (layers: SceneLayer[], file: string) =>
  layers.find((x) => x.name === file || x.path.endsWith(`-${file}`) || x.path.endsWith(`_${file}`) || x.path.endsWith(`/${file}`));
export const missingAssets = (scene: Scene) => REQUIRED_ASSETS.filter((f) => !findLayer(scene.layers, f));
export type CenarioData = {
  serverTime: string;
  revenue: number;
  secretaries: number;
  bots: { id: string }[];
  leads: { id: string; botId: string; status: "engaged" | "idle"; createdAt: string }[];
};

/* ------------------------- constantes da cena (px de mundo) ------------------------- */

const SPEED = 520; // px de mundo por segundo
const RECEPTION_MS = 2500; // tempo de atendimento na recepção
const FRESH_MS = 15_000; // lead criado há menos disso na 1ª leitura ainda "chega" andando

const DYNAMIC_CATEGORIES = new Set(["agent_male_sitting", "lead sentado", "lead de pé", "persona feminina de pé"]);

/** Mesas da esquerda p/ direita. Ordem em que os bots ocupam: 3ª, 4ª, 2ª, 1ª (como na imagem da simulação). */
const FILL_ORDER = [2, 3, 1, 0];
type Desk = { agent: { x: number; y: number; z: number }; chair: { x: number; y: number }; sitZ: number; extraChairZ?: number };
const DESKS: Desk[] = [
  { agent: { x: 820, y: 530, z: 26 }, chair: { x: 776, y: 781 }, sitZ: 32, extraChairZ: 33 },
  { agent: { x: 1139, y: 525, z: 26 }, chair: { x: 1111, y: 779 }, sitZ: 28, extraChairZ: 29 },
  { agent: { x: 1499, y: 527, z: 13 }, chair: { x: 1491, y: 800 }, sitZ: 20 },
  { agent: { x: 1818, y: 537, z: 12 }, chair: { x: 1773, y: 773 }, sitZ: 20 },
];
const chairFeet = (d: Desk) => ({ x: d.chair.x + 72.5, y: d.chair.y + 127 });

const SOFA_Z = 5;
const SOFA_SEATS = [-627, -511, -339, -223, -50, 66].map((x) => ({ x, y: 1606 }));

const SPAWN = { x: 1158, y: 4150 }; // tapete da entrada
const RECEPTION_Y = 3090; // pés do lead em frente ao balcão
const SECRETARY = { y: 2670, cx: 1494, gap: 80, w: 73.57, max: 4, z: 2 };

type Pose = "stand" | "sit";
type Face = "s" | "nw";
type Place = "reception" | "desk" | "queue" | "sofa" | "exit";
type Phase = "reception" | "routed" | "leaving";

type Lead = {
  id: string;
  botId: string;
  status: "engaged" | "idle";
  order: number;
  x: number;
  y: number;
  pose: Pose;
  face: Face;
  phase: Phase;
  place: Place;
  qIdx: number;
  sec: number;
  seat: number | null;
  attendUntil: number | null;
  root: HTMLDivElement;
  kids: { s: SVGSVGElement; nw: SVGSVGElement; sofa: SVGSVGElement; desk: SVGSVGElement };
  shown: string;
};

const NS = "http://www.w3.org/2000/svg";

function sprite(base: string, l: SceneLayer, w = l.displayWidth, h = l.displayHeight): SVGSVGElement {
  const s = document.createElementNS(NS, "svg");
  const b = l.bbox;
  s.setAttribute("viewBox", `${b[0]} ${b[1]} ${b[2] - b[0]} ${b[3] - b[1]}`);
  s.style.cssText = `position:absolute;display:block;overflow:hidden;pointer-events:none;width:${w}px;height:${h}px`;
  const im = document.createElementNS(NS, "image");
  im.setAttribute("href", base + l.path);
  im.setAttribute("width", String(l.originalWidth));
  im.setAttribute("height", String(l.originalHeight));
  s.appendChild(im);
  return s;
}

export class Cenario {
  private stage: HTMLDivElement;
  private world: HTMLDivElement;
  private cam = { x: 0, y: 0, k: 1 };
  private ctl = new AbortController();
  private ro: ResizeObserver;
  private raf = 0;
  private last = 0;
  private dead = false;
  private first = true;
  private counter = 0;

  private bounds: { l: number; t: number; r: number; b: number };
  private agents: SVGSVGElement[] = [];
  private secs: SVGSVGElement[] = [];
  private secN = 0;
  private botDesk = new Map<string, number>();
  private occ = new Map<string, string>();
  private leads = new Map<string, Lead>();
  private L: Record<"stand_s" | "stand_nw" | "sit_sofa" | "sit_desk" | "agent" | "sec" | "chair", SceneLayer>;

  constructor(private root: HTMLElement, private scene: Scene, private base = "/cenario/") {
    const miss = missingAssets(scene);
    if (miss.length) throw new Error(`asset ausente no cenário: ${miss.join(", ")}`);
    const find = (f: string) => findLayer(scene.layers, f)!;
    this.L = {
      stand_s: find("lead_de_p_s.png"),
      stand_nw: find("lead_de_p_nw.png"),
      sit_sofa: find("lead_sentado_n_3.png"),
      sit_desk: find("lead_sentado_n_4.png"),
      agent: find("agent_male_sitting_n_2.png"),
      sec: find("persona_feminina_de_p_n.png"),
      chair: find("2241.png"),
    };

    // enquadramento = todas as camadas originais (mesmo enquadramento do cenário aprovado)
    const ls = scene.layers;
    this.bounds = {
      l: Math.min(...ls.map((x) => x.worldX)),
      t: Math.min(...ls.map((x) => x.worldY)),
      r: Math.max(...ls.map((x) => x.worldX + x.displayWidth)),
      b: Math.max(...ls.map((x) => x.worldY + x.displayHeight)),
    };

    this.stage = document.createElement("div");
    const st = this.stage.style;
    st.cssText = "position:relative;width:100%;height:100%;overflow:hidden;isolation:isolate;touch-action:none;background-repeat:repeat;background-color:oklch(.64 .025 80)";
    if (scene.floor.path) st.backgroundImage = `url("${base}${scene.floor.path}")`;
    this.world = document.createElement("div");
    this.world.style.cssText = `position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none;width:${scene.world.width}px;height:${scene.world.height}px`;
    this.stage.appendChild(this.world);
    root.appendChild(this.stage);

    // camadas estáticas (cenário). Removidas: bots, leads e secretária (viram dinâmicos).
    for (const l of ls) {
      if (DYNAMIC_CATEGORIES.has(l.category) || l.role === "lead" || l.role === "agent" || l.role === "bot") continue;
      const s = sprite(base, l);
      s.style.left = `${l.worldX}px`;
      s.style.top = `${l.worldY}px`;
      s.style.zIndex = String(l.zIndex);
      this.world.appendChild(s);
    }
    // cadeira do lead nas mesas 1 e 2 (as mesas 3 e 4 já têm no cenário)
    for (const d of DESKS) {
      if (d.extraChairZ === undefined) continue;
      const s = sprite(base, this.L.chair);
      s.style.left = `${d.chair.x}px`;
      s.style.top = `${d.chair.y}px`;
      s.style.zIndex = String(d.extraChairZ);
      this.world.appendChild(s);
    }
    // agentes (bots) sentados: um por mesa, só aparecem quando há bot ativo
    for (const d of DESKS) {
      const s = sprite(base, this.L.agent);
      s.style.left = `${d.agent.x}px`;
      s.style.top = `${d.agent.y}px`;
      s.style.zIndex = String(d.agent.z);
      s.style.opacity = "0";
      s.style.transition = "opacity .4s";
      this.world.appendChild(s);
      this.agents.push(s);
    }
    // secretárias (apis): até 4 no balcão
    for (let i = 0; i < SECRETARY.max; i++) {
      const s = sprite(base, this.L.sec);
      s.style.top = `${SECRETARY.y}px`;
      s.style.zIndex = String(SECRETARY.z);
      s.style.opacity = "0";
      s.style.transition = "opacity .4s";
      this.world.appendChild(s);
      this.secs.push(s);
    }
    this.layoutSecs();

    this.bindCamera();
    this.ro = new ResizeObserver(() => this.fit());
    this.ro.observe(this.stage);
    this.fit();
    this.raf = requestAnimationFrame(this.tick);
  }

  /* ------------------------------ dados reais ------------------------------ */

  update(data: CenarioData) {
    // bots -> mesas
    this.botDesk.clear();
    data.bots.slice(0, DESKS.length).forEach((b, i) => this.botDesk.set(b.id, FILL_ORDER[i]));
    const used = new Set(this.botDesk.values());
    this.agents.forEach((a, i) => (a.style.opacity = used.has(i) ? "1" : "0"));
    for (const k of [...this.occ.keys()]) if (!this.botDesk.has(k)) this.occ.delete(k);

    // secretárias (apis)
    const n = Math.min(SECRETARY.max, Math.max(0, data.secretaries));
    if (n !== this.secN) {
      this.secN = n;
      this.layoutSecs();
    }

    // leads
    const now = performance.now();
    const serverNow = Date.parse(data.serverTime);
    const present = new Set<string>();
    for (const d of data.leads) {
      if (!this.botDesk.has(d.botId)) continue;
      present.add(d.id);
      const cur = this.leads.get(d.id);
      if (cur) {
        cur.status = d.status;
        cur.botId = d.botId;
        if (cur.phase === "leaving") cur.phase = "routed";
        continue;
      }
      const fresh = serverNow - Date.parse(d.createdAt) < FRESH_MS;
      this.addLead(d.id, d.botId, d.status, !(this.first && !fresh));
    }
    for (const l of this.leads.values()) if (!present.has(l.id) && l.phase !== "leaving") l.phase = "leaving";
    this.first = false;
    this.assign(now);
    for (const l of this.leads.values()) if (l.attendUntil === -1) this.snap(l);
  }

  /** spawn=true: chega pelo tapete e passa pela recepção. false: já aparece na posição real (estado atual). */
  private addLead(id: string, botId: string, status: "engaged" | "idle", spawn: boolean) {
    const root = document.createElement("div");
    root.style.cssText = "position:absolute;left:0;top:0;pointer-events:none;will-change:transform";
    const mk = (l: SceneLayer) => {
      const s = sprite(this.base, l);
      s.style.left = `${-l.displayWidth / 2}px`;
      s.style.top = `${-l.displayHeight}px`;
      s.style.display = "none";
      root.appendChild(s);
      return s;
    };
    const kids = { s: mk(this.L.stand_s), nw: mk(this.L.stand_nw), sofa: mk(this.L.sit_sofa), desk: mk(this.L.sit_desk) };
    this.world.appendChild(root);
    const lead: Lead = {
      id, botId, status, order: this.counter++,
      x: SPAWN.x, y: SPAWN.y, pose: "stand", face: "nw",
      phase: spawn && this.secN > 0 ? "reception" : "routed",
      place: "reception", qIdx: 0, sec: -1, seat: null,
      attendUntil: spawn ? null : -1, // -1 = posicionar direto (sem andar)
      root, kids, shown: "",
    };
    if (spawn && this.secN === 0) lead.phase = "routed";
    this.leads.set(id, lead);
  }

  private snap(l: Lead) {
    const t = this.targetOf(l);
    l.x = t.x;
    l.y = t.y;
    l.attendUntil = null;
    l.pose = l.place === "desk" || l.place === "sofa" ? "sit" : "stand";
    l.face = l.place === "queue" ? "nw" : "s";
    this.paint(l);
  }

  /* ------------------------------ lógica ------------------------------ */

  private secX(i: number) {
    return SECRETARY.cx + (i - (this.secN - 1) / 2) * SECRETARY.gap;
  }

  private layoutSecs() {
    this.secs.forEach((s, i) => {
      s.style.left = `${this.secX(i) - SECRETARY.w / 2}px`;
      s.style.opacity = i < this.secN ? "1" : "0";
    });
  }

  private assign(now: number) {
    void now;
    const all = [...this.leads.values()].sort((a, b) => a.order - b.order);

    // recepção: cada lead numa fila da secretária menos ocupada
    const load = Array.from({ length: Math.max(1, this.secN) }, () => 0);
    for (const l of all) if (l.phase === "reception" && l.sec >= 0 && l.sec < this.secN) load[l.sec]++;
    for (const l of all) {
      if (l.phase !== "reception") continue;
      if (this.secN === 0) { l.phase = "routed"; continue; }
      if (l.sec < 0 || l.sec >= this.secN) {
        let best = 0;
        for (let i = 1; i < this.secN; i++) if (load[i] < load[best]) best = i;
        l.sec = best;
        load[best]++;
      }
    }
    const seen = new Array(Math.max(1, this.secN)).fill(0);
    for (const l of all) {
      if (l.phase !== "reception") continue;
      l.place = "reception";
      l.qIdx = seen[l.sec]++;
    }

    // saindo
    for (const l of all) if (l.phase === "leaving") { l.place = "exit"; l.seat = null; }

    // mesas: 1 lead sentado por bot (o que já está ali continua); demais esperam em fila
    const byBot = new Map<string, Lead[]>();
    for (const l of all) {
      if (l.phase !== "routed") continue;
      if (l.status === "engaged" && this.botDesk.has(l.botId)) {
        if (!byBot.has(l.botId)) byBot.set(l.botId, []);
        byBot.get(l.botId)!.push(l);
      }
    }
    for (const botId of this.botDesk.keys()) {
      const list = byBot.get(botId) ?? [];
      if (!list.length) { this.occ.delete(botId); continue; }
      const keep = list.find((l) => l.id === this.occ.get(botId)) ?? list[0];
      this.occ.set(botId, keep.id);
      let q = 0;
      for (const l of list) {
        if (l === keep) { l.place = "desk"; l.qIdx = 0; }
        else { l.place = "queue"; l.qIdx = q++; }
      }
    }

    // sofá (time out): ocioso há 2min
    for (const l of all) {
      if (l.phase === "routed" && !(l.status === "engaged" && this.botDesk.has(l.botId))) l.place = "sofa";
    }
    for (const l of all) if (l.place !== "sofa") l.seat = null;
    const taken = new Set<number>();
    for (const l of all) if (l.place === "sofa" && l.seat !== null) taken.add(l.seat);
    for (const l of all) {
      if (l.place !== "sofa" || l.seat !== null) continue;
      for (let i = 0; i < SOFA_SEATS.length; i++) if (!taken.has(i)) { l.seat = i; taken.add(i); break; }
    }
  }

  private targetOf(l: Lead): { x: number; y: number } {
    switch (l.place) {
      case "reception": return { x: this.secX(Math.max(0, l.sec)), y: RECEPTION_Y + l.qIdx * 110 };
      case "desk": {
        const d = this.botDesk.get(l.botId);
        return d === undefined ? SPAWN : chairFeet(DESKS[d]);
      }
      case "queue": {
        const d = this.botDesk.get(l.botId);
        if (d === undefined) return SPAWN;
        const c = chairFeet(DESKS[d]);
        return { x: c.x, y: c.y + 130 * (l.qIdx + 1) };
      }
      case "sofa": return l.seat === null ? { x: -280, y: 1950 } : SOFA_SEATS[l.seat];
      default: return SPAWN;
    }
  }

  private step(l: Lead, dt: number, now: number) {
    if (l.attendUntil === -1) return;
    const t = this.targetOf(l);
    const dx = t.x - l.x;
    const dy = t.y - l.y;
    const d = Math.hypot(dx, dy);
    if (d > 2) {
      l.pose = "stand";
      const s = Math.min(d, SPEED * dt);
      l.x += (dx / d) * s;
      l.y += (dy / d) * s;
      l.face = dy < 0 && Math.abs(dy) > Math.abs(dx) * 0.3 ? "nw" : "s";
      return;
    }
    l.x = t.x;
    l.y = t.y;
    if (l.place === "desk" || l.place === "sofa") { l.pose = "sit"; return; }
    l.pose = "stand";
    if (l.place === "reception" || l.place === "queue") l.face = "nw";
    if (l.place === "reception" && l.qIdx === 0) {
      if (l.attendUntil === null) l.attendUntil = now + RECEPTION_MS;
      else if (now >= l.attendUntil) { l.phase = "routed"; l.attendUntil = null; }
    }
    if (l.place === "exit") {
      l.root.remove();
      this.leads.delete(l.id);
    }
  }

  private paint(l: Lead) {
    let key: string;
    let z: number;
    if (l.pose === "sit") {
      if (l.place === "desk") { key = "desk"; z = DESKS[this.botDesk.get(l.botId) ?? 2].sitZ; }
      else { key = "sofa"; z = SOFA_Z; }
    } else {
      key = l.face;
      z = 100 + Math.round(l.y / 10);
    }
    if (key !== l.shown) {
      l.shown = key;
      l.kids.s.style.display = key === "s" ? "block" : "none";
      l.kids.nw.style.display = key === "nw" ? "block" : "none";
      l.kids.sofa.style.display = key === "sofa" ? "block" : "none";
      l.kids.desk.style.display = key === "desk" ? "block" : "none";
    }
    l.root.style.zIndex = String(z);
    l.root.style.transform = `translate(${l.x}px,${l.y}px)`;
  }

  private tick = (t: number) => {
    if (this.dead) return;
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(0.1, Math.max(0, (t - this.last) / 1000));
    this.last = t;
    if (document.hidden) return;
    const now = performance.now();
    this.assign(now);
    for (const l of [...this.leads.values()]) {
      this.step(l, dt, now);
      if (this.leads.has(l.id)) this.paint(l);
    }
  };

  /* ------------------------------ câmera ------------------------------ */

  private render() {
    const c = this.cam;
    this.world.style.transform = `translate(${c.x}px,${c.y}px) scale(${c.k})`;
    if (this.scene.floor.path) {
      this.stage.style.backgroundSize = `${this.scene.floor.width * c.k}px ${this.scene.floor.height * c.k}px`;
      this.stage.style.backgroundPosition = `${c.x}px ${c.y}px`;
    }
  }

  private fit() {
    if (this.dead) return;
    const w = this.stage.clientWidth;
    const h = this.stage.clientHeight;
    if (w <= 0 || h <= 0) return;
    const b = this.bounds;
    const z = this.scene.zoom;
    this.cam.k = Math.max(z.min, Math.min(z.max, Math.min(w / (b.r - b.l), h / (b.b - b.t)) * 0.8));
    this.cam.x = w / 2 - ((b.l + b.r) / 2) * this.cam.k;
    this.cam.y = h / 2 - ((b.t + b.b) / 2) * this.cam.k;
    this.render();
  }

  private bindCamera() {
    const st = this.stage;
    const sig = { signal: this.ctl.signal };
    const pts = new Map<number, { x: number; y: number }>();
    let prev: { x: number; y: number; d: number } | null = null;
    const local = (e: PointerEvent | WheelEvent) => {
      const r = st.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const gesture = () => {
      const p = [...pts.values()];
      if (!p.length) return null;
      if (p.length === 1) return { x: p[0].x, y: p[0].y, d: 0 };
      return { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2, d: Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y) };
    };
    const zoomAt = (x: number, y: number, f: number) => {
      const z = this.scene.zoom;
      const k = Math.max(z.min, Math.min(z.max, this.cam.k * f));
      const r = k / this.cam.k;
      this.cam.x = x - (x - this.cam.x) * r;
      this.cam.y = y - (y - this.cam.y) * r;
      this.cam.k = k;
    };
    st.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      st.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, local(e));
      prev = gesture();
    }, sig);
    st.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, local(e));
      const next = gesture();
      if (next && prev) {
        if (next.d > 0 && prev.d > 0) zoomAt(prev.x, prev.y, next.d / prev.d);
        this.cam.x += next.x - prev.x;
        this.cam.y += next.y - prev.y;
        this.render();
      }
      prev = next;
    }, sig);
    const rel = (e: PointerEvent) => { pts.delete(e.pointerId); prev = gesture(); };
    for (const t of ["pointerup", "pointercancel", "lostpointercapture"] as const) st.addEventListener(t, rel, sig);
    st.addEventListener("wheel", (e) => {
      e.preventDefault();
      const p = local(e);
      const delta = -e.deltaY * (e.deltaMode === 1 ? 0.05 : e.deltaMode ? 1 : 0.002) * (e.ctrlKey ? 10 : 1);
      zoomAt(p.x, p.y, Math.pow(2, delta));
      this.render();
    }, { passive: false, signal: this.ctl.signal });
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.ctl.abort();
    this.stage.remove();
    this.leads.clear();
  }
}
