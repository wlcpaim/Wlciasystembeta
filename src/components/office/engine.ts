import { FLOOR_VARIANTS, META, TILE_W, loadSprites, type LoadState, type Sprites } from "./assets";
import { PROPS, ROOM, SLOT, templateFor, type Part } from "./layout";
import type { AgentInfo, AgentState, OfficeBot, OfficeEvent, OfficeRecent, OfficeStats } from "./types";

export const STATE_COLOR: Record<AgentState, string> = {
  waiting: "#4ade80",
  receiving: "#fbbf24",
  analyzing: "#fbbf24",
  attending: "#38bdf8",
  finishing: "#c084fc",
  unavailable: "#6b7280",
};

const MAX_BOTS = 12;
const TOP_PAD = 96; // espaço do HUD (topo)
const BOT_PAD = 28;
const FX_MS = { receiving: 2500, analyzing: 1500, attending: 7000, finishing: 2500 } as const;

type Agent = {
  id: string;
  name: string;
  username: string | null;
  persona: string;
  isActive: boolean;
  busyLeads: number;
  completed: number;
  leads: number;
  recent: OfficeRecent[];
  state: AgentState;
};
type Fx = { state: AgentState; until: number };
type Placed = { sprite: string; x: number; y: number; w: number; h: number };
type Station = {
  id: string;
  order: number;
  slot: { gx: number; gy: number };
  parts: Placed[];
  hit: { x0: number; y0: number; x1: number; y1: number };
};
type Rect = { x0: number; y0: number; x1: number; y1: number };

export class OfficeEngine {
  private ctx: CanvasRenderingContext2D;
  private sprites: Sprites | null = null;
  private agents: Agent[] = [];
  private stations: Station[] = [];
  private fx = new Map<string, Fx>();
  private seen = new Set<string>();
  private selected: string | null = null;
  private raf = 0;
  private dirty = true;
  private lastStatsKey = "";
  private layoutKey = "";
  private disposed = false;
  private W = 0;
  private H = 0;
  private dpr = 1;
  private tw = 64; // largura do piso em px CSS
  private ox = 0;
  private oy = 0;
  private bg: HTMLCanvasElement | null = null;
  private room: { x0: number; x1: number; y0: number; y1: number } | null = null;
  private drawables: { order: number; parts: Placed[]; station?: Station }[] = [];

  constructor(
    private canvas: HTMLCanvasElement,
    private onStats: (s: OfficeStats) => void,
    private onLoad?: (s: LoadState) => void
  ) {
    this.ctx = canvas.getContext("2d")!;
    this.load();
  }

  /** Carrega os sprites; o progresso/erro vai para onLoad (tela de preload). */
  private load() {
    this.sprites = null;
    this.bg = null;
    loadSprites((s) => {
      if (!this.disposed) this.onLoad?.(s);
    })
      .then((s) => {
        if (this.disposed) return;
        this.sprites = s;
        this.layout();
      })
      .catch(() => {
        /* o erro detalhado já foi enviado ao onLoad */
      });
  }

  retry() {
    this.load();
  }

  resize(cssW: number, cssH: number, dpr: number) {
    this.W = cssW;
    this.H = cssH;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(cssW * dpr));
    this.canvas.height = Math.max(1, Math.round(cssH * dpr));
    this.layout();
  }

  setBots(bots: OfficeBot[]) {
    const prev = new Map(this.agents.map((a) => [a.id, a]));
    this.agents = bots.slice(0, MAX_BOTS).map((b) => {
      const a = prev.get(b.id) ?? ({ id: b.id, state: "waiting" } as Agent);
      a.name = b.name;
      a.username = b.username;
      a.persona = b.persona;
      a.isActive = b.isActive;
      a.busyLeads = b.busyLeads;
      a.completed = b.completed;
      a.leads = b.leads;
      a.recent = b.recent;
      return a;
    });
    const key = this.agents.map((a) => a.id).join(",");
    if (key !== this.layoutKey) {
      this.layoutKey = key;
      this.layout();
    }
    this.refreshStates();
  }

  /** serverNow: relógio do servidor no momento da resposta. */
  pushEvents(events: OfficeEvent[], serverNow: number) {
    const now = performance.now();
    for (const ev of events) {
      if (this.seen.has(ev.id)) continue;
      this.seen.add(ev.id);
      if (this.seen.size > 2000) this.seen = new Set([...this.seen].slice(-1000));
      const age = Math.max(0, serverNow - Date.parse(ev.at));
      const st: AgentState = ev.type === "lead_message" ? "receiving" : ev.type === "agent_message" ? "attending" : "finishing";
      const dur = FX_MS[st as keyof typeof FX_MS] - age;
      if (dur > 0) this.fx.set(ev.botId, { state: st, until: now + dur });
    }
    this.refreshStates();
  }

  pickAgent(cssX: number, cssY: number): string | null {
    for (let i = this.stations.length - 1; i >= 0; i--) {
      const h = this.stations[i].hit;
      if (cssX >= h.x0 && cssX <= h.x1 && cssY >= h.y0 && cssY <= h.y1) return this.stations[i].id;
    }
    return null;
  }

  select(id: string | null) {
    this.selected = id;
    this.dirty = true;
  }

  getAgentInfo(id: string): AgentInfo | null {
    const a = this.agents.find((x) => x.id === id);
    return a
      ? { id: a.id, name: a.name, username: a.username, persona: a.persona, state: a.state, completed: a.completed, leads: a.leads, recent: a.recent }
      : null;
  }

  start() {
    if (this.raf) return;
    this.dirty = true;
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      this.refreshStates();
      if (this.dirty) {
        this.dirty = false;
        this.render();
      }
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.disposed = !this.canvas.isConnected ? true : this.disposed;
  }

  /* ---------------- estado ---------------- */

  private deriveState(a: Agent, now: number): AgentState {
    if (!a.isActive) return "unavailable";
    const f = this.fx.get(a.id);
    if (f && f.until > now) return f.state === "receiving" && f.until - now < FX_MS.analyzing ? "analyzing" : f.state;
    return a.busyLeads > 0 ? "attending" : "waiting";
  }

  private refreshStates() {
    const now = performance.now();
    let changed = false;
    for (const a of this.agents) {
      const s = this.deriveState(a, now);
      if (s !== a.state) {
        a.state = s;
        changed = true;
      }
    }
    if (changed) this.dirty = true;
    const st: OfficeStats = {
      inService: this.agents.filter((a) => a.state === "attending" || a.state === "analyzing" || a.state === "receiving").length,
      available: this.agents.filter((a) => a.state === "waiting").length,
      total: this.agents.length,
      completed: this.agents.reduce((s, a) => s + a.completed, 0),
    };
    const key = `${st.inService}|${st.available}|${st.total}|${st.completed}`;
    if (key !== this.lastStatsKey) {
      this.lastStatsKey = key;
      this.onStats(st);
    }
  }

  /* ---------------- layout ---------------- */

  private P(gx: number, gy: number) {
    return { x: this.ox + ((gx - gy) * this.tw) / 2, y: this.oy + ((gx + gy) * this.tw) / 4 };
  }

  /** Posiciona um sprite (âncora = centro da pegada no chão; `onTopOf` sobe a altura do apoio). */
  private place(sprite: string, gx: number, gy: number, u: number, onTopOf?: string): Placed {
    const m = META[sprite];
    const lift = onTopOf ? META[onTopOf].body : 0;
    const c = this.P(gx, gy);
    return { sprite, x: c.x - m.ax * u, y: c.y - (m.ay + lift) * u, w: m.w * u, h: m.h * u };
  }

  private layout() {
    if (!this.W || !this.H) return;
    const n = this.agents.length;
    const cols = Math.max(1, Math.ceil(Math.sqrt(n)));
    const rows = Math.max(1, Math.ceil(n / cols));
    const m = ROOM.margin;
    const r = { x0: -m, x1: Math.ceil(cols * SLOT.w) + m, y0: -m, y1: Math.ceil(rows * SLOT.d) + m };
    this.room = r;
    const rw = r.x1 - r.x0;
    const rd = r.y1 - r.y0;
    const availH = this.H - TOP_PAD - BOT_PAD;
    const wUnits = (rw + rd) / 2 + 0.2;
    const hUnits = (rw + rd) / 4 + ROOM.wallH + 0.15;
    this.tw = Math.max(ROOM.minTile, Math.min(ROOM.maxTile, this.W / wUnits, availH / hUnits));
    const tw = this.tw;
    this.ox = this.W / 2 - ((r.x0 + r.x1 - r.y0 - r.y1) * tw) / 4;
    const total = ((rw + rd) * tw) / 4 + ROOM.wallH * tw + 0.15 * tw;
    this.oy = TOP_PAD + (availH - total) / 2 - ((r.x0 + r.y0) * tw) / 4 + ROOM.wallH * tw;

    const u = tw / TILE_W;
    this.stations = this.agents.map((a, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const sx = col * SLOT.w;
      const sy = row * SLOT.d;
      const parts = templateFor(col, row).parts.map((p: Part) => this.place(p.sprite, sx + p.gx, sy + p.gy, u, p.onTopOf));
      const hit: Rect = {
        x0: Math.min(...parts.map((q) => q.x)),
        y0: Math.min(...parts.map((q) => q.y)),
        x1: Math.max(...parts.map((q) => q.x + q.w)),
        y1: Math.max(...parts.map((q) => q.y + q.h)),
      };
      return { id: a.id, order: sx + sy + (SLOT.w + SLOT.d) / 2, slot: { gx: sx, gy: sy }, parts, hit };
    });
    const props = PROPS.map((p) => ({ order: p.gx + p.gy, parts: [this.place(p.sprite, p.gx, p.gy, u)] }));
    this.drawables = [...this.stations.map((s) => ({ order: s.order, parts: s.parts, station: s })), ...props].sort(
      (a, b) => a.order - b.order
    );
    this.buildBackground();
    this.dirty = true;
  }

  /** Sala pré-renderizada: piso de carpete + duas paredes de fundo com janelas. */
  private buildBackground() {
    if (!this.sprites || !this.room) return;
    const bg = document.createElement("canvas");
    bg.width = this.canvas.width;
    bg.height = this.canvas.height;
    const g = bg.getContext("2d")!;
    g.scale(this.dpr, this.dpr);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.fillStyle = "#05080d";
    g.fillRect(0, 0, this.W, this.H);
    const { x0, x1, y0, y1 } = this.room;
    const tw = this.tw;
    const u = tw / TILE_W;
    for (let gx = x0; gx < x1; gx++) {
      for (let gy = y0; gy < y1; gy++) {
        const p = this.P(gx, gy);
        const v = (((Math.imul(gx, 73856093) ^ Math.imul(gy, 19349663)) >>> 0) % FLOOR_VARIANTS);
        const mt = META[`floor${v}`];
        g.drawImage(this.sprites[`floor${v}`], p.x - tw / 2, p.y, mt.w * u, mt.h * u);
      }
    }
    // paredes de fundo: NW (esquerda, ao longo de gy) e NE (direita, ao longo de gx)
    this.drawWall(g, { gx: x0, gy: y0 }, { gx: x0, gy: y1 }, "#31465f", "#23344a");
    this.drawWall(g, { gx: x0, gy: y0 }, { gx: x1, gy: y0 }, "#263a52", "#1b2a3d");
    this.bg = bg;
  }

  private drawWall(
    g: CanvasRenderingContext2D,
    a: { gx: number; gy: number },
    b: { gx: number; gy: number },
    fill: string,
    base: string
  ) {
    const pa = this.P(a.gx, a.gy);
    const pb = this.P(b.gx, b.gy);
    const h = ROOM.wallH * this.tw;
    // ponto na parede: t (0..1) ao longo, z (0..1) em altura
    const at = (t: number, z: number): [number, number] => [pa.x + (pb.x - pa.x) * t, pa.y + (pb.y - pa.y) * t - h * z];
    const quad = (t0: number, t1: number, z0: number, z1: number, style: string | CanvasGradient) => {
      g.beginPath();
      g.moveTo(...at(t0, z0));
      g.lineTo(...at(t1, z0));
      g.lineTo(...at(t1, z1));
      g.lineTo(...at(t0, z1));
      g.closePath();
      g.fillStyle = style;
      g.fill();
    };
    quad(0, 1, 0, 1, fill);
    quad(0, 1, 0, 0.1, base); // rodapé
    quad(0, 1, 0.97, 1, "#38e8c6"); // friso no topo
    const len = Math.hypot(b.gx - a.gx, b.gy - a.gy); // comprimento em pisos
    for (let k = 0.5; k + 1.5 <= len; k += 2) {
      // janela de 1 piso a cada 2 pisos
      const t0 = k / len;
      const t1 = (k + 1) / len;
      const [wx, wy] = at(t0, 0.72);
      const gr = g.createLinearGradient(wx, wy, wx, wy + h * 0.4);
      gr.addColorStop(0, "#8fd0ff");
      gr.addColorStop(1, "#4a86c4");
      quad(t0 - 0.012, t1 + 0.012, 0.3, 0.76, "#0f1b2b"); // moldura
      quad(t0, t1, 0.33, 0.73, gr);
    }
  }

  /* ---------------- render ---------------- */

  private render() {
    const g = this.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this.sprites || !this.bg) return;
    g.drawImage(this.bg, 0, 0);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";

    // marcação da estação selecionada (no chão, antes dos objetos)
    const sel = this.stations.find((s) => s.id === this.selected);
    const selAgent = sel ? this.agents.find((a) => a.id === sel.id) : null;
    if (sel && selAgent) {
      const { gx, gy } = sel.slot;
      const a = this.P(gx, gy);
      const b = this.P(gx + SLOT.w, gy);
      const e = this.P(gx + SLOT.w, gy + SLOT.d);
      const f = this.P(gx, gy + SLOT.d);
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.lineTo(e.x, e.y);
      g.lineTo(f.x, f.y);
      g.closePath();
      g.fillStyle = `${STATE_COLOR[selAgent.state]}26`;
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = STATE_COLOR[selAgent.state];
      g.stroke();
    }

    for (const d of this.drawables) {
      for (const p of d.parts) g.drawImage(this.sprites[p.sprite], p.x, p.y, p.w, p.h);
      if (d.station) {
        const a = this.agents.find((x) => x.id === d.station!.id);
        if (a) this.drawTag(a, (d.station.hit.x0 + d.station.hit.x1) / 2, d.station.hit.y0 - 4);
      }
    }
  }

  private drawTag(a: Agent, x: number, bottom: number) {
    const g = this.ctx;
    const fs = Math.max(9, Math.round(this.tw * 0.15));
    g.font = `700 ${fs}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    const label = a.name.length > 14 ? `${a.name.slice(0, 13)}…` : a.name;
    const dot = fs * 0.7;
    const w = g.measureText(label).width + dot + fs * 1.4;
    const h = fs * 1.7;
    const bx = Math.round(Math.min(Math.max(x - w / 2, 2), this.W - w - 2));
    const by = Math.round(bottom - h);
    g.fillStyle = "rgba(8,14,24,0.85)";
    g.fillRect(bx, by, w, h);
    g.lineWidth = 1.5;
    g.strokeStyle = a.id === this.selected ? STATE_COLOR[a.state] : "#2b4466";
    g.strokeRect(bx + 0.75, by + 0.75, w - 1.5, h - 1.5);
    g.fillStyle = STATE_COLOR[a.state];
    g.fillRect(bx + fs * 0.5, by + (h - dot) / 2, dot, dot);
    g.fillStyle = "#e6eef8";
    g.textBaseline = "middle";
    g.fillText(label, bx + fs * 0.5 + dot + fs * 0.45, by + h / 2 + 1);
  }
}
