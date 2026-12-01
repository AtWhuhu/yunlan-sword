// World coordinates are on the ground plane. Height is rendered, never used for hits.
export const GROUND = { x: 216, y: 342, sx: 0.62, sy: 0.46 };
export function project(x, y, z = 0, camera = { x: 0, y: 0 }) {
  return {
    x: GROUND.x + (x - camera.x) * GROUND.sx,
    y: GROUND.y + (y - camera.y) * GROUND.sy - z,
  };
}
export function unproject(x, y, camera = { x: 0, y: 0 }) {
  return {
    x: (x - GROUND.x) / GROUND.sx + camera.x,
    y: (y - GROUND.y) / GROUND.sy + camera.y,
  };
}
export const distance = (e) => Math.hypot(e.x, e.y);

export function confineCamera(camera, layout, height=800, player=null) {
  if(!layout)return;
  const halfX=216/GROUND.sx,halfY=height/2/GROUND.sy,
    x=Math.max(0,layout.width/2-halfX-2),y=Math.max(0,layout.height/2-halfY-2);
  camera.x=Math.max(-x,Math.min(x,camera.x));
  camera.y=Math.max(-y,Math.min(y,camera.y));
  // Map limits must never push the hero underneath the HUD or offscreen.
  // Terrain continues outside the collision boundary as atmospheric scenery.
  if(player) {
    const side=(216-54)/GROUND.sx;
    camera.x=Math.max(player.x-side,Math.min(player.x+side,camera.x));
    camera.y=Math.max(player.y-(height/2-125)/GROUND.sy,
      Math.min(player.y+(height/2-260)/GROUND.sy,camera.y));
  }
}
