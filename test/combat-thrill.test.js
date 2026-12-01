import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { cleanProfile } from "../src/profile.js";
import { MAX_DEATH_BURSTS_PER_FRAME, processDeathBursts } from "../src/growth-combat.js";
import { SKILL_SEALS, skillSealSlots } from "../src/skill-seals.js";
import { range, seeded } from "../src/world.js";

function battle(classId = "sword") {
  const g = new Game(null, seeded(17321));
  g.selectedClass = classId;
  g.start();
  g.enemies = [];
  g.world.props = [];
  g.spawnClock = Infinity;
  g.entryGrace = 0;
  g.profile.settings.autoSkills = false;
  g.random = () => 0.5;
  g.attackClock = Infinity;
  return g;
}

function mob(g, x, y = 0, hp = 1e5) {
  const e = g.spawn({ x: g.player.x + x, y: g.player.y + y });
  e.hp = e.maxHP = hp;
  return e;
}

test("a near wave stays under the cap and aggro can relay inside, but not beyond, the leash", () => {
  const g = battle();
  g.spawnPack(18);
  assert.equal(g.enemies.length, 18);
  assert.ok(g.enemies.every(e => range(e, g.player) >= 190));
  g.spawnPack(90);
  assert.equal(g.enemies.length, 90);
  g.enemies = [];
  const first = mob(g, 0, -80), second = mob(g, 0, -270), third = mob(g, 0, -445), distant = mob(g, 0, -520);
  g.hitEnemy(first, 10);
  assert.deepEqual([first, second, third, distant].map(e => e.aggro), ["chase","chase","chase","idle"]);
});

test("a rapid clear aggregates damage and deaths, freezes briefly and vacuums drops", () => {
  const g = battle();
  g.profile.settings.pickup = false;
  const dropPoint = {x:g.player.x, y:g.player.y-320};
  g.drop(dropPoint.x, dropPoint.y, "ore");
  g.drops[0].age = 0.26;
  for (let i = 0; i < 8; i++) g.hitEnemy(mob(g, 0, -40-i*12, 1), 10);
  g.finishCombatFeedback();
  assert.ok(g.texts.some(t => t.text === "80" && t.large));
  assert.equal(g.events.filter(e => e.type === "crunch").length, 1);
  assert.equal(g.events.find(e => e.type === "crunch").count, 8);
  assert.equal(g.events.filter(e => e.type === "packClear").length, 1);
  assert.equal(g.hitstop, 0.06);
  const ore = g.profile.ore;
  for (let i = 0; i < 20; i++) g.update(.05);
  assert.ok(g.profile.ore > ore);
  assert.equal(g.packVacuum, 0);
});

test("the hunt commander enters the current fight rather than waiting beyond auto-cast range", () => {
  const g = battle();
  g.mission.kills = 28;
  g.updateMission(0.05);
  const commander = g.enemies.find(e => e.huntCaptain);
  assert.ok(commander);
  assert.ok(range(commander, g.player) < 310);
  assert.equal(commander.maxHP, 900);
});

test("first breakthrough unlocks bounded cascading bursts, even without gear", () => {
  const g = battle();
  let a = mob(g, 0, -25, 1), b = mob(g, 0, -105, 1);
  g.kill(a);
  processDeathBursts(g);
  assert.equal(b.hp, 1);
  Object.assign(g.profile, { cultivation: 280, coins: 200, essence: 1 });
  assert.equal(g.transact("breakthrough").realm, 1);
  assert.equal(cleanProfile(g.toSave()).realm, 1);
  g.enemies = [];
  a = mob(g, 0, -25, 1); b = mob(g, 0, -115, 1);
  const c = mob(g, 0, -205, 1);
  for (let i = 0; i < 12; i++) mob(g, i, -110, 1);
  g.kill(a);
  const before = g.effects.length;
  processDeathBursts(g);
  assert.equal(b.hp, 0);
  assert.equal(c.hp, 0, "a second death can reach a target outside the first blast");
  assert.equal(g.effects.slice(before).filter(e => e.type === "spin").length, MAX_DEATH_BURSTS_PER_FRAME);
  assert.ok(g.deathBursts.length > 0);
});

test("sword intent increases attack speed and skill area, then fades after two seconds", () => {
  const g = battle();
  const interval = .78 * (1 - g.stats.haste);
  for (let i = 0; i < 16; i++) g.kill(mob(g, 0, -45));
  g.attackClock = 0;
  g.update(.05);
  if (g.boonOffer) g.chooseBoon(0);
  g.update(.05);
  assert.ok(g.attackClock < interval);
  g.cast(1);
  assert.ok(g.areas.at(-1).r > 140);
  assert.equal(g.swordIntent, 1);
  for (let i = 0; i < 37; i++) g.update(.05);
  assert.equal(g.swordIntent, 1);
  for (let i = 0; i < 22; i++) g.update(.05);
  assert.equal(g.swordIntent, 0);
});

test("seal placement validates rank, fit and cost, and migration preserves compatible slots", () => {
  const g = battle(), p = g.profile;
  assert.deepEqual([0,1,2,3,4,5].map(skillSealSlots), [0,1,1,2,2,3]);
  assert.ok(g.transact("skillSeal", 0, 1, "split").error);
  assert.ok(g.transact("skillSeal", 0, 0, "relay").error);
  assert.equal(g.transact("skillSeal", 0, 0, "split").ok, true);
  assert.equal(p.ore, 12 - SKILL_SEALS.split.ore);
  assert.ok(g.transact("skillSeal", 0, 0, "echo").error);
  p.skillLevels.sword[0] = 5;
  p.skillSeals.sword[0].push("split","echo","reach");
  assert.deepEqual(cleanProfile(g.toSave()).skillSeals.sword[0], ["split",null,"echo"]);
  const saved = g.toSave();
  delete saved.skillSeals;
  assert.deepEqual(cleanProfile(saved).skillSeals.sword[0], [null,null,null]);
});

test("equipped seals change actual projectiles, coverage, echo, links and marked deaths", () => {
  const g = battle(), p = g.profile;
  p.skillLevels.sword[0] = 5;
  p.skillSeals.sword[0] = ["split","reach","echo"];
  g.cast(0);
  assert.equal(g.projectiles.length, 6);
  assert.ok(g.projectiles[0].width > 22);
  const {stamina} = g.player, cooldown = g.cooldowns[0], damage = g.projectiles[0].damage;
  g.updateSkillEchoes(.45);
  assert.equal(g.projectiles.length, 6);
  g.updateSkillEchoes(.05);
  assert.equal(g.projectiles.length, 12);
  assert.equal(g.projectiles[6].damage, damage/2);
  assert.equal(g.player.stamina, stamina);
  assert.equal(g.cooldowns[0], cooldown);
  const lightning = battle("thunder");
  lightning.profile.skillLevels.thunder[0] = 3;
  lightning.profile.skillSeals.thunder[0] = ["relay","shatter"];
  for (let i = 0; i < 10; i++) mob(lightning, i*8, -100);
  lightning.cast(0);
  for (let i = 0; i < 20; i++) lightning.updateWaves(0.05);
  const marked = lightning.enemies.filter(e => e.sealMarked);
  assert.equal(marked.length, 9);
  const nearby = marked[1], hp = nearby.hp;
  lightning.kill(marked[0]);
  processDeathBursts(lightning);
  assert.ok(nearby.hp < hp, "marked target explodes even before breakthrough");
});

test("hit knockback, corpse launch, throttled killBurst, deathBurst tagging, and stationary spawn gating", () => {
  const g = battle();
  g.spawnClock = 0.05;
  // 站桩且场上已有 >= 8 只怪时，普通关不会凭空 0.65s 无限刷怪或直接贴脸 chase
  for (let i = 0; i < 10; i++) mob(g, 180 + i * 25, -80, 1);
  const target = g.enemies[0];
  g.hitEnemy(target, 100, { angle: -Math.PI / 2 });
  assert.equal(g.hasEngaged, true);
  assert.ok(g.corpses.length >= 1);
  const corpse = g.corpses[0];
  assert.ok(Math.hypot(corpse.vx, corpse.vy) > 100 && corpse.vz > 0);
  assert.ok(g.effects.some(f => f.type === "hitSlash"));
  assert.ok(g.effects.some(f => f.type === "killBurst"));

  // 连续击杀 10 只普通怪，同屏普通 killBurst 并发上限 <= 3
  for (let i = 1; i < 10; i++) g.hitEnemy(g.enemies[i], 100, { angle: 0 });
  const normalKillBursts = g.effects.filter(f => f.type === "killBurst" && !f.elite);
  assert.ok(normalKillBursts.length <= 3, `expected <=3 killBurst, got ${normalKillBursts.length}`);

  // 筑基爆体产生带 deathBurst 标记的 spin
  g.deathBursts.push({ x: 0, y: 0, r: 100, damage: 10 });
  processDeathBursts(g);
  assert.ok(g.effects.some(f => f.type === "spin" && f.deathBurst === true));

  // 重新在场上放 >= 8 只活怪并测试站桩不无限刷怪
  g.hitstop = 0;
  for (let i = 0; i < 9; i++) mob(g, 200 + i * 20, -100, 100);
  // 前面连杀触发过 packClear 顿帧，剩余 hitstop 会整帧吞掉 update，先清掉再测刷怪
  g.hitstop = 0;
  g.spawnClock = 0.05;
  // 死尸每帧会被清出数组，按活怪计数才能反映有没有刷出新怪
  const countBefore = g.enemies.filter(e => e.hp > 0).length;
  // update clamps dt to 0.05 per frame, so it takes two frames to cross zero
  g.update(0.05);
  g.update(0.05);
  assert.equal(g.enemies.filter(e => e.hp > 0).length, countBefore);
  assert.ok(g.spawnClock > 2, "stationary player delays normal pack spawn instead of 0.65s rush");
});

test("spawn waves escalate density and frequency over in-stage time and spawn in separated clusters", () => {
  const g = new Game(null, seeded(909));
  g.start();
  g.enter(1, { freeEntry: true });
  g.entryGrace = 0;
  g.hasEngaged = true;
  g.profile.settings.autoSkills = false;
  g.attackClock = Infinity;

  // Early wave (t = 5s) after player moves away from last pack anchor
  g.enemies = [];
  g.mission.time = 5;
  g.lastPackPlayerPos = { x: g.player.x, y: g.player.y + 200 };
  g.spawnClock = 0;
  g.update(0.05);
  const earlyCount = g.enemies.length;
  const earlyClock = g.spawnClock;

  // Late wave (t = 95s) after player moves again: higher enemy count and faster wave interval
  g.enemies = [];
  g.mission.time = 95;
  g.lastPackPlayerPos = { x: g.player.x, y: g.player.y + 200 };
  g.spawnClock = 0;
  g.update(0.05);
  const lateCount = g.enemies.length;
  const lateClock = g.spawnClock;

  assert.ok(lateCount > earlyCount, `expected lateCount (${lateCount}) > earlyCount (${earlyCount})`);
  assert.ok(lateClock < earlyClock, `expected lateClock (${lateClock}) < earlyClock (${earlyClock})`);
  // All late-wave mobs spawn well beyond close-range ring distance
  const avgDist = g.enemies.reduce((s, e) => s + range(e, g.player), 0) / g.enemies.length;
  assert.ok(avgDist >= 300, `expected clusters farther from player, avgDist=${avgDist.toFixed(1)}`);

  // Opening a menu (uiPaused) clears residual shake immediately
  g.shake = 0.5;
  g.uiPaused = true;
  g.update(0.05);
  assert.equal(g.shake, 0);
});

test("skills only damage enemies after physical wave/projectile/blade/chain contact", () => {
  // 1. Cleave projectile hits front row before reaching back row
  const sw = battle("sword");
  const front = mob(sw, 110, 0), back = mob(sw, 290, 0);
  sw.cast(0);
  assert.equal(front.hp, front.maxHP);
  assert.equal(back.hp, back.maxHP);
  for (let i = 0; i < 5; i++) sw.updateProjectiles(0.05);
  assert.ok(front.hp < front.maxHP, "front enemy hit after projectile arrival");
  assert.equal(back.hp, back.maxHP, "back enemy stays untouched mid-flight");
  for (let i = 0; i < 8; i++) sw.updateProjectiles(0.05);
  assert.ok(back.hp < back.maxHP, "back enemy hit after projectile travels to it");

  // 2. Orbit swords only cut when a blade sweeps past the enemy's angle
  sw.enemies = []; sw.areas = []; sw.cooldowns = [0, 0, 0]; sw.player.stamina = sw.stats.stamina;
  const ringMob = mob(sw, 130, 0);
  sw.cast(1);
  assert.equal(ringMob.hp, ringMob.maxHP, "orbit does not instant-kill on cast");
  for (let i = 0; i < 6; i++) sw.updateAreas(0.05);
  assert.ok(ringMob.hp < ringMob.maxHP, "orbit damages enemy once sword blade sweeps across it");

  // 3. Thrust spear wave extends forward gradually
  const sp = battle("spear");
  sp.profile.skillLevels.spear = [1, 1, 1];
  const near = mob(sp, 95, 0), far = mob(sp, 275, 0);
  sp.cast(0);
  assert.equal(near.hp, near.maxHP);
  assert.equal(far.hp, far.maxHP);
  sp.updateWaves(0.08);
  assert.ok(near.hp < near.maxHP, "near enemy hit first as spear advances");
  assert.equal(far.hp, far.maxHP, "far enemy untouched until spear reaches tip");
  for (let i = 0; i < 4; i++) sp.updateWaves(0.05);
  assert.ok(far.hp < far.maxHP, "far enemy hit once spear wave reaches end");

  // 4. Spin wave expands radially outward
  sp.enemies = []; sp.activeWaves = []; sp.cooldowns = [0, 0, 0]; sp.player.stamina = sp.stats.stamina;
  const inner = mob(sp, 75, 0), outer = mob(sp, 220, 0);
  sp.cast(1);
  assert.equal(inner.hp, inner.maxHP);
  assert.equal(outer.hp, outer.maxHP);
  sp.updateWaves(0.09);
  assert.ok(inner.hp < inner.maxHP, "inner enemy hit as ring expands past it");
  assert.equal(outer.hp, outer.maxHP, "outer enemy untouched before ring arrives");
  for (let i = 0; i < 6; i++) sp.updateWaves(0.05);
  assert.ok(outer.hp < outer.maxHP, "outer enemy hit once ring expands to radius");

  // 5. Chain lightning hops sequentially rather than wiping pack on frame 0
  const th = battle("thunder");
  const c1 = mob(th, 120, 0), c2 = mob(th, 270, 0), c3 = mob(th, 410, 0);
  th.cast(0);
  assert.equal(c1.hp, c1.maxHP);
  assert.equal(c2.hp, c2.maxHP);
  assert.equal(c3.hp, c3.maxHP);
  th.updateWaves(0.05);
  assert.ok(c1.hp < c1.maxHP, "first arc hits c1");
  assert.equal(c2.hp, c2.maxHP, "c2 untouched until next hop");
  th.updateWaves(0.07);
  assert.ok(c2.hp < c2.maxHP, "second arc reaches c2");
  assert.equal(c3.hp, c3.maxHP, "c3 waits for third hop");
  th.updateWaves(0.07);
  assert.ok(c3.hp < c3.maxHP, "third arc reaches c3");

  // 6. Realm death bursts detonate after a short delay rather than same-frame chain clear
  const b = mob(sw, 0, 0);
  sw.deathBursts.push({ x: b.x, y: b.y, r: 100, damage: 50, delay: 0.11 });
  processDeathBursts(sw, 0.05);
  assert.equal(b.hp, b.maxHP, "delayed death burst waits before detonating");
  processDeathBursts(sw, 0.07);
  assert.ok(b.hp < b.maxHP, "death burst detonates once delay elapses");
});



