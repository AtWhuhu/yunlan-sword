import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { makeItem } from "../src/equipment.js";
import { cleanProfile } from "../src/profile.js";
import { seeded, moveBody, canStand, pathTo, range } from "../src/world.js";
import { FIRST_CLEAR_BONUS } from "../src/content.js";
const fresh = () => {
  const g = new Game(null, seeded(922));
  g.start();
  return g;
};
test("movement cannot tunnel through a pillar; a sealed procedural pocket has a walkable escape without dodge", () => {
  const g = fresh();
  g.world.props = [{ x: 0, y: 0, radius: 22 }];
  const body = { x: -60, y: 0 };
  moveBody(g.world, body, 120, 0);
  assert.ok(body.x <= -36 && canStand(g.world, body.x, body.y));
  g.world.props = [
    { x: 38, y: 0, radius: 22 },
    { x: -38, y: 0, radius: 22 },
    { x: 0, y: 38, radius: 22 },
    { x: 0, y: -38, radius: 22 },
  ];
  Object.assign(g.player, { x: 0, y: 0 });
  g.enemies = [];
  g.spawnClock = Infinity;
  g.setMove(1, 0);
  for (let n = 0; n < 22; n++) g.update(0.05);
  assert.ok(
    range(g.player, { x: 0, y: 0 }) > 20,
    "nudge out of an enclosed collision pocket",
  );
  assert.ok(canStand(g.world, g.player.x, g.player.y));
  assert.ok(pathTo(g.world, g.player, g.world.layout.spawn).length);
  assert.equal(g.dodgeCharges, 2, "escape did not consume dodge");
});
test("objective reports progress, time left and phase for clear, hold and boss runs", () => {
  const g = fresh();
  g.runPlan = null;
  let o = g.objective();
  assert.equal(o.target, 40);
  assert.equal(o.timeLeft, 90);
  assert.equal(o.phase, "vanguard");
  g.mission.kills = 10;
  g.mission.time = 30;
  g.updateMission(0.05);
  o = g.objective();
  assert.equal(o.ratio, 0.25);
  assert.equal(o.phase, "elite");
  assert.ok(Math.abs(o.timeLeft - 59.95) < 1e-6);
  assert.match(o.detail, /10 \/ 40/);
  assert.equal(o.waypoint, undefined);
  g.profile.unlocked = 7;
  for (let i = 0; i < 7; i++) g.profile.stars[i] = 3;
  assert.ok(g.enter(2));
  g.mission.time = 30;
  g.updateMission(0.05);
  o = g.objective();
  assert.equal(o.target, 75);
  assert.ok(Math.abs(o.ratio - 30.05 / 75) < 1e-6);
  assert.ok(g.enter(7));
  g.runPlan = null;
  assert.match(g.objective().detail, /60 息后现身/);
  g.mission.time = 60;
  g.updateMission(0.05);
  const boss = g.enemies.find((e) => e.boss);
  assert.ok(boss);
  assert.equal(g.objective().focus, boss);
  assert.equal(g.mission.bossIntro.name, g.region.boss);
});
test("a death fails the run, keeps half of the pillars, and a retry or reload starts fresh", () => {
  const g = fresh();
  g.profile.unlocked = 2;
  g.profile.completed = [0, 1];
  g.enter(2);
  g.enemies = [];
  const items = [0, 1, 2, 3].map((tier) => makeItem(g.profile, g.random, 2, { tier: Math.min(tier, 1) }));
  for (const item of items) g.drop(g.player.x, g.player.y, "item", { item });
  g.drop(g.player.x, g.player.y, "ore", { amount: 5 });
  g.drop(g.player.x, g.player.y, "ore", { amount: 4 });
  const { ore } = g.profile, bag = g.profile.inventory.length;
  g.player.invincible = 0;
  g.hurt(1e9);
  assert.equal(g.mode, "dead");
  assert.equal(g.mission.failed, true);
  assert.equal(g.mission.failReason, "downed");
  assert.equal(g.mission.downed, true);
  assert.equal(g.mission.stars, 0);
  assert.equal(g.mission.loot.kept, 0.5);
  assert.equal(g.drops.length, 0);
  assert.equal(g.profile.inventory.length, bag + 2, "half of four items kept");
  assert.equal(g.profile.ore, ore + 4, "half of nine ore kept, rounded down");
  assert.deepEqual(g.profile.completed, [0, 1]);
  assert.equal(g.profile.stars[2], undefined);
  g.equipBest();
  g.refreshStats(true);
  assert.equal(g.player.hp, 0, "preparing gear on the death screen cannot silently revive");
  const resumed = new Game(JSON.parse(JSON.stringify(g.toSave())), seeded(922));
  resumed.start();
  assert.equal(resumed.inCamp, true);
  assert.equal(resumed.mode, "playing");
  assert.ok(resumed.enter(2));
  assert.equal(resumed.player.hp, resumed.stats.hp);
  assert.equal(resumed.mission.failed, false);
  assert.equal(resumed.mission.kills, 0);
});
test("a full bag at victory salvages ordinary gear while boss top drops and the first-clear gift reach the vault", () => {
  const g = fresh();
  g.profile.unlocked = 7;
  for (let i = 0; i < 7; i++) g.profile.stars[i] = 3;
  assert.ok(g.enter(7));
  while (g.profile.inventory.length < 120)
    g.profile.inventory.push(makeItem(g.profile, g.random));
  for (let n = 0; n < 20; n++)
    g.drop(0, 0, "item", { item: makeItem(g.profile, g.random) });
  const top = makeItem(g.profile, g.random, 7, { boss: true, guaranteedTop: true });
  g.drop(0, 0, "item", { item: top, guaranteedTop: true });
  const ore = g.profile.ore;
  g.mission.finished = true;
  assert.equal(g.nextStage(), true);
  assert.equal(g.stageId, 8);
  assert.equal(g.drops.length, 0);
  assert.equal(g.profile.inventory.length, 120);
  assert.equal(g.profile.vault.length, 2, "boss top drop and first-clear gift");
  assert.ok(g.profile.vault.some((i) => i.uid === top.uid));
  assert.ok(g.profile.ore > ore + 20 * 2);
  assert.ok(!("essence" in g.profile), "essence removed in v4");
  const take = g.profile.vault[0].uid;
  g.profile.inventory.pop();
  assert.equal(g.takeVault(take), true);
  assert.ok(g.profile.inventory.some((i) => i.uid === take));
});
test("pickup quality filter converts only uncultivated fodder, and a full bag salvages the rest", () => {
  const g = fresh(),
    p = g.profile;
  p.settings.salvageFloor = 2;
  const kept = makeItem(p, g.random, 0, { tier: 1 });
  kept.forge = 1;
  g.drop(0, 0, "item", { item: kept });
  assert.equal(g.pickup(g.drops.at(-1)), true);
  assert.ok(p.inventory.includes(kept), "cultivated fodder is protected from the floor");
  while (p.inventory.length < 120) p.inventory.push(makeItem(p, g.random));
  const item = makeItem(p, g.random, 0, { tier: 1 }),
    ore = p.ore,
    coins = p.coins;
  g.drop(0, 0, "item", { item });
  assert.equal(g.pickup(g.drops.at(-1)), true);
  assert.equal(p.inventory.length, 120);
  assert.equal(p.vault.length, 0);
  assert.equal(p.ore, ore + 5);
  assert.equal(p.coins, coins + 7 + item.level * 2);
  const high = makeItem(p, g.random, 0, { tier: 4 });
  g.drop(0, 0, "item", { item: high });
  g.pickup(g.drops.at(-1));
  assert.equal(p.vault.length, 0, "a full bag salvages instead of hoarding");
  const forged = makeItem(p, g.random, 0, { tier: 0 });
  forged.forge = 1;
  p.vault.push(forged, makeItem(p, g.random, 0, { tier: 0 }));
  g.bulkSalvage(4, "vault");
  assert.deepEqual(p.vault, [forged], "cultivated vault equipment remains protected");
  const saved = JSON.parse(JSON.stringify(g.toSave()));
  saved.vault.push(saved.inventory[0]);
  const clean = cleanProfile(saved);
  assert.equal(clean.vault.length, 1);
  assert.equal(clean.settings.salvageFloor, 2);
  const uid = makeItem(clean, g.random).uid;
  assert.ok(![...clean.inventory, ...clean.vault].some((i) => i.uid === uid));
});
test("first patrol pays the first-clear bonus once and cannot be farmed by reopening rewards", () => {
  const g = fresh(),
    bonus = FIRST_CLEAR_BONUS[0] || {},
    coins = g.profile.coins,
    ore = g.profile.ore;
  g.mission.finished = true;
  g.claimVictory();
  const firstCoins = g.profile.coins - coins,
    firstOre = g.profile.ore - ore,
    salvageCoins = g.mission.loot?.salvaged?.coins || 0,
    salvageOre = g.mission.loot?.salvaged?.ore || 0;
  assert.equal(firstCoins - salvageCoins, g.stage.coins + (bonus.coins || 0));
  assert.equal(firstOre - salvageOre, g.stage.ore + (bonus.ore || 0));
  assert.equal(g.mission.firstClear, true);
  const beforeRepeat = g.profile.coins;
  g.claimVictory();
  assert.equal(g.profile.coins, beforeRepeat, "repeat claim pays nothing");
  g.enter(0);
  g.mission.finished = true;
  const before = g.profile.coins;
  g.claimVictory();
  // re-clear pays the half-rate base only, never the first-clear bonus again.
  assert.ok(g.profile.coins - before <= g.stage.coins, "re-clear pays base only, no bonus");
  assert.equal(g.profile.completed.filter((s) => s === 0).length, 1);
  assert.equal(g.profile.gems["ruby:1"], bonus.gems?.["ruby:1"], "first-clear gems once");
  assert.equal(g.profile.growth.pet, null, "pet grants start at stage 1-3");
  // first clear of stage 1-3 (stageId 2) grants ember exactly once.
  const h = fresh();
  h.profile.completed = [0, 1];
  h.profile.unlocked = 2;
  assert.ok(h.enter(2));
  h.mission.finished = true;
  h.claimVictory();
  assert.equal(h.profile.growth.pet, "ember", "stage 2 first clear grants ember");
  const pets = JSON.stringify(h.profile.growth.pets);
  h.enter(2);
  h.mission.finished = true;
  h.claimVictory();
  assert.equal(JSON.stringify(h.profile.growth.pets), pets, "re-clear never re-grants");
});
