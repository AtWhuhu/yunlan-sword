export const SUN = { x: .82, y: -.57 };

export function projectShadow(points, foot) {
  return points.map(p => {
    const height = foot.y - p.y;
    return { x: p.x - SUN.x * height, y: foot.y - SUN.y * height };
  });
}

export function skillLights(game, project, qualityColor, width, height, limit) {
  const lights = [];
  const add = (x, y, z, radius, color, intensity, offsetX = 0) => {
    const p = project(x, y);
    p.x += offsetX;
    if (intensity > .015 && p.x >= -radius && p.x <= width + radius &&
        p.y >= -radius && p.y <= height + radius) {
      const emitter = project(x, y, z);
      emitter.x += offsetX;
      lights.push({ p, emitter, radius, color, intensity });
    }
  };
  if (game.swordIntent > 0) {
    const intent = game.swordIntent;
    add(game.player.x, game.player.y, 16, 64 + 32 * intent, '#ffe297', .28 * intent);
  }
  if (game.stage.type === 'escort') {
    const boat = game.world.objects.find(o => o.type === 'escort');
    if (boat) {
      const hit = boat.hitFlash > 0;
      add(boat.x, boat.y, 9, 69, hit ? '#ff9a86' : '#ffd4ac', hit ? .33 : .24, 47);
    }
  }
  const spellColor = {
    cleave: '#88ffd4',
    orbit: '#96ffe0',
    meteor: '#c4ffb8',
    chain: '#c996ff',
    storm: '#b882ff',
    judgment: '#d7a8ff',
    thrust: '#ffc078',
    spin: '#ffa35c',
    dragon: '#ffb963',
  };
  for (const f of game.effects) {
    const life = Math.max(0, Math.min(1, f.life / f.max));
    const color = f.type === 'castEcho'
      ? (spellColor[f.spell] || game.cls.color)
      : (f.color !== game.cls.color && f.color) || qualityColor(f.tier) || game.cls.color;
    if (f.type === 'castEcho') {
      const ranged = ['meteor', 'storm', 'judgment', 'chain'].includes(f.spell) &&
        Number.isFinite(f.tx) && Number.isFinite(f.ty);
      const lx = ranged ? (f.x * .3 + f.tx * .7) : f.x;
      const ly = ranged ? (f.y * .3 + f.ty * .7) : f.y;
      const flicker = f.style === 'thunder' ? (.88 + .12 * Math.sin(game.visualTime * 42)) : 1;
      const radius = f.index === 2 ? 152 : f.index === 1 ? 132 : 118;
      add(lx, ly, f.spell === 'judgment' || f.spell === 'meteor' ? 46 : 30,
        radius, color, .84 * life * flicker);
    } else if (['lightning', 'slash', 'spin', 'thrust', 'meteor', 'judgment', 'seal'].includes(f.type)) {
      const flicker = f.type === 'lightning' || f.type === 'judgment'
        ? (.86 + .14 * Math.sin(game.visualTime * 48)) : 1;
      add(f.tx ?? f.x, f.ty ?? f.y, f.type === 'judgment' ? 54 : 22,
        Math.min(172, 62 + (f.r || 80) * .38), color, .54 * life * flicker);
    }
  }
  for (const a of game.areas) {
    const areaColor = a.kind === 'storm' ? '#c292ff' : a.kind === 'orbit' ? '#8cffd0' : (qualityColor(a.tier) || game.cls.color);
    add(a.x, a.y, 16, Math.min(165, a.r * .65 + 28), areaColor,
      .24 + .06 * Math.sin(game.visualTime * 9));
  }
  for (const shot of game.projectiles) {
    if (shot.delay > 0 || shot.owner !== 'hero' || shot.tier === undefined) continue;
    const radius = shot.kind === 'dragon' ? 124 : shot.boosted ? Math.min(115, 58 + (shot.width ?? 29) * .64) : 54;
    const shotColor = shot.kind === 'dragon' ? '#ffb55e' : (qualityColor(shot.tier) || game.cls.color);
    add(shot.x, shot.y, 26, radius, shotColor, shot.boosted ? .38 : .21);
  }
  return lights.sort((a,b) => b.intensity - a.intensity).slice(0,limit);
}
