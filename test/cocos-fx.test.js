import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lightningPoints, forkPoints, describeFx, capList, MAX_PARTICLES, MAX_TEXTS, burstTriggers }
  from '../cocos/assets/scripts/game/fx.js';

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

test('skill channel texts emit legacy pill spec', () => {
  const g = game({ texts: [{ text: '剑气纵横', channel: 'skill', color: '#abc',
    x: 100, y: 300, life: 1, max: 1 }] });
  const { texts } = describeFx(g, pos, GROUND, QUALITY, () => 1);
  assert.equal(texts[0].size, 14);
  assert.equal(texts[0].color, '#fff4e3');
  assert.equal(texts[0].pill.fill, '#172338ed');
  assert.equal(texts[0].pill.w, Math.min(224, '剑气纵横'.length * 14 + 24));
  // y = max(184, p.y - 112); p.y = 300*0.55 = 165 → clamped to 184.
  assert.equal(texts[0].y, 184);
});

test('burstTriggers diffs deaths, landings, pickups; respects cap', () => {
  const empty = { effects: new Set(), enemies: new Map(), drops: new Map(), bossHp: new Map() };
  const e = { id: 1, x: 50, y: 60, hp: 10, elite: true };
  const g0 = game({ enemies: [e], drops: [{ id: 9, x: 5, y: 5 }] });
  let r = burstTriggers(empty, g0, pos);
  assert.equal(r.bursts.length, 0); // seen, not dead yet
  e.hp = 0;
  const g1 = game({ enemies: [e], drops: [],
    effects: [{ type: 'castEcho', x: 0, y: 0, tx: 30, ty: 20, life: 0.3, max: 0.45 }] });
  r = burstTriggers(r.next, g1, pos);
  const presets = r.bursts.map(b => b.preset).sort();
  assert.deepEqual(presets, ['killElite', 'land', 'pickup']);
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
