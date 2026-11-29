"""Prepare compact WeChat artwork. Normal npm builds need no Python.

Usage: /usr/bin/python3 scripts/build_wechat_art.py [/path/to/NotoSerifSC-variable.ttf]
Requires Pillow, pngquant, and optipng (plus fonttools if rebuilding TTF).
WeChat uploads compact JPG (for opaque RGB backgrounds) and palette-quantized
PNG8 (for RGBA sprite sheets), keeping exact pixel dimensions for all atlases.
"""
from pathlib import Path
import shutil
import subprocess
import sys
from PIL import Image

root = Path(__file__).resolve().parents[1]
assets = root / "assets"
output = assets / "wechat"
output.mkdir(exist_ok=True)

# 1. Opaque RGB scenes/terrains -> high-quality progressive JPG (massive size reduction)
OPAQUE_RGB = [
    ("cloudwake-ground.webp", "cloudwake-ground.jpg", 84),
    ("cloudwake-rooms.webp", "cloudwake-rooms.jpg", 84),
    ("cloudwake-hub.webp", "cloudwake-hub.jpg", 84),
]
for src_name, dst_name, quality in OPAQUE_RGB:
    source = Image.open(assets / src_name).convert("RGB")
    target = output / dst_name
    source.save(target, format="JPEG", quality=quality, optimize=True, progressive=True, subsampling=2)
    # Remove any stale PNG version if it existed
    stale = output / dst_name.replace(".jpg", ".png")
    if stale.exists():
        stale.unlink()
    print(f"  {dst_name:34s} {target.stat().st_size / 1024:7.1f} KB  (RGB JPG Q{quality})")

# 2. Transparent RGBA sprite sheets -> visually lossless PNG8 quantization + optipng
RGBA_SHEETS = [
    ("cloudwake-actors.webp", "cloudwake-actors.png", "75-92"),
    ("cloudwake-combat-heroes.webp", "cloudwake-combat-heroes.png", "75-92"),
    ("cloudwake-props.webp", "cloudwake-props.png", "75-92"),
    ("cloudwake-heroes.webp", "cloudwake-heroes.png", "78-94"),
    ("bosses.png", "bosses.png", "75-92"),
    ("cloudwake-icons.png", "cloudwake-icons.png", "78-94"),
    ("cloudwake-icon-outlines.png", "cloudwake-icon-outlines.png", "65-88"),
    ("cloudwake-growth.png", "cloudwake-growth.png", "78-94"),
    ("cloudwake-growth-outlines.png", "cloudwake-growth-outlines.png", "65-88"),
    ("cloudwake-gems.png", "cloudwake-gems.png", "78-94"),
    ("cloudwake-gem-outlines.png", "cloudwake-gem-outlines.png", "65-88"),
    ("cloudwake-skills.png", "cloudwake-skills.png", "78-94"),
    ("cloudwake-skill-outlines.png", "cloudwake-skill-outlines.png", "65-88"),
    ("cloudwake-spells.png", "cloudwake-spells.png", "75-92"),
]

has_pngquant = shutil.which("pngquant") is not None
has_optipng = shutil.which("optipng") is not None

for src_name, dst_name, qual in RGBA_SHEETS:
    source = Image.open(assets / src_name).convert("RGBA")
    target = output / dst_name
    raw_tmp = output / f".tmp-{dst_name}"
    source.save(raw_tmp, format="PNG", optimize=True, compress_level=9)
    if has_pngquant:
        res = subprocess.run(
            ["pngquant", "--force", "--strip", "--speed", "1", f"--quality={qual}", "--output", str(target), str(raw_tmp)],
            capture_output=True,
        )
        if res.returncode != 0:
            # Fallback to 256-color quantization without min-quality floor if needed
            subprocess.run(
                ["pngquant", "--force", "--strip", "--speed", "1", "256", "--output", str(target), str(raw_tmp)],
                check=True,
            )
        raw_tmp.unlink(missing_ok=True)
    else:
        raw_tmp.replace(target)
    if has_optipng:
        subprocess.run(["optipng", "-quiet", "-o2", "-nc", str(target)], check=False)
    assert Image.open(target).size == source.size, f"Dimensions changed for {dst_name}"
    print(f"  {dst_name:34s} {target.stat().st_size / 1024:7.1f} KB  (RGBA PNG8)")

# 3. Optional font subsetting when TTF source path is passed
if len(sys.argv) > 1:
    from fontTools import subset
    from fontTools.ttLib import TTFont
    from fontTools.varLib.instancer import instantiateVariableFont

    font = TTFont(sys.argv[1])
    if "fvar" in font:
        font = instantiateVariableFont(font, {"wght": 600}, inplace=True, updateFontNames=True)
    characters = set(TTFont(assets / "cloudwake-serif.woff2").getBestCmap())
    assert characters <= font.getBestCmap().keys()
    options = subset.Options()
    options.hinting = False
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(unicodes=characters)
    subsetter.subset(font)
    font.flavor = None
    assert "glyf" in font, "WeChat font must be actual TrueType, not a renamed OTF"
    font.save(output / "cloudwake-serif.ttf")
    print("cloudwake-serif.ttf", (output / "cloudwake-serif.ttf").stat().st_size)
