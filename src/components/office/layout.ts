/**
 * Layout do escritório (tudo em "pisos"; 1 piso = 1 losango do chão).
 * Para expandir: registre novos sprites em scripts/office-sprites.py e use-os aqui —
 * em um TEMPLATE de estação (por agente) ou em PROPS (decoração fixa da sala).
 */

/** Peça de uma estação. gx/gy = centro da pegada no chão, relativo ao canto do slot. */
export type Part = {
  sprite: string;
  gx: number;
  gy: number;
  /** nome do sprite que serve de apoio (ex.: o PC sobre a mesa sobe a altura da mesa) */
  onTopOf?: string;
};
export type Template = { id: string; parts: Part[] };

/** Espaço reservado por estação. */
export const SLOT = { w: 2.7, d: 2.7 };

/** Mesa 1,8x0,9 · cadeira 0,7x0,7 · PC 0,9x0,7 (medidas definidas em scripts/office-sprites.py). */
export const TEMPLATES: Template[] = [
  {
    id: "sw", // joelho da mesa voltado a SW; usuário na cadeira (SW) olhando NE
    parts: [
      { sprite: "desk_sw", gx: 1.25, gy: 0.8 },
      { sprite: "pc_sw", gx: 1.25, gy: 0.75, onTopOf: "desk_sw" },
      { sprite: "chair_ne", gx: 1.2, gy: 1.55 },
    ],
  },
  {
    id: "se", // joelho da mesa voltado a SE; usuário na cadeira (SE) olhando NW
    parts: [
      { sprite: "desk_se", gx: 0.8, gy: 1.25 },
      { sprite: "pc_se", gx: 0.75, gy: 1.25, onTopOf: "desk_se" },
      { sprite: "chair_nw", gx: 1.55, gy: 1.2 },
    ],
  },
];

/** Alterna as orientações em xadrez para as mesas não ficarem todas iguais. */
export function templateFor(col: number, row: number): Template {
  return TEMPLATES[(col + row) % TEMPLATES.length];
}

/** Decoração fixa (plantas, armários, impressoras...). Coordenadas da sala (origem = canto do 1º slot). */
export type Prop = { sprite: string; gx: number; gy: number };
export const PROPS: Prop[] = [];

/** Sala: borda de piso ao redor das estações, altura das paredes e tamanho máximo do piso na tela. */
export const ROOM = {
  margin: 1, // pisos de folga em volta das estações
  wallH: 1.15, // altura das paredes (em larguras de piso na tela)
  maxTile: 64, // largura máxima do piso em px CSS (menor = escritório mais compacto)
  minTile: 26,
};
