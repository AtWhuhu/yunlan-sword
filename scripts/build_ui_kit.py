"""Build the painted UI kit atlas from the generated UI sheets.

Usage: python3 scripts/build_ui_kit.py
Inputs : art/raw/ui-buttons.jpg, art/raw/ui-panels.jpg (magenta background)
Outputs: assets/ui-kit.png          RGBA master
         assets/wechat/ui-kit.png   PNG8 used by the game (cocos:sync copies it)
         cocos/assets/scripts/game/ui/UiKitLayout.ts  rects + 9-slice insets

UiSkin reads UiKitLayout and, when the uiKit texture is loaded, replaces its
procedural frames with these painted ones (same skin keys, so no call sites change).
Sizes are design pixels: sliced insets render 1:1 on the 432-wide UI surface.
"""
import sys
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "scripts"))
import art_cutout as A  # noqa: E402

# skin key: (sheet, piece index, width, height, insets L, T, R, B)
PIECES = {
    # buttons sheet (find_objects reading order)
    "btnPrimary":     ("buttons", 0, 120, 48, 14, 12, 14, 12),
    "btnSecondary":   ("buttons", 1, 120, 48, 14, 12, 14, 12),
    "btnSelected":    ("buttons", 2, 120, 48, 14, 12, 14, 12),
    "btnDisabled":    ("buttons", 3, 120, 48, 14, 12, 14, 12),
    "circleBtn":      ("buttons", 4, 96, 96, 0, 0, 0, 0),
    "circleSelected": ("buttons", 5, 96, 96, 0, 0, 0, 0),
    "gemWell":        ("buttons", 6, 64, 64, 0, 0, 0, 0),
    "sealRing":       ("buttons", 7, 64, 64, 0, 0, 0, 0),
    "resPill":        ("buttons", 8, 96, 30, 18, 14, 18, 14),
    "tabRail":        ("buttons", 9, 120, 33, 20, 15, 20, 15),
    "diamond":        ("buttons", 10, 32, 32, 0, 0, 0, 0),
    "dot":            ("buttons", 12, 24, 24, 0, 0, 0, 0),
    # panels sheet
    "plate":          ("panels", 0, 120, 92, 16, 16, 16, 16),
    "jadePlaque":     ("panels", 1, 112, 78, 20, 16, 20, 16),
    "jadeCard":       ("panels", 2, 96, 38, 12, 10, 12, 10),
    "cardBack":       ("panels", 3, 84, 114, 20, 22, 20, 22),
    "cardJade":       ("panels", 4, 84, 114, 20, 22, 20, 22),
    "cardAmber":      ("panels", 5, 84, 114, 20, 22, 20, 22),
    "cardViolet":     ("panels", 6, 84, 114, 20, 22, 20, 22),
    "jadeDock":       ("panels", 7, 216, 44, 44, 20, 44, 20),
    "ribbon":         ("panels", 8, 200, 48, 34, 22, 34, 22),
    # HUD sheet (art/raw/ui-hud.jpg, generated from the battle + stage concepts)
    "hudAvatar":      ("hud", 0, 64, 64, 0, 0, 0, 0),
    "hudScroll":      ("hud", 1, 142, 90, 22, 14, 22, 14),
    "hudPedestal":    ("hud", 2, 148, 66, 34, 0, 34, 0),
    "hudFlame":       ("hud", 3, 112, 128, 0, 0, 0, 0),
    "hudMedal":       ("hud", 4, 64, 64, 0, 0, 0, 0),
    "hudMedalOn":     ("hud", 5, 72, 72, 0, 0, 0, 0),
    "hudLock":        ("hud", 6, 28, 30, 0, 0, 0, 0),
    "hudBadge":       ("hud", 7, 96, 68, 0, 0, 0, 0),
    "hudPlaque":      ("hud", 8, 92, 46, 28, 0, 28, 0),
    "hudSlot":        ("hud", 9, 64, 64, 16, 16, 16, 16),
    "hudSeal":        ("hud", 10, 40, 40, 0, 0, 0, 0),
    "hudBar":         ("hud", 11, 120, 14, 8, 0, 8, 0),
}

# New batch (2026-12-06): inventory/workshop/cultivation/story screens.
PIECES2 = {
    # bag sheet
    "bagPedestal":  ("bag", 0, 148, 66, 0, 0, 0, 0),
    "equipMedal1":  ("bag", 1, 72, 72, 0, 0, 0, 0),
    "equipMedal2":  ("bag", 2, 72, 72, 0, 0, 0, 0),
    "equipMedal3":  ("bag", 3, 72, 72, 0, 0, 0, 0),
    "goldRingFrame":("bag", 4, 96, 96, 0, 0, 0, 0),
    "bannerRed":    ("bag", 5, 200, 48, 30, 20, 30, 20),
    "chipSword":    ("bag", 6, 84, 28, 12, 10, 12, 10),
    "chipHeart":    ("bag", 7, 84, 28, 12, 10, 12, 10),
    "chipShield":   ("bag", 8, 84, 28, 12, 10, 12, 10),
    "chipSpark":    ("bag", 9, 84, 28, 12, 10, 12, 10),
    "pageArrow":    ("bag", 10, 48, 48, 0, 0, 0, 0),
    "goldCoin":     ("bag", 11, 56, 56, 0, 0, 0, 0),
    "bagCard":      ("bag", 12, 84, 110, 14, 14, 14, 14),
    "lockGold":     ("bag", 13, 40, 44, 0, 0, 0, 0),
    "plaqueWide":   ("bag", 14, 120, 56, 20, 16, 20, 16),
    "lootBag":      ("bag", 15, 72, 76, 0, 0, 0, 0),
    # detail popup sheet
    "showcaseFrame":("detail", 0, 160, 100, 16, 16, 16, 16),
    "qualityTag":   ("detail", 1, 30, 64, 0, 0, 0, 0),
    "plusBadge":    ("detail", 2, 48, 44, 0, 0, 0, 0),
    "levelBadge":   ("detail", 3, 48, 48, 0, 0, 0, 0),
    "socketFull":   ("detail", 4, 56, 56, 0, 0, 0, 0),
    "socketEmpty":  ("detail", 5, 56, 56, 0, 0, 0, 0),
    "arrowUp":      ("detail", 6, 32, 38, 0, 0, 0, 0),
    "closeBtn":     ("detail", 7, 48, 48, 0, 0, 0, 0),
    "rollerCap":    ("detail", 8, 128, 44, 20, 16, 20, 16),
    "arrowGold":    ("detail", 9, 40, 36, 0, 0, 0, 0),
    "diamondGold":  ("detail", 10, 28, 32, 0, 0, 0, 0),
    "waxSeal":      ("detail", 11, 52, 52, 0, 0, 0, 0),
    # stat icons sheet
    "iconSword":    ("stats", 0, 36, 36, 0, 0, 0, 0),
    "iconHeart":    ("stats", 1, 36, 36, 0, 0, 0, 0),
    "iconShield":   ("stats", 2, 36, 36, 0, 0, 0, 0),
    "iconSpark":    ("stats", 3, 36, 36, 0, 0, 0, 0),
    "iconOre":      ("stats", 4, 36, 36, 0, 0, 0, 0),
    "hexCell":      ("stats", 5, 56, 56, 0, 0, 0, 0),
    "iconCoins":    ("stats", 6, 36, 36, 0, 0, 0, 0),
    "plusBtn":      ("stats", 7, 44, 44, 0, 0, 0, 0),
    # mind talent sheet
    "pathRed":      ("mind", 0, 64, 64, 0, 0, 0, 0),
    "pathJade":     ("mind", 1, 64, 64, 0, 0, 0, 0),
    "pathGold":     ("mind", 2, 64, 64, 0, 0, 0, 0),
    "nodeSword":    ("mind", 3, 56, 56, 0, 0, 0, 0),
    "nodeLotus":    ("mind", 4, 56, 56, 0, 0, 0, 0),
    "nodeBloom":    ("mind", 5, 56, 56, 0, 0, 0, 0),
    "nodeBrush":    ("mind", 6, 56, 56, 0, 0, 0, 0),
    "nodeHeart":    ("mind", 7, 56, 56, 0, 0, 0, 0),
    "nodeYinyang":  ("mind", 8, 56, 56, 0, 0, 0, 0),
    "nodeLocked":   ("mind", 9, 56, 56, 0, 0, 0, 0),
    "pipOn":        ("mind", 10, 28, 28, 0, 0, 0, 0),
    "pipOff":       ("mind", 11, 28, 28, 0, 0, 0, 0),
    # story sheet
    "vignetteGate":   ("story", 0, 96, 96, 0, 0, 0, 0),
    "vignetteForest": ("story", 1, 96, 96, 0, 0, 0, 0),
    "vignetteHall":   ("story", 2, 96, 96, 0, 0, 0, 0),
    "sealDone":       ("story", 3, 64, 64, 0, 0, 0, 0),
    "rewardCell":     ("story", 4, 52, 52, 8, 8, 8, 8),
    "inkPath":        ("story", 5, 110, 130, 0, 0, 0, 0),
}

SHEETS = {"buttons": root / "art/raw/ui-buttons.jpg", "panels": root / "art/raw/ui-panels.jpg",
          "hud": root / "art/raw/ui-hud.jpg",
          "bag": root / "art/raw/ui-bag.jpg", "detail": root / "art/raw/ui-detail.jpg",
          "stats": root / "art/raw/ui-stats.jpg", "mind": root / "art/raw/ui-mind.jpg",
          "story": root / "art/raw/ui-story.jpg"}
PIECES.update(PIECES2)
ATLAS_W, PAD = 512, 2


def slice_safe(img, l, t, r, b):
    """Make a painted frame safe for Cocos SLICED stretching.

    The edge strips and centre between the insets get stretched; any texture
    that varies along the stretch direction smears into streaks. Average the
    top/bottom/centre bands across x and the left/right/centre bands across y
    so stretching only repeats a uniform profile, keeping corners untouched.
    """
    if not (l or t or r or b):
        return img
    w, h = img.size
    px = img.load()
    out = img.copy()
    o = out.load()
    x0, x1, y0, y1 = l, w - r, t, h - b
    # Only flatten along an axis that actually has insets (is 9-sliced).
    if (l or r) and x1 - x0 > 0:
        for y in range(h):
            acc = [0, 0, 0, 0]
            for x in range(x0, x1):
                c = px[x, y]
                a = c[3]
                acc[0] += c[0] * a; acc[1] += c[1] * a; acc[2] += c[2] * a; acc[3] += a
            n = x1 - x0
            col = (0, 0, 0, 0) if acc[3] == 0 else (
                round(acc[0] / acc[3]), round(acc[1] / acc[3]), round(acc[2] / acc[3]), round(acc[3] / n))
            for x in range(x0, x1):
                o[x, y] = col
    if (t or b) and y1 - y0 > 0:
        src = out.copy().load()
        for x in list(range(0, x0)) + list(range(x1, w)):
            acc = [0, 0, 0, 0]
            for y in range(y0, y1):
                c = src[x, y]
                a = c[3]
                acc[0] += c[0] * a; acc[1] += c[1] * a; acc[2] += c[2] * a; acc[3] += a
            n = y1 - y0
            col = (0, 0, 0, 0) if acc[3] == 0 else (
                round(acc[0] / acc[3]), round(acc[1] / acc[3]), round(acc[2] / acc[3]), round(acc[3] / n))
            for y in range(y0, y1):
                o[x, y] = col
    return out


def main():
    pieces = {}
    for name, path in SHEETS.items():
        sheet, _ = A.key_out(Image.open(path))
        pieces[name] = A.find_objects(sheet, min_frac=0.02 if name == "hud" else 0.005)
    items = []
    for key, (sheet, idx, w, h, *ins) in PIECES.items():
        src = pieces[sheet][idx]
        bbox = A.obj_bbox(src)
        img = slice_safe(src.crop(bbox).resize((w, h), Image.LANCZOS), *ins)
        items.append((key, img, ins))
    # shelf pack, tallest first
    items.sort(key=lambda t: -t[1].height)
    x = y = shelf = 0
    rects = {}
    for key, img, ins in items:
        if x + img.width + PAD > ATLAS_W:
            x, y, shelf = 0, y + shelf, 0
        rects[key] = (x + 1, y + 1, img.width, img.height, ins)
        x += img.width + PAD
        shelf = max(shelf, img.height + PAD)
    H = 1
    while H < y + shelf:
        H *= 2
    atlas = Image.new("RGBA", (ATLAS_W, H), (0, 0, 0, 0))
    for key, img, _ in items:
        rx, ry = rects[key][:2]
        atlas.alpha_composite(img, (rx, ry))
    atlas.save(root / "assets/ui-kit.png", optimize=True)
    atlas.quantize(colors=256, method=Image.FASTOCTREE, dither=Image.FLOYDSTEINBERG).save(
        root / "assets/wechat/ui-kit.png", optimize=True)
    lines = ["// Generated by scripts/build_ui_kit.py. Do not edit.",
             "// key: [x, y, w, h, insetLeft, insetTop, insetRight, insetBottom] in uiKit atlas pixels.",
             "export const UI_KIT_LAYOUT: Record<string, number[]> = {"]
    for key in PIECES:
        x0, y0, w, h, ins = rects[key]
        lines.append(f"  {key}: [{x0}, {y0}, {w}, {h}, {', '.join(map(str, ins))}],")
    lines.append("};")
    (root / "cocos/assets/scripts/game/ui/UiKitLayout.ts").write_text("\n".join(lines) + "\n", encoding="utf-8")
    preview = Image.new("RGBA", atlas.size, (58, 74, 68, 255))
    preview.alpha_composite(atlas)
    (root / "art/preview").mkdir(exist_ok=True)
    preview.convert("RGB").save(root / "art/preview/ui-kit.jpg", quality=90)
    print(f"ui-kit {atlas.size}, {len(rects)} frames")


if __name__ == "__main__":
    main()
