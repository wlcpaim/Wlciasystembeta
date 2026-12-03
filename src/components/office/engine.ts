import { FLOOR_VARIANTS, META, TILE_W, loadSprites, type Sprites } from "./assets";
import type { AgentInfo, AgentState, OfficeBot, OfficeEvent, OfficeRecent, OfficeStats } from "./types";

export const STATE_COLOR: Record<AgentState, string> = {
  waiting: "#4ade80",
  receiving: "#fbbf24",
  analyzing: "#fbbf24",
  attending: "#38bdf8",
  finishing: "#c084fc",
  unavailable: "#6b7280",
};

/* Geometria (unidades de piso). Mesa: kneehole para SW; cadeira no lado SW, voltada para NE. */
const SLOT_X = 2.5; // largura da estação (eixo gx, ↘)
const SLOT_Y = 2.3; // profundidade da estação (eixo gy, ↙)
const DESK_OFF = { x: 1.25, y: 0.75 }; // centro da mesa dentro da estação
const CHAIR_OFF = { x: -0.3, y: 0.4 }; // cadeira em relação à borda SW da mesa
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
type Station = {
  id: string;
  order: number;
  slot: { gx: number; gy: number };
  hit: { x0: number; y0: number; x1: number; y1: number };
};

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
  private err = "";

  constructor(private canvas: HTMLCanvasElement, private onStats: (s: OfficeStats) => void) {
    this.ctx = canvas.getContext("2d")!;
    loadSprites()
      .then((s) => {
        if (this.disposed) return;
        this.sprites = s;
        this.layout();
      })
      .catch((e: unknown) => {
        this.err = e instanceof Error ? e.message : String(e);
        console.error("[office] falha ao carregar sprites:", this.err);
        this.dirty = true;
      });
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

  private layout() {
    if (!this.W || !this.H) return;
    const n = this.agents.length;
    const cols = Math.max(1, Math.ceil(Math.sqrt(n)));
    const rows = Math.max(1, Math.ceil(n / cols));
    const gxE = cols * SLOT_X;
    const gyE = rows * SLOT_Y;
    const availH = this.H - TOP_PAD - BOT_PAD;
    const wUnits = (gxE + gyE) / 2 + 0.5;
    const hUnits = (gxE + gyE) / 4 + 1.4;
    this.tw = Math.max(36, Math.min(120, this.W / wUnits, availH / hUnits));
    this.ox = this.W / 2 + ((gyE - gxE) * this.tw) / 4;
    this.oy = TOP_PAD + (availH - hUnits * this.tw) / 2 + 0.85 * this.tw;

    const u = this.tw / TILE_W;
    const d = META.desk_sw;
    const c = META.chair_ne;
    const dL = d.ax / (TILE_W / 2); // comprimento da mesa (tiles)
    const dW = (d.w - d.ax) / (TILE_W / 2);
    this.stations = this.agents
      .map((a, i) => {
        const gx = (i % cols) * SLOT_X;
        const gy = Math.floor(i / cols) * SLOT_Y;
        const cx = gx + DESK_OFF.x;
        const cy = gy + DESK_OFF.y;
        const db = this.P(cx + dL / 2, cy + dW / 2);
        const cp = this.P(cx + CHAIR_OFF.x, cy + dW / 2 + CHAIR_OFF.y);
        const dr = { x0: db.x - d.ax * u, y0: db.y - d.ay * u, x1: db.x + (d.w - d.ax) * u, y1: db.y + (d.h - d.ay) * u };
        const cr = { x0: cp.x - c.ax * u, y0: cp.y - c.ay * u, x1: cp.x + (c.w - c.ax) * u, y1: cp.y + (c.h - c.ay) * u };
        return {
          id: a.id,
          order: gx + gy,
          slot: { gx, gy },
          hit: { x0: Math.min(dr.x0, cr.x0), y0: Math.min(dr.y0, cr.y0), x1: Math.max(dr.x1, cr.x1), y1: Math.max(dr.y1, cr.y1) },
        };
      })
      .sort((a, b) => a.order - b.order);
    this.buildBackground();
    this.dirty = true;
  }

  /** Piso isométrico cobrindo a tela inteira (pré-renderizado). */
  private buildBackground() {
    if (!this.sprites) return;
    const bg = document.createElement("canvas");
    bg.width = this.canvas.width;
    bg.height = this.canvas.height;
    const g = bg.getContext("2d")!;
    g.scale(this.dpr, this.dpr);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.fillStyle = "#05080d";
    g.fillRect(0, 0, this.W, this.H);
    const tw = this.tw;
    const u = tw / TILE_W;
    const inv = (x: number, y: number) => {
      const a = (x - this.ox) / (tw / 2);
      const b = (y - this.oy) / (tw / 4);
      return { gx: (a + b) / 2, gy: (b - a) / 2 };
    };
    const pts = [inv(-tw, -tw), inv(this.W + tw, -tw), inv(-tw, this.H + tw), inv(this.W + tw, this.H + tw)];
    const gx0 = Math.floor(Math.min(...pts.map((p) => p.gx))) - 1;
    const gx1 = Math.ceil(Math.max(...pts.map((p) => p.gx))) + 1;
    const gy0 = Math.floor(Math.min(...pts.map((p) => p.gy))) - 1;
    const gy1 = Math.ceil(Math.max(...pts.map((p) => p.gy))) + 1;
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gy = gy0; gy <= gy1; gy++) {
        const p = this.P(gx, gy);
        if (p.x < -tw || p.x > this.W + tw || p.y < -tw || p.y > this.H + tw) continue;
        const v = ((gx * 7 + gy * 13) % FLOOR_VARIANTS + FLOOR_VARIANTS) % FLOOR_VARIANTS;
        const m = META[`floor${v}`];
        g.drawImage(this.sprites[`floor${v}`], p.x - tw / 2, p.y, m.w * u, m.h * u);
      }
    }
    this.bg = bg;
  }

  /* ---------------- render ---------------- */

  private render() {
    const g = this.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this.sprites || !this.bg) {
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      g.font = "12px ui-monospace, Menlo, monospace";
      g.textAlign = "center";
      g.fillStyle = this.err ? "#f87171" : "#9fb3cc";
      const msg = this.err ? `Falha ao carregar: ${this.err}` : "Carregando escritório…";
      msg.match(/.{1,36}/g)?.forEach((ln, i) => g.fillText(ln, this.W / 2, this.H / 2 + i * 16));
      g.textAlign = "start";
      return;
    }
    g.drawImage(this.bg, 0, 0);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    const u = this.tw / TILE_W;
    const d = META.desk_sw;
    const c = META.chair_ne;
    const dL = d.ax / (TILE_W / 2);
    const dW = (d.w - d.ax) / (TILE_W / 2);

    // marcação da estação selecionada (no chão, antes dos objetos)
    const sel = this.stations.find((s) => s.id === this.selected);
    const selAgent = sel ? this.agents.find((a) => a.id === sel.id) : null;
    if (sel && selAgent) {
      const { gx, gy } = sel.slot;
      const a = this.P(gx, gy);
      const b = this.P(gx + SLOT_X, gy);
      const e = this.P(gx + SLOT_X, gy + SLOT_Y);
      const f = this.P(gx, gy + SLOT_Y);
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

    for (const s of this.stations) {
      const a = this.agents.find((x) => x.id === s.id);
      if (!a) continue;
      const cx = s.slot.gx + DESK_OFF.x;
      const cy = s.slot.gy + DESK_OFF.y;
      const db = this.P(cx + dL / 2, cy + dW / 2);
      const cp = this.P(cx + CHAIR_OFF.x, cy + dW / 2 + CHAIR_OFF.y);
      g.drawImage(this.sprites.desk_sw, db.x - d.ax * u, db.y - d.ay * u, d.w * u, d.h * u);
      g.drawImage(this.sprites.chair_ne, cp.x - c.ax * u, cp.y - c.ay * u, c.w * u, c.h * u);
      this.drawTag(a, (db.x + cp.x) / 2, s.hit.y0 - 4);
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
