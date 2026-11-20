// Original painted spell textures. These poses are visual only: they never move
// the collision body, add damage, lock movement, or alter automatic targeting.
export function spellStamp(v, index, x, y, width, height = width, angle = 0, alpha = 1) {
  const img = v.assets.cloudwakeSpells;
  if (!img?.width) return;
  const c = v.ctx, cell = img.width / 2;
  c.save(); c.translate(x, y); c.rotate(angle); c.globalAlpha *= alpha;
  c.drawImage(img, index % 2 * cell, Math.floor(index / 2) * cell,
    cell, cell, -width / 2, -height / 2, width, height);
  c.restore();
}

export function castLift(time, cast) {
  if (!cast) return 0;
  const t = (time - cast.at) / 1.05;
  return t > 0 && t < .78 ? Math.sin(t / .78 * Math.PI) * (cast.index === 2 ? 36 : 17) : 0;
}

export function drawCastEcho(v, f, t) {
  if(t>=1)return;
  const p = v.pos(f.x, f.y), a = f.angle || 0;
  const index = f.style === "thunder" ? 2 : f.style === "spear" ? 1 : 0;
  const strength = f.index === 2 ? 1.2 : .85;
  // Three staggered brush echoes, then a low ground-level resolving burst.
  for (let i = 0; i < 3; i++) {
    const phase = (t - .05 - i * .19) / .37;
    if (phase < 0 || phase > 1) continue;
    const shift = 25 + i * 24;
    const x = p.x + Math.cos(a) * shift, y = p.y - 34 + Math.sin(a) * shift * .58 - i * 9;
    spellStamp(v, index, x, y, (172 + phase * 48) * strength,
      (135 + phase * 32) * strength, a + (i % 2 ? -.6 : .5), Math.sin(phase * Math.PI));
    if (f.style !== "thunder") v.atlas("heroes", f.hero + 3, 4, 256, 320,
      x - Math.cos(a) * 20, y + 26 - Math.sin(phase * Math.PI) * 22,
      100, Math.cos(a) >= 0, .16 * Math.sin(phase * Math.PI));
  }
  if (t > .65) {
    const phase = (t - .65) / .35;
    spellStamp(v, 3, p.x + Math.cos(a) * 57, p.y + Math.sin(a) * 30,
      (120 + phase * 120) * strength, (75 + phase * 65) * strength,
      0, Math.sin(phase * Math.PI));
  }
}
