/** Sprites isométricos do escritório (gerados dos assets 3x3; âncoras em px do PNG). */
export const SPRITE_BASE = "/office/";
const SPRITE_VER = "1"; // mude para forçar o navegador a rebaixar os sprites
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

export type Sprites = Record<string, HTMLImageElement>;
export type LoadItem = { name: string; label: string; url: string; status: "pending" | "ok" | "error"; error?: string };
export type LoadState = { phase: "loading" | "ready" | "error"; done: number; total: number; items: LoadItem[] };

/** Sprites carregados agora (os demais ângulos ficam em /public/office para uso futuro). */
const LOAD: { name: string; label: string }[] = [
  ...Array.from({ length: FLOOR_VARIANTS }, (_, i) => ({ name: `floor${i}`, label: `Piso ${i + 1}` })),
  { name: "desk_sw", label: "Mesa" },
  { name: "chair_ne", label: "Cadeira" },
];

async function loadOne(it: LoadItem): Promise<HTMLImageElement> {
  const res = await fetch(it.url, { cache: "no-cache" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const type = res.headers.get("content-type") ?? "";
  if (!type.startsWith("image/")) throw new Error(`resposta não é imagem (${type || "sem tipo"})`);
  const obj = URL.createObjectURL(await res.blob());
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error("imagem corrompida"));
    im.src = obj;
  });
}

/** Carrega tudo e só resolve se TODOS os sprites estiverem ok; reporta o progresso de cada item. */
export async function loadSprites(onState: (s: LoadState) => void): Promise<Sprites> {
  const items: LoadItem[] = LOAD.map((a) => ({ ...a, url: `${SPRITE_BASE}${a.name}.png?v=${SPRITE_VER}`, status: "pending" }));
  const emit = (phase: LoadState["phase"]) =>
    onState({ phase, done: items.filter((i) => i.status !== "pending").length, total: items.length, items: items.map((i) => ({ ...i })) });
  emit("loading");
  const out: Sprites = {};
  await Promise.all(
    items.map(async (it) => {
      try {
        out[it.name] = await loadOne(it);
        it.status = "ok";
      } catch (e) {
        it.status = "error";
        it.error = e instanceof Error ? e.message : String(e);
      }
      emit("loading");
    })
  );
  const failed = items.some((i) => i.status === "error");
  emit(failed ? "error" : "ready");
  if (failed) throw new Error("sprites");
  return out;
}
