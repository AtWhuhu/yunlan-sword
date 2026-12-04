import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lightningPoints, forkPoints, describeFx, capList, MAX_PARTICLES, MAX_TEXTS, burstTriggers }
  from '../cocos/assets/scripts/game/fx.js';
import { describeFrame } from '../cocos/assets/scripts/game/sync.js';
import { CLASSES, Game } from '../src/engine.js';
import { newProfile } from '../src/profile.js';
import { GROUND as WORLD, project } from '../src/space.js';
import { seeded } from '../src/world.js';

const pos = (x, y, z = 0) => ({ x: x * 0.9, y: y * 0.55 - z });
const GROUND = { sx: 0.9, sy: 0.55, x: 216, y: 400 };
const QUALITY = [null, { color: '#abc' }, { color: '#def' }];
const game = (over = {}) => ({
  effects: [], projectiles: [], particles: [], texts: [], areas: [],
  visualTime: 3, mode: 'playing', facing: 0.6, swordIntent: 0,
  cls: { color: '#fff' }, player: { x: 100, y: 200, shield: 0 },
  profile: { classId: 'sword', inventory: [], equipped: {} }, ...over,
});

test('lightning segments are seeded and stable', () => {
  const a = lightningPoints(0, 0, 100, 40, 7), b = lightningPoints(0, 0, 100, 40, 7);
  const c = lightningPoints(0, 0, 100, 40, 8);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  assert.equal(a.length, 9);
  assert.deepEqual(a[0], { x: 0, y: 0 });
  assert.deepEqual(a.at(-1), { x: 100, y: 40 });
  // Deterministic fork arc too.
  assert.deepEqual(forkPoints(0, 0, 50, 50, 2), forkPoints(0, 0, 50, 50, 2));
});

test('describeFx emits lightning primitives for lightning effects', () => {
  const g = game({ effects: [{ type: 'lightning', x: 0, y: 0, tx: 100, ty: 40,
    life: 0.2, max: 0.45, tier: 1 }] });
  const { prims } = describeFx(g, pos, GROUND, QUALITY, () => 1);
  assert.ok(prims.filter(p => p.tex === 'ray').length >= 3 * 9);
  assert.ok(prims.some(p => p.tex === 'ring'));
});

test('castEcho emits atlas stamps and shapes per spell', () => {
  const g = game({ effects: [{ type: 'castEcho', style: 'sword', index: 0,
    spell: 'cleave', angle: 0.3, x: 10, y: 10, tx: 110, ty: 40, life: 0.3, max: 0.45 }] });
  const { prims } = describeFx(g, pos, GROUND, QUALITY, () => 1);
  assert.ok(prims.some(p => p.tex === 'atlas' && p.frame?.image === 'cloudwakeSpells'));
  assert.ok(prims.some(p => p.tex === 'crescent'));
});

test('projectiles/particles/texts map to pooled prims', () => {
  const g = game({
    projectiles: [{ id: 1, x: 10, y: 10, angle: 0.4, kind: 'orb', owner: 'hero', tier: 2, width: 17 }],
    particles: [{ x: 5, y: 5, z: 20, life: 0.3, color: '#fff', size: 2 }],
    texts: [{ text: '123', x: 9, y: 9, z: 40, life: 0.5, color: '#fff', large: true }],
  });
  const { prims, texts } = describeFx(g, pos, GROUND, QUALITY, () => 1);
  assert.ok(prims.some(p => p.tex === 'bolt'));
  assert.ok(prims.some(p => p.tex === 'soft'));
  assert.equal(texts.length, 1);
  assert.equal(texts[0].size, 19);
});

test('pool caps bound live prim counts', () => {
  const g = game({
    particles: Array.from({ length: 400 }, (_, i) =>
      ({ x: i, y: 0, z: 0, life: 1, color: '#fff', size: 1 })),
    texts: Array.from({ length: 60 }, (_, i) =>
      ({ text: String(i), x: 0, y: 0, z: 0, life: 1, color: '#fff' })),
  });
  const { prims, texts } = describeFx(g, pos, GROUND, QUALITY, () => 1);
  assert.equal(prims.filter(p => p.color === '#fff' && p.tex === 'soft').length, MAX_PARTICLES);
  assert.equal(texts.length, MAX_TEXTS);
  assert.equal(capList([1, 2, 3], 2).join(''), '23');
});

test('hero flying swords + weapon glow only for sword class', () => {
  const g = game({ profile: { classId: 'sword',
    inventory: [{ uid: 1, tier: 2 }], equipped: { weapon: 1 } } });
  const { prims } = describeFx(g, pos, GROUND, QUALITY, () => 1);
  assert.ok(prims.filter(p => p.tex === 'atlas').length >= 2);
  const g2 = game({ profile: { classId: 'thunder', inventory: [], equipped: {} } });
  assert.equal(describeFx(g2, pos, GROUND, QUALITY, () => 1)
    .prims.filter(p => p.tex === 'atlas').length, 0);
});

test('skill channel texts emit the gilded-scroll pill spec', () => {
  const g = game({ texts: [{ text: '剑气纵横', channel: 'skill', color: '#abc',
    x: 100, y: 300, life: 1, max: 1 }] });
  const { texts } = describeFx(g, pos, GROUND, QUALITY, () => 1);
  assert.equal(texts[0].size, 15);
  assert.equal(texts[0].color, '#4a2508');
  assert.equal(texts[0].pill.fill, '#f6dc92f2');
  assert.equal(texts[0].pill.w, Math.min(224, '剑气纵横'.length * 14 + 24));
  // y = max(184, p.y - 112); p.y = 300*0.55 = 165 → clamped to 184.
  assert.equal(texts[0].y, 184);
});

test('the bright arena recolors combat damage without changing loot or healing text', () => {
  const g = game({ texts: [
    { text: '56', channel: 'damage', color: '#fff4d0', x: 10, y: 20, life: 1 },
    { text: '+3', color: '#b7ffbd', x: 10, y: 20, life: 1 },
  ] });
  assert.deepEqual(describeFx(g, pos, GROUND, QUALITY, () => 1, 432, true)
    .texts.map(t => t.color), ['#ff452f', '#b7ffbd']);
});

test('cleave ricochet turns from the swept contact and damages the next foe on arrival', () => {
  const g = new Game(newProfile('sword'));
  g.enter(0, { freeEntry: true });
  g.enemies = [
    { id: 9001, x: g.player.x + 85, y: g.player.y - 8, hp: 100, radius: 10, aggro: 'chase' },
    { id: 9002, x: g.player.x + 97, y: g.player.y - 99, hp: 100, radius: 10, aggro: 'chase' },
  ];
  const [first, second] = g.enemies;
  g.hitEnemy = (e, amount) => { e.hp -= amount; };
  g.fireSkill({ id: 'cleave', index: 0, angle: 0, damage: 10, target: first, spread: 1, level: 1 }, true);
  assert.equal(g.projectiles.length, 5);
  g.projectiles = [g.projectiles[2]];
  const [shot] = g.projectiles;
  g.updateProjectiles(.18);
  assert.equal(first.hp, 90);
  assert.equal(second.hp, 100);
  assert.equal(shot.redirects, 0);
  assert.equal(shot.x, first.x);
  assert.ok(shot.angle < -1);
  g.updateProjectiles(.22);
  assert.equal(second.hp, 90);
  assert.ok(g.effects.some(f => f.type === 'skillContact' && f.x === second.x && f.y === second.y));
});

test('burstTriggers diffs deaths, actual landings, pickups; respects cap', () => {
  const empty = { effects: new Set(), enemies: new Map(), drops: new Map(), bossHp: new Map() };
  const e = { id: 1, x: 50, y: 60, hp: 10, elite: true };
  const g0 = game({ enemies: [e], drops: [{ id: 9, x: 5, y: 5 }] });
  let r = burstTriggers(empty, g0, pos);
  assert.equal(r.bursts.length, 0); // seen, not dead yet
  e.hp = 0;
  const g1 = game({ enemies: [e], drops: [],
    effects: [
      { type: 'castEcho', spell: 'meteor', x: 0, y: 0, tx: 300, ty: 200, life: 0.3, max: 0.45 },
      { type: 'meteor', x: 30, y: 20, life: 0.3, max: 0.45 },
    ] });
  r = burstTriggers(r.next, g1, pos);
  const presets = r.bursts.map(b => b.preset).sort();
  assert.deepEqual(presets, ['killElite', 'land', 'pickup']);
  assert.deepEqual(r.bursts.find(b => b.preset === 'land'), { ...pos(30, 20), preset: 'land', cls: 'sword' });
  // Same frame re-diffed → no retrigger.
  r = burstTriggers(r.next, g1, pos);
  assert.equal(r.bursts.length, 0);
  // Cap: many simultaneous events stay ≤ BURST_MAX.
  const many = game({ enemies: Array.from({ length: 30 }, (_, i) =>
      ({ id: i, x: i, y: i, hp: 0 })) });
  r = burstTriggers({ ...empty, enemies: new Map(many.enemies.map(x => [x.id, 1])) },
    many, pos);
  assert.ok(r.bursts.length <= 10);
  assert.ok(r.bursts.length > 0);
});

test('end-of-run / unleash auto-absorb of every drop stays within the burst cap', () => {
  const empty = { effects: new Set(), enemies: new Map(), drops: new Map(), bossHp: new Map() };
  const drops = Array.from({ length: 40 }, (_, i) => ({ id: 100 + i, x: i * 10, y: i * 5 }));
  let r = burstTriggers(empty, game({ enemies: [], drops }), pos);
  assert.equal(r.bursts.length, 0);
  r = burstTriggers(r.next, game({ enemies: [], drops: [] }), pos);
  assert.ok(r.bursts.length > 0 && r.bursts.length <= 8);
  assert.ok(r.bursts.every(b => b.preset === 'pickup'));
});

for (const cls of CLASSES) for (const [index, skill] of cls.skills.entries()) {
  test(`auto ${skill.id} draws the actual collision anchor and extent`, () => {
    const g = new Game(newProfile(cls.id, seeded(91)), seeded(391));
    g.start();
    g.enter(0, { freeEntry: true });
    g.enemies = [];
    g.areas = [];
    g.effects = [];
    g.projectiles = [];
    g.hazards = [];
    g.drops = [];
    g.camera.x += 53;
    g.camera.y -= 122;
    const at = (x, y, z) => project(x, y, z, g.camera);
    const render = () => describeFx(g, at, WORLD, QUALITY, () => 1).prims;
    const approx = (a, b) => Math.abs(a - b) < 1e-7;
    const anchor = (pr, p) => approx(pr.x, p.x) && approx(pr.y, p.y);
    const ellipse = (pr, p, r) => anchor(pr, p) &&
      approx(pr.w, 2 * r * WORLD.sx) && approx(pr.h, 2 * r * WORLD.sy);
    const p = g.player, angle = -1.1, dx = Math.cos(angle), dy = Math.sin(angle);
    const target = { x: p.x + dx * 340, y: p.y + dy * 340 };
    const cast = () => g.fireSkill({
      id: skill.id, index, angle, target, damage: 10, spread: 1, level: 1, relay: false,
    }, true);
    const enemy = (x, y) => {
      const e = { id: g.enemies.length + 1, x, y, hp: 100, radius: 1, slow: 0, aggro: 'chase' };
      g.enemies.push(e);
      return e;
    };
    g.hitEnemy = (e, amount) => { e.hp -= amount; };
    if (skill.id === 'chain') {
      const first = enemy(target.x, target.y);
      const second = enemy(target.x + dx * 200, target.y + dy * 200);
      const outside = enemy(second.x + dx * 280, second.y + dy * 280);
      cast();
      assert.equal(first.hp, 100, 'chain waits for arc hop before dealing damage');
      for (let i = 0; i < 6; i++) g.updateWaves(0.05);
      const bolts = g.effects.filter(f => f.type === 'lightning');
      assert.deepEqual(bolts.map(f => [f.x, f.y, f.tx, f.ty]),
        [[p.x, p.y, first.x, first.y], [first.x, first.y, second.x, second.y]]);
      for (const e of [first, second]) {
        assert.equal(e.hp, 90);
        assert.ok(render().some(pr => pr.tex === 'ring' && anchor(pr, at(e.x, e.y, 32))));
      }
      assert.equal(outside.hp, 100);
      return;
    }
    const forward = (f, side = 0) => ({ x: p.x + dx * f - dy * side, y: p.y + dy * f + dx * side });
    const thrust = skill.id === 'thrust', spin = skill.id === 'spin';
    let inside, outside;
    if (thrust || spin) {
      const a = thrust ? forward(305, 43) : forward(247);
      const b = thrust ? forward(305, 52) : forward(257);
      inside = enemy(a.x, a.y);
      outside = enemy(b.x, b.y);
    }
    cast();
    if (thrust || spin) {
      assert.equal(inside.hp, 100, `${skill.id} should not deal instant damage before wave contact`);
      for (let i = 0; i < 8; i++) g.updateWaves(0.05);
      assert.equal(inside.hp, 90);
      assert.equal(outside.hp, 100);
      const f = g.effects.find(f => f.type === skill.id);
      if (spin) {
        assert.equal(f.r, 250);
        assert.ok(render().some(pr => pr.tex === 'ring' && ellipse(pr, at(p.x, p.y), f.r)));
        assert.ok(render().some(pr => pr.tex === 'disc' && pr.plain && ellipse(pr, at(p.x, p.y), f.r)));
      } else {
        assert.deepEqual([f.r, f.width, f.back], [310, 46, 25]);
        const a = forward(-f.back, f.width), b = forward(f.r, f.width);
        assert.ok(render().some(pr => pr.tex === 'ray' &&
          anchor(pr, at((a.x + b.x) / 2, (a.y + b.y) / 2)) &&
          approx(pr.w - pr.h, Math.hypot((b.x - a.x) * WORLD.sx, (b.y - a.y) * WORLD.sy))));
      }
      return;
    }
    if (skill.id === 'cleave' || skill.id === 'dragon') {
      const s = g.projectiles[1];
      const px = s.x, py = s.y, travel = 0.45 * s.speed;
      const x = px + Math.cos(s.angle) * travel, y = py + Math.sin(s.angle) * travel;
      inside = enemy(x, y);
      outside = enemy(x - Math.sin(s.angle) * (s.width + 3), y + Math.cos(s.angle) * (s.width + 3));
      g.projectiles = [s];
      for (let i = 0; i < 7; i++) g.updateProjectiles(0.05);
      assert.equal(inside.hp, 100);
      assert.ok(render().some(pr => pr.tex === 'soft' && ellipse(pr, at(s.x, s.y), s.width)));
      g.camera.y -= 65;
      for (let i = 0; i < 4 && inside.hp === 100; i++) g.updateProjectiles(0.05);
      assert.equal(inside.hp, 90);
      assert.equal(outside.hp, 100);
      assert.ok(render().some(pr => pr.tex === 'atlas' && pr.frame?.index === 3 && anchor(pr, at(x, y))));
      return;
    }
    const a = g.areas[0];
    assert.ok(a, skill.id);
    if (a.follow) g.player.y -= 20;
    let frame = describeFrame(g, at, { GROUND: WORLD, QUALITY }, 432, 935);
    assert.equal(new Set(frame.areas.map(d => d.key)).size, g.areas.length);
    for (const [i, area] of g.areas.entries()) {
      const ring = frame.areas[i].rings[0];
      assert.ok(anchor(ring, at(area.x, area.y)));
      assert.equal(ring.rx, area.r * WORLD.sx);
      assert.equal(ring.ry, area.r * WORLD.sy);
    }
    g.areas = [a];
    const center = a.follow ? g.player : a;
    inside = enemy(center.x + a.r - 2, center.y);
    outside = enemy(center.x + a.r + 3, center.y);
    g.updateAreas(a.clock + .01);
    if (skill.id === 'orbit') {
      for (let i = 0; i < 6 && inside.hp === 100; i++) g.updateAreas(0.05);
    }
    assert.ok(inside.hp < 100);
    assert.equal(outside.hp, 100);
    if (a.once) {
      assert.ok(render().some(pr => pr.tex === 'ring' && ellipse(pr, at(a.x, a.y), a.r)));
    } else {
      frame = describeFrame(g, at, { GROUND: WORLD, QUALITY }, 432, 935);
      assert.ok(anchor(frame.areas[0].rings[0], at(center.x, center.y)));
    }
  });
}

test('thrust flipbook resolves finite coords, item/essence drops emit loot beams, and hitSlash/killBurst/pop scale work', () => {
  const g = game({
    effects: [
      { type: 'thrust', x: 100, y: 100, angle: 0.4, r: 260, width: 48, back: 25, life: 0.2, max: 0.4 },
      { type: 'hitSlash', x: 120, y: 110, angle: 0.2, r: 44, crit: true, life: 0.14, max: 0.24 },
      { type: 'killBurst', x: 140, y: 120, r: 52, elite: true, life: 0.2, max: 0.28 },
    ],
    drops: [
      { id: 1, kind: 'item', x: 80, y: 90, item: { tier: 3 } },
      { id: 2, kind: 'essence', x: 95, y: 90 },
    ],
    texts: [
      { text: '暴 240', channel: 'damage', color: '#ffdb8f', large: true, x: 120, y: 110, z: 40, life: 0.78, max: 0.9 },
    ],
  });
  const { prims, texts } = describeFx(g, pos, GROUND, QUALITY, () => 1, 432, true);
  const thrustFb = prims.find(p => p.frame?.image === 'vfxThrust');
  assert.ok(thrustFb && Number.isFinite(thrustFb.x) && Number.isFinite(thrustFb.y) && thrustFb.w > 100);
  const beams = prims.filter(p => p.frame?.image === 'vfxLootBeam');
  assert.equal(beams.length, 2);
  assert.ok(prims.some(p => p.frame?.image === 'vfxCross'));
  assert.ok(prims.some(p => p.frame?.image === 'vfxSparks'));
  assert.ok(prims.some(p => p.frame?.image === 'vfxFireBurst'));
  assert.ok(texts[0].scale > 1.2);
});

test('parry renders vfxParry, deathBurst avoids vfxSpin, crit starbursts cap at 2, and burst renders ground vfxAura', () => {
  const g = game({
    effects: [
      { type: 'parry', x: 100, y: 100, r: 96, life: 0.25, max: 0.38 },
      { type: 'spin', x: 120, y: 120, r: 100, life: 0.2, max: 0.34, deathBurst: true },
    ],
    burstState: { active: 3, gauge: 100 },
    texts: Array.from({ length: 5 }, (_, i) => ({
      text: `暴 ${100 + i}`, channel: 'damage', color: '#ffdb8f', large: true,
      x: 50 + i * 20, y: 80, z: 30, life: 0.65, max: 0.7,
    })),
  });
  const { prims } = describeFx(g, pos, GROUND, QUALITY, () => 1, 432, true);
  assert.ok(prims.some(p => p.frame?.image === 'vfxParry'));
  assert.ok(!prims.some(p => p.frame?.image === 'vfxSpin'), 'deathBurst must not render big spin slash');
  assert.equal(prims.filter(p => p.frame?.image === 'vfxCrit').length, 4, 'at most 2 crit bursts (2 layers each)');
  assert.ok(prims.some(p => p.frame?.image === 'vfxAura' && p.layer === 'ground'));
});

test('mass deathBursts cap rendered ripples at 2 and chained lightning skips per-mob sky columns', () => {
  const g = game({
    effects: [
      ...Array.from({ length: 8 }, (_, i) => ({
        type: 'spin', x: i * 160, y: 120, r: 105, life: 0.2, max: 0.28, deathBurst: true,
      })),
      { type: 'lightning', x: 0, y: 0, tx: 100, ty: 40, life: 0.25, max: 0.42, chain: true },
      { type: 'skillContact', x: 140, y: 80, r: 29, angle: 0.3, life: 0.14, max: 0.22 },
    ],
  });
  const { prims } = describeFx(g, pos, GROUND, QUALITY, () => 1, 432, true);
  assert.ok(!prims.some(p => p.frame?.image === 'vfxLightning'), 'chained lightning jumps should not render sky-strike columns per mob');
  assert.ok(!prims.some(p => p.frame?.image === 'vfxImpact'), 'normal deathBurst and skillContact must not render big vfxImpact explosions');
  const burstY = pos(0, 120).y;
  assert.equal(prims.filter(p => p.tex === 'ring' && p.y === burstY).length, 4, 'at most 2 deathBurst shockRings rendered');
});

test('slain enemies emit Q-style cloudPuff scatter on killBurst and corpse dissipation', () => {
  const g = game({
    effects: [{ type: 'killBurst', x: 100, y: 120, r: 30, elite: false, life: 0.22, max: 0.30 }],
    corpses: [{ id: 7, x: 180, y: 140, z: 12, hp: 0, life: 0.16, max: 0.48 }],
  });
  const { prims } = describeFx(g, pos, GROUND, QUALITY, () => 1, 432, true);
  const clouds = prims.filter(p => p.tex === 'cloudPuff');
  assert.ok(clouds.length >= 12, `expected scattering cloudPuff lobes from killBurst + corpse, got ${clouds.length}`);
});



