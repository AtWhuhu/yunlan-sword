// cc-free pointer routing: a faithful port of render.js pointerDown/Move/Up/
// Cancel. Touches that miss every UI hotspot fall through to world movement.
// `screenToWorld` is injected (scene.js pos/unproject equivalent).
import { battleDockY } from "./layout.js";

const DRAG_START_RADIUS = 4, DRAG_STEER_RADIUS = 6;

export function pointerDown(v, id, x, y) {
  y -= v.contentOffset();
  const hit = v.hit(x, y);
  if ((v.battleGearOpen || v.battleMoreOpen) && !v.panel && !v.dialog && !v.itemId && !v.game.boonOffer) {
    const top = v.drawerTop();
    if (y < top && !hit) { v.closeBattleDrawer(); return; }
    if (hit?.id === "battleDockShield" || hit?.id === "battleMoreShield") v.drawerTouch = { id, y };
  }
  // Consumed by a registered UI hotspot: dispatch the widget action here
  // (legacy render.js click semantics; one dispatch path for touch + mouse).
  if (hit) { if (hit.action) hit.action(); return; }
  if (!v.game.active || v.panel || v.dialog || v.itemId) return;
  if (v.worldTouch || y < 160 || y >= battleDockY(v)) return;
  v.worldTouch = { id, x, y, dragged: false };
}
export function pointerMove(v, id, x, y) {
  y -= v.contentOffset();
  if (v.drawerTouch?.id === id && y - v.drawerTouch.y > 36) {
    v.drawerTouch = null; v.closeBattleDrawer(); return;
  }
  if (v.worldTouch?.id === id && v.game.active) {
    const t = v.worldTouch, dx = x - t.x, dy = y - t.y;
    const distance = Math.hypot(dx, dy);
    if (!t.dragged && distance > DRAG_START_RADIUS) {
      t.dragged = true;
      if (!v.game.profile.movementHintSeen) {
        v.game.profile.movementHintSeen = true; v.game.saveNow();
      }
    }
    if (t.dragged) {
      if (distance > DRAG_STEER_RADIUS) {
        t.x = x - dx * DRAG_STEER_RADIUS / distance;
        t.y = y - dy * DRAG_STEER_RADIUS / distance;
      }
      const worldX = dx / v.ground.sx, worldY = dy / v.ground.sy;
      const length = Math.hypot(worldX, worldY) || 1;
      v.game.setMove(worldX / length, worldY / length);
    }
  }
  v.hover = v.hit(x, y)?.id || "";
}
export function pointerUp(v, id) {
  if (v.drawerTouch?.id === id) v.drawerTouch = null;
  if (v.worldTouch?.id === id) {
    const t = v.worldTouch; v.worldTouch = null;
    v.game.setMove(0, 0);
    if (!t.dragged && v.game.active) {
      const p = v.screenToWorld(t.x, t.y); v.game.moveTo(p.x, p.y);
    }
  }
  if (v.worldPointer === id) v.worldPointer = null;
}
export function pointerCancel(v, id) {
  if (v.worldTouch?.id === id) {
    v.worldTouch = null; v.game.setMove(0, 0); v.game.moveTarget = null;
  }
  if (v.drawerTouch?.id === id) v.drawerTouch = null;
}
