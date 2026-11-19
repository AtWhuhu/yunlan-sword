// World coordinates are on the ground plane. Height is rendered, never used for hits.
export const GROUND = { x: 216, y: 410, sx: 0.78, sy: 0.58 };
export function project(x, y, z = 0) {
  return { x: GROUND.x + x * GROUND.sx, y: GROUND.y + y * GROUND.sy - z };
}
export function unproject(x, y) {
  return { x: (x - GROUND.x) / GROUND.sx, y: (y - GROUND.y) / GROUND.sy };
}
export const distance = (e) => Math.hypot(e.x, e.y);
