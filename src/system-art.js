// Illustrated room dioramas and growth objects are original assets derived from
// the approved Cloudwake art, never from reference-game screenshots.
import { drawItemIcon, drawSpriteOutline } from "./item-effects.js";
import { QUALITY } from "./equipment.js";
export function drawSystemScene(v, index, x, y, w, h, dim = 0, frame = true) {
  const img = v.assets.cloudwakeRooms,
    c = v.ctx;
  if (!img?.width) return false;
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  const sw = img.width / 2,
    sh = img.height / 2,
    ratio = w / h;
  let sx = (index % 2) * sw,
    sy = Math.floor(index / 2) * sh,
    cw = sw,
    ch = sh;
  if (sw / sh > ratio) {
    cw = sh * ratio;
    sx += (sw - cw) / 2;
  } else {
    ch = sw / ratio;
    sy += (sh - ch) * 0.45;
  }
  c.drawImage(img, sx, sy, cw, ch, x, y, w, h);
  if (dim) {
    c.fillStyle = `rgba(19,26,48,${dim})`;
    c.fillRect(x, y, w, h);
  }
  c.restore();
  if (!frame) return true;
  v.rect(x, y, w, h, 8, null, "#c9c7df6b");
  for (const xx of [x + 5, x + w - 5])
    for (const yy of [y + 5, y + h - 5]) {
      v.line({ x: xx - 3, y: yy }, { x: xx + 3, y: yy }, "#f1e0e7bd", 1.5);
      v.line({ x: xx, y: yy - 3 }, { x: xx, y: yy + 3 }, "#f1e0e7bd", 1.5);
    }
  return true;
}
export function drawGrowthItem(v, index, x, y, size, tier=2+index%4) {
  const img = v.assets.cloudwakeGrowth;
  if (!img?.width) return false;
  drawItemIcon(v,()=>{drawSpriteOutline(v,v.assets.cloudwakeGrowthOutlines,index,3,3,x,y,size,tier);v.ctx.drawImage(
    img,
    (index % 3) * 256,
    Math.floor(index / 3) * 256,
    256,
    256,
    x - size / 2,
    y - size / 2,
    size,
    size,
  );},x,y,size,QUALITY[tier].color,{tier,detail:size>=70,outlined:true});
  return true;
}
export function systemRoom(v) {
  if (v.panel === "forge" || v.panel === "salvage") return 1;
  if (v.panel === "growth")
    return v.growthTab === "pets" ? 2 : v.growthTab === "gems" ? 1 : 3;
  if (v.panel === "progression")
    return v.lateTab === "flight"
      ? 0
      : v.lateTab === "sets"
        ? 1
        : v.lateTab === "collection"
          ? 2
          : 3;
  return v.panel === "story"
    ? 2
    : v.panel === "map" || v.panel === "farming"
      ? 0
      : 3;
}
