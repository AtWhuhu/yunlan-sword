"""Rebuild the shipped font from every current UI/content source character.

Usage: python scripts/subset_font.py /path/to/NotoSansSC.ttf
Requires fonttools[woff] and brotli; normal JS builds use the checked-in output.
"""
from pathlib import Path
import sys
import hashlib
import json
from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1])
paths = [root / "index.html", root / "style.css", *sorted((root / "src").glob("*.js"))]
characters = set("".join(path.read_text() for path in paths))
characters.update(chr(code) for code in range(32, 127))
characters.update("，。！？；：、（）【】《》「」—…·＋－％×÷○●◇◆★☆→←↑↓")
font = TTFont(source)
available = font.getBestCmap()
missing_cjk = sorted(c for c in characters if "\u3400" <= c <= "\u9fff" and ord(c) not in available)
if missing_cjk:
    raise SystemExit("Source font lacks required Chinese characters: " + "".join(missing_cjk))
options = subset.Options()
options.flavor = "woff2"
options.hinting = False
options.layout_features = ["*"]
subsetter = subset.Subsetter(options=options)
subsetter.populate(unicodes={ord(c) for c in characters if ord(c) in available})
subsetter.subset(font)
font.flavor = "woff2"
output = root / "assets/yunlan-sans.woff2"
font.save(output)
actual = TTFont(output).getBestCmap()
required_cjk = {ord(c) for c in characters if "\u3400" <= c <= "\u9fff"}
assert required_cjk <= actual.keys(), "Chinese UI glyph coverage regressed"
(root / "assets/yunlan-sans.coverage.json").write_text(json.dumps({
    "characters": "".join(chr(code) for code in sorted(actual)),
    "woff2Hash": hashlib.sha256(output.read_bytes()).hexdigest(),
}, ensure_ascii=False, indent=2) + "\n")
print(f"Built {output.name}: {len(actual)} glyphs including {len(required_cjk)} required Chinese characters; {output.stat().st_size} bytes")
