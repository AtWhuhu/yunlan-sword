// Original painted spell textures and Cocos-native additive vector flourishes.
// These poses are visual only: they never move the collision body, add damage,
// lock movement, or alter automatic targeting.
const TAU = Math.PI * 2;

export function spellStamp(v, index, x, y, width, height = width, angle = 0, alpha = 1, additive = true) {
  const img = v.assets.cloudwakeSpells;
  if (!img?.width || alpha <= 0.005) return;
  const c = v.ctx, cell = img.width / 2;
  c.save();
  if (additive) c.globalCompositeOperation = "lighter";
  c.translate(x, y);
  c.rotate(angle);
  c.globalAlpha *= Math.max(0, Math.min(1, alpha));
  c.drawImage(img, (index % 2) * cell, Math.floor(index / 2) * cell,
    cell, cell, -width / 2, -height / 2, width, height);
  c.restore();
}

export function castLift(time, cast) {
  if (!cast) return 0;
  const t = (time - cast.at) / 1.05;
  return t > 0 && t < 0.78 ? Math.sin((t / 0.78) * Math.PI) * [12, 20, 36][cast.index] : 0;
}

export function swordSpriteRotation(heading) {
  return heading - (3 * Math.PI) / 4;
}

function shockRing(c, x, y, rx, ry, color, core, width, alpha) {
  if (typeof c.beginPath !== "function" || alpha <= 0.01 || rx <= 1 || ry <= 1) return;
  c.save();
  c.globalCompositeOperation = "lighter";
  c.globalAlpha *= Math.min(1, alpha);
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.strokeStyle = color;
  c.lineWidth = width * 2.2;
  c.stroke();
  c.beginPath();
  c.ellipse(x, y, rx * 0.96, ry * 0.96, 0, 0, TAU);
  c.strokeStyle = core;
  c.lineWidth = Math.max(1.2, width * 0.65);
  c.stroke();
  c.restore();
}

function runeArray(c, x, y, rx, ry, rot, sides, color, core, alpha) {
  if (typeof c.beginPath !== "function" || alpha <= 0.01 || rx <= 2 || ry <= 2) return;
  c.save();
  c.globalCompositeOperation = "lighter";
  c.globalAlpha *= Math.min(1, alpha);
  c.lineCap = "round";
  c.lineJoin = "round";
  // Outer and inner concentric Daoist formation rings
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.strokeStyle = color;
  c.lineWidth = 2.6;
  c.stroke();
  c.beginPath();
  c.ellipse(x, y, rx * 0.78, ry * 0.78, 0, 0, TAU);
  c.strokeStyle = core;
  c.lineWidth = 1.2;
  c.stroke();
  // Interlocking star polygons (e.g. hexagram for 6, diamond pair for 4/8)
  const step = sides >= 6 ? 2 : 1;
  const loops = sides % 2 === 0 && step === 2 ? 2 : 1;
  const perLoop = sides / loops;
  for (let loop = 0; loop < loops; loop++) {
    c.beginPath();
    for (let i = 0; i <= perLoop; i++) {
      const a = rot + ((i * step + loop) * TAU) / sides;
      const px = x + Math.cos(a) * rx * 0.9;
      const py = y + Math.sin(a) * ry * 0.9;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
    c.strokeStyle = color;
    c.lineWidth = 2.1;
    c.stroke();
    c.strokeStyle = core;
    c.lineWidth = 0.9;
    c.stroke();
  }
  c.restore();
}

function crescentSlash(c, x, y, r, angle, span, color, core, alpha) {
  if (typeof c.beginPath !== "function" || alpha <= 0.01 || r <= 2) return;
  c.save();
  c.globalCompositeOperation = "lighter";
  c.globalAlpha *= Math.min(1, alpha);
  c.translate(x, y);
  c.rotate(angle);
  c.lineCap = "round";
  // Wide glowing outer blade trail
  c.beginPath();
  c.arc(0, 0, r, -span, span);
  c.strokeStyle = color;
  c.lineWidth = Math.max(6, r * 0.22);
  c.stroke();
  // Mid energy crescent
  c.beginPath();
  c.arc(r * 0.04, 0, r * 0.96, -span * 0.88, span * 0.88);
  c.strokeStyle = core;
  c.lineWidth = Math.max(2.5, r * 0.08);
  c.stroke();
  // Razor white-hot leading edge
  c.beginPath();
  c.arc(r * 0.08, 0, r * 0.94, -span * 0.65, span * 0.65);
  c.strokeStyle = "#ffffff";
  c.lineWidth = 1.8;
  c.stroke();
  c.restore();
}

function starFlare(c, x, y, r, rot, color, alpha) {
  if (typeof c.beginPath !== "function" || alpha <= 0.01 || r <= 1) return;
  c.save();
  c.globalCompositeOperation = "lighter";
  c.globalAlpha *= Math.min(1, alpha);
  c.translate(x, y);
  c.rotate(rot);
  for (const [scale, fill] of [[1, color], [0.56, "#ffffff"]]) {
    const rr = r * scale, inner = rr * 0.19;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const rad = i % 2 === 0 ? rr : inner;
      const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  c.restore();
}

function skyBeam(c, x, y, width, height, color, core, alpha) {
  if (typeof c.beginPath !== "function" || alpha <= 0.01 || width <= 1) return;
  c.save();
  c.globalCompositeOperation = "lighter";
  c.globalAlpha *= Math.min(1, alpha);
  const hw = width * 0.5;
  // Outer celestial aura shaft
  c.beginPath();
  c.moveTo(x - hw * 0.72, y - height);
  c.lineTo(x + hw * 0.72, y - height);
  c.lineTo(x + hw, y);
  c.lineTo(x - hw, y);
  c.closePath();
  c.fillStyle = color;
  c.fill();
  // Inner incandescent core column
  const cw = hw * 0.36;
  c.beginPath();
  c.moveTo(x - cw, y - height);
  c.lineTo(x + cw, y - height);
  c.lineTo(x + cw * 1.25, y);
  c.lineTo(x - cw * 1.25, y);
  c.closePath();
  c.fillStyle = core;
  c.fill();
  // Ground impact bloom
  c.beginPath();
  c.ellipse(x, y, width * 0.95, width * 0.42, 0, 0, TAU);
  c.fillStyle = color;
  c.fill();
  c.restore();
}

function forkArc(c, x1, y1, x2, y2, seed, color, core, alpha) {
  if (typeof c.beginPath !== "function" || alpha <= 0.01) return;
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const pts = [{ x: x1, y: y1 }];
  for (let i = 1; i < 8; i++) {
    const u = i / 8;
    const jitter = Math.sin(seed * 19 + i * 4.7) * Math.min(20, len * 0.14) * Math.sin(u * Math.PI);
    pts.push({ x: x1 + dx * u + nx * jitter, y: y1 + dy * u + ny * jitter });
  }
  pts.push({ x: x2, y: y2 });
  c.save();
  c.globalCompositeOperation = "lighter";
  c.globalAlpha *= Math.min(1, alpha);
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
  c.strokeStyle = color;
  c.lineWidth = 7.5;
  c.stroke();
  c.strokeStyle = core;
  c.lineWidth = 2.6;
  c.stroke();
  c.strokeStyle = "#ffffff";
  c.lineWidth = 1.2;
  c.stroke();
  // Two crisp forked side branches
  for (const idx of [2, 5]) {
    const b = pts[idx], dir = idx === 2 ? 1 : -1;
    const bx = b.x + dx * 0.16 + nx * dir * 18, by = b.y + dy * 0.16 + ny * dir * 18;
    c.beginPath();
    c.moveTo(b.x, b.y);
    c.lineTo((b.x + bx) * 0.5 + nx * dir * 5, (b.y + by) * 0.5 + ny * dir * 5);
    c.lineTo(bx, by);
    c.strokeStyle = color;
    c.lineWidth = 2.4;
    c.stroke();
    c.strokeStyle = "#ffffff";
    c.lineWidth = 0.9;
    c.stroke();
  }
  c.restore();
}

function spearCone(c, x, y, len, halfW, angle, color, core, alpha) {
  if (typeof c.beginPath !== "function" || alpha <= 0.01 || len <= 2) return;
  c.save();
  c.globalCompositeOperation = "lighter";
  c.globalAlpha *= Math.min(1, alpha);
  c.translate(x, y);
  c.rotate(angle);
  // Outer tapered flame-lance shock cone
  c.beginPath();
  c.moveTo(-len * 0.55, 0);
  c.lineTo(len * 0.1, -halfW);
  c.lineTo(len * 0.52, 0);
  c.lineTo(len * 0.1, halfW);
  c.closePath();
  c.fillStyle = color;
  c.fill();
  // Inner razor spear core
  c.beginPath();
  c.moveTo(-len * 0.42, 0);
  c.lineTo(len * 0.15, -halfW * 0.38);
  c.lineTo(len * 0.56, 0);
  c.lineTo(len * 0.15, halfW * 0.38);
  c.closePath();
  c.fillStyle = core;
  c.fill();
  // Twin tilted sonic Mach rings piercing the air
  for (const [ox, ry, w] of [[-len * 0.12, halfW * 1.15, 2.4], [len * 0.18, halfW * 0.85, 1.8]]) {
    c.beginPath();
    c.ellipse(ox, 0, Math.max(3, halfW * 0.28), ry, 0, 0, TAU);
    c.strokeStyle = core;
    c.lineWidth = w;
    c.stroke();
  }
  c.restore();
}

export function drawCastEcho(v, f, t) {
  if (t >= 1) return;
  const c = v.ctx;
  const p = v.pos(f.x, f.y), a = f.angle || 0;
  const q = v.pos(f.tx ?? f.x + Math.cos(a) * 100, f.ty ?? f.y + Math.sin(a) * 100);
  const ids = { sword: ["cleave", "orbit", "meteor"], thunder: ["chain", "storm", "judgment"], spear: ["thrust", "spin", "dragon"] };
  const id = f.spell || ids[f.style]?.[f.index];
  const phase = (start, length = 0.4) => { const n = (t - start) / length; return n >= 0 && n <= 1 ? n : null; };
  const stamp = (i, x, y, w, h, angle, opacity, additive = true) => spellStamp(v, i, x, y, w, h, angle, opacity, additive);
  const echo = (x, y, opacity) => v.atlas("heroes", f.hero + 3, 4, 256, 320, x, y, 100, Math.cos(a) >= 0, opacity);
  const land = (x, y, n, size = 180, ringColor = "#9bf8d099", coreColor = "#effff7") => {
    const fade = Math.sin(n * Math.PI);
    stamp(3, x, y, size * (0.62 + n * 0.52), size * (0.37 + n * 0.2), 0, fade * 0.88, true);
    shockRing(c, x, y, size * (0.28 + n * 0.34), size * (0.14 + n * 0.17), ringColor, coreColor, 3.2 * (1 - n * 0.5), fade * 0.85);
    if (n < 0.65) starFlare(c, x, y - 6, size * 0.17 * (1 - n), n * 1.4, ringColor, fade * 0.85);
  };
  const blade = (x, y, size, angle, opacity) => {
    const img = v.assets.cloudwakeIcons; if (!img?.width || opacity <= 0.01) return;
    c.save(); c.globalCompositeOperation = "lighter"; c.translate(x, y);
    c.rotate(swordSpriteRotation(angle)); c.globalAlpha *= Math.min(1, opacity);
    c.drawImage(img, 0, 0, 256, 256, -size / 2, -size / 2, size, size); c.restore();
  };

  // Every spell has its own Cocos additive path, rune language, and impact burst.
  if (id === "cleave") {
    for (let i = 0; i < 3; i++) {
      const n = phase(0.03 + i * 0.11, 0.54); if (n === null) continue;
      const yaw = a + (i - 1) * 0.38, r = 24 + n * 112, fade = Math.sin(n * Math.PI);
      const sx = p.x + Math.cos(yaw) * r, sy = p.y - 32 + Math.sin(yaw) * r * 0.7;
      crescentSlash(c, sx, sy, 34 + n * 24, yaw, 0.92, "#6cf5c088", "#d6ffef", fade * 0.92);
      stamp(0, sx, sy, 152 + n * 42, 102, yaw + (i - 1) * 0.24, fade * 0.9);
    }
    if (t > 0.62) land(p.x + Math.cos(a) * 90, p.y + Math.sin(a) * 52, (t - 0.62) / 0.38, 152, "#7ef5c6aa", "#eafff5");
  } else if (id === "orbit") {
    const op = Math.sin(t * Math.PI), r = 48 + op * 42, sweep = Math.PI * 2.1;
    const radial = 42 * Math.PI * Math.cos(t * Math.PI), tangent = r * sweep;
    runeArray(c, p.x, p.y + 4, 88 + op * 26, 44 + op * 13, t * 2.2, 6, "#66f0bc88", "#e8fff6", op * 0.88);
    shockRing(c, p.x, p.y - 18, r, r * 0.57, "#82f7ca66", "#f0fff8", 2.4, op * 0.7);
    for (let i = 0; i < 6; i++) {
      const yaw = (i * Math.PI) / 3 + t * sweep, cos = Math.cos(yaw), sin = Math.sin(yaw);
      const heading = Math.atan2((radial * sin + tangent * cos) * 0.57, radial * cos - tangent * sin);
      const bx = p.x + cos * r, by = p.y - 20 + sin * r * 0.57;
      blade(bx, by, 64, heading, op);
      starFlare(c, bx, by, 10, t * 5 + i, "#a8ffdfaa", op * 0.72);
    }
    stamp(0, p.x, p.y - 20, 218, 116, t * 2.8, op * 0.68);
    stamp(3, p.x, p.y + 4, 198, 96, 0, op * 0.62);
  } else if (id === "meteor") {
    const castFade = Math.max(0, 1 - t * 1.5);
    stamp(0, p.x, p.y - 46, 175, 138, a, castFade);
    echo(p.x - 20, p.y - 25, Math.sin(t * Math.PI) * 0.16);
    runeArray(c, q.x, q.y + 4, 96, 48, t * 1.8, 6, "#a6ffcb80", "#f4ffe4", Math.sin(t * Math.PI) * 0.78);
    for (let i = 0; i < 3; i++) {
      const n = phase(0.12 + i * 0.18, 0.44); if (n === null) continue;
      const x = q.x + (i - 1) * 50, y = q.y + Math.abs(i - 1) * 14, fade = Math.sin(n * Math.PI);
      skyBeam(c, x, y, 28 + n * 18, 235, "#74f2be44", "#f4ffdfaa", fade * 0.82);
      blade(x, y - 148 * (1 - n) - 30, 152, Math.PI / 2, fade);
      stamp(0, x, y - 88 * (1 - n) - 24, 98, 165, Math.PI / 2, fade * 0.88);
      if (n > 0.44) land(x, y, (n - 0.44) / 0.56, 184, "#9ef7c4aa", "#fcffe8");
    }
  } else if (id === "chain") {
    const boltFade = Math.sin(t * Math.PI);
    forkArc(c, p.x, p.y - 28, q.x, q.y - 24, t * 11, "#a770ff99", "#ebd6ff", boltFade * 0.92);
    for (let i = 0; i < 4; i++) {
      const n = phase(i * 0.13, 0.38); if (n === null) continue;
      const r = (i + 1) / 4, x = p.x + (q.x - p.x) * r, y = p.y + (q.y - p.y) * r - 22;
      const fade = Math.sin(n * Math.PI);
      stamp(2, x, y, 98 + n * 52, 150, a + (i % 2 ? 0.3 : -0.3), fade * 0.92);
      starFlare(c, x, y, 16 + n * 8, t * 7 + i, "#c89effaa", fade * 0.85);
    }
    if (t > 0.58) {
      const n = (t - 0.58) / 0.42, fade = Math.sin(n * Math.PI);
      stamp(2, q.x, q.y - 34, 162, 194, t * 0.35, fade);
      shockRing(c, q.x, q.y, 26 + n * 58, 14 + n * 30, "#b985ffaa", "#f6ecff", 3, fade * 0.9);
      starFlare(c, q.x, q.y - 20, 32 * (1 - n * 0.4), t * 4, "#d9b5ffaa", fade);
    }
  } else if (id === "storm") {
    const op = Math.sin(t * Math.PI);
    stamp(2, p.x, p.y - 40, 96, 134, 0, op * 0.6);
    runeArray(c, q.x, q.y + 8, 112, 54, -t * 2.4, 4, "#a672ff88", "#efe0ff", op * 0.9);
    shockRing(c, q.x, q.y + 8, 80 + op * 28, 38 + op * 14, "#c594ff77", "#ffffff", 2.2, op * 0.72);
    for (let i = 0; i < 4; i++) {
      const yaw = (i * Math.PI) / 2 + t * 1.9, r = 48 + op * 36;
      const sx = q.x + Math.cos(yaw) * r, sy = q.y - 14 + Math.sin(yaw) * r * 0.55;
      stamp(2, sx, sy, 92, 120, yaw, op * 0.84);
      if (i % 2 === 0) forkArc(c, sx, sy - 46, q.x, q.y + 4, t * 9 + i, "#ad78ff88", "#efe0ff", op * 0.78);
    }
    stamp(3, q.x, q.y + 12, 248, 114, 0, op * 0.68);
  } else if (id === "judgment") {
    const op = Math.sin(t * Math.PI);
    stamp(2, p.x, p.y - 50, 142, 186, 0, Math.max(0, 1 - t * 1.3));
    runeArray(c, q.x, q.y + 4, 126, 62, t * 1.7, 8, "#b780ff99", "#f8eeff", op * 0.92);
    for (let i = 0; i < 9; i++) {
      const n = phase(0.04 + i * 0.075, 0.26); if (n === null) continue;
      const yaw = i * 2.4, r = i === 8 ? 0 : 32 + i * 7.5;
      const x = q.x + Math.cos(yaw) * r, y = q.y + Math.sin(yaw) * r * 0.55, fade = Math.sin(n * Math.PI);
      skyBeam(c, x, y, i === 8 ? 44 : 22, 250, "#9e66ff55", "#f7eaffcc", fade * 0.88);
      forkArc(c, x + (i % 2 ? -14 : 14), y - 220, x, y - 4, t * 13 + i, "#ba88ffaa", "#ffffff", fade * 0.92);
      stamp(2, x, y - 92 * (1 - n) - 40, 108, 198, 0, fade);
      if (n > 0.36) land(x, y, (n - 0.36) / 0.64, 124, "#be8bffaa", "#ffffff");
    }
    if (t > 0.72) land(q.x, q.y, (t - 0.72) / 0.28, 286, "#c692ffbb", "#ffffff");
  } else if (id === "thrust") {
    for (let i = 0; i < 3; i++) {
      const n = phase(0.02 + i * 0.13, 0.45); if (n === null) continue;
      const r = 18 + n * 138, fade = Math.sin(n * Math.PI);
      const x = p.x + Math.cos(a) * r, y = p.y - 30 + Math.sin(a) * r * 0.7;
      spearCone(c, x, y, 168 + n * 58, 26 * (1 - n * 0.32), a, "#ff9d4f77", "#fff2cc", fade * 0.95);
      stamp(1, x, y, 238, 78, a, fade * 0.92);
      if (i < 2) echo(x - Math.cos(a) * 35, y + 24, fade * 0.2);
    }
    if (t > 0.65) land(p.x + Math.cos(a) * 145, p.y + Math.sin(a) * 92, (t - 0.65) / 0.35, 182, "#ffb366aa", "#fff5d4");
  } else if (id === "spin") {
    const op = Math.sin(t * Math.PI), yaw = t * Math.PI * 3.2;
    shockRing(c, p.x, p.y + 4, 88 + op * 32, 46 + op * 16, "#ff964f88", "#fff0c4", 3.4, op * 0.85);
    runeArray(c, p.x, p.y + 6, 78 + op * 18, 38 + op * 10, -yaw * 0.5, 4, "#ffaf6377", "#fff6d6", op * 0.68);
    for (let i = 0; i < 2; i++) {
      const r = yaw + i * Math.PI;
      crescentSlash(c, p.x, p.y - 24, 64 + op * 24, r, 1.35, "#ff8b4288", "#ffe9b0", op * 0.94);
      stamp(1, p.x + Math.cos(r) * 32, p.y - 24 + Math.sin(r) * 20, 218, 114, r, op * 0.92);
    }
    stamp(3, p.x, p.y + 6, 218, 108, 0, op * 0.76);
    echo(p.x + Math.sin(yaw) * 24, p.y - 8, op * 0.16);
  } else if (id === "dragon") {
    for (let i = 0; i < 3; i++) {
      const n = phase(0.04 + i * 0.16, 0.5); if (n === null) continue;
      const r = 30 + n * 160, side = (i - 1) * 30, fade = Math.sin(n * Math.PI);
      const x = p.x + Math.cos(a) * r - Math.sin(a) * side;
      const y = p.y - 36 + Math.sin(a) * r * 0.6 + Math.cos(a) * side * 0.65;
      const heading = a + (i - 1) * 0.12;
      // Undulating additive golden dragon ribbon trailing behind the surge head
      if (typeof c.beginPath === "function") {
        c.save();
        c.globalCompositeOperation = "lighter";
        c.globalAlpha *= fade * 0.9;
        c.translate(x, y);
        c.rotate(heading);
        c.lineCap = "round";
        c.beginPath();
        for (let s = 0; s <= 10; s++) {
          const px = -110 + s * 16, py = Math.sin(s * 0.85 - t * 18 + i * 2) * (12 + (10 - s) * 0.6);
          if (s === 0) c.moveTo(px, py); else c.lineTo(px, py);
        }
        c.strokeStyle = "#ff914288";
        c.lineWidth = 18;
        c.stroke();
        c.strokeStyle = "#ffe59e";
        c.lineWidth = 6.5;
        c.stroke();
        c.strokeStyle = "#ffffff";
        c.lineWidth = 2.2;
        c.stroke();
        c.restore();
      }
      starFlare(c, x + Math.cos(heading) * 52, y + Math.sin(heading) * 34, 24 * fade, t * 6 + i, "#ffc566bb", fade);
      stamp(1, x, y, 252, 110, heading, fade * 0.92);
      echo(x - Math.cos(a) * 35, y + 20, fade * 0.18);
    }
    if (t > 0.64) land(p.x + Math.cos(a) * 126, p.y + Math.sin(a) * 78, (t - 0.64) / 0.36, 265, "#ffab55bb", "#fff7d9");
  }
}
