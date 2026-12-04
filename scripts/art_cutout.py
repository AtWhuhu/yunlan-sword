"""Turn a generated magenta-background sprite sheet into a game atlas.

Usage:
  python3 scripts/art_cutout.py SRC OUT --grid COLSxROWS --cell WxH [--fit 0.9]
         [--outline OUT_OUTLINES] [--anchor bottom|center] [--preview PREVIEW]

- Keys out the flat magenta background (sampled from the image corners) with a
  soft edge and removes magenta spill on the fringe.
- Splits SRC into COLS x ROWS nominal cells, trims each object to its alpha
  bounding box, scales it to fit `fit` of the target cell and places it
  centered (or bottom-anchored for props/actors) in an atlas of
  COLS*W x ROWS*H.
- --outline writes the tier outline atlas used by BattleLayer: 3x2 tier blocks,
  each block COLS x ROWS cells of 128 px, white silhouette with a QUALITY
  coloured rim and glow. Silhouette occupies 96/128 of the cell, matching the
  ic.size*128/96 outline node.
Only Pillow is required.
"""
import argparse
from PIL import Image, ImageChops, ImageFilter, ImageMath

QUALITY = ["#d1d8cb", "#8ee5a3", "#82bfff", "#d5a0fa", "#ffc978", "#ff9f8b"]
LO, HI = 38, 105  # colour distance: <=LO fully transparent, >=HI opaque


def key_out(img):
    img = img.convert("RGB")
    w, h = img.size
    pts = [(2, 2), (w - 3, 2), (2, h - 3), (w - 3, h - 3)]
    cs = [img.getpixel(p) for p in pts]
    bg = tuple(sorted(c[i] for c in cs)[len(cs) // 2] for i in range(3))
    diff = ImageChops.difference(img, Image.new("RGB", img.size, bg))
    r, g, b = diff.split()
    d = ImageChops.lighter(ImageChops.lighter(r, g), b)
    alpha = d.point(lambda v: 0 if v <= LO else 255 if v >= HI else int((v - LO) * 255 / (HI - LO)))
    # despill on the fringe: pixels not fully opaque, plus a 2px band inside
    fringe = alpha.point(lambda v: 255 if v < 255 else 0).filter(ImageFilter.MaxFilter(5))
    R, G, B = img.split()
    R2 = ImageMath.lambda_eval(lambda e: e["convert"](e["min"](e["r"], e["g"] + 24), "L"), r=R, g=G)
    B2 = ImageMath.lambda_eval(lambda e: e["convert"](e["min"](e["b"], e["g"] + 24), "L"), b=B, g=G)
    R = Image.composite(R2, R, fringe)
    B = Image.composite(B2, B, fringe)
    out = Image.merge("RGBA", (R, G, B, alpha))
    return out, bg


def key_black(img):
    """Additive-style effects drawn on black: alpha from brightness, colour un-premultiplied."""
    img = img.convert("RGB")
    r, g, b = img.split()
    m = ImageChops.lighter(ImageChops.lighter(r, g), b)
    alpha = m.point(lambda v: 0 if v < 14 else min(255, int((v - 14) * 255 / 200)))
    def unpremul(c):
        return ImageMath.lambda_eval(
            lambda e: e["convert"](e["min"](e["c"] * 255 / e["max"](e["m"], 1), 255), "L"), c=c, m=m)
    return Image.merge("RGBA", (unpremul(r), unpremul(g), unpremul(b), alpha)), (0, 0, 0)


def find_objects(sheet, min_frac=0.15, step=4, grow=1):
    """Connected figures on the keyed sheet, sorted into reading order (rows by y, then x)."""
    a = sheet.split()[3].point(lambda v: 255 if v > 40 else 0)
    small = a.resize((a.width // step, a.height // step), Image.BOX).point(lambda v: 255 if v > 30 else 0)
    small = small.filter(ImageFilter.MaxFilter(grow))
    w, h = small.size
    px = small.load()
    seen = bytearray(w * h)
    comps = []
    for y in range(h):
        for x in range(w):
            if px[x, y] and not seen[y * w + x]:
                stack = [(x, y)]; seen[y * w + x] = 1
                n = 0; x0 = x1 = x; y0 = y1 = y
                while stack:
                    cx, cy = stack.pop(); n += 1
                    x0, x1, y0, y1 = min(x0, cx), max(x1, cx), min(y0, cy), max(y1, cy)
                    for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                        if 0 <= nx < w and 0 <= ny < h and px[nx, ny] and not seen[ny * w + nx]:
                            seen[ny * w + nx] = 1; stack.append((nx, ny))
                comps.append((n, (x0 * step, y0 * step, (x1 + 1) * step, (y1 + 1) * step)))
    big = max(c[0] for c in comps)
    boxes = [b for n, b in comps if n >= big * min_frac]
    boxes.sort(key=lambda b: (b[1] + b[3]) / 2)
    rows, cur = [], []
    for b in boxes:
        if cur and (b[1] + b[3]) / 2 > max((c[1] + c[3]) / 2 for c in cur) + (b[3] - b[1]) * 0.5:
            rows.append(cur); cur = []
        cur.append(b)
    rows.append(cur)
    out = []
    for r in rows:
        out += sorted(r, key=lambda b: b[0])
    # cut each object with a mask so pieces of neighbours inside the box are dropped
    full = a
    res = []
    for b in out:
        mask = Image.new("L", sheet.size, 0)
        sm = small.crop((b[0] // step, b[1] // step, b[2] // step, b[3] // step))
        sm = sm.resize((b[2] - b[0], b[3] - b[1]), Image.NEAREST).filter(ImageFilter.MaxFilter(5))
        mask.paste(sm, (b[0], b[1]))
        piece = sheet.copy(); piece.putalpha(ImageChops.multiply(sheet.split()[3], mask))
        res.append(piece.crop(b))
    find_objects.boxes = out
    print(f"  found {len(res)} objects in {len(rows)} rows: {[len(r) for r in rows]}")
    return res


def cells(sheet, cols, rows):
    w, h = sheet.size
    cw, ch = w / cols, h / rows
    for j in range(rows):
        for i in range(cols):
            box = (round(i * cw), round(j * ch), round((i + 1) * cw), round((j + 1) * ch))
            yield i, j, sheet.crop(box)


def border_bleed(cell):
    a = cell.split()[3]
    w, h = a.size
    edges = [a.crop((0, 0, w, 2)), a.crop((0, h - 2, w, h)), a.crop((0, 0, 2, h)), a.crop((w - 2, 0, w, h))]
    return max(e.getextrema()[1] for e in edges) > 128


def obj_bbox(obj):
    return obj.split()[3].point(lambda v: 255 if v > 12 else 0).getbbox()


def fit_into(obj, W, H, fit, anchor, scale=None):
    bbox = obj_bbox(obj)
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    if not bbox:
        return canvas, None
    obj = obj.crop(bbox)
    s = scale or min(W * fit / obj.width, H * fit / obj.height)
    obj = obj.resize((max(1, round(obj.width * s)), max(1, round(obj.height * s))), Image.LANCZOS)
    x = (W - obj.width) // 2
    y = (H - obj.height) // 2 if anchor == "center" else H - obj.height - round(H * (1 - fit) / 2)
    canvas.alpha_composite(obj, (x, y))
    return canvas, bbox


def outline_cell(icon, color):
    a = icon.split()[3].resize((96, 96), Image.LANCZOS)
    sil = Image.new("L", (128, 128), 0)
    sil.paste(a, (16, 16))
    rim = sil.filter(ImageFilter.MaxFilter(5))
    glow = sil.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(3))
    out = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
    col = Image.new("RGBA", (128, 128), color)
    out = Image.composite(col, out, glow.point(lambda v: int(v * 0.7)))
    out = Image.composite(col, out, rim)
    white = Image.new("RGBA", (128, 128), (255, 255, 255, 255))
    out = Image.composite(white, out, sil.filter(ImageFilter.MinFilter(3)))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src"); ap.add_argument("out")
    ap.add_argument("--grid", required=True); ap.add_argument("--cell", required=True)
    ap.add_argument("--fit", type=float, default=0.9)
    ap.add_argument("--anchor", choices=["center", "bottom"], default="center")
    ap.add_argument("--outline"); ap.add_argument("--preview")
    ap.add_argument("--src-grid", help="grid of the generated sheet when it differs from --grid")
    ap.add_argument("--order", help="comma list: source cell index for each target cell")
    ap.add_argument("--key", choices=["auto", "black"], default="auto")
    ap.add_argument("--objects", action="store_true",
                    help="detect connected figures instead of slicing a fixed source grid")
    ap.add_argument("--uniform", action="store_true",
                    help="one scale for all cells (animation frames keep relative size)")
    a = ap.parse_args()
    cols, rows = map(int, a.grid.split("x")); W, H = map(int, a.cell.split("x"))
    sheet, bg = (key_black if a.key == "black" else key_out)(Image.open(a.src))
    atlas = Image.new("RGBA", (cols * W, rows * H), (0, 0, 0, 0))
    placed = {}
    scols, srows = map(int, (a.src_grid or a.grid).split("x"))
    src = find_objects(sheet) if a.objects else [c for _, _, c in cells(sheet, scols, srows)]
    order = [int(v) for v in a.order.split(",")] if a.order else list(range(cols * rows))
    assert len(order) == cols * rows, "order must list every target cell"
    scale = None
    if a.uniform:
        boxes = [obj_bbox(src[si]) for si in order]
        scale = min(min(W * a.fit / (b[2] - b[0]), H * a.fit / (b[3] - b[1])) for b in boxes if b)
    for k, si in enumerate(order):
        i, j, c = k % cols, k // cols, src[si]
        if not a.objects and border_bleed(c):
            print(f"  warn: cell ({i},{j}) touches its border, check for cropped art")
        img, bbox = fit_into(c, W, H, a.fit, a.anchor, scale)
        if not bbox:
            print(f"  warn: cell ({i},{j}) is empty")
        atlas.alpha_composite(img, (i * W, j * H))
        placed[(i, j)] = img
    atlas.save(a.out, optimize=True)
    print(f"{a.out}: {atlas.size} bg={bg}")
    if a.outline:
        ol = Image.new("RGBA", (cols * 128 * 3, rows * 128 * 2), (0, 0, 0, 0))
        for t, color in enumerate(QUALITY):
            bx, by = (t % 3) * cols * 128, (t // 3) * rows * 128
            for (i, j), img in placed.items():
                ol.alpha_composite(outline_cell(img, color), (bx + i * 128, by + j * 128))
        ol.save(a.outline, optimize=True)
        print(f"{a.outline}: {ol.size}")
    if a.preview:
        pv = Image.new("RGBA", atlas.size, (58, 74, 68, 255))
        pv.alpha_composite(atlas)
        pv.convert("RGB").save(a.preview, quality=88)


if __name__ == "__main__":
    main()
