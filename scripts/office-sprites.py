#!/usr/bin/env python3
"""
Gera os sprites do escritório a partir de folhas 3x3 com fundo verde (chroma key).

Uso:  python scripts/office-sprites.py --src <pasta-com-as-folhas>
      (precisa de: pip install pillow numpy scipy)

Cada folha é um PNG quadrado 3x3 chamado <tipo>.png (desk.png, chair.png, pc.png, floor.png).
Todos os sprites saem NORMALIZADOS na mesma escala: 1 piso = TILE_W px de largura.
O tamanho real de cada objeto é definido pela pegada (FOOT) em pisos -> a cadeira encaixa
na mesa porque as duas usam a mesma régua.

Para ADICIONAR um asset novo (ex.: planta, armário, impressora):
  1. coloque a folha em <src>/<tipo>.png
  2. registre o tipo em FOOT (pegada em pisos) e em PICK (qual célula = qual direção)
  3. rode o script  -> atualiza public/office/*.png e src/components/office/sprites.generated.ts
  4. use o nome <tipo>_<dir> em src/components/office/layout.ts

Direção = lado para onde o objeto "olha" (mesa: lado do joelho/usuário; cadeira: frente;
PC: tela). Eixos da tela: sw=↙ se=↘ ne=↗ nw=↖.
"""
import argparse, json, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

TILE_W = 128  # largura (px) do losango do piso nos sprites finais
CELLS = ["tl", "tc", "tr", "ml", "mc", "mr", "bl", "bc", "br"]

# pegada (gx, gy) em pisos para orientações "ao longo de gx" (sw/ne); para se/nw troca gx<->gy
FOOT = {
    "desk": (1.8, 0.9),
    "chair": (0.7, 0.7),
    "pc": (0.9, 0.7),
}
# direção -> célula da folha
PICK = {
    "desk": {"sw": "tl", "se": "tr", "ne": "ml", "nw": "mr"},
    "chair": {"ne": "tl", "nw": "tr", "sw": "mc", "se": "bl"},
    "pc": {"sw": "mc", "se": "bl", "ne": "tl", "nw": "tr"},
}
FLOOR_CELLS = CELLS  # 9 variações de piso


def chroma(im):
    a = np.array(im.convert("RGB")).astype(np.int32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    dg = g - np.maximum(r, b)
    alpha = np.clip((90 - dg) / 50.0, 0, 1)
    g2 = np.minimum(g, np.maximum(r, b) + 8)
    a[..., 1] = np.where(alpha < 1, g2, g)
    out = np.dstack([a.clip(0, 255).astype(np.uint8), (alpha * 255).astype(np.uint8)])
    return Image.fromarray(out, "RGBA")


def cut(sheet, cell):
    W, H = sheet.size
    cw, ch = W // 3, H // 3
    r, c = divmod(CELLS.index(cell), 3)
    rgba = chroma(sheet.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch)))
    arr = np.array(rgba)
    lab, n = ndi.label(arr[..., 3] > 20)
    if n > 1:  # tira ruído solto
        sizes = ndi.sum(arr[..., 3] > 20, lab, range(1, n + 1))
        keep = [i + 1 for i, s in enumerate(sizes) if s > 150]
        arr[..., 3] = np.where(np.isin(lab, keep), arr[..., 3], 0)
    rgba = Image.fromarray(arr, "RGBA")
    return rgba.crop(rgba.getbbox())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--out", default="public/office")
    ap.add_argument("--ts", default="src/components/office/sprites.generated.ts")
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)
    meta = {}

    for kind, dirs in PICK.items():
        sheet = Image.open(os.path.join(args.src, f"{kind}.png"))
        fx, fy = FOOT[kind]
        for d, cell in dirs.items():
            L, D = (fx, fy) if d in ("sw", "ne") else (fy, fx)
            t = cut(sheet, cell)
            s = ((L + D) * TILE_W / 2) / t.width  # largura da silhueta = (L+D)*tile/2
            nw, nh = round(t.width * s), round(t.height * s)
            t = t.resize((nw, nh), Image.LANCZOS)
            name = f"{kind}_{d}"
            t.save(os.path.join(args.out, f"{name}.png"), optimize=True)
            # âncora = centro da pegada no chão
            ax = nw / 2
            ay = nh - (L + D) * TILE_W / 8
            body = nh - (L + D) * TILE_W / 4  # altura vertical do objeto (px)
            meta[name] = dict(w=nw, h=nh, ax=round(ax, 1), ay=round(ay, 1), L=L, D=D, body=round(body, 1))

    fs = Image.open(os.path.join(args.src, "floor.png"))
    for i, cell in enumerate(FLOOR_CELLS):
        t = cut(fs, cell)
        s = TILE_W / t.width
        nw, nh = TILE_W, round(t.height * s)
        t = t.resize((nw, nh), Image.LANCZOS)
        t.save(os.path.join(args.out, f"floor{i}.png"), optimize=True)
        meta[f"floor{i}"] = dict(w=nw, h=nh, ax=nw / 2, ay=0, L=1, D=1, body=0)

    lines = [
        "/* GERADO por scripts/office-sprites.py — não edite à mão. */",
        f"export const TILE_W = {TILE_W};",
        f"export const FLOOR_VARIANTS = {len(FLOOR_CELLS)};",
        "export type SpriteMeta = { w: number; h: number; ax: number; ay: number; L: number; D: number; body: number };",
        "export const META: Record<string, SpriteMeta> = {",
    ]
    for k, v in meta.items():
        lines.append(f"  {k}: {json.dumps(v)},".replace('"', ""))
    lines.append("};")
    open(args.ts, "w").write("\n".join(lines) + "\n")
    for k, v in meta.items():
        print(k, v)


if __name__ == "__main__":
    main()
