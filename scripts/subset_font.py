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
paths = [*sorted((root / "src").glob("*.js")), *sorted((root / "cocos/assets/scripts").rglob("*.js")), *sorted((root / "cocos/assets/scripts").rglob("*.ts"))]


def build_font(output, inputs, flavor=None):
    import re as _re
    def visible(p):
        t = p.read_text()
        # CJK range bounds inside regex char-classes (e.g. [\u3400-\u9fff])
        # are matching logic, never rendered text. Quoted string arrays of
        # Chinese names are real UI text — only strip dash-range classes.
        t = _re.sub(r"\[(?![^\]\n]*\")[^\]\n]*-[^\]\n]*\]", "", t)
        return t
    characters = set("".join(visible(path) for path in inputs))
    characters.update(chr(code) for code in range(32, 127))
    characters.update("，。！？；：、（）【】《》「」—…·＋－％×÷○●◇◆★☆→←↑↓")
    font = TTFont(source, fontNumber=0) if source.suffix.lower() == ".ttc" else TTFont(source)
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
manifest["ttfCharacters"], manifest["ttfHash"] = build_font(
    root / "assets/wechat/yunlan-sans.ttf", paths,
)
manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
