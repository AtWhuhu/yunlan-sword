"""Export scene art (art/raw/scene-*.jpg) into game JPGs.

Usage: python3 scripts/build_scene_art.py
- cloudsea / ground: forced seamless (half-offset cross-fade), 512x512
- stagemap         : the path band (source y 416..1100 of 768x1376) used by the
                     adventure path map; STAGE_NODES in MenuScreens2.ts sit on its platforms
- tower            : full portrait, 512 wide
- farm             : 16:9, 768x432
Writes assets/wechat/cloudwake-*.jpg; scripts/sync-cocos.mjs copies them.
"""
from pathlib import Path
from PIL import Image, ImageChops

root = Path(__file__).resolve().parents[1]
raw, out = root / "art/raw", root / "assets/wechat"


def seamless(im):
    w, h = im.size
    shifted = ImageChops.offset(im, w // 2, h // 2)
    # mask: 255 in the centre of the original, 0 near its edges (where seams would be)
    mask = Image.new("L", (w, h))
    px = mask.load()
    for y in range(h):
        for x in range(w):
            dx = min(x, w - 1 - x) / (w * 0.25)
            dy = min(y, h - 1 - y) / (h * 0.25)
            px[x, y] = int(255 * max(0.0, min(1.0, min(dx, dy))))
    return Image.composite(im, shifted, mask)


def save(im, name, q=86):
    im.convert("RGB").save(out / name, "JPEG", quality=q, optimize=True, progressive=True)
    print(f"{name:34s} {im.size} {(out / name).stat().st_size / 1024:.0f} KB")


def main():
    cloud = Image.open(raw / "scene-cloudsea.jpg").convert("RGB").resize((512, 512), Image.LANCZOS)
    save(seamless(cloud), "cloudwake-cloudsea.jpg")
    ground = Image.open(raw / "scene-ground.jpg").convert("RGB").resize((512, 512), Image.LANCZOS)
    save(seamless(ground), "cloudwake-sunrise-stone.jpg")
    smap = Image.open(raw / "scene-stagemap.jpg").convert("RGB").resize((768, 1376), Image.LANCZOS)
    save(smap.crop((0, 416, 768, 1100)), "cloudwake-stagemap.jpg", 84)
    tower = Image.open(raw / "scene-tower.jpg").convert("RGB")
    save(tower.resize((512, round(512 * tower.height / tower.width)), Image.LANCZOS), "cloudwake-tower.jpg", 84)
    farm = Image.open(raw / "scene-farm.jpg").convert("RGB")
    save(farm.resize((768, 432), Image.LANCZOS), "cloudwake-farm.jpg", 84)


if __name__ == "__main__":
    main()
