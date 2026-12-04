// Approved battle layout constants (ported from battle-view.js so the model
// layer never imports view code).
export const battleDockY = (v) => (v.viewportHeight || 800) - (v.bottomPad || 0) - 72;
export const battleGearY = (v) => battleDockY(v) - 292;
// Panel header room art index into the cloudwakeRooms 2x2 atlas
// (ported from system-art.js systemRoom()).
export function systemRoomIndex(v) {
  if (v.panel === "forge" || v.panel === "salvage") return 1;
  if (v.panel === "pets" || v.panel === "story") return 2;
  if (!v.panel) return 0;
  return 3;
}
