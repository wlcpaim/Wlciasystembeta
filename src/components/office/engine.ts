import {
  LW,
  Painter,
  drawCooler,
  drawDesk,
  drawPerson,
  drawPlant,
  drawSeated,
  paletteFor,
  type Ctx,
  type Facing,
  type Palette,
} from "./paint";
import {
  type AgentInfo,
  type AgentState,
  type OfficeBot,
  type OfficeEvent,
  type OfficeRecent,
  type OfficeStats,
} from "./types";

type Pt = { x: number; y: number };
type Bubble = { text: string; until: number; color: string };
type Phase = "enter" | "identify" | "walk" | "desk" | "leave";

const SPEED = 40; // px lógicos / s
const IDENTIFY_S = 1.0;
const ANALYZE_S = 1.4;
const TYPING_S = 4;
const QUIET_S = 18; // sem eventos reais deste lead => atendimento encerrado
const FINISH_S = 2.2;
const MAX_LEADS = 24;
const CELL_H = 60;
const SLOT_X = [0, -13, 13];

export const STATE_COLOR: Record<AgentState, string> = {
  waiting: "#4ade80",
  receiving: "#fbbf24",
  analyzing: "#fbbf24",
  attending: "#38bdf8",
  finishing: "#c084fc",
  unavailable: "#6b7280",
};

type Agent = {
  id: string;
  name: string;
  username: string | null;
  isActive: boolean;
  completed: number;
  recent: OfficeRecent[];
  pal: Palette;
  cx: number;
  top: number;
  spotY: number;
  typingUntil: number;
  finishUntil: number;
  paidUntil: number;
  bubble: Bubble | null;
  state: AgentState;
};

type Lead = {
  id: string;
  alias: string;
  botId: string; // imutável: um lead pertence a um único agente
  isNew: boolean;
  pal: Palette;
  x: number;
  y: number;
  path: Pt[];
  phase: Phase;
  phaseT: number;
  arrivedAt: number;
  lastEventAt: number;
  slot: number;
  jitter: number;
  walk: number;
  facing: Facing;
  dir: number;
  bubble: Bubble | null;
};

export class OfficeEngine {
  private canvas: HTMLCanvasElement;
  private ctx: Ctx;
  private bg: HTMLCanvasElement | null = null;
  private p: Painter;
  private k = 1;
  private LH = 320;
  private S = 1;
  private floorTop = 38;
  private floorBot = 300;
  private seen = new Set<string>();
  private agents: Agent[] = [];
  private leads = new Map<string, Lead>();
  private t = 0;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private onStats: (s: OfficeStats) => void;
  private lastStatsKey = "";
  private selected: string | null = null;
  private layoutKey = "";

  constructor(canvas: HTMLCanvasElement, onStats: (s: OfficeStats) => void) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D indisponível");
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;
    this.p = new Painter(ctx);
    this.onStats = onStats;
  }

  /* ---------------- API pública ---------------- */

  resize(cssW: number, cssH: number, dpr: number) {
    const physW = Math.max(1, Math.round(cssW * dpr));
    const physH = Math.max(1, Math.round(cssH * dpr));
    this.canvas.width = physW;
    this.canvas.height = physH;
    this.k = physW / LW;
    this.LH = Math.round(physH / this.k);
    this.p.k = this.k;
    this.layoutKey = "";
    this.ctx.imageSmoothingEnabled = false;
    this.relayout();
  }

  setBots(bots: OfficeBot[]) {
    const prev = new Map(this.agents.map((a) => [a.id, a]));
    const next: Agent[] = bots.slice(0, 12).map((b) => {
      const a =
        prev.get(b.id) ??
        ({
          id: b.id,
          pal: paletteFor(b.id, "agent"),
          cx: 0,
          top: 0,
          spotY: 0,
          typingUntil: 0,
          finishUntil: 0,
          paidUntil: 0,
          bubble: null,
          state: "waiting",
        } as unknown as Agent);
      a.name = b.name;
      a.username = b.username;
      a.isActive = b.isActive;
      a.completed = b.completed;
      a.recent = b.recent;
      return a;
    });
    const removed = this.agents.filter((a) => !next.some((n) => n.id === a.id));
    this.agents = next;
    for (const r of removed) for (const l of [...this.leads.values()]) if (l.botId === r.id) this.leads.delete(l.id);
    const key = next.map((a) => a.id).join(",");
    if (key !== this.layoutKey) {
      this.layoutKey = key;
      this.relayout();
    }
  }

  /** serverNow: relógio do servidor no momento da resposta (evita dependência do relógio do aparelho). */
  pushEvents(events: OfficeEvent[], serverNow: number) {
    for (const ev of events) {
      if (this.seen.has(ev.id)) continue;
      this.seen.add(ev.id);
      if (this.seen.size > 2000) this.seen = new Set([...this.seen].slice(-1000));
      const age = Math.max(0, (serverNow - Date.parse(ev.at)) / 1000);
      this.apply(ev, age);
    }
  }

  pickAgent(cssX: number, cssY: number): string | null {
    const lx = (cssX / this.canvas.clientWidth) * LW;
    const ly = (cssY / this.canvas.clientHeight) * this.LH;
    for (const a of this.agents) {
      if (Math.abs(lx - a.cx) <= 22 * this.S && ly >= a.top - 2 && ly <= a.top + 46 * this.S) return a.id;
    }
    return null;
  }

  select(id: string | null) {
    this.selected = id;
  }

  getAgentInfo(id: string): AgentInfo | null {
    const a = this.agents.find((x) => x.id === id);
    return a
      ? { id: a.id, name: a.name, username: a.username, state: a.state, completed: a.completed, recent: a.recent }
      : null;
  }

  start() {
    if (this.raf) return;
    this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.acc += dt;
      if (this.acc < 1 / 30) return; // 30 fps: leve para mobile
      const step = this.acc;
      this.acc = 0;
      this.update(step);
      this.render();
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  /* ---------------- layout ---------------- */

  private relayout() {
    this.layoutKey = this.agents.map((a) => a.id).join(",");
    const n = Math.max(1, this.agents.length);
    const rows = Math.ceil(n / 2);
    this.floorTop = 40;
    this.floorBot = this.LH - 28;
    const avail = this.floorBot - this.floorTop - 6;
    const cellH = Math.min(72, avail / rows);
    this.S = cellH / CELL_H;
    const block = rows * cellH;
    const y0 = this.floorTop + 4 + (avail - block) / 2;
    this.agents.forEach((a, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      a.cx = col === 0 ? 41 : 139;
      a.top = y0 + row * cellH;
      a.spotY = a.top + 58 * this.S;
    });
    this.buildBackground();
  }

  private buildBackground() {
    if (typeof document === "undefined") return;
    const c = this.bg ?? document.createElement("canvas");
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    this.bg = c;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const p = new Painter(ctx);
    p.k = this.k;
    p.at(0, 0, 1);
    const { LH, floorTop, floorBot } = this;
    // parede
    p.r(0, 0, LW, floorTop - 2, "#101a2b");
    p.r(0, floorTop - 4, LW, 2, "#1d2c45");
    p.r(0, floorTop - 2, LW, 2, "#0a111d");
    // janelas com skyline noturna
    for (let i = 0; i < 3; i++) {
      const wx = 14 + i * 58;
      p.r(wx, 8, 44, 20, "#0b1424");
      p.r(wx + 1, 9, 42, 18, "#14233d");
      for (let b = 0; b < 6; b++) {
        const bh = 5 + ((b * 7 + i * 3) % 9);
        p.r(wx + 2 + b * 7, 27 - bh, 5, bh, "#0b1424");
        if (b % 2 === 0) p.r(wx + 3 + b * 7, 27 - bh + 2, 1, 1, "#ffd479");
      }
      p.r(wx + 21, 8, 2, 20, "#1d2c45");
    }
    p.text("WLC IA", LW / 2, 33, 6, "#38e8c6");
    // piso xadrez
    const t = 12;
    for (let y = floorTop; y < LH; y += t) {
      for (let x = 0; x < LW; x += t) {
        const dark = (Math.floor(x / t) + Math.floor((y - floorTop) / t)) % 2 === 0;
        p.r(x, y, t, t, dark ? "#1b2a3d" : "#1f3047");
      }
    }
    // corredor central
    p.r(LW / 2 - 7, floorTop, 14, LH - floorTop, "#26405c", 0.35);
    // parede inferior com porta
    p.r(0, floorBot + 8, LW, LH - floorBot - 8, "#101a2b");
    p.r(0, floorBot + 8, LW, 2, "#1d2c45");
    const dx = LW / 2 - 12;
    p.r(dx, floorBot + 8, 24, LH - floorBot - 8, "#04070c");
    p.r(dx - 2, floorBot + 6, 28, 3, "#38e8c6");
    p.r(dx + 2, floorBot + 2, 20, 4, "#17667a");
    p.text("ENTRADA", LW / 2, floorBot + 4, 3.6, "#d8fff6");
    // decoração
    drawPlant(p, 8, floorTop + 20, 1);
    drawPlant(p, LW - 8, floorTop + 20, 1);
    drawCooler(p, 8, floorBot - 2, 1);
    drawPlant(p, LW - 8, floorBot - 2, 1);
    // vaga ao lado (apenas decoração, nunca um agente fictício)
    if (this.agents.length % 2 === 1) {
      const a = this.agents[this.agents.length - 1];
      if (a) drawPlant(p, 139, a.top + 30 * this.S, 1.2 * this.S);
    }
  }

  /* ---------------- eventos reais -> simulação ---------------- */

  private apply(ev: OfficeEvent, age: number) {
    const agent = this.agents.find((a) => a.id === ev.botId);
    if (!agent) return;
    const at = this.t - age;

    if (ev.type === "agent_message") {
      agent.typingUntil = Math.max(agent.typingUntil, at + TYPING_S);
      agent.bubble = { text: "...", until: at + 2.5, color: "#38bdf8" };
      const l = this.leads.get(ev.leadId);
      if (l && l.botId === agent.id) l.lastEventAt = Math.max(l.lastEventAt, at);
      return;
    }

    if (ev.type === "completed") {
      agent.paidUntil = Math.max(agent.paidUntil, at + 3);
      agent.finishUntil = Math.max(agent.finishUntil, at + 3);
      agent.bubble = { text: "$", until: at + 3, color: "#c084fc" };
      const l = this.leads.get(ev.leadId);
      if (l && l.botId === agent.id) {
        l.bubble = { text: "OK", until: at + 3, color: "#c084fc" };
        l.lastEventAt = Math.max(l.lastEventAt, at);
      }
      return;
    }

    // lead_message
    let lead = this.leads.get(ev.leadId);
    if (lead && lead.botId !== agent.id) return; // isolamento: nunca troca de agente
    if (!lead) {
      if (age >= QUIET_S) return; // atendimento já encerrado
      if (this.leads.size >= MAX_LEADS) return;
      lead = this.spawn(ev, agent);
    } else if (lead.phase === "leave") {
      this.routeToDesk(lead, agent);
    }
    lead.lastEventAt = Math.max(lead.lastEventAt, at);
    lead.bubble = { text: "...", until: at + 2, color: "#e5e7eb" };
  }

  private freeSlot(botId: string, selfId: string): number {
    const used = new Set<number>();
    for (const l of this.leads.values()) if (l.id !== selfId && l.botId === botId && l.phase !== "leave") used.add(l.slot);
    for (let i = 0; i < 6; i++) if (!used.has(i)) return i;
    return 0;
  }

  private spawn(ev: OfficeEvent, agent: Agent): Lead {
    const jitter = ((this.leads.size % 5) - 2) * 1.5;
    const lead: Lead = {
      id: ev.leadId,
      alias: ev.alias,
      botId: agent.id,
      isNew: ev.isNew,
      pal: paletteFor(ev.leadId, "lead"),
      x: LW / 2 + jitter,
      y: this.LH + 8,
      path: [{ x: LW / 2 + jitter, y: this.floorBot - 6 }],
      phase: "enter",
      phaseT: 0,
      arrivedAt: 0,
      lastEventAt: this.t,
      slot: 0,
      jitter,
      walk: 0,
      facing: "up",
      dir: 1,
      bubble: ev.isNew ? { text: "!", until: this.t + 2, color: "#fbbf24" } : null,
    };
    this.leads.set(lead.id, lead);
    return lead;
  }

  private routeToDesk(lead: Lead, agent: Agent) {
    lead.slot = this.freeSlot(agent.id, lead.id);
    const sx = agent.cx + SLOT_X[lead.slot % 3] * this.S;
    const sy = agent.spotY + Math.floor(lead.slot / 3) * 10 * this.S;
    const cx = LW / 2 + lead.jitter;
    lead.path = [];
    if (Math.abs(lead.x - cx) > 1 || lead.y > this.floorBot - 6) lead.path.push({ x: cx, y: Math.min(lead.y, this.floorBot - 6) });
    lead.path.push({ x: cx, y: sy }, { x: sx, y: sy });
    lead.phase = "walk";
    lead.phaseT = 0;
  }

  private routeOut(lead: Lead) {
    const cx = LW / 2 + lead.jitter;
    lead.path = [{ x: cx, y: lead.y }, { x: cx, y: this.LH + 10 }];
    lead.phase = "leave";
    lead.phaseT = 0;
    lead.bubble = { text: "OK", until: this.t + 2, color: "#4ade80" };
    const ag = this.agents.find((a) => a.id === lead.botId);
    if (ag) ag.finishUntil = Math.max(ag.finishUntil, this.t + FINISH_S);
  }

  /* ---------------- update ---------------- */

  private update(dt: number) {
    this.t += dt;
    for (const l of [...this.leads.values()]) {
      const ag = this.agents.find((a) => a.id === l.botId);
      if (!ag) {
        this.leads.delete(l.id);
        continue;
      }
      l.phaseT += dt;
      if (l.bubble && l.bubble.until < this.t) l.bubble = null;

      if (l.phase === "identify") {
        if (l.phaseT >= IDENTIFY_S) this.routeToDesk(l, ag);
        continue;
      }
      if (l.phase === "desk") {
        l.facing = "up";
        if (this.t - l.lastEventAt > QUIET_S) this.routeOut(l);
        continue;
      }
      // enter | walk | leave: seguir caminho
      this.move(l, dt);
      if (l.path.length === 0) {
        if (l.phase === "enter") {
          l.phase = "identify";
          l.phaseT = 0;
          l.facing = "down";
          l.bubble = { text: "ID", until: this.t + IDENTIFY_S, color: "#38e8c6" };
        } else if (l.phase === "walk") {
          l.phase = "desk";
          l.arrivedAt = this.t;
        } else {
          this.leads.delete(l.id);
        }
      }
    }

    for (const a of this.agents) {
      if (a.bubble && a.bubble.until < this.t) a.bubble = null;
      a.state = this.deriveState(a);
    }
    this.emitStats();
  }

  private move(l: Lead, dt: number) {
    let budget = SPEED * this.S * dt;
    l.walk += dt * 5;
    while (budget > 0 && l.path.length) {
      const tgt = l.path[0];
      const dx = tgt.x - l.x;
      const dy = tgt.y - l.y;
      const d = Math.hypot(dx, dy);
      if (d <= budget) {
        l.x = tgt.x;
        l.y = tgt.y;
        l.path.shift();
        budget -= d;
      } else {
        l.x += (dx / d) * budget;
        l.y += (dy / d) * budget;
        budget = 0;
      }
      if (Math.abs(dx) > Math.abs(dy)) {
        l.facing = "side";
        l.dir = dx > 0 ? 1 : -1;
      } else l.facing = dy < 0 ? "up" : "down";
    }
  }

  private deriveState(a: Agent): AgentState {
    if (!a.isActive) return "unavailable";
    if (a.finishUntil > this.t) return "finishing";
    let arriving = false;
    let atDesk: Lead | null = null;
    for (const l of this.leads.values()) {
      if (l.botId !== a.id) continue;
      if (l.phase === "identify" || l.phase === "walk") arriving = true;
      else if (l.phase === "desk") atDesk = l;
    }
    if (arriving) return "receiving";
    if (atDesk) return this.t - atDesk.arrivedAt < ANALYZE_S ? "analyzing" : "attending";
    if (a.typingUntil > this.t) return "attending";
    return "waiting";
  }

  private computeStats(): OfficeStats {
    const total = this.agents.length;
    let inService = 0;
    for (const l of this.leads.values()) if (l.phase !== "leave") inService++;
    const available = this.agents.filter((a) => a.state === "waiting").length;
    const completed = this.agents.reduce((s, a) => s + a.completed, 0);
    return { inService, available, total, completed };
  }

  private emitStats() {
    const s = this.computeStats();
    const key = `${s.inService}|${s.available}|${s.total}|${s.completed}`;
    if (key !== this.lastStatsKey) {
      this.lastStatsKey = key;
      this.onStats(s);
    }
  }

  /* ---------------- render ---------------- */

  private render() {
    const { ctx, canvas } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.bg) ctx.drawImage(this.bg, 0, 0);
    else {
      ctx.fillStyle = "#14233d";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    const p = this.p;

    for (const a of this.agents) this.drawStation(p, a);

    const sorted = [...this.leads.values()].sort((a, b) => a.y - b.y);
    for (const l of sorted) {
      const moving = l.phase === "enter" || l.phase === "walk" || l.phase === "leave";
      drawPerson(p, l.x, l.y, this.S, l.pal, l.facing, l.walk, moving, l.dir);
      if (l.phase === "identify") {
        const sy = l.y - 24 * this.S + ((this.t * 40) % 24) * this.S;
        p.at(l.x, 0, this.S);
        p.r(-8, sy / this.S, 16, 1, "#38e8c6", 0.8);
      }
      if (l.phase === "desk" || l.phase === "identify") {
        p.at(l.x, l.y + 4 * this.S, this.S);
        p.text(l.alias.replace("Lead ", "#"), 0, 0, 4, "#9fb3cc");
      }
      if (l.bubble) this.drawBubble(p, l.x, l.y - 24 * this.S, l.bubble, this.S);
    }
  }

  private drawStation(p: Painter, a: Agent) {
    const S = this.S;
    p.at(a.cx, a.top, S);
    // tapete do visitante
    p.r(-20, 42, 40, 16, "#233a58", 0.55);
    const attending = a.state === "attending" || a.state === "analyzing";
    const typing = a.typingUntil > this.t;
    if (a.state !== "unavailable") {
      drawSeated(p, {
        pal: a.pal,
        t: this.t,
        typing,
        wave: a.state === "receiving",
        tilt: a.state === "analyzing",
        glow: attending || a.state === "receiving",
        thumbs: a.state === "finishing",
      });
    } else {
      p.r(-7, 9, 14, 16, "#27303f");
      p.r(-7, 9, 14, 2, "#3a4558");
    }
    const blink = Math.floor(this.t * (typing ? 8 : 2)) % 2 === 0;
    const ledOn = a.state === "unavailable" ? false : attending ? blink : true;
    const ledColor = a.state === "unavailable" ? "#ef4444" : attending ? "#38bdf8" : "#4ade80";
    drawDesk(p, a.name, ledColor, ledOn, attending && blink ? "#6cc8ff" : null);
    // indicador de disponibilidade
    p.r(-2, -6, 5, 5, "#0b111b");
    p.r(-1, -5, 3, 3, STATE_COLOR[a.state]);
    if (a.id === this.selected) {
      p.r(-21, -9, 42, 1, "#38e8c6");
      p.r(-21, 49, 42, 1, "#38e8c6");
    }
    if (a.state === "unavailable") p.text("OFF", 0, 14, 5, "#ef4444");
    const bub = a.bubble ?? this.stateBubble(a);
    if (bub) this.drawBubble(p, a.cx, a.top - 10 * S, bub, S);
  }

  private stateBubble(a: Agent): Bubble | null {
    switch (a.state) {
      case "receiving":
        return { text: "!", until: 0, color: "#fbbf24" };
      case "analyzing":
        return { text: "?", until: 0, color: "#fbbf24" };
      case "unavailable":
        return { text: "zzz", until: 0, color: "#9ca3af" };
      default:
        return null;
    }
  }

  private drawBubble(p: Painter, x: number, y: number, b: Bubble, s: number) {
    const dots = b.text === "..." ? ".".repeat(1 + (Math.floor(this.t * 3) % 3)) : b.text;
    const w = 8 + b.text.length * 3.4;
    p.at(x, y, s);
    p.r(-w / 2, -8, w, 9, "#f8fafc");
    p.r(-w / 2 + 1, -9, w - 2, 1, "#f8fafc");
    p.r(-1, 1, 3, 2, "#f8fafc");
    p.text(dots, 0, -3.5, 6, b.color === "#e5e7eb" ? "#334155" : b.color);
  }
}

