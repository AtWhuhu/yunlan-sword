// cc-free pointer routing: a faithful port of render.js pointerDown/Move/Up/
// Cancel. Touches that miss every UI hotspot fall through to world movement;
// hotspots without an action (dead badges) must NOT swallow the touch, or
// drag-steering dead-zones appear under the quest card / minimap.
import { bagPages, BAG_GRID_TOP, BAG_GRID_BOTTOM } from "./menus.js";
import { boonDraftActive } from "./hud.js";
import { unproject } from "../../../../../../src/space.js";

const DRAG_START_RADIUS = 4, DRAG_STEER_RADIUS = 6;

export function pointerDown(v, id, x, y) {
  y -= v.contentOffset();
  const hit = v.hit(x, y);
  if (boonDraftActive(v.game, v)) {
    if (!v.boonTouch && /^boon[0-2]$/.test(hit?.id || ""))
      v.boonTouch = { id, card: hit.id, offer: v.game.boonOffer, startX: x, startY: y, x, y, dragged: false };
    return;
  }
  if (v.panel === "bag" && !v.dialog && !v.itemId && y >= BAG_GRID_TOP && y < BAG_GRID_BOTTOM && (!hit || /^item\d+$/.test(hit.id))) {
    if (!v.bagTouch) v.bagTouch = { id, x, y, dx: 0, dy: 0, action: hit?.action };
    return;
  }
  // Consumed by a registered UI hotspot: dispatch the widget action here
  // (legacy render.js click semantics; one dispatch path for touch + mouse).
  // Action-less hotspots fall through to world movement instead of eating
  // the touch — otherwise inert badges create invisible dead zones.
  if (hit?.action) { hit.action(); return; }
  if (!v.game.active || v.game.inCamp || v.panel || v.dialog || v.itemId) return;
  if (v.worldTouch) return;
  v.worldTouch = { id, x, y, dragged: false };
}
export function pointerMove(v, id, x, y) {
  y -= v.contentOffset();
  if (boonDraftActive(v.game, v)) {
    const t = v.boonTouch;
    if (t?.id === id && t.offer === v.game.boonOffer) {
      t.x = x; t.y = y;
      t.dragged ||= Math.hypot(x - t.startX, y - t.startY) > DRAG_START_RADIUS;
    }
    return;
  }
  if (v.bagTouch?.id === id) {
    v.bagTouch.dx = x - v.bagTouch.x;
    v.bagTouch.dy = y - v.bagTouch.y;
    return;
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
  if (v.boonTouch?.id === id) {
    const t = v.boonTouch;
    v.boonTouch = null;
    if (boonDraftActive(v.game, v) && t.offer === v.game.boonOffer && !t.dragged) {
      const hit = v.hit(t.x, t.y);
      if (hit?.id === t.card) hit.action?.();
    }
    return;
  }
  if (v.bagTouch?.id === id) {
    const { dx, dy, action } = v.bagTouch;
    v.bagTouch = null;
    if (v.panel !== "bag" || v.dialog || v.itemId) return;
    if (Math.abs(dy) >= 35 && Math.abs(dy) > Math.abs(dx))
      v.page = Math.max(0, Math.min(bagPages(v.game, v) - 1, v.page - Math.sign(dy)));
    else if (Math.hypot(dx, dy) < 10) action?.();
    return;
  }
  if (v.worldTouch?.id === id) {
    const t = v.worldTouch;
    v.worldTouch = null;
    v.game.setMove(0, 0);
    // Tap (undragged touch) on empty ground sets a move target — the lead
    // bug report: pointerUp only cleared steering, taps never moved.
    if (!t.dragged && typeof v.game.moveTo === "function" && v.game.camera) {
      // Use the camera and vertical offset the battle layer actually drew with;
      // the simulation camera differs (view lead, edge clamp, tall viewports).
      const view = v.game.renderView;
      const w = view ? unproject(t.x, t.y - view.offsetY, view)
        : unproject(t.x, t.y, { x: v.game.camera.x, y: v.game.camera.y });
      v.game.moveTo(w.x, w.y);
    }
  }
  if (v.worldPointer === id) v.worldPointer = null;
}
export function pointerCancel(v, id) {
  if (v.boonTouch?.id === id) v.boonTouch = null;
  if (v.bagTouch?.id === id) v.bagTouch = null;
  if (v.worldTouch?.id === id) {
    v.worldTouch = null; v.game.setMove(0, 0); v.game.moveTarget = null;
  }
}
