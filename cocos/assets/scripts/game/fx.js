// cc-free VFX descriptor generation for the native fx layer. Mirrors
// Emits primitive lists the FxLayer renders as pooled additive sprites.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** @typedef {{tex: string, x: number, y: number, w: number, h: number, rot: number,
 * color: string, alpha: number, width?: number, plain?: boolean,
 * frame?: {image: string, index: number, cols: number, sw?: number, sh?: number, flip?: boolean}}} FxPrimitive */

function prim(list, tex, x, y, w, h, rot, color, alpha, frame) {
  if (alpha <= 0.01 || w <= 0 || h <= 0) return;
  list.push({ tex, x, y, w, h, rot: rot || 0, color, alpha: Math.min(1, alpha), frame });
}
function solid(list, tex, x, y, w, h, rot, color, alpha, layer) {
  if (alpha <= 0.01 || w <= 0 || h <= 0) return;
  const p = { tex, x, y, w, h, rot: rot || 0, color, alpha: Math.min(1, alpha), plain: true };
  if (layer) p.layer = layer;
  list.push(p);
}
// Active visible frame ranges measured from the 8x8 vinish flipbooks so
// animations snap through peak frames instead of lingering on blank tail cells.
const FLIPBOOK_RANGE = {
  vfxSlash: [0, 36],
  vfxCross: [1, 34],
  vfxSpin: [0, 38],
  vfxThrust: [0, 36],
  vfxLightning: [0, 32],
  vfxSkyStrike: [0, 26],
  vfxFireBurst: [0, 34],
  vfxCrit: [0, 36],
  vfxImpact: [0, 32],
  vfxLevelUp: [0, 44],
  vfxSparks: [0, 34],
  vfxLootBeam: [0, 63],
  vfxSunburst: [0, 63],
  vfxStarPop: [0, 63],
  vfxAura: [0, 63],
  vfxParry: [0, 17],
};
function flipbook(list, image, x, y, size, t, rot = 0, color = '#ffffff', alpha = 1, plain = true, height = size) {
  if (alpha <= 0.01 || size <= 0 || height <= 0) return;
  const [start, end] = FLIPBOOK_RANGE[image] || [0, 63];
  const u = clamp(t, 0, 0.9999);
  const index = clamp(start + Math.floor(u * (end - start + 1)), start, end);
  // Keep opacity vivid through peak frames; ease out only in the final 22%.
  const env = u > 0.78 ? Math.max(0, (1 - u) / 0.22) : 1;
  const a = Math.min(1, alpha * env);
  if (a <= 0.01) return;
  const p = { tex: 'atlas', x, y, w: size, h: height, rot: rot || 0, color, alpha: a, frame: { image, cols: 8, index } };
  if (plain) p.plain = true;
  list.push(p);
}
// rgba hex + alpha byte suffix, like legacy "color + 'aa'".
function tint(color, a) {
  return { color, alpha: a };
}

// Seeded lightning polyline — matches scene.js lightning() point generation.
export function lightningPoints(x1, y1, x2, y2, seed, wobble = 18) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const pts = [{ x: x1, y: y1 }];
  for (let i = 1; i < 8; i++) {
    const u = i / 8;
    const off = Math.sin(seed * 23 + i * 3.7) * Math.min(wobble, len * 0.13) * Math.sin(u * Math.PI);
    pts.push({ x: x1 + dx * u + nx * off, y: y1 + dy * u + ny * off });
  }
  pts.push({ x: x2, y: y2 });
  return pts;
}
export function forkPoints(x1, y1, x2, y2, seed) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const pts = [{ x: x1, y: y1 }];
  for (let i = 1; i < 8; i++) {
    const u = i / 8;
    const jitter = Math.sin(seed * 19 + i * 4.7) * Math.min(20, len * 0.14) * Math.sin(u * Math.PI);
    pts.push({ x: x1 + dx * u + nx * jitter, y: y1 + dy * u + ny * jitter });
  }
  pts.push({ x: x2, y: y2 });
  return pts;
}
// Emit a stroked polyline as 'ray' primitives (outer color, core, white line).
function strokePolyline(list, pts, widths, colors, alpha) {
  for (let pass = 0; pass < widths.length; pass++) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 0.5) continue;
      prim(list, 'ray', (a.x + b.x) / 2, (a.y + b.y) / 2, len + widths[pass], widths[pass],
        Math.atan2(b.y - a.y, b.x - a.x), colors[pass], alpha);
    }
  }
}
export function lightning(list, from, to, seed, color, alpha = 1) {
  const pts = lightningPoints(from.x, from.y, to.x, to.y, seed);
  strokePolyline(list, pts, [8.5, 3.2, 1.4], [color + '77', color, '#ffffff'], alpha);
  const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  for (const idx of [2, 5]) {
    const b = pts[idx], dir = idx === 2 ? 1 : -1;
    const bx = b.x + dx * 0.14 + nx * dir * 16, by = b.y + dy * 0.14 + ny * dir * 16;
    strokePolyline(list, [b, { x: bx, y: by }], [2.2, 0.9], [color + 'aa', '#ffffff'], alpha);
  }
  prim(list, 'ring', to.x, to.y, 16, 16, 0, '#ffffffcc', alpha);
}
export function forkArc(list, x1, y1, x2, y2, seed, color, core, alpha) {
  const pts = forkPoints(x1, y1, x2, y2, seed);
  strokePolyline(list, pts, [7.5, 2.6, 1.2], [color, core, '#ffffff'], alpha);
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  for (const idx of [2, 5]) {
    const b = pts[idx], dir = idx === 2 ? 1 : -1;
    const bx = b.x + dx * 0.16 + nx * dir * 18, by = b.y + dy * 0.16 + ny * dir * 18;
    strokePolyline(list, [b, { x: (b.x + bx) / 2 + nx * dir * 5, y: (b.y + by) / 2 + ny * dir * 5 }, { x: bx, y: by }],
      [2.4, 0.9], [color, '#ffffff'], alpha);
  }
}

// --- Static shape helpers (primitive lists, not canvas) ---
function shockRing(list, x, y, rx, ry, color, core, width, alpha) {
  if (alpha <= 0.01 || rx <= 1 || ry <= 1) return;
  prim(list, 'ring', x, y, rx * 2, ry * 2, 0, color, alpha * Math.min(1, width * 2.2 / 3));
  prim(list, 'ring', x, y, rx * 1.92, ry * 1.92, 0, core, alpha * Math.min(1, width * 0.65 / 2));
}
function trail(list, x, y, angle, length, color, alpha = 1) {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  prim(list, 'bolt', x - dx * length * .42, y - dy * length * .42, length, 7, angle, color, alpha);
  prim(list, 'ray', x - dx * length * .23, y - dy * length * .23, length * .52, 2, angle, '#fff7cf', alpha);
}
function crescent(list, x, y, r, angle, span, color, core, alpha) {
  if (alpha <= 0.01 || r <= 2) return;
  prim(list, 'crescent', x, y, r * 2.3, r * 2.3, angle, color, alpha * 0.85);
  prim(list, 'crescent', x + Math.cos(angle) * r * 0.04, y + Math.sin(angle) * r * 0.04,
    r * 2.1, r * 2.1, angle, core, alpha * 0.55);
  prim(list, 'crescent', x + Math.cos(angle) * r * 0.08, y + Math.sin(angle) * r * 0.08,
    r * 1.9, r * 1.9, angle, '#ffffff', alpha * 0.5);
}
function starFlare(list, x, y, r, rot, color, alpha) {
  if (alpha <= 0.01 || r <= 1) return;
  prim(list, 'flare', x, y, r * 2, r * 2, rot, color, alpha);
  prim(list, 'flare', x, y, r * 1.12, r * 1.12, rot, '#ffffff', alpha * 0.8);
}
function skyBeam(list, x, y, width, height, color, core, alpha) {
  if (alpha <= 0.01 || width <= 1) return;
  prim(list, 'beamTrap', x, y - height / 2, width, height, 0, color, alpha * 0.8);
  prim(list, 'beamTrap', x, y - height / 2, width * 0.42, height, 0, core, alpha * 0.8);
  prim(list, 'disc', x, y, width * 1.9, width * 0.84, 0, color, alpha * 0.7);
}
function spearCone(list, x, y, len, halfW, angle, color, core, alpha) {
  if (alpha <= 0.01 || len <= 2) return;
  const ca = Math.cos(angle), sa = Math.sin(angle);
  prim(list, 'cone', x + ca * len * -0.015, y + sa * len * -0.015, len * 1.07, halfW * 2, angle, color, alpha);
  prim(list, 'cone', x + ca * len * 0.07, y + sa * len * 0.07, len * 0.98, halfW * 0.76, angle, core, alpha * 0.9);
  for (const [ox, ry, w] of [[-len * 0.12, halfW * 1.15, 2.4], [len * 0.18, halfW * 0.85, 1.8]]) {
    prim(list, 'ring', x + ca * ox, y + sa * ox, Math.max(3, halfW * 0.28) * 2, ry * 2, angle, core, alpha * (w / 3));
  }
}

// swordSpriteRotation from skill-art.js
const swordRot = (heading) => heading - (3 * Math.PI) / 4;
function blade(list, x, y, size, angle, opacity) {
  if (opacity <= 0.01) return;
  list.push({ tex: 'atlas', x, y, w: size, h: size, rot: swordRot(angle),
    color: '#ffffff', alpha: Math.min(1, opacity), plain: true,
    frame: { image: 'cloudwakeIcons', index: 0, cols: 4, sw: 256, sh: 256 } });
}

function spellStamp(list, index, x, y, w, h, angle, alpha) {
  prim(list, 'atlas', x, y, w, h, angle, '#ffffff', alpha,
    { image: 'cloudwakeSpells', index, cols: 2 });
}

function castEchoPrims(list, f, t, pos, brightArena = false) {
  const p = pos(f.x, f.y, 38), a = f.angle || 0;
  const pAhead = pos(f.x + Math.cos(a), f.y + Math.sin(a), 38);
  const angle = Math.atan2(pAhead.y - p.y, pAhead.x - p.x);
  const fade = Math.max(0, 1 - t * 2.5);
  if (brightArena) {
    if (f.spell === 'cleave')
      solid(list, 'swordArc', p.x + Math.cos(angle) * 14, p.y + Math.sin(angle) * 14, 74, 74, angle, '#ffffff', fade * 0.9);
    else
      solid(list, 'impactSlash', p.x, p.y, 58, 58, angle, '#ffffff', fade * 0.78);
    return;
  }
  if (f.spell === 'cleave')
    crescent(list, p.x, p.y, 24, angle, .92, '#6cf5c088', '#d6ffef', fade);
  const index = f.style === 'thunder' ? 2 : f.style === 'spear' ? 1 : 0;
  spellStamp(list, index, p.x, p.y, 58, 52, angle, fade * .7);
}

function thrustPrims(list, f, pos, color, fade) {
  const reach = f.curLen ?? f.r;
  const dx = Math.cos(f.angle), dy = Math.sin(f.angle);
  const at = (ahead, side = 0, height = 0) =>
    pos(f.x + ahead * dx - side * dy, f.y + ahead * dy + side * dx, height);
  const front = at(reach, 0, 24), rear = at(-f.back, 0, 24);
  const len = Math.hypot(front.x - rear.x, front.y - rear.y);
  const angle = Math.atan2(front.y - rear.y, front.x - rear.x);
  const l = at(reach, -f.width), r = at(reach, f.width);
  const halfW = Math.abs((r.x - l.x) * Math.sin(angle) - (r.y - l.y) * Math.cos(angle)) / 2;
  const x = (front.x + rear.x) / 2, y = (front.y + rear.y) / 2;
  spearCone(list, x, y, len, halfW, angle, color + '99', '#fff2cc', fade);
  spellStamp(list, 1, x, y, len, halfW * 1.6, angle, fade * .88);
  strokePolyline(list, [at(-f.back, -f.width), l, r, at(-f.back, f.width), at(-f.back, -f.width)],
    [3, 1], [color, '#fff2cc'], fade * .7);
}

// Ring descriptor -> two prims (fill disc + edge ring); width-aware so the
// edge can be rendered at legacy pixel width by the layer.
export function ringPrim(list, x, y, rx, ry, stroke, fill, width) {
  if (fill) list.push({ tex: 'disc', x, y, w: rx * 2, h: ry * 2, rot: 0, color: fill, alpha: 1, plain: true });
  if (stroke) list.push({ tex: 'ringW', x, y, w: rx * 2, h: ry * 2, rot: 0, color: stroke, alpha: 1, width: width || 2, plain: true });
}

export const MAX_PARTICLES = 220;
export const MAX_TEXTS = 28;
// Keep the most recent entries when a list exceeds the pool cap.
export function capList(arr, max) {
  return arr && arr.length > max ? arr.slice(arr.length - max) : (arr || []);
}

// Q-style fluffy cloud pop: central puff swells then bursts into scattering cloudlets + bubble droplets.
function cloudBurst(list, x, y, r, t, seed = 0, tint = '#ffffff') {
  const ease = 1 - Math.pow(1 - t, 3);
  const cy = y - 16 - ease * 10;
  // Phase 1: compact central cloud ball swells quickly then pops open
  if (t < 0.36) {
    const u = t / 0.36;
    const sz = r * (0.68 + u * 0.72);
    solid(list, 'cloudPuff', x, cy, sz * 1.15, sz * 0.92, 0, tint, (1 - u * 0.85) * 0.96);
  }
  // Phase 2: 6 fluffy cloudlets scatter radially outward and shrink cleanly away
  if (t > 0.04) {
    const u = clamp((t - 0.04) / 0.96, 0, 1);
    const out = 1 - Math.pow(1 - u, 2.4);
    const sizeEnv = u < 0.25 ? 0.55 + (u / 0.25) * 0.45 : Math.max(0.05, 1 - (u - 0.25) / 0.75);
    const alpha = Math.max(0, (1 - u * u) * 0.92);
    for (let i = 0; i < 6; i++) {
      const a = seed + (i * TAU) / 6 + (i % 2 ? 0.18 : -0.14);
      const dist = r * (0.22 + out * (0.85 + (i % 3) * 0.16));
      const px = x + Math.cos(a) * dist;
      const py = cy + Math.sin(a) * dist * 0.72 - out * (8 + (i % 2) * 8);
      const sz = r * (0.48 + (i % 2) * 0.14) * sizeEnv;
      solid(list, 'cloudPuff', px, py, sz * 1.12, sz * 0.9, (i % 2 ? 0.15 : -0.15) * out, tint, alpha);
    }
    // 3 tiny soap-bubble droplets popping outward on the leading edge
    if (u < 0.72) {
      const ba = (1 - u / 0.72) * 0.88;
      for (let i = 0; i < 3; i++) {
        const a = seed + 0.52 + (i * TAU) / 3;
        const dist = r * (0.45 + out * 1.25);
        const bx = x + Math.cos(a) * dist;
        const by = cy + Math.sin(a) * dist * 0.72 - out * 14;
        const bs = Math.max(3, r * 0.16 * (1 - u * 0.6));
        solid(list, 'disc', bx, by, bs, bs, 0, '#fffef8', ba);
      }
    }
  }
}

// Main per-frame entry: returns {prims, rings, texts} in canvas space.
export function describeFx(g, pos, GROUND, QUALITY, tierOf, W = 432, brightArena = false) {
  /** @type {FxPrimitive[]} */
  const prims = [];
  const texts = [];
  const cls = g.cls?.color || '#ffffff';
  const renderedDeathBursts = [];
  for (const f of g.effects) {
    const t = clamp(1 - f.life / f.max, 0, 1), p = pos(f.x, f.y);
    const color = f.skill === 'spin' ? '#ff531c'
      : f.type === 'judgment' ? '#ac6bff'
      : QUALITY[f.tier]?.color || f.color || cls;
    const fade = 1 - t;
    if (f.type === 'castEcho') {
      castEchoPrims(prims, f, t, pos, brightArena);
      continue;
    }
    if (f.type === 'hitSlash') {
      const s = (f.r || 28) * (0.82 + t * 0.28);
      const ang = f.angle || 0;
      // Crisp physical contact pop ring + directional slash spark
      const ringR = s * (0.45 + t * 0.65);
      prim(prims, 'ring', p.x, p.y - 20, ringR * 2, ringR * 1.45, 0, f.crit ? '#ffe17a' : '#fff6de', Math.min(1, fade * 1.1));
      solid(prims, 'impactSlash', p.x, p.y - 20, s * 0.88, s * 0.88, ang, f.crit ? '#ffe282' : '#ffffff', Math.min(1, fade * 1.25));
      if (f.crit) {
        flipbook(prims, 'vfxCross', p.x, p.y - 22, s * 0.95, t, ang, '#ffe074', 0.95, false);
        flipbook(prims, 'vfxSparks', p.x, p.y - 18, s * 1.15, t, ang * 0.5, '#ffcf54', 0.95, false);
      }
      continue;
    }
    if (f.type === 'killBurst') {
      const r = (f.r || 34) * (0.9 + t * 0.3);
      cloudBurst(prims, p.x, p.y, f.elite ? r * 0.95 : r * 1.15, t, (f.x * 0.03 + f.y * 0.02) % TAU, f.elite ? '#fff2cc' : '#ffffff');
      if (f.elite) {
        flipbook(prims, 'vfxImpact', p.x, p.y - 10, r * 1.4, t, 0, '#ffaa3b', 0.92, true, r * 0.9);
        flipbook(prims, 'vfxSparks', p.x, p.y - 20, r * 1.35, t, 0, '#ffe48a', 0.95, false);
        solid(prims, 'impactSlash', p.x, p.y - 18, r * 1.2, r * 1.2, t * 2.5, '#ffcf66', fade * 0.95);
        flipbook(prims, 'vfxFireBurst', p.x, p.y - 26, r * 1.8, t, 0, '#ffae42', 1, true);
      }
      continue;
    }
    if (f.type === 'parry') {
      const r = (f.r || 96) * (0.85 + t * 0.45);
      shockRing(prims, p.x, p.y - 22, r * 0.72, r * 0.52, '#a8e8ff', '#ffffff', 3.5, fade);
      flipbook(prims, 'vfxParry', p.x, p.y - 26, r * 1.85, t, 0, '#9eeeff', Math.min(1, fade * 1.3), true);
      flipbook(prims, 'vfxParry', p.x, p.y - 26, r * 1.65, t, 0, '#ffffff', Math.min(1, fade * 1.1), false);
      continue;
    }
    if (f.type === 'lightning') {
      const from = pos(f.x, f.y, 34), to = pos(f.tx, f.ty, 32);
      if (brightArena) {
        const pts = lightningPoints(from.x, from.y, to.x, to.y, g.visualTime);
        for (let i = 0; i + 1 < pts.length; i++) {
          const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.y - a.y);
          if (len < 0.5) continue;
          solid(prims, 'ray', (a.x + b.x) / 2, (a.y + b.y) / 2, len + 9, 9,
            Math.atan2(b.y - a.y, b.x - a.x), '#2c1258', fade * 0.65);
        }
      }
      lightning(prims, from, to, g.visualTime, color, fade);
      const hitP = pos(f.tx, f.ty, 16);
      if (f.chain) {
        // Secondary chain jumps show a crisp electric spark instead of a full sky-strike column per enemy
        solid(prims, 'impactSlash', hitP.x, hitP.y - 16, 44, 44, g.visualTime * 3, '#c88aff', fade * 0.78);
        flipbook(prims, 'vfxSparks', hitP.x, hitP.y - 18, 58, t, 0, '#e3c4ff', 0.85, false);
      } else {
        solid(prims, 'impactSlash', hitP.x, hitP.y - 18, 76, 76, g.visualTime * 3, '#c88aff', fade * 0.88);
        flipbook(prims, 'vfxLightning', hitP.x, hitP.y - 44, 146, t, 0, '#c68eff', 1, true);
        flipbook(prims, 'vfxLightning', hitP.x, hitP.y - 44, 132, t, 0, '#ffffff', 0.85, false);
        flipbook(prims, 'vfxImpact', hitP.x, hitP.y, 96, t, 0, '#b97aff', 0.9, true, 64);
      }
    } else if (f.type === 'thrust') {
      const reach = f.curLen ?? f.r ?? 260;
      thrustPrims(prims, f, pos, color, fade);
      const dx = Math.cos(f.angle || 0), dy = Math.sin(f.angle || 0);
      const front = pos(f.x + reach * dx, f.y + reach * dy, 24);
      const rear = pos(f.x - (f.back || 25) * dx, f.y - (f.back || 25) * dy, 24);
      const ang = Math.atan2(front.y - rear.y, front.x - rear.x);
      const len = Math.max(80, Math.hypot(front.x - rear.x, front.y - rear.y) * 1.18);
      flipbook(prims, 'vfxThrust', (rear.x + front.x) * 0.5, (rear.y + front.y) * 0.5, len, t, ang, '#ff9d3b', 1, true, 168);
      flipbook(prims, 'vfxThrust', (rear.x + front.x) * 0.5, (rear.y + front.y) * 0.5, len * 0.96, t, ang, '#fff3c4', 0.85, false, 148);
    } else if (f.type === 'spin') {
      const effR = f.deathBurst ? f.r : (f.curR ?? f.r);
      const rx = effR * GROUND.sx, ry = effR * GROUND.sy;
      if (f.deathBurst) {
        // Render at most 2 compact ember ripples well-spaced so mass kills never look like per-mob skills
        if (renderedDeathBursts.length < 2 && renderedDeathBursts.every((q) => Math.hypot(q.x - p.x, q.y - p.y) >= 70)) {
          renderedDeathBursts.push(p);
          shockRing(prims, p.x, p.y, rx * (0.42 + t * 0.28), ry * (0.42 + t * 0.28), color, '#fff0c4', 1.8, fade * 0.68);
        }
      } else if (brightArena && f.skill === 'spin') {
        const ringAlpha = Math.min(1, fade * 1.35);
        const pulse = 0.97 + 0.07 * Math.sin(t * 16);
        solid(prims, 'flameRing', p.x, p.y, rx * 2.16 * pulse, ry * 2.16 * pulse, 0, '#ffffff', ringAlpha, 'ground');
        solid(prims, 'flameRing', p.x, p.y, rx * (1.35 + t * 0.62), ry * (1.35 + t * 0.62), 0, '#ffcf6e', fade * 0.82, 'ground');
        solid(prims, 'runeSeal', p.x, p.y, rx * 1.32, ry * 1.32, 0, '#ffbe48', fade * 0.78, 'ground');
        flipbook(prims, 'vfxSpin', p.x, p.y - 8, rx * 2.45, t, 0, '#ff7b24', 1, true, ry * 2.45);
        flipbook(prims, 'vfxSpin', p.x, p.y - 8, rx * 2.3, t, 0, '#ffe49c', 0.75, false, ry * 2.3);
        for (let i = 0; i < 6; i++) {
          const a = t * 5.2 + (i * TAU) / 6;
          const ox = p.x + Math.cos(a) * rx * 0.82, oy = p.y - 12 + Math.sin(a) * ry * 0.82;
          flipbook(prims, 'vfxFireBurst', ox, oy, Math.max(108, rx * 0.96), (t * 1.15 + i * 0.12) % 1, 0, '#ffffff', 1, true);
        }
      } else {
        if (f.skill === 'spin') {
          prims.push({ tex: 'disc', x: p.x, y: p.y, w: rx * 2, h: ry * 2, rot: 0,
            plain: true, color: '#ff792a', alpha: fade * .37 });
          prims.push({ tex: 'ringW', x: p.x, y: p.y, w: rx * 2, h: ry * 2, rot: 0,
            plain: true, color: '#ed4219', alpha: fade, width: 5 });
          prim(prims, 'poly4', p.x, p.y, rx * 1.41, ry * 1.41, 0, '#ffd57a', fade * .72);
        }
        shockRing(prims, p.x, p.y, rx, ry, color, '#fff0c4', 3.4, fade);
        flipbook(prims, 'vfxSpin', p.x, p.y - 10, rx * 2.3, t, 0, '#ff9842', 1, true, ry * 2.3);
        flipbook(prims, 'vfxSpin', p.x, p.y - 10, rx * 2.15, t, 0, '#fff2c2', 0.7, false, ry * 2.15);
        spellStamp(prims, 1, p.x, p.y - 14, rx * 1.7, ry * 1.62, t * 6, fade * .68);
      }
    } else if (f.type === 'slash') {
      const rx = (f.r || 150) * (0.82 + t * 0.34) * GROUND.sx;
      const ry = rx * GROUND.sy / GROUND.sx;
      const ang = f.angle || 0;
      if (brightArena) {
        solid(prims, 'swordArc', p.x, p.y - 22, rx * 2.55, ry * 2.55, ang, '#ffffff', Math.min(1, fade * 1.25));
        flipbook(prims, 'vfxSlash', p.x, p.y - 24, rx * 2.85, t, ang, '#18c8ff', 1, true);
        flipbook(prims, 'vfxSlash', p.x, p.y - 24, rx * 2.65, t, ang, '#e8ffff', 0.8, false);
      } else {
        prim(prims, 'crescent', p.x, p.y - 22, rx * 2.3, ry * 2.3, ang, color + '88', fade * (26 * (1 - t) + 3) / 22);
        prim(prims, 'crescent', p.x, p.y - 22, rx * 2.05, ry * 2.05, ang, '#fff4cc', fade * (10 * (1 - t) + 2) / 10);
        prim(prims, 'crescent', p.x, p.y - 22, rx * 1.9, ry * 1.9, ang, '#ffffff', fade * (3 * (1 - t) + 1) / 3);
        flipbook(prims, 'vfxSlash', p.x, p.y - 22, rx * 2.6, t, ang, '#56e8ff', 0.95, false);
      }
    } else if (f.type === 'skillContact') {
      // Compact blade-contact spark only; never draw ground discs or shockwaves per hit enemy
      const s = Math.min(44, (f.r || 24) * (0.95 + t * 0.3));
      if (brightArena) {
        solid(prims, 'impactSlash', p.x, p.y - 20, s * 1.1, s * 1.1, f.angle || 0, '#fff7d6', Math.min(1, fade * 1.1));
        flipbook(prims, 'vfxSparks', p.x, p.y - 20, s * 1.3, t, (f.angle || 0) + 0.4, f.color || '#7cf4ff', 0.85, false);
      } else {
        spellStamp(prims, 3, p.x, p.y, s * 1.0, s * 0.55, 0, fade * 0.42);
        flipbook(prims, 'vfxSparks', p.x, p.y - 20, s * 1.3, t, (f.angle || 0) + 0.4, f.color || '#ffffff', 0.85, false);
      }
    } else if (['meteor', 'judgment'].includes(f.type)) {
      const rx = f.r * GROUND.sx, ry = f.r * GROUND.sy;
      if (brightArena) {
        const burst = 1.82 + t * 0.55;
        solid(prims, 'runeSeal', p.x, p.y, rx * 2.08, ry * 2.08, 0, '#ffffff', fade * 0.84, 'ground');
        solid(prims, 'craterBurst', p.x, p.y, rx * burst, ry * burst, 0, '#ffffff', Math.min(1, fade * 1.1), 'ground');
        flipbook(prims, 'vfxSkyStrike', p.x, p.y - 42, rx * 2.85, t, 0, f.type === 'judgment' ? '#b97aff' : '#35dcff', 1, true);
        flipbook(prims, 'vfxSkyStrike', p.x, p.y - 42, rx * 2.65, t, 0, '#ffffff', 0.85, false);
        flipbook(prims, 'vfxImpact', p.x, p.y - 4, rx * 2.35, t, 0, f.type === 'judgment' ? '#b06cff' : '#ffbf47', 1, true, ry * 2.35);
        flipbook(prims, 'vfxSparks', p.x, p.y - 22, rx * 2.2, t, 0, '#ffe89c', 0.95, false);
        const bw = (f.type === 'judgment' ? 36 : 48) * (1 - t * 0.65);
        solid(prims, 'skyPillar', p.x, p.y - 148, bw * 2.7, 320, 0, '#ffffff', Math.min(1, fade * 1.05));
        if (f.type === 'meteor') {
          solid(prims, 'disc', p.x, p.y + 4, 54, 24, 0, '#0b2236', fade * 0.42, 'ground');
          blade(prims, p.x, p.y - 40, 128, Math.PI / 2, fade);
        } else {
          forkArc(prims, p.x - 16, p.y - 280, p.x, p.y, g.visualTime, color, '#ffffff', fade);
          forkArc(prims, p.x + 22, p.y - 260, p.x + 8, p.y - 6, g.visualTime + 3.1, '#d49eff', '#ffffff', fade * 0.85);
        }
      } else {
        shockRing(prims, p.x, p.y, rx, ry, color, '#ffffffcc', 4, fade);
        spellStamp(prims, 3, p.x, p.y, rx * 1.85, ry * 1.85, 0, fade);
        flipbook(prims, 'vfxSkyStrike', p.x, p.y - 36, rx * 2.6, t, 0, f.type === 'judgment' ? '#c89eff' : '#7ef4ff', 1, false);
        const bw = (f.type === 'judgment' ? 30 : 38) * (1 - t * 0.7);
        skyBeam(prims, p.x, p.y, bw * 2.6, 280, color + '88', '#fff8dc', fade);
        if (f.type === 'meteor') blade(prims, p.x, p.y - 36, 114, Math.PI / 2, fade);
        else forkArc(prims, p.x - 16, p.y - 265, p.x, p.y, g.visualTime, color, '#ffffff', fade);
      }
    } else if (f.type === 'unleash') {
      const style = f.style || g.profile?.classId || 'sword';
      const accent = style === 'thunder' ? '#b97aff' : style === 'spear' ? '#ff8b2b' : '#26ecff';
      const coreCol = style === 'thunder' ? '#f0dcff' : style === 'spear' ? '#fff0b8' : '#e6ffff';
      const ease = 1 - Math.pow(1 - t, 3);
      const rr = (f.r || 680) * ease;
      // Full-screen sacred rune array + ground crater + triple expanding shockwaves
      solid(prims, 'runeSeal', p.x, p.y, Math.min(580, rr * 1.15) * GROUND.sx, Math.min(580, rr * 1.15) * GROUND.sy,
        t * 1.4, '#ffd86b', Math.min(1, fade * 1.35), 'ground');
      solid(prims, 'craterBurst', p.x, p.y, rr * 1.15 * GROUND.sx, rr * 1.15 * GROUND.sy,
        0, '#ffe394', Math.min(1, fade * 1.1), 'ground');
      ringPrim(prims, p.x, p.y, rr * GROUND.sx, rr * GROUND.sy, accent, accent + '26', 12 * (1 - t) + 3);
      ringPrim(prims, p.x, p.y, rr * 0.84 * GROUND.sx, rr * 0.84 * GROUND.sy, '#ffffffea', null, 5.5 * (1 - t) + 1.5);
      ringPrim(prims, p.x, p.y, rr * 0.62 * GROUND.sx, rr * 0.62 * GROUND.sy, '#ffd468dd', null, 4 * (1 - t) + 1);
      // Central sky pillar + full-screen sunburst + level-up ascent ring
      solid(prims, 'skyPillar', p.x, p.y - 210, (145 * (1 - t * 0.55)), 520, 0, coreCol, Math.min(1, fade * 1.25));
      flipbook(prims, 'vfxSunburst', p.x, p.y - 28, 560 * (0.7 + ease * 0.65), t, t * 1.6, '#ffd86b', Math.min(1, fade * 1.3), false);
      flipbook(prims, 'vfxLevelUp', p.x, p.y - 36, 420, t, 0, '#ffcf5c', 1, true);
      flipbook(prims, 'vfxLevelUp', p.x, p.y - 36, 390, t, 0, '#ffffff', 0.88, false);
      flipbook(prims, 'vfxImpact', p.x, p.y - 6, 480 * (0.65 + ease * 0.7), t, 0, accent, 0.95, true, 310 * (0.65 + ease * 0.7));
      // 8-way radial sword arcs / lightning forks / flame waves
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8 + t * 0.55;
        const dist = 60 + rr * 0.52;
        const ox = p.x + Math.cos(a) * dist * GROUND.sx;
        const oy = p.y - 20 + Math.sin(a) * dist * GROUND.sy;
        if (style === 'thunder') {
          forkArc(prims, p.x, p.y - 38, ox, oy, g.visualTime + i * 1.7, '#a55bff', '#ffffff', fade);
        } else if (style === 'spear') {
          solid(prims, 'flameArc', ox, oy, 165, 165, a, '#ffffff', Math.min(1, fade * 1.2));
        } else {
          solid(prims, 'swordArc', ox, oy, 175, 175, a, '#ffffff', Math.min(1, fade * 1.2));
        }
      }
      if (style === 'spear') {
        solid(prims, 'flameRing', p.x, p.y, rr * 1.05 * GROUND.sx, rr * 1.05 * GROUND.sy, 0, '#ffffff', Math.min(1, fade * 1.2), 'ground');
      }
    } else if (f.type === 'unleashStrike') {
      const style = f.style || g.profile?.classId || 'sword';
      const delay = f.delay || 0;
      const elapsed = (f.max || 0.72) - f.life;
      if (elapsed < delay) continue;
      const u = clamp((elapsed - delay) / Math.max(0.05, (f.max || 0.72) - delay), 0, 1);
      const uf = 1 - u;
      const rx = (f.r || 125) * GROUND.sx, ry = (f.r || 125) * GROUND.sy;
      solid(prims, 'craterBurst', p.x, p.y, rx * (1.2 + u * 0.5), ry * (1.2 + u * 0.5), 0, '#ffe8a8', uf * 0.9, 'ground');
      if (style === 'thunder') {
        flipbook(prims, 'vfxSkyStrike', p.x, p.y - 44, rx * 2.7, u, 0, '#c082ff', 1, true);
        flipbook(prims, 'vfxSkyStrike', p.x, p.y - 44, rx * 2.5, u, 0, '#ffffff', 0.85, false);
        forkArc(prims, p.x - 18, p.y - 290, p.x, p.y, g.visualTime + (f.angle || 0), '#ac64ff', '#ffffff', uf);
      } else if (style === 'spear') {
        solid(prims, 'flameRing', p.x, p.y, rx * 1.9, ry * 1.9, 0, '#ffffff', uf * 0.95, 'ground');
        flipbook(prims, 'vfxFireBurst', p.x, p.y - 24, rx * 2.4, u, 0, '#ffffff', 1, true);
        flipbook(prims, 'vfxImpact', p.x, p.y - 4, rx * 2.2, u, 0, '#ff983c', 1, true, ry * 2.2);
      } else {
        const dropY = p.y - 36 - Math.max(0, 1 - u * 4.5) * 240;
        solid(prims, 'skyPillar', p.x, p.y - 145, 78 * (1 - u * 0.55), 310, 0, '#d8fbff', uf * 0.95);
        flipbook(prims, 'vfxSkyStrike', p.x, p.y - 38, rx * 2.4, u, 0, '#3be2ff', 1, true);
        flipbook(prims, 'vfxImpact', p.x, p.y - 4, rx * 2.1, u, 0, '#ffd878', 0.95, true, ry * 2.1);
        blade(prims, p.x, dropY, 124, Math.PI / 2, uf);
      }
      flipbook(prims, 'vfxSparks', p.x, p.y - 22, rx * 2.1, u, f.angle || 0, '#ffe89c', 0.95, false);
    } else {
      ringPrim(prims, p.x, p.y, (f.r || 60) * (0.5 + t) * GROUND.sx, (f.r || 60) * (0.5 + t) * GROUND.sy, color, color + '18', 3.4 * (1 - t) + 1);
    }
  }
  // Hero-only FX: two flying swords (sword class), weapon quality glow,
  // swordIntent ring, shield bubble — mirrors scene.js hero().
  if (g.player && g.mode === 'playing') {
    const hp = pos(g.player.x, g.player.y);
    const bob = Math.sin(g.visualTime * 2) * 2;
    const heroY = hp.y - 2 - bob;
    const weapon = g.profile?.inventory?.find((i) => i.uid === g.profile?.equipped?.weapon);
    if (weapon) {
      const tier = QUALITY[weapon.tier] || QUALITY[1];
      const wx = hp.x + Math.cos(g.facing) * 22, wy = heroY - 43 + Math.sin(g.facing) * 8;
      const pulse = 0.72 + Math.sin(g.visualTime * 5) * 0.18;
      prim(prims, 'soft', wx, wy, 45, 45, 0, tier.color, 0.5 * pulse);
      prim(prims, 'flare', wx, wy, 17, 17, g.visualTime * 1.7, tier.color, 0.9 * pulse);
      prim(prims, 'ray', wx, wy, 26, 1.5, g.visualTime * 1.7 + 0.8, '#ffffff', 0.8 * pulse);
    }
    if (g.profile?.classId === 'sword')
      for (let i = 0; i < 2; i++) {
        const a = g.visualTime * 1.9 + i * Math.PI;
        blade(prims, hp.x + Math.cos(a) * 31, heroY - 41 + Math.sin(a) * 11, a - 0.8, 0.46 * 43);
      }
    if (g.swordIntent > 0) {
      const intent = g.swordIntent;
      ringPrim(prims, hp.x, hp.y, 31 + intent * 9, 15 + intent * 4,
        `rgba(255,226,151,${intent * 0.86})`, null, 1 + intent * 2);
    }
    if (g.player.shield > 0) {
      ringPrim(prims, hp.x, hp.y - 40, 39, 53, '#f4d696a9', '#ffe2a91a', 2);
      flipbook(prims, 'vfxParry', hp.x, hp.y - 38, 92, (g.visualTime * 0.65) % 1, 0, '#ffe8b5', 0.32, false);
    }
    if (g.runBoons?.fusion) {
      const fc =
        { wanjian: '#9af0c4', leiyu: '#d1b0ff', fentian: '#ffb26b' }[
          g.runBoons.fusion.id
        ] || '#ffd98a';
      const fp = 0.55 + 0.25 * Math.sin(g.visualTime * 2.4);
      prim(prims, 'ring', hp.x, hp.y + 3, 74 + fp * 8, 30 + fp * 4,
        g.visualTime * 0.7, fc, 0.5 * fp);
      prim(prims, 'soft', hp.x, hp.y + 4, 52, 20, 0, fc, 0.16 * fp);
      const [start, end] = FLIPBOOK_RANGE.vfxAura;
      const idx = start + Math.floor(((g.visualTime * 0.45) % 1) * (end - start + 1));
      prims.push({ tex: 'atlas', x: hp.x, y: hp.y + 2, w: 124, h: 58, rot: 0,
        color: fc, alpha: 0.42 * fp, plain: true, layer: 'ground',
        frame: { image: 'vfxAura', cols: 8, index: idx } });
    }
    if (g.burstState?.active > 0) {
      const bc = g.cls?.color || '#ffd98a';
      const bp = 0.62 + 0.38 * Math.sin(g.visualTime * 7);
      prim(prims, 'ring', hp.x, hp.y + 3, 98 + bp * 14, 40 + bp * 7,
        g.visualTime * 1.3, bc, 0.62 * bp);
      prim(prims, 'soft', hp.x, hp.y + 4, 78, 30, 0, bc, 0.24 * bp);
      const [start, end] = FLIPBOOK_RANGE.vfxAura;
      const idx = start + Math.floor(((g.visualTime * 0.9) % 1) * (end - start + 1));
      prims.push({ tex: 'atlas', x: hp.x, y: hp.y + 2, w: 162, h: 76, rot: 0,
        color: bc, alpha: 0.56 * bp, plain: true, layer: 'ground',
        frame: { image: 'vfxAura', cols: 8, index: idx } });
    }
    // castLift telegraph handled by castEcho effects; hero lift affects pose only.
  }
  // drawAreas dynamic layer: orbit formation + swords, storm bolts, once beam.
  for (const a of g.areas) {
    const color = QUALITY[a.tier ?? 1]?.color || g.cls?.color || '#ffffff';
    const center = pos(a.x, a.y), rx = a.r * GROUND.sx, ry = a.r * GROUND.sy;
    if (a.kind === 'orbit') {
      if (brightArena) {
        solid(prims, 'runeSeal', center.x, center.y, rx * 1.9, ry * 1.9, 0, '#ffffff', 0.68, 'ground');
        for (let i = 0; i < 8; i++) {
          const angle = g.visualTime * 4.8 + (i * TAU) / 8;
          const sx = a.x + Math.cos(angle) * a.r, sy = a.y + Math.sin(angle) * a.r;
          const p = pos(sx, sy, 30), gr = pos(sx, sy);
          const tangent = Math.atan2(Math.cos(angle) * GROUND.sy, -Math.sin(angle) * GROUND.sx);
          solid(prims, 'disc', gr.x, gr.y, 24, 10, 0, '#0a2838', 0.28, 'ground');
          solid(prims, 'swordTrail', p.x - Math.cos(tangent) * 26, p.y - Math.sin(tangent) * 26, 60, 18, tangent, '#ffffff', 0.92);
          blade(prims, p.x, p.y, 46, tangent, 1);
        }
      } else {
        prims.push({ tex: 'ringW', x: center.x, y: center.y, w: rx * 1.76, h: ry * 1.76,
          rot: 0, color: color + '88', alpha: 0.72, width: 2 });
        for (let tri = 0; tri < 2; tri++)
          prim(prims, 'poly3', center.x, center.y, rx * 1.72, ry * 1.72,
            g.visualTime * 1.6 + tri * Math.PI / 3, color + 'aa', 0.72 * 0.9);
        for (let i = 0; i < 8; i++) {
          const angle = g.visualTime * 4.8 + (i * TAU) / 8;
          const p = pos(a.x + Math.cos(angle) * a.r, a.y + Math.sin(angle) * a.r, 30);
          const tangent = Math.atan2(Math.cos(angle) * GROUND.sy, -Math.sin(angle) * GROUND.sx);
          trail(prims, p.x, p.y, tangent, 45, '#42fff2', .8);
          blade(prims, p.x, p.y, 43, tangent, .94);
        }
      }
    }
    if (a.kind === 'storm') {
      prim(prims, 'poly4', center.x, center.y, rx * 1.8, ry * 1.8, -g.visualTime * 2.1, '#c896ffaa', 0.78 * 0.9);
      prim(prims, 'poly4', center.x, center.y, rx * 1.8, ry * 1.8, -g.visualTime * 2.1, '#ffffff', 0.78 * 0.4);
      for (let i = 0; i < 5; i++) {
        const angle = g.visualTime * 1.7 + (i * TAU) / 5;
        const d = a.r * (.33 + (i % 3) * .22);
        const x = a.x + Math.cos(angle) * d, y = a.y + Math.sin(angle) * d;
        const to = pos(x, y), from = pos(x - 32, y - 50, 136);
        forkArc(prims, from.x, from.y, to.x, to.y, g.visualTime + i, '#ac64ff', '#e7c3ff', .63);
      }
    }
    if (a.once && !a.done) {
      const pulse = 0.65 + 0.35 * Math.sin(g.visualTime * 16);
      if (a.kind === 'meteor') {
        const drop = clamp(a.clock / .4, 0, 1);
        if (brightArena) {
          solid(prims, 'runeSeal', center.x, center.y, rx * 1.96, ry * 1.96, 0, '#ffffff', 0.64, 'ground');
          solid(prims, 'disc', center.x, center.y, 44 * (1 - drop * 0.5), 20 * (1 - drop * 0.5), 0, '#0a2234', 0.32, 'ground');
        }
        if (a.clock <= .4) {
          const sy = center.y - 36 - drop * 230;
          if (brightArena) solid(prims, 'skyPillar', center.x, sy - 60, 48, 180, 0, '#ffffff', 0.88);
          blade(prims, center.x, sy, brightArena ? 116 : 104, Math.PI / 2, 1);
        }
      } else {
        skyBeam(prims, center.x, center.y, 28, 190, color + '44', '#ffffffcc', pulse);
      }
    }
  }
  // projectiles
  for (const s of g.projectiles) {
    if (s.delay > 0) {
      const from = pos(s.x, s.y, 25), to = pos(s.x + Math.cos(s.angle) * 310, s.y + Math.sin(s.angle) * 310, 25);
      const len = Math.hypot(to.x - from.x, to.y - from.y);
      prim(prims, 'ray', (from.x + to.x) / 2, (from.y + to.y) / 2, len, 2,
        Math.atan2(to.y - from.y, to.x - from.x), '#ffbb9899', 1);
      continue;
    }
    const p = pos(s.x, s.y, 25);
    const angle = Math.atan2(Math.sin(s.angle) * GROUND.sy, Math.cos(s.angle) * GROUND.sx);
    const color = s.owner === 'enemy' ? '#ff864c' : (QUALITY[s.tier ?? tierOf()]?.color || '#ffffff');
    if (s.skill) {
      const ground = pos(s.x, s.y);
      const rx = s.width * GROUND.sx, ry = s.width * GROUND.sy;
      const accent = s.kind === 'dragon' ? '#ff983c' : '#26e8ea';
      if (brightArena && s.shard) {
        const radius = Math.hypot(Math.sin(angle) * rx, Math.cos(angle) * ry);
        solid(prims, 'disc', ground.x, ground.y, rx * 1.45, ry * 1.0, 0, '#0a2b3d', 0.24, 'ground');
        solid(prims, 'swordTrail', p.x - Math.cos(angle) * 38, p.y - Math.sin(angle) * 38, 108, 34, angle, '#ffffff', 0.96);
        solid(prims, 'swordArc', p.x, p.y, radius * 3.0, radius * 3.0, angle, '#ffffff', 1);
        prim(prims, 'flare', p.x + Math.cos(angle) * radius * 0.78, p.y + Math.sin(angle) * radius * 0.78,
          radius * 1.1, radius * 1.1, angle, '#e4ffff', 0.75);
        continue;
      }
      prim(prims, 'soft', ground.x, ground.y, rx * 2, ry * 2, 0, accent, brightArena ? .42 : .72);
      trail(prims, p.x, p.y, angle, s.kind === 'dragon' ? 120 : 78, accent);
      if (s.shard) {
        const radius = Math.hypot(Math.sin(angle) * rx, Math.cos(angle) * ry);
        crescent(prims, p.x, p.y, radius, angle, .92, accent, '#dcfcff', 1);
        spellStamp(prims, 0, p.x, p.y, radius * 2.9, radius * 2.4, angle, .88);
        continue;
      }
    }
    if (s.owner !== 'enemy' && !brightArena) prim(prims, 'soft', p.x, p.y, 70, 70, 0, color, 0.55);
    if (s.owner !== 'enemy' && brightArena && s.kind !== 'orb' && s.kind !== 'dragon') {
      solid(prims, 'swordTrail', p.x - Math.cos(angle) * 28, p.y - Math.sin(angle) * 28, 72, 22, angle, '#ffffff', 0.9);
    }
    prim(prims, 'bolt', p.x + Math.cos(angle) * (28 - s.width * 5.4) / 2, p.y + Math.sin(angle) * (28 - s.width * 5.4) / 2,
      28 + s.width * 5.4, s.width * 0.9, angle, color, 1);
    if (s.kind === 'orb') {
      if (brightArena && s.owner === 'hero')
        solid(prims, 'disc', p.x + Math.cos(angle) * 6, p.y + Math.sin(angle) * 6, 30, 30, 0, '#4a1d88', 0.55);
      prim(prims, 'disc', p.x + Math.cos(angle) * 6, p.y + Math.sin(angle) * 6, (s.owner === 'hero' ? 13 : 7) * 2, (s.owner === 'hero' ? 13 : 7) * 2, 0, color + '88', 1);
      prim(prims, 'disc', p.x + Math.cos(angle) * 6, p.y + Math.sin(angle) * 6, (s.owner === 'hero' ? 8.5 : 5.5) * 2, (s.owner === 'hero' ? 8.5 : 5.5) * 2, 0, '#ffffff', 0.95);
      prim(prims, 'ring', p.x + Math.cos(angle) * 6, p.y + Math.sin(angle) * 6, (s.owner === 'hero' ? 18 : 11) * 2, (s.owner === 'hero' ? 18 : 11) * 2, 0, color, 0.95);
    } else if (s.kind === 'dragon') {
      const pts = [];
      for (let i = 0; i <= 11; i++)
        pts.push({ x: p.x + Math.cos(angle) * ((i - 11) * 9) - Math.sin(angle) * Math.sin(i * 0.85 + g.visualTime * 14) * (11 - i) * 1.5,
          y: p.y + Math.sin(angle) * ((i - 11) * 9) + Math.cos(angle) * Math.sin(i * 0.85 + g.visualTime * 14) * (11 - i) * 1.5 });
      if (brightArena)
        strokePolyline(prims, pts, [24], ['#a82808'], 0.65);
      strokePolyline(prims, pts, [20, 9, 3], ['#ff8f3fcc', '#ffe8aa', '#ffffff'], 1);
      spellStamp(prims, 1, p.x, p.y, s.width * 1.75, s.width * 1.28, angle, .85);
      starFlare(prims, p.x, p.y, s.width * .55, angle, '#ffae55', 1);
    } else
      blade(prims, p.x, p.y, (s.boosted ? 1.5 : 1.06) * 43, angle, 1);
  }
  // Dying enemies pop into a little scattering cloud as their corpse vanishes.
  if (g.corpses && g.corpses.length) {
    for (const c of capList(g.corpses, 12)) {
      const maxLife = c.max || 0.48;
      const age = clamp(1 - c.life / maxLife, 0, 1);
      if (age < 0.28) continue;
      const cp = pos(c.x, c.y, Math.max(0, c.z || 0));
      const u = clamp((age - 0.28) / 0.72, 0, 1);
      const r = c.boss ? 68 : c.elite ? 46 : 30;
      cloudBurst(prims, cp.x, cp.y, r, u, ((c.id || 1) * 1.37) % TAU, c.boss ? '#fff1c8' : '#ffffff');
    }
  }
  // particles — capped so burst floods cannot flood the sprite pool.
  for (const particle of capList(g.particles, MAX_PARTICLES)) {
    const p = pos(particle.x, particle.y, particle.z);
    prim(prims, 'soft', p.x, p.y, particle.size * 2.7, particle.size * 2.7, 0, particle.color, Math.min(1, particle.life * 3));
  }
  // Rare/equipment/gem/essence loot drop beams (looping 8x8 flipbook).
  if (g.drops && g.drops.length) {
    let beamCount = 0;
    for (let i = 0; i < g.drops.length && beamCount < 8; i++) {
      const d = g.drops[i];
      if (!d || (d.kind !== 'item' && d.kind !== 'equip' && d.kind !== 'gem' && d.kind !== 'essence' && d.kind !== 'core')) continue;
      const dp = pos(d.x, d.y);
      const col = (d.kind === 'essence' || d.kind === 'core') ? '#ffcf6e' : (QUALITY[d.item?.tier ?? d.gem?.rank ?? 1]?.color || '#ffe18a');
      flipbook(prims, 'vfxLootBeam', dp.x, dp.y - 46, 84, (g.visualTime * 1.15 + i * 0.19) % 1, 0, col, 0.95, true, 146);
      beamCount++;
    }
  }
  // texts — newest first priority via pool cap.
  let critBurstCount = 0;
  for (const t of capList(g.texts, MAX_TEXTS)) {
    const p = pos(t.x, t.y, t.z);
    const maxLife = t.max || 0.9;
    const age = clamp(1 - t.life / maxLife, 0, 1);
    if (t.channel === 'damage' && (t.large || String(t.text).startsWith('暴')) && critBurstCount < 2) {
      const ct = clamp(1 - t.life / (t.max || 0.7), 0, 1);
      if (ct < 0.72) {
        critBurstCount++;
        flipbook(prims, 'vfxCrit', p.x, p.y - 12, 86, ct / 0.72, 0, '#ffcf54', 0.9, true);
        flipbook(prims, 'vfxCrit', p.x, p.y - 12, 76, ct / 0.72, 0, '#ffffff', 0.75, false);
      }
    }
    if (t.channel === 'skill') {
      // Legacy: dark rounded pill pinned above the hero, clamped to viewport.
      const w = Math.min(224, String(t.text).length * 14 + 24);
      texts.push({ text: String(t.text),
        x: Math.max(w / 2 + 12, Math.min(W - w / 2 - 12, p.x)),
        y: Math.max(184, p.y - 112), size: 14, color: '#fff4e3', bold: true,
        alpha: Math.min(1, t.life * 3), channel: 'skill', scale: 1,
        pill: { w, h: 26, fill: '#172338ed', border: t.color + '8a' } });
    } else {
      const isCrit = String(t.text).startsWith('暴');
      const peak = isCrit ? 1.62 : t.large ? 1.42 : 1.24;
      const settle = isCrit ? 1.14 : t.large ? 1.05 : 1.0;
      const scale = t.channel === 'damage'
        ? (age < 0.14 ? 0.65 + (peak - 0.65) * (age / 0.14)
          : age < 0.34 ? peak - (peak - settle) * ((age - 0.14) / 0.20)
          : settle)
        : 1;
      texts.push({ text: String(t.text), x: p.x, y: p.y, size: t.large ? 19 : 13,
        color: brightArena && t.channel === 'damage' ? (t.large ? '#ff653d' : '#ff452f') : t.color,
        bold: true, alpha: Math.min(1, t.life * 3), channel: t.channel, scale });
    }
  }
  return { prims, texts };
}

// --- Event-driven ParticleSystem2D burst triggers (state diffs only) ---
// burstTriggers is pure: feed it the previous snapshot and current game,
// it returns burst requests and the next snapshot. Never mutates game state.
export const BURST_MAX = 8;
export function burstTriggers(prev, g, pos) {
  const next = { effects: new Set(), enemies: new Map(), drops: new Map(), bossHp: new Map() };
  const out = [];
  const cls = g.profile?.classId || 'sword';
  for (const f of g.effects ?? []) {
    next.effects.add(f);
    if (!prev.effects.has(f) && ['meteor', 'judgment'].includes(f.type)) {
      const p = pos(f.x, f.y);
      out.push({ x: p.x, y: p.y, preset: 'land', cls });
    }
  }
  for (const e of g.enemies ?? []) {
    const id = e.id ?? e;
    next.enemies.set(id, e.hp);
    const was = prev.enemies.get(id);
    if (e.boss) {
      next.bossHp.set(id, e.hp);
      const pb = prev.bossHp.get(id);
      if (pb === undefined || (pb > 0.5 && e.hp <= 0.5 * (e.maxHp || e.hp || 1) && e.hp > 0)) {
        const p = pos(e.x, e.y);
        out.push({ x: p.x, y: p.y, preset: 'bossPhase', cls });
      }
    }
    if (was !== undefined && was > 0 && e.hp <= 0) {
      const p = pos(e.x, e.y);
      out.push({ x: p.x, y: p.y, preset: e.boss ? 'killBoss' : e.elite ? 'killElite' : 'kill', cls });
    }
  }
  for (const d of g.drops ?? []) next.drops.set(d.id ?? d, { x: d.x, y: d.y });
  for (const [id, at] of prev.drops)
    if (!next.drops.has(id)) {
      const p = pos(at.x, at.y);
      out.push({ x: p.x, y: p.y - 12, preset: 'pickup', cls });
    }
  for (const t of g.texts ?? []) {
    if (t.life <= t.max - 0.1) continue;
    if (String(t.text).startsWith('+玄铁')) {
      const p = pos(t.x, t.y);
      out.push({ x: p.x, y: p.y, preset: 'salvage', cls });
      continue;
    }
    if (String(t.text).startsWith('凌波破招')) {
      const p = pos(t.x, t.y);
      out.push({ x: p.x, y: p.y, preset: 'parry', cls });
      continue;
    }
    if (String(t.text).startsWith('暴')) {
      const p = pos(t.x, t.y);
      out.push({ x: p.x, y: p.y - 30, preset: 'crit', cls });
      break;
    }
  }
  return { bursts: out.slice(0, BURST_MAX), next };
}
