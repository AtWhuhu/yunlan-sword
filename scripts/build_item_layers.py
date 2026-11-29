"""Export the approved art unchanged as PNG, with separate silhouette light layers.

Optional art-authoring step: python3 + Pillow. Runtime/builds use the checked-in
PNGs; no browser filters, WebGL, or offscreen-canvas API is required by WeChat.
"""
from pathlib import Path
from PIL import Image, ImageChops, ImageFilter

ROOT = Path(__file__).resolve().parents[1] / "assets"
COLORS = ["#d1d8cb", "#8ee5a3", "#82bfff", "#d5a0fa", "#ffc978", "#ff9f8b"]


def export(name, outline_name, columns, rows, suffix=".webp", src_cell=256):
    source = Image.open(ROOT / f"{name}{suffix}").convert("RGBA")
    if suffix != ".png":
        source.save(ROOT / f"{name}.png", optimize=True)
        # Guard the actual request: never redraw, tint, quantize or flatten the source art.
        restored = Image.open(ROOT / f"{name}.png").convert("RGBA")
        assert source.tobytes() == restored.tobytes()
    cell = 128
    # Three quality groups per row keep textures below 2048 px in either axis.
    # Transparent padding prevents a rectangular cut at the edge of the halo.
    inner, padding = 96, 16
    layers = Image.new("RGBA", (columns * cell * 3, rows * cell * 2))
    for index in range(columns * rows):
        x, y = index % columns, index // columns
        alpha = source.crop((x * src_cell, y * src_cell, (x + 1) * src_cell, (y + 1) * src_cell)).getchannel("A")
        alpha = alpha.resize((inner, inner), Image.Resampling.LANCZOS)
        padded = Image.new("L", (cell, cell))
        padded.paste(alpha, (padding, padding))
        silhouette = padded.point(lambda value: 255 if value >= 128 else 0)
        for tier, color in enumerate(COLORS):
            rim = silhouette.filter(ImageFilter.MaxFilter(3 if tier < 3 else 5))
            rim = ImageChops.subtract(rim, silhouette)
            halo = silhouette.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(3 + tier * .35))
            halo = ImageChops.subtract(halo, silhouette).point(lambda value: int(value * (.22 + tier * .07)))
            opacity = ImageChops.lighter(rim.point(lambda value: int(value * .86)), halo)
            layer = Image.new("RGBA", (cell, cell), color)
            layer.putalpha(opacity)
            layers.paste(layer, ((x + tier % 3 * columns) * cell, (y + tier // 3 * rows) * cell))
    layers.save(ROOT / outline_name, optimize=True)
    print(f"{name}.png: RGBA pixels unchanged; {outline_name}: 6 separate contour-light layers")


export("cloudwake-icons", "cloudwake-icon-outlines.png", 4, 4)
export("cloudwake-growth", "cloudwake-growth-outlines.png", 3, 3)
export("cloudwake-gems", "cloudwake-gem-outlines.png", 2, 2, ".png")
export("cloudwake-skills", "cloudwake-skill-outlines.png", 3, 3, ".png", src_cell=128)
