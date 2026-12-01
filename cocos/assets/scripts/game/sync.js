// Retained-mode battlefield diff/sync logic. Pure JS with injected deps (D),
// so node:test can exercise it without Cocos. The native layer only READS game
// state here — nothing in this file mutates the simulation.
//
// Descriptors are produced in screen coordinates (x right, y down, origin
// top-left of the logical 432-wide viewport) matching src/scene.js's pos().
// BattleLayer turns them into persistent nodes.

const TAU = Math.PI * 2;

export function actorKey(kind, ref) {
  return kind + ':' + (ref.id ?? ref.uid ?? ref.type ?? 'x');
}

// Y-sorted actor list in the same order src/scene.js worldScene() draws.
export function collectActors(g) {
  const list = [];
  for (const p of g.world.props) list.push({ id: actorKey('prop', p), kind: 'prop', y: p.y, ref: p });
  for (const o of g.world.objects) list.push({ id: actorKey('object', o), kind: 'object', y: o.y, ref: o });
  for (const e of g.enemies) list.push({ id: actorKey('enemy', e), kind: 'enemy', y: e.y, ref: e });
  for (const e of g.corpses) list.push({ id: actorKey('enemy', e), kind: 'enemy', y: e.y, ref: e });
  if (g.petActor) list.push({ id: actorKey('pet', g.petActor), kind: 'pet', y: g.petActor.y, ref: g.petActor });
  list.push({ id: 'hero', kind: 'hero', y: g.player.y, ref: g.player });
  list.sort((a, b) => a.y - b.y);
  return list;
}

// Diff a live pool (Set of keys) against the desired ids.
export function diffKeys(live, desired) {
  const want = new Set(desired);
  const enter = desired.filter(id => !live.has(id));
  const exit = Array.from(live).filter(id => !want.has(id));
  return { enter, exit };
}

// Minimal setSiblingIndex operations: nodes whose current index already matches
// the desired order are left untouched.
export function siblingOps(currentIds, desiredIds) {
  const ops = [];
  for (let i = 0; i < desiredIds.length; i++)
    if (currentIds[i] !== desiredIds[i]) ops.push({ id: desiredIds[i], index: i });
  return ops;
}

export function enemySize(e) {
  return e.boss ? 152 : e.elite ? 96 : e.skin === 2 ? 62 : 50;
}

const ICON_INDEX = {
  weapon: 0, sword: 0, cleave: 0, thrust: 0, robe: 1, crown: 2, boots: 3, ring: 4,
  charm: 5, coins: 6, crystal: 7, flight: 8, pet: 9, mind: 10, forge: 11,
  story: 12, potion: 13, map: 14, orbit: 15, storm: 15, spin: 15,
};

// gearIcon() → atlas descriptor. Outline atlases offset the cell by tier,
// exactly like drawSpriteOutline (128px cells, 3 columns of tiers, 2 rows).
export function iconFor(slot, x, y, size, color, tier, D) {
  const icon = { x, y, size, tier, image: null, index: 0, cols: 4, rows: 4, outline: null, ocols: 4, orows: 4 };
  if (slot === 'gem') {
    const gemIndex = Object.values(D.GEM_TYPES).findIndex(gem =>
      gem.color.toLowerCase() === String(color).toLowerCase());
    if (gemIndex >= 0) {
      icon.image = 'cloudwakeGems'; icon.index = gemIndex; icon.cols = icon.rows = 2;
      icon.outline = 'cloudwakeGemOutlines'; icon.ocols = icon.orows = 2;
      return icon;
    }
  }
  const skillIndex = { cleave: 0, orbit: 1, meteor: 2, chain: 3, thunder: 3, storm: 4,
    judgment: 5, thrust: 6, spin: 7, dragon: 8 }[slot];
  if (skillIndex !== undefined) {
    icon.image = 'cloudwakeSkills'; icon.index = skillIndex; icon.cols = icon.rows = 3;
    icon.outline = 'cloudwakeSkillOutlines'; icon.ocols = icon.orows = 3;
    return icon;
  }
  const index = ICON_INDEX[slot];
  if (index !== undefined) {
    icon.image = 'cloudwakeIcons'; icon.index = index;
    icon.outline = 'cloudwakeIconOutlines';
    return icon;
  }
  return null;
}

function atlasSprite(image, index, cols, sw, sh, x, y, height, flip = false, alpha = 1, squash = 1, sway = false) {
  return { image, index, cols, sw, sh, x, y, h: height, flip, alpha, squash, sway };
}

function ring(d, x, y, rx, ry, stroke, fill = null, width = 2) {
  d.rings.push({ x, y, rx, ry, stroke, fill, width });
}
function label(d, x, y, text, size, color, weight = '400', align = 'center') {
  d.labels.push({ x, y, text: String(text), size, color, weight, align });
}
function bar(d, x, y, w, h, value, color, bg = '#0e141dc9') {
  d.bars.push({ x, y, w, h, v: Math.max(0, Math.min(1, value)), fill: color, bg });
}
function line(d, x1, y1, x2, y2, w, color) {
  d.lines.push({ x1, y1, x2, y2, w, color });
}

function blank(key, kind, y) {
  return { key, kind, y, sprite: null, shadow: null, rings: [], bars: [], labels: [],
    lines: [], icons: [], beams: [], glows: [], rects: [], badges: [] };
}

function describeHero(g, pos, D) {
  const d = blank('hero', 'hero', g.player.y);
  const p = pos(g.player.x, g.player.y);
  const moving = Math.hypot(g.move.x, g.move.y) > 0.1 || g.moveTarget;
  const bob = moving ? Math.abs(Math.sin(g.player.step)) * 4.5 : Math.sin(g.visualTime * 2) * 1;
  const flight = D.mountedFlight(g.profile);
  d.shadow = { x: p.x, y: p.y + 2, rx: 19, alpha: 0.4 };
  d.castShadow = true;
  if (flight) {
    const angle = Math.atan2(Math.sin(g.facing) * D.GROUND.sy, Math.cos(g.facing) * D.GROUND.sx);
    d.icons.push({ image: 'cloudwakeGrowth', index: { leaf: 0, ember: 1, stone: 2 }[g.profile.progression.flight] ?? 0,
      cols: 3, x: p.x, y: p.y - 4 + Math.sin(g.visualTime * 3) * 2, size: 84, angle,
      outline: 'cloudwakeGrowthOutlines', tier: 4 });
  }
  ring(d, p.x, p.y, 24, 11, '#d6f2c48c', '#a2e5bf12');
  if (g.swordIntent > 0) {
    const intent = g.swordIntent;
    ring(d, p.x, p.y, 26 + intent * 8, 12 + intent * 3.5,
      `rgba(255,226,151,${(intent * 0.86).toFixed(3)})`, `rgba(255,202,128,${(intent * 0.18).toFixed(3)})`, 1 + intent * 2);
  }
  if (g.player.shield > 0) ring(d, p.x, p.y - 34, 33, 45, '#f4d696a9', '#ffe2a91a', 2);
  const pose = g.attackAnim > 0.3 ? 3 : g.attackAnim > 0.07 ? 1 : Math.sin(g.facing) < -0.35 ? 2 : 0;
  let alpha = g.player.invincible > 0.5 || g.player.dodge > 0 ? 0.68 : 1;
  if (g.flash > 0) alpha = 0.68;
  d.sprite = atlasSprite('heroes', g.cls.hero + pose, 4, 256, 320, p.x,
    p.y - 2 - bob - Math.min(D.castLift(g.visualTime, g.castVisual), Math.max(0, p.y - 270)) - (flight ? 7 : 0),
    88, pose === 3 ? Math.cos(g.facing) >= 0 : Math.cos(g.facing) < 0, alpha,
    moving ? 1 + Math.sin(g.player.step * 2) * 0.015 : 1, true);
  const weapon = g.profile.inventory.find(i => i.uid === g.profile.equipped.weapon);
  if (weapon) d.glows.push({ x: p.x + Math.cos(g.facing) * 19, y: p.y - 38 + Math.sin(g.facing) * 7,
    r: 23, color: D.QUALITY[weapon.tier]?.color || '#ffffff', alpha: 0.5 });
  if (g.profile.classId === 'sword')
    for (let i = 0; i < 2; i++) {
      const a = g.visualTime * 1.9 + i * Math.PI;
      d.icons.push({ image: 'cloudwakeIcons', index: 0, cols: 4,
        x: p.x + Math.cos(a) * 26, y: p.y - 36 + Math.sin(a) * 9, size: 17, angle: a - 0.8,
        outline: 'cloudwakeIconOutlines', tier: -1 });
    }
  bar(d, p.x - 18, p.y + 8, 36, 4, g.player.hp / g.stats.hp, '#b9b6ef');
  const title = D.TITLES.find(t => t.id === g.profile.progression?.title);
  if (title) label(d, p.x, p.y - 80, title.name, 9, '#efdba0');
  return d;
}

function describeEnemy(g, e, pos, D) {
  const dead = e.hp <= 0;
  const size = Math.round(enemySize(e) * 0.84);
  const d = blank(actorKey('enemy', e), 'enemy', e.y);
  const p = pos(e.x, e.y);
  if (p.x < -120 || p.x > 432 + 120 || p.y < -20 || p.y > 2000) { d.culled = true; return d; }
  const bob = dead ? 0 : Math.abs(Math.sin(g.visualTime * 5 + e.id)) * (e.boss ? 2 : 3.5);
  const maxLife = e.max || 0.48;
  const deadAge = dead ? Math.max(0, Math.min(1, 1 - e.life / maxLife)) : 0;
  // Slain monsters stay opaque during the initial recoil punch (0..0.28), then snap-shrink into the bursting cloud.
  const alpha = dead
    ? (deadAge < 0.28 ? 1 : Math.max(0, 1 - (deadAge - 0.28) / 0.26))
    : 1;
  const liftZ = dead ? Math.max(0, e.z || 0) : 0;
  const hitPop = !dead && e.hitPop > 0 ? Math.min(1, e.hitPop / 0.18) : 0;
  const hitAng = e.lastHitAngle ?? 0;
  const recoilX = hitPop > 0
    ? Math.cos(hitAng) * hitPop * 8.5 + Math.sin(g.visualTime * 130 + e.id) * hitPop * 3.5
    : dead && deadAge < 0.22
      ? Math.sin(g.visualTime * 140 + e.id) * (1 - deadAge / 0.22) * 4.5
      : 0;
  const recoilY = hitPop > 0 ? Math.sin(hitAng) * hitPop * 4.5 : 0;
  const squash = dead
    ? (deadAge < 0.28 ? 0.76 + (deadAge / 0.28) * 0.18 : Math.max(0.25, 0.94 - (deadAge - 0.28) * 2.1))
    : hitPop > 0
      ? 1 - hitPop * 0.28
      : 1;
  const shadowScale = dead ? Math.max(0, alpha * Math.max(0.4, 1 - liftZ / 110)) : 1;
  d.shadow = { x: p.x, y: p.y, rx: size * 0.24 * shadowScale, alpha: 0.25 * alpha };
  d.castShadow = !dead || alpha > 0.15;
  if (!dead && e.aggro === 'idle' && g.nearest(400)?.id === e.id)
    ring(d, p.x, p.y, (e.boss ? 450 : e.elite ? 310 : e.skin === 3 ? 240 : 185) * D.GROUND.sx,
      (e.boss ? 450 : e.elite ? 310 : e.skin === 3 ? 240 : 185) * D.GROUND.sy, '#dccb8144', '#bbae6510');
  if (!dead && e.aggro === 'return') label(d, p.x, p.y - size - 16, '回巢', 10, '#bdd4d1');
  else if (!dead && e.alert > 0) label(d, p.x, p.y - size - 17, '!', 16, '#ffbc83', '700');
  else if (!dead && e.aggro === 'idle' && !e.elite && !e.boss)
    d.glows.push({ x: p.x, y: p.y - size + 3, r: 2.2, color: '#acbeb3', alpha: 0.9 });
  const boat = !dead && g.stage.type === 'escort'
    ? g.world.objects.find(o => o.type === 'escort') : null;
  const hittingBoat = !!boat && (D.range(e, boat) < 72 || (e.escortHit || 0) > 0);
  if (hittingBoat) ring(d, p.x, p.y, (e.radius + 10) * D.GROUND.sx, (e.radius + 10) * D.GROUND.sy, '#ff7b6b', '#ff5a4a2a', 2.5);
  if (e.vanguard && !dead) {
    const op = D.MAP_OPENERS[e.vanguardRegion ?? g.stage.region], vc = op?.color || '#efb09b';
    ring(d, p.x, p.y, (e.radius + 8) * D.GROUND.sx, (e.radius + 8) * D.GROUND.sy, vc + 'cc', vc + '22', 2);
  }
  if (e.boss) ring(d, p.x, p.y, (e.radius + 14) * D.GROUND.sx, (e.radius + 14) * D.GROUND.sy, '#ffcc9966', '#c7745012');
  if (!dead && e.guardFor)
    ring(d, p.x, p.y, (e.radius + 9) * D.GROUND.sx, (e.radius + 9) * D.GROUND.sy, '#ffe19b', '#b4774240', 3);
  if (e.aimShot) {
    const to = pos(e.x + Math.cos(e.aimShot.angle) * 400, e.y + Math.sin(e.aimShot.angle) * 400, 18);
    line(d, p.x, p.y - 16, to.x, to.y, 2, '#f7b4ac99');
    ring(d, p.x, p.y, 27 * D.GROUND.sx, 27 * D.GROUND.sy, '#eaa4d5', '#ce99d52a');
  }
  const args = e.boss ? ['bosses', g.stage.region, 3, 320, 320]
    : ['actors', D.enemyActorIndex(g.stage.region, e.skin, e.elite), 4, 256, 320];
  const popScale = dead && deadAge >= 0.28
    ? Math.max(0.1, 1 - (deadAge - 0.28) / 0.28)
    : hitPop > 0
      ? 1 + hitPop * 0.14
      : 1;
  const drawSize = size * popScale;
  if (alpha > 0.02) {
    d.sprite = atlasSprite(...args, p.x + recoilX, p.y + recoilY - bob - liftZ, drawSize, Math.cos(e.facing || 0) > 0, alpha, squash, !dead);
    const flashA = dead && deadAge < 0.24 ? Math.min(1, (1 - deadAge / 0.24) * 1.2) : e.flash > 0 ? Math.min(1, e.flash * 7) : 0;
    if (flashA > 0.02) d.flash = atlasSprite(...args, p.x + recoilX, p.y + recoilY - bob - liftZ, drawSize * 1.04, Math.cos(e.facing || 0) > 0, flashA);
  }
  if (!dead && !e.boss && (e.hp < e.maxHP || e.elite || e.goalId || e.guardFor || hittingBoat || e.vanguard)) {
    const vOp = e.vanguard ? D.MAP_OPENERS[e.vanguardRegion ?? g.stage.region] : null;
    bar(d, p.x - (e.elite ? 24 : 14), p.y - size + 4, e.elite ? 48 : 28, 3.5, e.hp / e.maxHP,
      hittingBoat ? '#ff7b6b' : vOp ? vOp.color : e.elite ? '#f2c17f' : '#b1d29d');
    if (hittingBoat) label(d, p.x, p.y - size - 6, '攻舟', 9, '#ff9b8e', '600');
    else if (e.vanguard && e.vanguardName) label(d, p.x, p.y - size - 6, e.vanguardName, 9, vOp?.color || '#efb09b', '600');
    else if (!e.guardFor && (e.elite || e.goalId))
      label(d, p.x, p.y - size - 6, e.goalId ? '目标守卫' : e.huntCaptain ? '督战使' : '领主', 9, '#efb09b');
    if (e.guardFor) {
      const y = Math.max(p.y - size - 32, 40);
      d.badges.push({ x: p.x - 39, y, w: 78, h: 22, fill: '#27243bee', stroke: '#ffe19b',
        text: '◆ 护阵使', textSize: 11, textColor: '#ffe19b', weight: '600' });
    }
  }
  return d;
}

function describeProp(g, prop, pos, D) {
  const d = blank(actorKey('prop', prop), 'prop', prop.y);
  const s = pos(prop.x, prop.y);
  if (s.x < -170 || s.x > 432 + 170 || s.y < -50 || s.y > 2000) { d.culled = true; return d; }
  const hero = pos(g.player.x, g.player.y);
  const propH = Math.round(prop.size * 0.84);
  const obscures = prop.y > g.player.y && Math.abs(s.x - hero.x) < propH * 0.35 && s.y - hero.y < propH * 0.7;
  d.shadow = { x: s.x, y: s.y, rx: propH * 0.28, alpha: 0.2 };
  d.sprite = atlasSprite('props', prop.type, 4, 256, 320, s.x, s.y, propH, false, obscures ? 0.32 : 1);
  return d;
}

function describeObject(g, o, pos, D, W) {
  const d = blank(actorKey('object', o), 'object', o.y);
  const p = pos(o.x, o.y);
  if (p.x < -140 || p.x > W + 140 || p.y < 30 || p.y > 2000) { d.culled = true; return d; }
  const names = {
    spring: '灵泉 · 靠近恢复', forge: '云岚工坊', portal: '六境传送阵',
    altar: o.done ? '灵灯已明' : '待净化灵灯',
    cache: `历练古匣${Number(o.id.slice(1)) + 1} · ${o.done ? '已开' : '待解封'}`,
    rift: o.done ? '裂隙已封' : '浊气裂隙', elite: o.done ? '领主已伏' : '妖灵领地',
    escort: `引路灵舟 · ${g.escortStatus(o).pct}%`,
    vanguard: `${(g.stage.opener || D.MAP_OPENERS[g.stage.region])?.stageName || '境门初战'} · 第${Math.max(1, o.waves || 1)}/3波`,
    bossGate: '灵脉禁域',
  };
  if (o.type === 'bossGate') {
    if (o.done) return d;
    ring(d, p.x, p.y, 86 * D.GROUND.sx, 86 * D.GROUND.sy, '#e8be8477', '#bb894422');
    d.sprite = atlasSprite('props', 6, 4, 256, 320, p.x, p.y, 150);
  } else if (o.type === 'escort') {
    const es = g.escortStatus(o);
    ring(d, p.x, p.y, 40 * D.GROUND.sx, 40 * D.GROUND.sy,
      es.attackers.length ? '#ff8e80cc' : '#c6f5dd99',
      es.attackers.length ? '#ff6e5a2a' : '#9cecca33');
    d.shadow = { x: p.x, y: p.y, rx: 47, alpha: 0.4 };
    d.boat = { x: p.x, y: p.y - 4, hit: o.hitFlash > 0 };
    bar(d, p.x - 30, p.y - 86, 60, 5, o.hp / o.maxHP, es.attackers.length ? '#ff8e80' : '#9cecca');
    if (es.stopped || es.attackers.length) {
      const text = es.stopped && es.attackers.length ? '离舟停航 · 被围攻'
        : es.stopped ? '离舟停航 · 靠近续行' : '受攻 · 清敌护舟';
      const c = es.stopped ? '#ffad8a' : '#ff8e80';
      const bx = D.clamp(p.x - 62, 8, W - 132);
      d.badges.push({ x: bx, y: p.y - 112, w: 124, h: 21, fill: '#142033dd', stroke: c + 'aa',
        text, textSize: 10, textColor: c, weight: '600' });
    }
  } else if (o.type === 'vanguard') {
    const op = g.stage.opener || D.MAP_OPENERS[g.stage.region], color = op?.color || '#e8be84';
    if (!o.done) {
      ring(d, p.x, p.y, (76 + Math.sin(g.visualTime * 2.4) * 4) * D.GROUND.sx,
        (76 + Math.sin(g.visualTime * 2.4) * 4) * D.GROUND.sy, color + 'aa', color + '1c', 2.4);
      d.shadow = { x: p.x, y: p.y, rx: 33, alpha: 0.23 };
      d.sprite = atlasSprite('props', 6, 4, 256, 320, p.x, p.y + 4, 118, false, o.activated ? 0.85 : 1);
    }
  } else {
    const index = { spring: 4, forge: 7, portal: 6, altar: 4, cache: 5, rift: 6, elite: 3 }[o.type];
    d.shadow = { x: p.x, y: p.y, rx: 33, alpha: 0.23 };
    d.sprite = atlasSprite('props', index, 4, 256, 320, p.x, p.y + 4, o.type === 'cache' ? 78 : 130, false, o.done ? 0.7 : 1);
    if (!o.done && ['spring', 'altar', 'portal', 'rift'].includes(o.type))
      ring(d, p.x, p.y, (57 + Math.sin(g.visualTime * 2) * 3) * D.GROUND.sx,
        (57 + Math.sin(g.visualTime * 2) * 3) * D.GROUND.sy, '#aaf9dc66');
    if (o.type === 'altar' && !o.done && o.progress > 0)
      bar(d, p.x - 36, p.y - 120, 72, 5, o.progress / D.altarHoldTime(g.stage), '#b9b6ef');
    if (o.type === 'cache') {
      const status = g.cacheStatus(o);
      ring(d, p.x, p.y, 51 * D.GROUND.sx, 51 * D.GROUND.sy, o.done ? '#a2b9a366' : '#ffe6a2bb');
      label(d, p.x, p.y - 86, status.text, 9, '#efb09b');
      bar(d, p.x - 33, p.y - 74, 66, 4, status.ratio, '#b9b6ef');
    }
    if (o.type === 'rift' && !o.done && o.progress > 0)
      bar(d, p.x - 36, p.y - 120, 72, 5, o.progress / 16, '#b9b6ef');
  }
  if (Math.abs(p.x - W / 2) < 220) {
    d.badges.push({ x: p.x - 65, y: p.y + 11, w: 130, h: 23, fill: '#092a24bb',
      text: names[o.type], textSize: 10, textColor: o.done ? '#b0b2cb' : '#efb09b' });
  }
  return d;
}

function describePet(g, pet, pos, D) {
  const d = blank(actorKey('pet', pet), 'pet', pet.y);
  const p = pos(pet.x, pet.y);
  const index = { ember: 3, moss: 4, mist: 5 }[pet.petId];
  if (index !== undefined) {
    d.icons.push({ image: 'cloudwakeGrowth', index, cols: 3,
      x: p.x, y: p.y - 3 - 12 + Math.sin(g.visualTime * 4) * 1, size: 60,
      outline: 'cloudwakeGrowthOutlines', tier: 2 + index % 4 });
    d.shadow = { x: p.x, y: p.y + 10, rx: 16, alpha: 0.3 };
  }
  return d;
}

function describeDrop(g, drop, pos, D, W, viewportHeight) {
  const d = blank(actorKey('drop', drop), 'drop', drop.y);
  const p = pos(drop.x, drop.y);
  if (p.x < -40 || p.x > W + 40 || p.y < 70 || p.y > viewportHeight) { d.culled = true; return d; }
  const bob = Math.sin(g.visualTime * 3 + drop.id) * 3;
  const color = drop.kind === 'item' ? D.QUALITY[drop.item.tier].color
    : drop.kind === 'gem' ? D.GEM_TYPES[drop.key.split(':')[0]]?.color || '#efb09b'
    : drop.kind === 'ore' ? '#c9d4c2' : '#f0c895';
  ring(d, p.x, p.y, 15, 7, color + '77', color + '33');
  if (drop.kind === 'item') {
    const tall = 43 + drop.item.tier * 15, half = 4 + drop.item.tier * 2;
    d.beams.push({ x: p.x, y: p.y, tall, half, color });
  }
  const slot = drop.kind === 'item' ? drop.item.slot
    : drop.kind === 'gem' ? 'gem' : drop.kind === 'potion' ? 'potion' : 'charm';
  const tier = drop.kind === 'item' ? drop.item.tier
    : drop.kind === 'gem' ? Math.min(5, +drop.key.split(':')[1] - 1) : -1;
  const icon = iconFor(slot, p.x, p.y - 11 - bob, drop.kind === 'item' ? 23 : 15, color, tier, D);
  if (icon) d.icons.push(icon);
  if (drop.kind === 'item' && D.range(drop, g.player) < 145) {
    d.badges.push({ x: p.x - 47, y: p.y - 42, w: 94, h: 20, fill: '#0b211ee6',
      text: `${D.QUALITY[drop.item.tier].name} ${drop.item.name}`, textSize: 9, textColor: color });
  }
  return d;
}

function describeHazard(g, h, pos, D) {
  const d = blank(actorKey('hazard', h), 'hazard', 0);
  const active = h.delay <= 0;
  const p = pos(h.x, h.y);
  const color = h.kind === 'poison' ? '#b4d67b' : h.kind === 'vortex' ? '#a5c6ff' : '#ff9a7d';
  if (h.kind === 'charge') {
    d.rects.push({ x: p.x, y: p.y, w: h.r, h: 94, angle: h.angle,
      sx: D.GROUND.sx, sy: D.GROUND.sy, anchor: 'left',
      fill: active ? '#ffbd7b99' : h.bossId ? '#ff8b6955' : '#ff8b6933',
      stroke: h.bossId ? '#ffe0ae' : '#ffb184cc' });
  } else {
    const ratio = active ? 1 : D.clamp(1 - h.delay / h.originalDelay, 0, 1);
    ring(d, p.x, p.y, h.r * D.GROUND.sx, h.r * D.GROUND.sy,
      h.bossId && !active ? '#ffd0a9' : color + 'b0', color + (active ? '55' : h.bossId ? '46' : '20'),
      h.bossId && !active ? 3 : 2);
    ring(d, p.x, p.y, h.r * ratio * D.GROUND.sx, h.r * ratio * D.GROUND.sy, color + 'aa', color + '13');
    if (active)
      for (let i = 0; i < 7; i++) {
        const a = g.visualTime * 2 + (i * TAU) / 7, r = h.r * (0.4 + (i % 3) * 0.2);
        const pp = pos(h.x + Math.cos(a) * r, h.y + Math.sin(a) * r, 12 + Math.sin(a) * 12);
        d.glows.push({ x: pp.x, y: pp.y, r: h.kind === 'vortex' ? 3 : 5, color: color + '88', alpha: 1 });
      }
  }
  return d;
}

function describeArea(g, a, pos, D, index) {
  const d = blank('area:' + index, 'area', 0);
  const color = a.kind === 'storm' ? '#9255ef' : D.QUALITY[a.tier ?? 1]?.color || g.cls.color;
  const p = pos(a.x, a.y);
  const radius = a.curR ?? a.r;
  if (!a.done) ring(d, p.x, p.y, radius * D.GROUND.sx, radius * D.GROUND.sy,
    color + (a.kind === 'storm' ? 'ee' : '99'), color + (a.kind === 'storm' ? '47' : '1a'), a.kind === 'storm' ? 4.2 : 2.2);
  if (a.kind === 'orbit') {
    ring(d, p.x, p.y, radius * 0.88 * D.GROUND.sx, radius * 0.88 * D.GROUND.sy, color + '88', null, 2);
    d.glows.push({ x: p.x, y: p.y - 16, r: radius * D.GROUND.sx * 0.7, color: '#8cffd0', alpha: 0.22 });
  }
  return d;
}

// Escort route/guide. `route` (baked path) is only rebuilt when waypoint or
// the snapped boat position changes; the rest is per-frame sprites.
export function describeEscort(g, pos, D, W, viewportHeight) {
  if (g.inCamp || g.stage.type !== 'escort' || g.mission?.finished) return null;
  const o = g.world.objects.find(obj => obj.type === 'escort');
  if (!o) return null;
  const es = g.escortStatus(o), route = g.world.layout.route || [];
  const d = { key: 'escort', boat: { x: o.x, y: o.y }, stopped: es.stopped, waypoint: o.waypoint,
    rings: [], labels: [], lines: [], badges: [], routePoints: [], end: null };
  if (o.waypoint < route.length) {
    const pts = [pos(o.x, o.y)];
    for (let i = o.waypoint; i < route.length; i++) pts.push(pos(route[i].x, route[i].y));
    d.routePoints = pts;
    const end = route[route.length - 1], ep = pos(end.x, end.y);
    const r = 46 + Math.sin(g.visualTime * 3) * 3;
    d.end = { x: end.x, y: end.y };
    d.rings.push({ x: ep.x, y: ep.y, rx: r * D.GROUND.sx, ry: r * D.GROUND.sy, stroke: '#ffe39aaa', fill: '#f2cb7222', width: 2.5 });
    if (ep.x > -40 && ep.x < W + 40 && ep.y > 40 && ep.y < viewportHeight - 40) {
      d.badges.push({ x: ep.x - 24, y: ep.y - 34, w: 48, h: 20, fill: '#142334cc', stroke: '#ffe39a99',
        text: '终点', textSize: 10, textColor: '#efb09b', weight: '600' });
    }
  }
  const pulse = es.stopped ? Math.sin(g.visualTime * 5) * 4 : es.attackers.length ? Math.sin(g.visualTime * 6) * 3 : 0;
  const rc = es.stopped ? '#ffad8acc' : es.attackers.length ? '#ff8e80bb' : '#9cecca88';
  const rf = es.stopped ? '#ff8e7018' : es.attackers.length ? '#ff6e5a14' : '#9cecca10';
  const bp = pos(o.x, o.y), rr = es.followRadius + pulse;
  d.rings.push({ x: bp.x, y: bp.y, rx: rr * D.GROUND.sx, ry: rr * D.GROUND.sy, stroke: rc, fill: rf, width: es.stopped ? 2.5 : 2 });
  for (const atk of es.attackers) {
    const ap = pos(atk.x, atk.y);
    d.lines.push({ x1: ap.x, y1: ap.y - 18, x2: bp.x, y2: bp.y - 22, w: 2, color: '#ff7b6baa' });
  }
  return d;
}

// All the per-frame dynamic descriptors for one sync pass. `pos` must be
// src/scene.js's pos(): project() + viewport offset, with camera applied.
export function describeFrame(g, pos, D, W, viewportHeight) {
  const frame = { escort: null, hazards: [], drops: [], areas: [], moveTarget: null,
    flash: g.flash > 0 ? Math.min(1, g.flash * 1.3) : 0,
    shake: g.profile?.settings?.shake && g.shake > 0
      ? { x: Math.sin(g.visualTime * 100) * g.shake * 15, y: Math.cos(g.visualTime * 86) * g.shake * 9 } : null };
  frame.escort = describeEscort(g, pos, D, W, viewportHeight);
  for (const h of g.hazards) frame.hazards.push(describeHazard(g, h, pos, D));
  for (const drop of g.drops) frame.drops.push(describeDrop(g, drop, pos, D, W, viewportHeight));
  for (const [index, a] of g.areas.entries()) frame.areas.push(describeArea(g, a, pos, D, index));
  if (g.moveTarget) {
    const p = pos(g.moveTarget.x, g.moveTarget.y), r = 12 + Math.sin(g.visualTime * 5) * 2;
    frame.moveTarget = { x: p.x, y: p.y, rx: r * D.GROUND.sx, ry: r * D.GROUND.sy, stroke: '#fff3b8aa' };
  }
  return frame;
}

export function describeActor(actor, g, pos, D, W) {
  if (actor.kind === 'hero') return describeHero(g, pos, D);
  if (actor.kind === 'enemy') return describeEnemy(g, actor.ref, pos, D);
  if (actor.kind === 'prop') return describeProp(g, actor.ref, pos, D);
  if (actor.kind === 'object') return describeObject(g, actor.ref, pos, D, W);
  if (actor.kind === 'pet') return describePet(g, actor.ref, pos, D);
  return blank(actor.id, actor.kind, actor.y);
}

// Ground tile range that must be covered — mirrors scene.js ground().
export function tileRange(camera, viewportHeight, GROUND) {
  const tile = 256;
  const halfX = Math.max(350, Math.ceil(216 / GROUND.sx) + tile);
  return {
    startX: Math.floor((camera.x - halfX) / tile),
    endX: Math.ceil((camera.x + halfX) / tile),
    startY: Math.floor((camera.y - viewportHeight / 2 / GROUND.sy - 256) / tile),
    endY: Math.ceil((camera.y + viewportHeight / 2 / GROUND.sy + 256) / tile),
  };
}
