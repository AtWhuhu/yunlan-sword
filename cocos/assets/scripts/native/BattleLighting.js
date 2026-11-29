export const SUN = { x: .82, y: -.57 };

export function projectShadow(points, foot) {
  return points.map(p => {
    const height = foot.y - p.y;
    return { x: p.x - SUN.x * height, y: foot.y - SUN.y * height };
  });
}

export function skillLights(game, project, qualityColor, width, height, limit) {
  const lights = [];
  const add = (x, y, z, radius, color, intensity) => {
    const p = project(x, y);
    if (intensity > .015 && p.x >= -radius && p.x <= width + radius &&
        p.y >= -radius && p.y <= height + radius) {
      lights.push({ p, emitter: project(x, y, z), radius, color, intensity });
    }
  };
  if (game.swordIntent > 0) {
    const intent = game.swordIntent;
    add(game.player.x, game.player.y, 16, 64 + 32 * intent, '#ffe297', .28 * intent);
  }
  for (const f of game.effects) {
    const life = Math.max(0, Math.min(1, f.life / f.max));
    const color = f.type === 'castEcho' ? game.cls.color :
      (f.color !== game.cls.color && f.color) || qualityColor(f.tier) || game.cls.color;
    if (f.type === 'castEcho') {
      add(f.x, f.y, 30, 115, color, .78 * life);
    } else if (['lightning', 'slash', 'spin', 'thrust', 'meteor', 'judgment', 'seal'].includes(f.type)) {
      add(f.tx ?? f.x, f.ty ?? f.y, f.type === 'judgment' ? 52 : 20,
        Math.min(160, 55 + (f.r || 80) * .35), color, .46 * life);
    }
  }
  for (const a of game.areas) {
    add(a.x, a.y, 15, Math.min(155, a.r * .6 + 25), qualityColor(a.tier) || game.cls.color,
      .2 + .045 * Math.sin(game.visualTime * 8));
  }
  for (const shot of game.projectiles) {
    if (shot.delay > 0 || shot.owner !== 'hero' || shot.tier === undefined) continue;
    const radius = shot.boosted ? Math.min(110, 56 + (shot.width ?? 29) * .62) : 53;
    add(shot.x, shot.y, 25, radius, qualityColor(shot.tier) || game.cls.color, shot.boosted ? .34 : .19);
  }
  return lights.sort((a,b) => b.intensity - a.intensity).slice(0,limit);
}
