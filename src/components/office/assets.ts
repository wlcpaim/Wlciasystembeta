/** Sprites isométricos do escritório (gerados dos assets 3x3; âncoras em px do PNG). */
export const SPRITE_BASE = "/office/";
export const TILE_W = 192; // largura do piso no PNG (losango 2:1)

export type SpriteMeta = { w: number; h: number; ax: number; ay: number };

export const META: Record<string, SpriteMeta> = {
  floor0: { w: 192, h: 110, ax: 96, ay: 0 },
  floor1: { w: 192, h: 110, ax: 96, ay: 0 },
  floor2: { w: 192, h: 110, ax: 96, ay: 0 },
  floor3: { w: 192, h: 110, ax: 96, ay: 0 },
  floor4: { w: 192, h: 110, ax: 96, ay: 0 },
  floor5: { w: 192, h: 110, ax: 96, ay: 0 },
  desk_sw: { w: 282, h: 256, ax: 190, ay: 255 },
  desk_se: { w: 291, h: 246, ax: 83, ay: 246 },
  desk_ne: { w: 291, h: 247, ax: 206, ay: 246 },
  desk_nw: { w: 291, h: 247, ax: 84, ay: 246 },
  chair_ne: { w: 171, h: 248, ax: 81, ay: 216 },
  chair_nw: { w: 170, h: 249, ax: 89, ay: 216 },
  chair_se: { w: 164, h: 271, ax: 82, ay: 236 },
  chair_sw: { w: 164, h: 271, ax: 81, ay: 236 },
};

export const FLOOR_VARIANTS = 6;

/** Sprites carregados agora (os demais ângulos ficam em /public/office para uso futuro). */
const LOAD = ["desk_sw", "chair_ne", ...Array.from({ length: FLOOR_VARIANTS }, (_, i) => `floor${i}`)];

export type Sprites = Record<string, HTMLImageElement>;

export function loadSprites(): Promise<Sprites> {
  const names = LOAD;
  return Promise.all(
    names.map(
      (n) =>
        new Promise<[string, HTMLImageElement]>((res, rej) => {
          const im = new Image();
          im.onload = () => res([n, im]);
          im.onerror = () => rej(new Error(`sprite ${n}`));
          im.src = `${SPRITE_BASE}${n}.png`;
        })
    )
  ).then((e) => Object.fromEntries(e));
}
