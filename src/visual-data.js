// Pure visual-selection helpers used by the native renderer. Extracted from the
// deleted Canvas painters (scene.js, skill-art.js, flight-art.js,
// portrait-motion.js); no drawing happens here.
import { FLIGHTS } from "./late-content.js";
import { progressionUnlocked } from "./progression.js";

// Region -> [normal skins x4, elite] indices into the actors atlas.
const REGION_ACTORS = [
  [1, 4, 2, 9, 6],   // 青崖古庭: boar, wolf, spear imp, lantern wisp, crystal golem
  [10, 8, 5, 9, 6],  // 碧篁幽林: thorn sprite, beetle, spirit fox, lantern wisp, crystal golem
  [0, 5, 11, 3, 7],  // 霜华废墟: crystal cub, spirit fox, shadow bat, cloud orb, spirit bell
  [1, 8, 2, 10, 6],  // 赤砂地脉: boar, beetle, spear imp, coral sprite, crystal golem
  [3, 11, 2, 9, 7],  // 浮岚天阙: cloud orb, shadow bat, spear imp, lantern wisp, spirit bell
  [0, 10, 8, 3, 7],  // 玄潮归墟: crystal cub, coral sprite, beetle, cloud orb, spirit bell
];
export function enemyActorIndex(region, skin = 0, elite = false) {
  const row = REGION_ACTORS[region] || REGION_ACTORS[0];
  return elite ? row[4] : row[skin % 4] ?? row[0];
}

export function castLift(time, cast) {
  if (!cast) return 0;
  const t = (time - cast.at) / 1.05;
  return t > 0 && t < 0.78 ? Math.sin((t / 0.78) * Math.PI) * [12, 20, 36][cast.index] : 0;
}

export function swordSpriteRotation(heading) {
  return heading - (3 * Math.PI) / 4;
}

export function mountedFlight(p) {
  const q = p.progression;
  return q?.riding &&
    q.flight &&
    q.flights[q.flight] &&
    progressionUnlocked(p, "flight")
    ? FLIGHTS[q.flight]
    : null;
}

// Portrait idle deformation: the original pixels are the only texture; the face
// and feet stay anchored throughout the idle loop.
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const RIGS = [
  [
    // Sword: high ponytail, long indigo cloak and coral waist ribbons.
    [278, 125, 98, 88, 8, 2, 1.6, 0.2],
    [95, 595, 112, 224, 10, 2, 1.45, 1.4],
    [392, 654, 106, 180, 7, 2, 1.7, 2.4],
  ],
  [
    // Thunder: the long side locks and floating sleeves, not her face.
    [92, 512, 93, 217, 10, 3, 1.55, 0.4],
    [433, 502, 80, 223, 9, 3, 1.8, 1.8],
    [350, 713, 92, 133, 8, 2, 1.5, 2.8],
  ],
  [
    // Spear: ponytail, coral scarf tail, robe hem, spear/waist tassels.
    [131, 191, 108, 114, 12, 3, 1.65, 0.1, "hair"],
    [76, 685, 112, 122, 15, 3, 1.4, 1.3, "scarf"],
    [415, 744, 80, 122, 8, 2, 1.6, 2.2],
    [445, 390, 42, 65, 12, 2, 2.2, 2.5, "tassel"],
    [358, 713, 30, 54, 8, 1, 1.9, 0.8],
  ],
];

export function portraitPoint(index, x, y, time) {
  // The expression and the grounded stance are not animation controls.
  if ((x >= 150 && x <= 370 && y >= 270 && y <= 395) || y >= 864)
    return { x, y };
  let dx = 0,
    dy = 0;
  const chest =
    Math.max(0, 1 - ((x - 260) / 146) ** 2 - ((y - 540) / 176) ** 2) ** 2;
  const breath = Math.sin(time * 1.55);
  dx += ((x - 260) / 146) * 2.4 * breath * chest;
  dy -= 3.5 * breath * chest;
  for (const [cx, cy, rx, ry, ax, ay, speed, phase, kind] of RIGS[index] ||
    []) {
    let w = Math.max(0, 1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2) ** 2;
    if (kind === "hair") w *= 1 - smooth(130, 235, x);
    if (kind === "scarf") w *= smooth(560, 650, y) * (1 - smooth(130, 191, x));
    if (kind === "tassel") w *= smooth(324, 387, y);
    dx += Math.sin(time * speed + phase) * ax * w;
    dy += Math.sin(time * speed + phase + 0.8) * ay * w;
  }
  return { x: x + dx, y: y + dy };
}
