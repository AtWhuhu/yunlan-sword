"""Render UI-kit frames as Cocos SLICED sprites at given sizes (scale x2) for review.
Usage: python3 scripts/preview_nine_slice.py OUT.png key:WxH [key:WxH ...]"""
import re, sys
from pathlib import Path
from PIL import Image
root = Path(__file__).resolve().parents[1]
layout = {}
for m in re.finditer(r"(\w+): \[([\d, ]+)\]", (root / "cocos/assets/scripts/game/ui/UiKitLayout.ts").read_text()):
    layout[m.group(1)] = [int(v) for v in m.group(2).split(",")]
atlas = Image.open(root / "assets/ui-kit.png").convert("RGBA")

def sliced(key, W, H):
    x, y, w, h, L, T, R, B = layout[key]
    src = atlas.crop((x, y, x + w, y + h))
    if not (L or T or R or B):
        return src.resize((W, H), Image.LANCZOS)
    # Cocos shrinks borders proportionally when the node is smaller than L+R / T+B
    sx = min(1, W / (L + R)) if L + R else 1; sy = min(1, H / (T + B)) if T + B else 1
    l, r, t, b = round(L * sx), round(R * sx), round(T * sy), round(B * sy)
    out = Image.new("RGBA", (W, H))
    xs = [(0, L, 0, l), (L, w - R, l, W - r), (w - R, w, W - r, W)]
    ys = [(0, T, 0, t), (T, h - B, t, H - b), (h - B, h, H - b, H)]
    for sx0, sx1, dx0, dx1 in xs:
        for sy0, sy1, dy0, dy1 in ys:
            if dx1 > dx0 and dy1 > dy0 and sx1 > sx0 and sy1 > sy0:
                out.alpha_composite(src.crop((sx0, sy0, sx1, sy1)).resize((dx1 - dx0, dy1 - dy0), Image.LANCZOS), (dx0, dy0))
    return out

specs = [a.split(":") for a in sys.argv[2:]]
rows = []
for key, size in specs:
    W, H = map(int, size.split("x"))
    rows.append((key, W, H, sliced(key, W, H)))
CW = max(r[1] for r in rows) + 20
CH = sum(r[2] + 14 for r in rows) + 10
sheet = Image.new("RGBA", (CW, CH), (246, 236, 215, 255))
yy = 10
for key, W, H, im in rows:
    sheet.alpha_composite(im, (10, yy)); yy += H + 14
sheet = sheet.resize((CW * 2, CH * 2), Image.NEAREST)
sheet.convert("RGB").save(sys.argv[1], quality=92)
print(sys.argv[1], sheet.size)
