// Subtle two-dimensional mesh deformation of the approved painting. This is
// neither a 3D model nor a regenerated character: the original pixels remain
// the only texture, with the face and feet anchored throughout the idle loop.
const COLS = 8,
  ROWS = 16,
  SW = 512,
  SH = 1024;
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

function triangle(c, img, index, s0, s1, s2, d0, d1, d2) {
  const den = (s1.x - s0.x) * (s2.y - s0.y) - (s2.x - s0.x) * (s1.y - s0.y);
  const a =
    ((d1.x - d0.x) * (s2.y - s0.y) - (d2.x - d0.x) * (s1.y - s0.y)) / den;
  const b =
    ((d1.y - d0.y) * (s2.y - s0.y) - (d2.y - d0.y) * (s1.y - s0.y)) / den;
  const cc =
    ((d2.x - d0.x) * (s1.x - s0.x) - (d1.x - d0.x) * (s2.x - s0.x)) / den;
  const d =
    ((d2.y - d0.y) * (s1.x - s0.x) - (d1.y - d0.y) * (s2.x - s0.x)) / den;
  c.save();
  c.beginPath();
  c.moveTo(d0.x, d0.y);
  c.lineTo(d1.x, d1.y);
  c.lineTo(d2.x, d2.y);
  c.closePath();
  c.clip();
  c.transform(
    a,
    b,
    cc,
    d,
    d0.x - a * s0.x - cc * s0.y,
    d0.y - b * s0.x - d * s0.y,
  );
  c.drawImage(img, index * SW, 0, SW, SH, 0, 0, SW, SH);
  c.restore();
}

export function createPortraitMotion(makeCanvas) {
  let surface,
    c,
    failed = false,
    lastImage,
    lastIndex = -1,
    lastTick = -1;
  return {
    draw(ctx, img, index, x, bottom, height, time, alpha = 1) {
      if (failed || !img?.width) return false;
      try {
        if (!surface) {
          surface = makeCanvas();
          if (!surface) throw Error("No offscreen 2D canvas");
          surface.width = 384;
          surface.height = 768;
          c = surface.getContext("2d");
          if (!c?.transform || !c?.clip) throw Error("No 2D mesh canvas");
        }
        // One portrait, at most 24 deformations per second; the game keeps its
        // own render/input rate and the rest of the artwork is never warped.
        const tick = Math.floor(time * 24);
        if (img !== lastImage || index !== lastIndex || tick !== lastTick) {
          c.clearRect(0, 0, surface.width, surface.height);
          c.save();
          c.scale(surface.width / SW, surface.height / SH);
          // Complementary clipped triangle edges add to a full source pixel,
          // avoiding dark mesh seams on the translucent hair and cloth.
          c.globalCompositeOperation = "lighter";
          const points = [];
          for (let row = 0; row <= ROWS; row++)
            for (let col = 0; col <= COLS; col++) {
              const sx = (col * SW) / COLS,
                sy = (row * SH) / ROWS;
              points.push({
                s: { x: sx, y: sy },
                d: portraitPoint(index, sx, sy, tick / 24),
              });
            }
          for (let row = 0; row < ROWS; row++)
            for (let col = 0; col < COLS; col++) {
              const i = row * (COLS + 1) + col,
                p = points[i],
                q = points[i + 1],
                r = points[i + COLS + 1],
                s = points[i + COLS + 2];
              if (
                [p, q, r, s].every((v) => v.s.x === v.d.x && v.s.y === v.d.y)
              ) {
                c.drawImage(
                  img,
                  index * SW + p.s.x,
                  p.s.y,
                  SW / COLS,
                  SH / ROWS,
                  p.s.x,
                  p.s.y,
                  SW / COLS,
                  SH / ROWS,
                );
              } else {
                triangle(c, img, index, p.s, q.s, r.s, p.d, q.d, r.d);
                triangle(c, img, index, s.s, r.s, q.s, s.d, r.d, q.d);
              }
            }
          c.restore();
          lastImage = img;
          lastIndex = index;
          lastTick = tick;
        }
        ctx.save();
        try {
          ctx.globalAlpha *= alpha;
          ctx.drawImage(
            surface,
            x - height / 4,
            bottom - height * 0.94,
            height / 2,
            height,
          );
        } finally {
          ctx.restore();
        }
        return true;
      } catch {
        failed = true;
        return false;
      }
    },
  };
}
