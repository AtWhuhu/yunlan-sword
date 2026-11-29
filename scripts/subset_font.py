"""Rebuild the shipped font from every current UI/content source character.

Usage: python scripts/subset_font.py /path/to/NotoSansSC.ttf [--ttf-only]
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


def build_font(output, inputs, flavor=None):
    characters = set("".join(path.read_text() for path in inputs))
    characters.update(chr(code) for code in range(32, 127))
    characters.update("，。！？；：、（）【】《》「」—…·＋－％×÷○●◇◆★☆→←↑↓")
    font = TTFont(source)
    available = font.getBestCmap()
    required_cjk = {ord(c) for c in characters if "\u3400" <= c <= "\u9fff"}
    missing = required_cjk - available.keys()
    if missing:
        raise SystemExit("Source font lacks required Chinese characters: " + "".join(map(chr, sorted(missing))))
    options = subset.Options()
    options.hinting = False
    options.layout_features = ["*"]
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(unicodes={ord(c) for c in characters if ord(c) in available})
    subsetter.subset(font)
    font.flavor = flavor
    font.save(output)
    actual = TTFont(output).getBestCmap()
    assert required_cjk <= actual.keys(), "Chinese UI glyph coverage regressed"
    print(f"Built {output.name}: {len(actual)} glyphs including {len(required_cjk)} required Chinese characters; {output.stat().st_size} bytes")
    return "".join(map(chr, sorted(actual))), hashlib.sha256(output.read_bytes()).hexdigest()


manifest_path = root / "assets/yunlan-sans.coverage.json"
manifest = json.loads(manifest_path.read_text()) if "--ttf-only" in sys.argv else {}
if "--ttf-only" not in sys.argv:
    manifest["characters"], manifest["woff2Hash"] = build_font(root / "assets/yunlan-sans.woff2", paths, "woff2")
cocos = root / "cocos/assets/scripts"
manifest["ttfCharacters"], manifest["ttfHash"] = build_font(
    root / "assets/wechat/yunlan-sans.ttf",
    [*paths, cocos / "YunlanBootstrap.ts", *sorted((cocos / "native").glob("*.js")), *sorted((cocos / "native").glob("*.ts"))],
)
manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
