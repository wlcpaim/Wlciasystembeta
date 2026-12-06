/**
 * Sprites isométricos do escritório.
 * Os PNGs e o META (tamanho/âncora) são GERADOS por scripts/office-sprites.py, todos na mesma escala
 * (1 piso = TILE_W px). Para adicionar assets novos veja o cabeçalho desse script e o layout.ts.
 */
import { FLOOR_VARIANTS, META, TILE_W, type SpriteMeta } from "./sprites.generated";

export { FLOOR_VARIANTS, META, TILE_W };
export type { SpriteMeta };

export const SPRITE_BASE = "/office/";
const SPRITE_VER = "2"; // mude para forçar o navegador a rebaixar os sprites

export type Sprites = Record<string, HTMLImageElement>;
export type LoadItem = { name: string; label: string; url: string; status: "pending" | "ok" | "error"; error?: string };
export type LoadState = { phase: "loading" | "ready" | "error"; done: number; total: number; items: LoadItem[] };

const KIND_LABEL: Record<string, string> = { floor: "Piso", desk: "Mesa", chair: "Cadeira", pc: "Computador" };

function labelOf(name: string): string {
  const floor = /^floor(\d+)$/.exec(name);
  if (floor) return `Piso ${Number(floor[1]) + 1}`;
  const [kind, dir] = name.split("_");
  return `${KIND_LABEL[kind] ?? kind}${dir ? ` ${dir.toUpperCase()}` : ""}`;
}

/** Carrega todo sprite registrado no META (novos assets entram automaticamente). */
const LOAD: { name: string; label: string }[] = Object.keys(META).map((name) => ({ name, label: labelOf(name) }));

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
