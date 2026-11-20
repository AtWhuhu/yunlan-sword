"""Prepare checked-in WeChat artwork. Normal npm builds need no Python.

Usage: python3 scripts/build_wechat_art.py /path/to/NotoSerifSC-variable.ttf
Requires Pillow and fonttools. The source TTF is published under OFL at
https://github.com/google/fonts/tree/main/ofl/notoserifsc
WeChat uploads PNG/TTF; browser artwork stays WebP/WOFF2.
"""
from pathlib import Path
import sys
from PIL import Image
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

root = Path(__file__).resolve().parents[1]
assets = root / "assets"
output = assets / "wechat"
output.mkdir(exist_ok=True)
for name in ["actors", "combat-heroes", "props", "ground", "rooms", "hub", "heroes"]:
    source = Image.open(assets / f"cloudwake-{name}.webp")
    target = output / f"cloudwake-{name}.png"
    source.save(target, optimize=True, compress_level=9)
    assert source.convert("RGBA").tobytes() == Image.open(target).convert("RGBA").tobytes()
    print(target.name, target.stat().st_size)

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
