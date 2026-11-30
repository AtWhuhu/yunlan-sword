// cc-free VFX descriptor generation for the native fx layer. Mirrors
// scene.js drawProjectiles/drawEffects + skill-art.js drawCastEcho, emitting
// primitive lists the FxLayer renders as pooled additive sprites.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function prim(list, tex, x, y, w, h, rot, color, alpha, frame) {
  if (alpha <= 0.01 || w <= 0 || h <= 0) return;
  list.push({ tex, x, y, w, h, rot: rot || 0, color, alpha: Math.min(1, alpha), frame });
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
function runeArray(list, x, y, rx, ry, rot, sides, color, core, alpha) {
  if (alpha <= 0.01 || rx <= 2 || ry <= 2) return;
  prim(list, 'ring', x, y, rx * 2, ry * 2, 0, color, alpha * 0.9);
  prim(list, 'ring', x, y, rx * 1.56, ry * 1.56, 0, core, alpha * 0.7);
  const star = sides === 4 ? 'star4' : sides === 8 ? 'star8' : 'star6';
  prim(list, star, x, y, rx * 1.8, ry * 1.8, rot, color, alpha * 0.85);
  prim(list, star, x, y, rx * 1.8, ry * 1.8, rot, core, alpha * 0.35);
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
  prim(list, 'atlas', x, y, size, size, swordRot(angle), '#ffffff', opacity,
    { image: 'cloudwakeIcons', index: 0, cols: 4, sw: 256, sh: 256 });
}

// --- drawCastEcho port: f = effect, t = 1 - life/max, p/q projected ---
function castEchoPrims(f, t, p, q, pos) {
  const list = [];
  const a = f.angle || 0;
  const ids = { sword: ['cleave', 'orbit', 'meteor'], thunder: ['chain', 'storm', 'judgment'], spear: ['thrust', 'spin', 'dragon'] };
  const id = f.spell || ids[f.style]?.[f.index];
  const phase = (start, length = 0.4) => { const n = (t - start) / length; return n >= 0 && n <= 1 ? n : null; };
  const stamp = (i, x, y, w, h, angle, opacity, additive = true) =>
    prim(list, 'atlas', x, y, w, h, angle || 0, '#ffffff', opacity,
      { image: 'cloudwakeSpells', index: i, cols: 2 });
  const echo = (x, y, opacity) => {
    if (opacity > 0.01)
      prim(list, 'atlas', x, y, 80, 100, 0, '#ffffff', opacity,
        { image: 'heroes', index: (f.hero || 0) + 3, cols: 4, sw: 256, sh: 320, flip: Math.cos(a) >= 0 });
  };
  const land = (x, y, n, size = 180, ringColor = '#9bf8d099', coreColor = '#effff7') => {
    const fade = Math.sin(n * Math.PI);
    stamp(3, x, y, size * (0.62 + n * 0.52), size * (0.37 + n * 0.2), 0, fade * 0.88);
    shockRing(list, x, y, size * (0.28 + n * 0.34), size * (0.14 + n * 0.17), ringColor, coreColor, 3.2 * (1 - n * 0.5), fade * 0.85);
    if (n < 0.65) starFlare(list, x, y - 6, size * 0.17 * (1 - n), n * 1.4, ringColor, fade * 0.85);
  };
  if (id === 'cleave') {
    for (let i = 0; i < 3; i++) {
      const n = phase(0.03 + i * 0.11, 0.54); if (n === null) continue;
      const yaw = a + (i - 1) * 0.38, r = 24 + n * 112, fade = Math.sin(n * Math.PI);
      const sx = p.x + Math.cos(yaw) * r, sy = p.y - 32 + Math.sin(yaw) * r * 0.7;
      crescent(list, sx, sy, 34 + n * 24, yaw, 0.92, '#6cf5c088', '#d6ffef', fade * 0.92);
      stamp(0, sx, sy, 152 + n * 42, 102, yaw + (i - 1) * 0.24, fade * 0.9);
    }
    if (t > 0.62) land(p.x + Math.cos(a) * 90, p.y + Math.sin(a) * 52, (t - 0.62) / 0.38, 152, '#7ef5c6aa', '#eafff5');
  } else if (id === 'orbit') {
    const op = Math.sin(t * Math.PI), r = 48 + op * 42, sweep = Math.PI * 2.1;
    const radial = 42 * Math.PI * Math.cos(t * Math.PI), tangent = r * sweep;
    runeArray(list, p.x, p.y + 4, 88 + op * 26, 44 + op * 13, t * 2.2, 6, '#66f0bc88', '#e8fff6', op * 0.88);
    shockRing(list, p.x, p.y - 18, r, r * 0.57, '#82f7ca66', '#f0fff8', 2.4, op * 0.7);
    for (let i = 0; i < 6; i++) {
      const yaw = (i * Math.PI) / 3 + t * sweep, cos = Math.cos(yaw), sin = Math.sin(yaw);
      const heading = Math.atan2((radial * sin + tangent * cos) * 0.57, radial * cos - tangent * sin);
      const bx = p.x + cos * r, by = p.y - 20 + sin * r * 0.57;
      blade(list, bx, by, 64, heading, op);
      starFlare(list, bx, by, 10, t * 5 + i, '#a8ffdfaa', op * 0.72);
    }
    stamp(0, p.x, p.y - 20, 218, 116, t * 2.8, op * 0.68);
    stamp(3, p.x, p.y + 4, 198, 96, 0, op * 0.62);
  } else if (id === 'meteor') {
    const castFade = Math.max(0, 1 - t * 1.5);
    stamp(0, p.x, p.y - 46, 175, 138, a, castFade);
    echo(p.x - 20, p.y - 25, Math.sin(t * Math.PI) * 0.16);
    runeArray(list, q.x, q.y + 4, 96, 48, t * 1.8, 6, '#a6ffcb80', '#f4ffe4', Math.sin(t * Math.PI) * 0.78);
    for (let i = 0; i < 3; i++) {
      const n = phase(0.12 + i * 0.18, 0.44); if (n === null) continue;
      const x = q.x + (i - 1) * 50, y = q.y + Math.abs(i - 1) * 14, fade = Math.sin(n * Math.PI);
      skyBeam(list, x, y, 28 + n * 18, 235, '#74f2be44', '#f4ffdfaa', fade * 0.82);
      blade(list, x, y - 148 * (1 - n) - 30, 152, Math.PI / 2, fade);
      stamp(0, x, y - 88 * (1 - n) - 24, 98, 165, Math.PI / 2, fade * 0.88);
      if (n > 0.44) land(x, y, (n - 0.44) / 0.56, 184, '#9ef7c4aa', '#fcffe8');
    }
  } else if (id === 'chain') {
    const boltFade = Math.sin(t * Math.PI);
    forkArc(list, p.x, p.y - 28, q.x, q.y - 24, t * 11, '#a770ff99', '#ebd6ff', boltFade * 0.92);
    for (let i = 0; i < 4; i++) {
      const n = phase(i * 0.13, 0.38); if (n === null) continue;
      const r = (i + 1) / 4, x = p.x + (q.x - p.x) * r, y = p.y + (q.y - p.y) * r - 22;
      const fade = Math.sin(n * Math.PI);
      stamp(2, x, y, 98 + n * 52, 150, a + (i % 2 ? 0.3 : -0.3), fade * 0.92);
      starFlare(list, x, y, 16 + n * 8, t * 7 + i, '#c89effaa', fade * 0.85);
    }
    if (t > 0.58) {
      const n = (t - 0.58) / 0.42, fade = Math.sin(n * Math.PI);
      stamp(2, q.x, q.y - 34, 162, 194, t * 0.35, fade);
      shockRing(list, q.x, q.y, 26 + n * 58, 14 + n * 30, '#b985ffaa', '#f6ecff', 3, fade * 0.9);
      starFlare(list, q.x, q.y - 20, 32 * (1 - n * 0.4), t * 4, '#d9b5ffaa', fade);
    }
  } else if (id === 'storm') {
    const op = Math.sin(t * Math.PI);
    stamp(2, p.x, p.y - 40, 96, 134, 0, op * 0.6);
    runeArray(list, q.x, q.y + 8, 112, 54, -t * 2.4, 4, '#a672ff88', '#efe0ff', op * 0.9);
    shockRing(list, q.x, q.y + 8, 80 + op * 28, 38 + op * 14, '#c594ff77', '#ffffff', 2.2, op * 0.72);
    for (let i = 0; i < 4; i++) {
      const yaw = (i * Math.PI) / 2 + t * 1.9, r = 48 + op * 36;
      const sx = q.x + Math.cos(yaw) * r, sy = q.y - 14 + Math.sin(yaw) * r * 0.55;
      stamp(2, sx, sy, 92, 120, yaw, op * 0.84);
      if (i % 2 === 0) forkArc(list, sx, sy - 46, q.x, q.y + 4, t * 9 + i, '#ad78ff88', '#efe0ff', op * 0.78);
    }
    stamp(3, q.x, q.y + 12, 248, 114, 0, op * 0.68);
  } else if (id === 'judgment') {
    const op = Math.sin(t * Math.PI);
    stamp(2, p.x, p.y - 50, 142, 186, 0, Math.max(0, 1 - t * 1.3));
    runeArray(list, q.x, q.y + 4, 126, 62, t * 1.7, 8, '#b780ff99', '#f8eeff', op * 0.92);
    for (let i = 0; i < 9; i++) {
      const n = phase(0.04 + i * 0.075, 0.26); if (n === null) continue;
      const yaw = i * 2.4, r = i === 8 ? 0 : 32 + i * 7.5;
      const x = q.x + Math.cos(yaw) * r, y = q.y + Math.sin(yaw) * r * 0.55, fade = Math.sin(n * Math.PI);
      skyBeam(list, x, y, i === 8 ? 44 : 22, 250, '#9e66ff55', '#f7eaffcc', fade * 0.88);
      forkArc(list, x + (i % 2 ? -14 : 14), y - 220, x, y - 4, t * 13 + i, '#ba88ffaa', '#ffffff', fade * 0.92);
      stamp(2, x, y - 92 * (1 - n) - 40, 108, 198, 0, fade);
      if (n > 0.36) land(x, y, (n - 0.36) / 0.64, 124, '#be8bffaa', '#ffffff');
    }
    if (t > 0.72) land(q.x, q.y, (t - 0.72) / 0.28, 286, '#c692ffbb', '#ffffff');
  } else if (id === 'thrust') {
    for (let i = 0; i < 3; i++) {
      const n = phase(0.02 + i * 0.13, 0.45); if (n === null) continue;
      const r = 18 + n * 138, fade = Math.sin(n * Math.PI);
      const x = p.x + Math.cos(a) * r, y = p.y - 30 + Math.sin(a) * r * 0.7;
      spearCone(list, x, y, 168 + n * 58, 26 * (1 - n * 0.32), a, '#ff9d4f77', '#fff2cc', fade * 0.95);
      stamp(1, x, y, 238, 78, a, fade * 0.92);
      if (i < 2) echo(x - Math.cos(a) * 35, y + 24, fade * 0.2);
    }
    if (t > 0.65) land(p.x + Math.cos(a) * 145, p.y + Math.sin(a) * 92, (t - 0.65) / 0.35, 182, '#ffb366aa', '#fff5d4');
  } else if (id === 'spin') {
    const op = Math.sin(t * Math.PI), yaw = t * Math.PI * 3.2;
    shockRing(list, p.x, p.y + 4, 88 + op * 32, 46 + op * 16, '#ff964f88', '#fff0c4', 3.4, op * 0.85);
    runeArray(list, p.x, p.y + 6, 78 + op * 18, 38 + op * 10, -yaw * 0.5, 4, '#ffaf6377', '#fff6d6', op * 0.68);
    for (let i = 0; i < 2; i++) {
      const r = yaw + i * Math.PI;
      crescent(list, p.x, p.y - 24, 64 + op * 24, r, 1.35, '#ff8b4288', '#ffe9b0', op * 0.94);
      stamp(1, p.x + Math.cos(r) * 32, p.y - 24 + Math.sin(r) * 20, 218, 114, r, op * 0.92);
    }
    stamp(3, p.x, p.y + 6, 218, 108, 0, op * 0.76);
    echo(p.x + Math.sin(yaw) * 24, p.y - 8, op * 0.16);
  } else if (id === 'dragon') {
    for (let i = 0; i < 3; i++) {
      const n = phase(0.04 + i * 0.16, 0.5); if (n === null) continue;
      const r = 30 + n * 160, side = (i - 1) * 30, fade = Math.sin(n * Math.PI);
      const x = p.x + Math.cos(a) * r - Math.sin(a) * side;
      const y = p.y - 36 + Math.sin(a) * r * 0.6 + Math.cos(a) * side * 0.65;
      const heading = a + (i - 1) * 0.12;
      const pts = [];
      for (let s = 0; s <= 10; s++)
        pts.push({ x: x + Math.cos(heading) * (-110 + s * 16) - Math.sin(heading) * Math.sin(s * 0.85 - t * 18 + i * 2) * (12 + (10 - s) * 0.6),
          y: y + Math.sin(heading) * (-110 + s * 16) + Math.cos(heading) * Math.sin(s * 0.85 - t * 18 + i * 2) * (12 + (10 - s) * 0.6) });
      strokePolyline(list, pts, [18, 6.5, 2.2], ['#ff914288', '#ffe59e', '#ffffff'], fade * 0.9);
      starFlare(list, x + Math.cos(heading) * 52, y + Math.sin(heading) * 34, 24 * fade, t * 6 + i, '#ffc566bb', fade);
      stamp(1, x, y, 252, 110, heading, fade * 0.92);
      echo(x - Math.cos(a) * 35, y + 20, fade * 0.18);
    }
    if (t > 0.64) land(p.x + Math.cos(a) * 126, p.y + Math.sin(a) * 78, (t - 0.64) / 0.36, 265, '#ffab55bb', '#fff7d9');
  }
  return list;
}

// Ring descriptor -> two prims (fill disc + edge ring); width-aware so the
// edge can be rendered at legacy pixel width by the layer.
export function ringPrim(list, x, y, rx, ry, stroke, fill, width) {
  if (fill) list.push({ tex: 'disc', x, y, w: rx * 2, h: ry * 2, rot: 0, color: fill, alpha: 1, plain: true });
  if (stroke) list.push({ tex: 'ringW', x, y, w: rx * 2, h: ry * 2, rot: 0, color: stroke, alpha: 1, width: width || 2, plain: true });
}

export const MAX_PARTICLES = 140;
export const MAX_TEXTS = 12;
// Keep the most recent entries when a list exceeds the pool cap.
export function capList(arr, max) {
  return arr && arr.length > max ? arr.slice(arr.length - max) : (arr || []);
}

// Main per-frame entry: returns {prims, rings, texts} in canvas space.
export function describeFx(g, pos, GROUND, QUALITY, tierOf, W = 432) {
  const prims = [], texts = [];
  const cls = g.cls?.color || '#ffffff';
  for (const f of g.effects) {
    const t = clamp(1 - f.life / f.max, 0, 1), p = pos(f.x, f.y);
    const color = QUALITY[f.tier]?.color || f.color || cls;
    const alpha = f.type === 'castEcho' ? 1 : 1 - t;
    if (f.type === 'castEcho') {
      const a = f.angle || 0;
      const q = pos(f.tx ?? f.x + Math.cos(a) * 100, f.ty ?? f.y + Math.sin(a) * 100);
      for (const pr of castEchoPrims(f, t, p, q, pos)) { pr.alpha *= 1; prims.push(pr); }
      continue;
    }
    const fade = alpha;
    if (f.type === 'lightning')
      lightning(prims, pos(f.x, f.y, 34), pos(f.tx, f.ty, 32), g.visualTime, color);
    else if (['slash', 'spin', 'thrust'].includes(f.type)) {
      const cx = p.x, cy = p.y - 22, rot = f.angle || 0;
      if (f.type === 'thrust') {
        const len = (f.r || 320) * (0.55 + t * 0.45) * GROUND.sx, hw = 28 * (1 - t * 0.55) * GROUND.sy;
        // tapered cone + razor core + twin rings (squashed to ground plane)
        const ca = Math.cos(rot), sa = Math.sin(rot);
        prim(prims, 'cone', cx + ca * len * 0.41, cy + sa * len * 0.41, len * 1.18, hw * 2, rot, color + '88', fade);
        prim(prims, 'cone', cx + ca * len * 0.5, cy + sa * len * 0.5, len * 1.1, hw * 0.72, rot, '#fff8dc', fade);
        for (const frac of [0.28, 0.62])
          prim(prims, 'ring', cx + ca * len * frac, cy + sa * len * frac,
            Math.max(4, hw * 0.28) * 2, hw * (1.25 - frac * 0.4) * 2, rot, '#fff4cc', fade * (3 * (1 - t) + 1.2) / 3.5);
      } else {
        const rad = (f.r || 150) * (0.74 + t * 0.28) * GROUND.sx;
        const start = f.type === 'spin' ? t * 9.5 : -0.95, end = f.type === 'spin' ? t * 9.5 + 5.2 : 0.95;
        const mid = (start + end) / 2;
        prim(prims, 'crescent', cx, cy, rad * 2.3, rad * 2.3 * (GROUND.sy / GROUND.sx), mid, color + '88', fade * (26 * (1 - t) + 3) / 22);
        prim(prims, 'crescent', cx, cy, rad * 2.05, rad * 2.05 * (GROUND.sy / GROUND.sx), mid, '#fff4cc', fade * (10 * (1 - t) + 2) / 10);
        prim(prims, 'crescent', cx, cy, rad * 1.9, rad * 1.9 * (GROUND.sy / GROUND.sx), mid, '#ffffff', fade * (3 * (1 - t) + 1) / 3);
      }
    } else if (['meteor', 'judgment'].includes(f.type)) {
      ringPrim(prims, p.x, p.y, f.r * (0.58 + t * 0.95) * GROUND.sx, f.r * (0.58 + t * 0.95) * GROUND.sy, color, color + '28', 5 * (1 - t) + 1.4);
      ringPrim(prims, p.x, p.y, f.r * (0.32 + t * 1.15) * GROUND.sx, f.r * (0.32 + t * 1.15) * GROUND.sy, '#ffffffcc', null, 2.2 * (1 - t) + 0.8);
      const bw = (f.type === 'judgment' ? 26 : 34) * (1 - t * 0.7);
      prim(prims, 'beamTrap', p.x, p.y - 130, bw * 2.4, 260, 0, color + '44', fade);
      if (f.type === 'meteor') blade(prims, p.x, p.y - 95 * (1 - t), 2.7 * (1 - t * 0.28) * 43, Math.PI / 2, 1);
      else lightning(prims, { x: p.x - 16, y: p.y - 265 }, p, g.visualTime, color);
    } else if (f.type === 'unleash') {
      const rr = (f.r || 260) * t;
      ringPrim(prims, p.x, p.y, rr * GROUND.sx, rr * GROUND.sy, color, color + '22', 7 * (1 - t) + 2);
      ringPrim(prims, p.x, p.y, rr * 0.8 * GROUND.sx, rr * 0.8 * GROUND.sy, '#ffffffcc', null, 2.6 * (1 - t) + 0.8);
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
    if (g.player.shield > 0)
      ringPrim(prims, hp.x, hp.y - 40, 39, 53, '#f4d696a9', '#ffe2a91a', 2);
    if (g.runBoons?.fusion) {
      const fc =
        { wanjian: '#9af0c4', leiyu: '#d1b0ff', fentian: '#ffb26b' }[
          g.runBoons.fusion.id
        ] || '#ffd98a';
      const fp = 0.55 + 0.25 * Math.sin(g.visualTime * 2.4);
      prim(prims, 'ring', hp.x, hp.y + 3, 74 + fp * 8, 30 + fp * 4,
        g.visualTime * 0.7, fc, 0.5 * fp);
      prim(prims, 'soft', hp.x, hp.y + 4, 52, 20, 0, fc, 0.16 * fp);
    }
    if (g.burstState?.active > 0) {
      const bc = g.cls?.color || '#ffd98a';
      const bp = 0.62 + 0.38 * Math.sin(g.visualTime * 7);
      prim(prims, 'ring', hp.x, hp.y + 3, 98 + bp * 14, 40 + bp * 7,
        g.visualTime * 1.3, bc, 0.62 * bp);
      prim(prims, 'soft', hp.x, hp.y + 4, 78, 30, 0, bc, 0.24 * bp);
    }
    // castLift telegraph handled by castEcho effects; hero lift affects pose only.
  }
  // drawAreas dynamic layer: orbit formation + swords, storm bolts, once beam.
  for (const a of g.areas) {
    const color = QUALITY[a.tier ?? 1]?.color || g.cls?.color || '#ffffff';
    const center = pos(a.x, a.y), rx = a.r * GROUND.sx, ry = a.r * GROUND.sy;
    if (a.kind === 'orbit') {
      prims.push({ tex: 'ringW', x: center.x, y: center.y, w: rx * 1.76, h: ry * 1.76,
        rot: 0, color: color + '88', alpha: 0.72, width: 2 });
      for (let tri = 0; tri < 2; tri++)
        prim(prims, 'poly3', center.x, center.y, rx * 1.72, ry * 1.72,
          g.visualTime * 1.6 + tri * Math.PI / 3, color + 'aa', 0.72 * 0.9);
      for (let i = 0; i < 6; i++) {
        const angle = g.visualTime * 4.8 + (i * TAU) / 6;
        const p = pos(a.x + Math.cos(angle) * a.r, a.y + Math.sin(angle) * a.r, 30);
        blade(prims, p.x, p.y,
          Math.atan2(Math.cos(angle) * GROUND.sy, -Math.sin(angle) * GROUND.sx), 0.94 * 43);
      }
    }
    if (a.kind === 'storm') {
      prim(prims, 'poly4', center.x, center.y, rx * 1.8, ry * 1.8, -g.visualTime * 2.1, '#c896ffaa', 0.78 * 0.9);
      prim(prims, 'poly4', center.x, center.y, rx * 1.8, ry * 1.8, -g.visualTime * 2.1, '#ffffff', 0.78 * 0.4);
      for (let i = 0; i < 3; i++) {
        const angle = g.visualTime * 2.2 + (i * TAU) / 3;
        const from = pos(a.x + Math.cos(angle) * a.r * 0.72, a.y + Math.sin(angle) * a.r * 0.72, 76);
        const to = pos(a.x - Math.sin(angle) * a.r * 0.58, a.y + Math.cos(angle) * a.r * 0.58, 0);
        lightning(prims, from, to, g.visualTime + i, '#dfbeff', 0.68);
      }
    }
    if (a.once && !a.done) {
      const pulse = 0.65 + 0.35 * Math.sin(g.visualTime * 16);
      prim(prims, 'beamTrap', center.x, center.y - 95, 28, 190, 0, color + '44', pulse * 0.82);
      prim(prims, 'beamTrap', center.x, center.y - 95, 8, 190, 0, '#ffffffcc', pulse * 0.82);
      prim(prims, 'disc', center.x, center.y - 105 - (a.clock || 0) * 60, 12, 12, 0, '#ffffff', pulse * 0.82);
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
    const color = s.owner === 'enemy' ? '#ffaf97' : (QUALITY[s.tier ?? tierOf()]?.color || '#ffffff');
    if (s.owner !== 'enemy') prim(prims, 'soft', p.x, p.y, 70, 70, 0, color, 0.55);
    prim(prims, 'bolt', p.x + Math.cos(angle) * (28 - s.width * 5.4) / 2, p.y + Math.sin(angle) * (28 - s.width * 5.4) / 2,
      28 + s.width * 5.4, s.width * 0.9, angle, color, 1);
    if (s.kind === 'orb') {
      prim(prims, 'disc', p.x + Math.cos(angle) * 6, p.y + Math.sin(angle) * 6, (s.owner === 'hero' ? 11 : 7) * 2, (s.owner === 'hero' ? 11 : 7) * 2, 0, color + '66', 1);
      prim(prims, 'disc', p.x + Math.cos(angle) * 6, p.y + Math.sin(angle) * 6, (s.owner === 'hero' ? 7.5 : 5.5) * 2, (s.owner === 'hero' ? 7.5 : 5.5) * 2, 0, '#ffffff', 0.9);
      prim(prims, 'ring', p.x + Math.cos(angle) * 6, p.y + Math.sin(angle) * 6, (s.owner === 'hero' ? 15 : 11) * 2, (s.owner === 'hero' ? 15 : 11) * 2, 0, color, 0.9);
    } else if (s.kind === 'dragon') {
      const pts = [];
      for (let i = 0; i <= 11; i++)
        pts.push({ x: p.x + Math.cos(angle) * (-62 + i * 11.5) - Math.sin(angle) * Math.sin(i * 0.85 + g.visualTime * 14) * (11 + (11 - i) * 0.45),
          y: p.y + Math.sin(angle) * (-62 + i * 11.5) + Math.cos(angle) * Math.sin(i * 0.85 + g.visualTime * 14) * (11 + (11 - i) * 0.45) });
      strokePolyline(prims, pts, [18, 7.5, 2.4], ['#ff8f3f99', '#ffe8aa', '#ffffff'], 1);
      prim(prims, 'disc', p.x + Math.cos(angle) * 64, p.y + Math.sin(angle) * 64 - 1, 28, 28, 0, '#ffae5588', 1);
      prim(prims, 'disc', p.x + Math.cos(angle) * 65, p.y + Math.sin(angle) * 65 - 1, 15, 15, 0, '#fff8e0', 1);
    } else
      blade(prims, p.x, p.y, (s.boosted ? 1.4 : 0.82) * 43, angle, 1);
  }
  // particles — capped so burst floods cannot flood the sprite pool.
  for (const particle of capList(g.particles, MAX_PARTICLES)) {
    const p = pos(particle.x, particle.y, particle.z);
    prim(prims, 'soft', p.x, p.y, particle.size * 2.3, particle.size * 2.3, 0, particle.color, Math.min(1, particle.life * 3));
  }
  // texts — newest first priority via pool cap.
  for (const t of capList(g.texts, MAX_TEXTS)) {
    const p = pos(t.x, t.y, t.z);
    if (t.channel === 'skill') {
      // Legacy: dark rounded pill pinned above the hero, clamped to viewport.
      const w = Math.min(224, String(t.text).length * 14 + 24);
      texts.push({ text: String(t.text),
        x: Math.max(w / 2 + 12, Math.min(W - w / 2 - 12, p.x)),
        y: Math.max(184, p.y - 112), size: 14, color: '#fff4e3', bold: true,
        alpha: Math.min(1, t.life * 3), channel: 'skill',
        pill: { w, h: 26, fill: '#172338ed', border: t.color + '8a' } });
    } else {
      texts.push({ text: String(t.text), x: p.x, y: p.y, size: t.large ? 19 : 13,
        color: t.color, bold: true, alpha: Math.min(1, t.life * 3), channel: t.channel });
    }
  }
  return { prims, texts };
}

// --- Event-driven ParticleSystem2D burst triggers (state diffs only) ---
// burstTriggers is pure: feed it the previous snapshot and current game,
// it returns burst requests and the next snapshot. Never mutates game state.
export const BURST_MAX = 5;
export function burstTriggers(prev, g, pos) {
  const next = { effects: new Set(), enemies: new Map(), drops: new Map(), bossHp: new Map() };
  const out = [];
  const cls = g.profile?.classId || 'sword';
  for (const f of g.effects ?? []) {
    next.effects.add(f);
    if (!prev.effects.has(f) &&
        (f.type === 'castEcho' || ['meteor', 'judgment', 'thrust', 'dragon', 'orbit'].includes(f.type))) {
      const p = pos(f.tx ?? f.x, f.ty ?? f.y);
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
