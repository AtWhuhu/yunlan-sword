// Approved battle layout constants (ported from battle-view.js so the model
// layer never imports view code).
export const battleDockY = (v) => (v.viewportHeight || 800) - (v.bottomPad || 0) - 72;
export const battleGearY = (v) => battleDockY(v) - 292;
// Panel header room art index into the cloudwakeRooms 2x2 atlas
// (ported from system-art.js systemRoom()).
export function systemRoomIndex(v) {
  if (v.panel === "forge" || v.panel === "salvage") return 1;
  if (v.panel === "growth")
    return v.growthTab === "pets" ? 2 : v.growthTab === "gems" ? 1 : 3;
  if (v.panel === "progression")
    return v.lateTab === "flight" ? 0 : v.lateTab === "sets" ? 1 : v.lateTab === "collection" ? 2 : 3;
  return v.panel === "story" ? 2 : v.panel === "map" || v.panel === "farming" ? 0 : 3;
}
