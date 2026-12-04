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
  g.runPlan = null;
  g.affixClock = Infinity;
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
  assert.equal(g.profile.ore, ore, "run loot waits as a pillar instead of being vacuumed mid-run");
  assert.equal(g.packVacuum, 0);
  g.burstState.gauge = 100;
  assert.ok(g.unleash());
  assert.ok(g.profile.ore > ore, "unleash draws in every pillar");
  assert.equal(g.drops.length, 0);
});

test("elites enter from the arena edge on the elite-phase schedule and chase immediately", () => {
  const g = battle();
  g.runPlan = { elite: 0, finaleElite: 62 };
  g.mission.time = 27.9;
  g.updateMission(0.05);
  g.updateRunSpawns(0.05);
  assert.equal(g.mission.phase, "elite");
  assert.equal(g.enemies.filter(e => e.elite).length, 0);
  g.updateMission(0.1);
  g.updateRunSpawns(0.1);
  const elite = g.enemies.find(e => e.elite);
  assert.ok(elite, "first scheduled elite at 28s");
  assert.equal(elite.aggro, "chase");
  assert.ok(range(elite, g.player) >= 250);
  const l = g.world.layout;
  assert.ok(Math.abs(elite.x) <= l.width / 2 && Math.abs(elite.y) <= l.height / 2);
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

  // 竞技场有活怪上限：场上已满时不再刷新
  g.hitstop = 0;
  g.runPlan = { elite: 9, finaleElite: Infinity };
  for (let i = 0; i < 40; i++) mob(g, 200 + (i % 10) * 20, -100 - Math.floor(i / 10) * 30, 100);
  g.spawnClock = 0.05;
  const countBefore = g.enemies.filter(e => e.hp > 0).length;
  g.update(0.05);
  g.update(0.05);
  assert.equal(g.enemies.filter(e => e.hp > 0).length, countBefore);
  assert.ok(g.spawnClock > 2, "a full arena waits for the next pack window");
});

test("spawn waves escalate density and frequency through the three phases and arrive from the edges", () => {
  const g = new Game(null, seeded(909));
  g.start();
  g.profile.unlocked = 2;
  g.enter(2, { freeEntry: true });
  assert.equal(g.stage.type, "hold");
  g.entryGrace = 0;
  g.profile.settings.autoSkills = false;
  g.attackClock = Infinity;
  g.runPlan = { elite: 9, finaleElite: Infinity };
  const wave = (time) => {
    g.enemies = [];
    g.mission.time = time;
    g.mission.phase = time >= 60 ? "finale" : time >= 25 ? "elite" : "vanguard";
    g.spawnClock = 0;
    g.updateRunSpawns(0.05);
    return { count: g.enemies.length, clock: g.spawnClock };
  };
  const early = wave(5), late = wave(70);
  assert.ok(late.count > early.count, `late ${late.count} > early ${early.count}`);
  assert.ok(late.clock < early.clock, `late ${late.clock} < early ${early.clock}`);
  const avgDist = g.enemies.reduce((s, e) => s + range(e, g.player), 0) / g.enemies.length;
  assert.ok(avgDist >= 300, `expected edge packs, avgDist=${avgDist.toFixed(1)}`);
  assert.ok(g.enemies.every(e => e.aggro === "chase" && e.arena));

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




test("only manual casts float the skill-name banner; auto casts stay quiet", () => {
  const g = battle();
  g.texts = [];
  g.cast(0, { automatic: true });
  assert.equal(g.texts.filter((t) => t.channel === "skill").length, 0);
  g.cooldowns[0] = 0; g.player.stamina = g.stats.stamina;
  g.cast(0);
  assert.equal(g.texts.filter((t) => t.channel === "skill").length, 1);
});
