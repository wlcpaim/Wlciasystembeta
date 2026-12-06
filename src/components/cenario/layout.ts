/**
 * Layout da landing (posições de mesas, sofá, entrada, recepção).
 * deriveLayout() lê as camadas do cenário exportado pelo builder; DEFAULT_LAYOUT é o layout calibrado
 * à mão e serve de reserva (e de "snap" para manter o z-index calibrado quando a cena é a mesma).
 * Sem imports: pode ser testado fora do Next (scripts/verify-layout.mjs).
 */

export type LayoutLayer = {
  path: string;
  name?: string;
  category: string;
  role?: string;
  worldX: number;
  worldY: number;
  displayWidth: number;
  displayHeight: number;
  zIndex: number;
};
export type Desk = { agent: { x: number; y: number; z: number }; chair: { x: number; y: number }; sitZ: number; extraChairZ?: number };
export type Layout = {
  desks: Desk[];
  /** ordem em que os bots ocupam as mesas (índices de desks) */
  fillOrder: number[];
  sofaSeats: { x: number; y: number }[];
  sofaZ: number;
  spawn: { x: number; y: number };
  receptionY: number;
  secretary: { y: number; cx: number; gap: number; w: number; max: number; z: number };
};

export const DEFAULT_LAYOUT: Layout = {
  desks: [
    { agent: { x: 820, y: 530, z: 26 }, chair: { x: 776, y: 781 }, sitZ: 32, extraChairZ: 33 },
    { agent: { x: 1139, y: 525, z: 26 }, chair: { x: 1111, y: 779 }, sitZ: 28, extraChairZ: 29 },
    { agent: { x: 1499, y: 527, z: 13 }, chair: { x: 1491, y: 800 }, sitZ: 20 },
    { agent: { x: 1818, y: 537, z: 12 }, chair: { x: 1773, y: 773 }, sitZ: 20 },
  ],
  fillOrder: [2, 3, 1, 0],
  sofaSeats: [-627, -511, -339, -223, -50, 66].map((x) => ({ x, y: 1606 })),
  sofaZ: 5,
  spawn: { x: 1158, y: 4150 },
  receptionY: 3090,
  secretary: { y: 2670, cx: 1494, gap: 80, w: 73.57, max: 4, z: 2 },
};

/** pés da cadeira do lead (alvo ao sentar na mesa) */
export const chairFeet = (d: Desk) => ({ x: d.chair.x + 72.5, y: d.chair.y + 127 });

/** Do centro para fora, direita primeiro: 4 mesas => 2,3,1,0 (como na simulação aprovada). */
export function fillOrderFor(n: number): number[] {
  const start = Math.floor(n / 2);
  const out: number[] = [];
  for (let i = 0; out.length < n && i < n * 2; i++) {
    const idx = i === 0 ? start : i % 2 === 1 ? start + Math.ceil(i / 2) : start - i / 2;
    if (idx >= 0 && idx < n && !out.includes(idx)) out.push(idx);
  }
  return out;
}

const near = (a: { x: number; y: number }, b: { x: number; y: number }, tol: number) => Math.hypot(a.x - b.x, a.y - b.y) <= tol;
const by = <T,>(a: T[], f: (x: T) => number) => [...a].sort((p, q) => f(p) - f(q));

// relação média cadeira-do-lead ↔ agente nas mesas calibradas (usada quando a cena traz só o agente)
const CHAIR_DX = DEFAULT_LAYOUT.desks.reduce((s, d) => s + (d.chair.x - d.agent.x), 0) / DEFAULT_LAYOUT.desks.length;
const CHAIR_DY = DEFAULT_LAYOUT.desks.reduce((s, d) => s + (d.chair.y - d.agent.y), 0) / DEFAULT_LAYOUT.desks.length;

export function deriveLayout(layers: LayoutLayer[]): Layout {
  const D = DEFAULT_LAYOUT;

  // --- sofá: 2 lugares por sofá, da esquerda p/ direita
  const sofas = by(layers.filter((l) => l.category === "sofa_reception_2seat"), (l) => l.worldX);
  const sofaSeats = sofas.length
    ? sofas.flatMap((s) => [0.3, 0.7].map((f) => ({ x: s.worldX + s.displayWidth * f, y: s.worldY + s.displayHeight * 0.78 })))
    : D.sofaSeats;
  const sofaSame = sofaSeats.length === D.sofaSeats.length && sofaSeats.every((p, i) => near(p, D.sofaSeats[i], 8));
  const seatedLeads = layers.filter((l) => l.category === "lead sentado" && sofaSeats.some((p) => Math.abs(l.worldX + l.displayWidth / 2 - p.x) < 140 && Math.abs(l.worldY + l.displayHeight - p.y) < 60));
  const sofaZ = sofaSame ? D.sofaZ : seatedLeads.length ? by(seatedLeads, (l) => l.zIndex)[Math.floor(seatedLeads.length / 2)].zIndex : D.sofaZ;

  // --- entrada: tapete mais ao sul
  const rugs = by(layers.filter((l) => l.category.startsWith("rug")), (l) => -(l.worldY + l.displayHeight));
  const spawn = rugs.length ? { x: rugs[0].worldX + rugs[0].displayWidth / 2, y: rugs[0].worldY + rugs[0].displayHeight * 0.83 } : D.spawn;

  // --- recepção: balcão + secretária
  const counter = layers.find((l) => l.category === "reception_counter");
  const sec = layers.find((l) => /persona_feminina|secret/i.test(l.name ?? l.path) || l.category === "persona feminina de pé");
  const secretary = { ...D.secretary };
  let receptionY = D.receptionY;
  if (sec) { secretary.y = sec.worldY; secretary.w = sec.displayWidth; secretary.z = sec.zIndex; secretary.cx = sec.worldX + sec.displayWidth / 2; }
  if (counter) { secretary.cx = counter.worldX + counter.displayWidth / 2; receptionY = counter.worldY + counter.displayHeight + 127; }

  // --- mesas: cada agente sentado do cenário é uma mesa
  const agents = by(layers.filter((l) => l.category === "agent_male_sitting"), (l) => l.worldX);
  let desks = D.desks;
  const calibrated = agents.every((a) => D.desks.some((d) => near({ x: a.worldX, y: a.worldY }, d.agent, 30)));
  if (agents.length && !calibrated) {
    // cena diferente da calibrada: mesas = agentes do cenário (z/cadeira por regra média)
    desks = agents.map((a) => ({
      agent: { x: a.worldX, y: a.worldY, z: a.zIndex },
      chair: { x: a.worldX + CHAIR_DX, y: a.worldY + CHAIR_DY },
      sitZ: a.zIndex + 1,
      extraChairZ: a.zIndex + 2,
    }));
  }

  return { desks, fillOrder: fillOrderFor(desks.length), sofaSeats, sofaZ, spawn, receptionY, secretary };
}
