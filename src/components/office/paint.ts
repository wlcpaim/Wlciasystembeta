/**
 * Pintura pixel-art procedural. Toda a arte é gerada por código (retângulos):
 * não usa assets externos, logo não há dependência de licença de terceiros.
 * Coordenadas lógicas (LW x LH) são mapeadas para pixels físicos arredondados,
 * sem costuras entre retângulos adjacentes.
 */

export const LW = 180;

export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export type Palette = { skin: string; hair: string; shirt: string; pants: string };

const SKINS = ["#f2c9a0", "#d9a273", "#b97a4b", "#8a5532", "#f7d9bd"];
const HAIRS = ["#1c1410", "#4a2c17", "#8a5a2b", "#d8b25a", "#7a2a2a", "#2b2f45"];

export function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function paletteFor(id: string, kind: "agent" | "lead"): Palette {
  const h = hash(id);
  const hue = kind === "agent" ? 150 + (h % 120) : (h % 360);
  const sat = kind === "agent" ? 62 : 48;
  return {
    skin: SKINS[h % SKINS.length],
    hair: HAIRS[(h >>> 3) % HAIRS.length],
    shirt: `hsl(${hue},${sat}%,${kind === "agent" ? 46 : 55}%)`,
    pants: kind === "agent" ? "#1f2a3d" : `hsl(${(hue + 40) % 360},25%,30%)`,
  };
}

export class Painter {
  ctx: Ctx;
  k = 1;
  ox = 0;
  oy = 0;
  s = 1;

  constructor(ctx: Ctx) {
    this.ctx = ctx;
  }

  at(x: number, y: number, s = 1) {
    this.ox = x;
    this.oy = y;
    this.s = s;
  }

  /** Retângulo em coordenadas locais (origem/escala atuais). */
  r(x: number, y: number, w: number, h: number, color: string, alpha = 1) {
    const { ctx, k, s } = this;
    const x0 = Math.round((this.ox + x * s) * k);
    const y0 = Math.round((this.oy + y * s) * k);
    const x1 = Math.round((this.ox + (x + w) * s) * k);
    const y1 = Math.round((this.oy + (y + h) * s) * k);
    if (alpha !== 1) ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
    if (alpha !== 1) ctx.globalAlpha = 1;
  }

  text(str: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center") {
    const { ctx, k, s } = this;
    ctx.font = `700 ${Math.max(6, size * s * k)}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.fillText(str, Math.round((this.ox + x * s) * k), Math.round((this.oy + y * s) * k));
  }
}

export type Facing = "down" | "up" | "side";

/** Pessoa em pé/andando. (x,y) = pés. phase alterna as pernas (0..1). */
export function drawPerson(
  p: Painter,
  x: number,
  y: number,
  s: number,
  pal: Palette,
  facing: Facing,
  walkPhase: number,
  moving: boolean,
  dir = 1
) {
  p.at(x, y, s);
  const step = moving ? (Math.floor(walkPhase * 2) % 2 === 0 ? 1 : -1) : 0;
  p.r(-5, -1, 10, 3, "#000", 0.25);
  // pernas (a perna levantada fica mais curta)
  const lh = step > 0 ? 4 : 6;
  const rh = step < 0 ? 4 : 6;
  p.r(-4, -6, 3, lh, pal.pants);
  p.r(1, -6, 3, rh, pal.pants);
  p.r(-4, lh - 7, 3, 1, "#111");
  p.r(1, rh - 7, 3, 1, "#111");
  // corpo e braços
  p.r(-5, -14, 10, 8, pal.shirt);
  const sw = moving ? step : 0;
  p.r(-7, -13 + (sw > 0 ? 1 : 0), 2, 7, pal.shirt);
  p.r(5, -13 + (sw < 0 ? 1 : 0), 2, 7, pal.shirt);
  p.r(-7, -6 + (sw > 0 ? 1 : 0), 2, 2, pal.skin);
  p.r(5, -6 + (sw < 0 ? 1 : 0), 2, 2, pal.skin);
  // cabeça
  p.r(-4, -21, 8, 7, pal.skin);
  if (facing === "up") {
    p.r(-4, -22, 8, 8, pal.hair);
  } else {
    p.r(-4, -22, 8, 3, pal.hair);
    if (facing === "down") {
      p.r(-4, -22, 1, 5, pal.hair);
      p.r(3, -22, 1, 5, pal.hair);
      p.r(-2, -18, 1, 1, "#111");
      p.r(1, -18, 1, 1, "#111");
    } else {
      p.r(dir > 0 ? -4 : 2, -22, 2, 6, pal.hair);
      p.r(dir > 0 ? 1 : -2, -18, 1, 1, "#111");
    }
  }
}

export type SeatedOpts = {
  pal: Palette;
  t: number;
  typing: boolean;
  wave: boolean;
  tilt: boolean;
  glow: boolean;
  thumbs: boolean;
};

/** Agente sentado (origem local = centro da estação, topo da célula). */
export function drawSeated(p: Painter, o: SeatedOpts) {
  const { pal, t } = o;
  const bob = Math.sin(t * 1.6) > 0.92 ? 1 : 0;
  // cadeira
  p.r(-7, 9, 14, 16, "#27303f");
  p.r(-7, 9, 14, 2, "#3a4558");
  // torso
  p.r(-6, 12 + bob, 12, 11, pal.shirt);
  // cabeça
  const hx = o.tilt ? 1 : 0;
  p.r(-4 + hx, 3 + bob, 8, 8, pal.skin);
  p.r(-4 + hx, 2 + bob, 8, 3, pal.hair);
  p.r(-4 + hx, 2 + bob, 1, 6, pal.hair);
  p.r(3 + hx, 2 + bob, 1, 6, pal.hair);
  p.r(-2 + hx, 7 + bob, 1, 1, "#111");
  p.r(1 + hx, 7 + bob, 1, 1, "#111");
  if (o.glow) p.r(1 + hx, 4 + bob, 3, 6, "#6cc8ff", 0.25);
  // braços
  if (o.wave) {
    const up = Math.sin(t * 9) > 0 ? 0 : 2;
    p.r(-9, 4 + up, 3, 12, pal.shirt);
    p.r(-9, 2 + up, 3, 3, pal.skin);
    p.r(6, 14, 3, 11, pal.shirt);
  } else if (o.thumbs) {
    p.r(-9, 9, 3, 9, pal.shirt);
    p.r(-9, 6, 3, 4, pal.skin);
    p.r(6, 14, 3, 11, pal.shirt);
  } else {
    const a = o.typing ? (Math.floor(t * 12) % 2) : 0;
    p.r(-9, 14, 3, 11 - a, pal.shirt);
    p.r(6, 14, 3, 10 + a, pal.shirt);
    p.r(-9, 24 - a, 3, 2, pal.skin);
    p.r(6, 24 + a, 3, 2, pal.skin);
  }
}

/** Estação de trabalho (mesa, teclado, monitor visto por trás com LED). */
export function drawDesk(p: Painter, name: string, ledColor: string, ledOn: boolean, screenGlow: string | null) {
  // mesa
  p.r(-18, 22, 36, 8, "#b98b57");
  p.r(-18, 22, 36, 1, "#d6aa72");
  p.r(-18, 30, 36, 8, "#7a5a37");
  p.r(-17, 38, 2, 5, "#4b3822");
  p.r(15, 38, 2, 5, "#4b3822");
  // teclado
  p.r(-9, 25, 11, 3, "#cfd6e0");
  p.r(-8, 26, 9, 1, "#8d97a8");
  // monitor (costas)
  p.r(4, 12, 13, 10, "#232b38");
  p.r(5, 13, 11, 8, "#2f3948");
  p.r(9, 22, 4, 2, "#1a2029");
  if (screenGlow) p.r(3, 11, 15, 12, screenGlow, 0.12);
  p.r(13, 14, 2, 2, ledOn ? ledColor : "#3a4150");
  // plaquinha de nome
  p.text(name.length > 9 ? name.slice(0, 8) + "." : name, 0, 34.2, 5, "#f3e6cf");
}

export function drawPlant(p: Painter, x: number, y: number, s: number) {
  p.at(x, y, s);
  p.r(-4, -6, 8, 6, "#8a4b2a");
  p.r(-5, -7, 10, 2, "#a05a33");
  p.r(-6, -14, 4, 8, "#2f8f4e");
  p.r(-2, -18, 4, 12, "#3aa85d");
  p.r(2, -13, 4, 7, "#2f8f4e");
}

export function drawCooler(p: Painter, x: number, y: number, s: number) {
  p.at(x, y, s);
  p.r(-4, -14, 8, 14, "#d9e2ee");
  p.r(-3, -22, 6, 8, "#7ac7ff", 0.85);
  p.r(-4, -14, 8, 2, "#9fb0c6");
}
