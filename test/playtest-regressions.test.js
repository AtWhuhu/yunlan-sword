import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { makeItem } from "../src/equipment.js";
import { cleanProfile } from "../src/profile.js";
import { seeded, moveBody, canStand, pathTo, range } from "../src/world.js";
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
test("objective stays pinned across distance ties and reloads, switching only when completed", () => {
  const g = fresh();
  g.profile.unlocked = 2;
  g.enter(2);
  const first = g.objective().target.id;
  for (const point of [...g.world.layout.points].reverse()) {
    Object.assign(g.player, point);
    assert.equal(g.objective().target.id, first);
  }
  g.world.objects.find((o) => o.id === first).done = true;
  const next = g.objective().target.id;
  assert.notEqual(next, first);
  const restored = new Game(g.toSave(), seeded(922));
  restored.start();
  assert.equal(restored.objective().target.id, next);
});
test("a death checkpoint and same-stage retry preserve opened caches without granting them again", () => {
  const g = fresh();
  g.profile.unlocked = 2;
  g.profile.completed = [0, 1];
  g.enter(2);
  const [opened, incomplete] = g.world.objects;
  g.enemies = [];
  Object.assign(opened, { activated: true, waves: 4 });
  Object.assign(g.player, { x: opened.x, y: opened.y, invincible: 0 });
  g.updateMission(2);
  assert.equal(opened.done, true);
  const item = g.drops.find((d) => d.kind === "item").item;
  g.pickup(g.drops.find((d) => d.kind === "ore"));
  Object.assign(incomplete, { activated: true, waves: 3, progress: 0.4 });
  g.hurt(1e9);
  const saved = JSON.parse(JSON.stringify(g.toSave())),
    resumed = new Game(saved, seeded(922));
  resumed.start();
  assert.equal(resumed.mode, "dead");
  assert.equal(resumed.active, false);
  assert.equal(resumed.player.hp, 0);
  resumed.equipBest();
  resumed.refreshStats(true);
  assert.equal(
    resumed.player.hp,
    0,
    "preparing gear on the death screen cannot silently revive the checkpoint",
  );
  assert.equal(resumed.toSave().checkpoint.dead, true);
  assert.equal(resumed.world.objects[0].done, true);
  const items = resumed.profile.inventory.map((i) => i.uid);
  const { coins, ore } = resumed.profile;
  resumed.enter(2);
  assert.equal(resumed.mode, "playing");
  assert.equal(resumed.player.hp, resumed.stats.hp);
  assert.match(resumed.objective().detail, /^1 \/ 3/);
  assert.equal(resumed.objective().target.id, incomplete.id);
  assert.equal(resumed.world.objects[1].activated, false);
  assert.equal(resumed.world.objects[1].progress, 0);
  assert.deepEqual(resumed.profile.completed, [0, 1]);
  assert.deepEqual(
    resumed.profile.inventory.map((i) => i.uid),
    items,
  );
  Object.assign(resumed.player, { x: opened.x, y: opened.y });
  resumed.updateMission(2);
  assert.equal(resumed.profile.coins, coins);
  assert.equal(resumed.profile.ore, ore);
  assert.deepEqual(resumed.drops.map((d) => d.item?.uid), [item.uid]);
  assert.equal(
    new Game(resumed.toSave(), seeded(922)).profile.checkpoint.objects[0].done,
    true,
  );
  resumed.enter(2);
  assert.equal(resumed.world.objects.some((o) => o.done), false);
});
test("leaving a failed cache stage does not carry progress into a new attempt", () => {
  const g = fresh();
  g.profile.unlocked = 2;
  g.enter(2);
  g.world.objects[0].done = true;
  g.player.invincible = 0;
  g.hurt(1e9);
  assert.equal(g.mode, "dead");
  assert.equal(g.returnCamp(), true);
  assert.equal(g.enter(2), true);
  assert.equal(g.world.objects.some((o) => o.done), false);
});
test("cache guidance identifies its last guard, leashes it to the chest, and counts opening immediately", () => {
  const g = fresh();
  g.profile.unlocked = 2;
  g.enter(2);
  g.world.props = [];
  const chest = g.world.objects[0];
  Object.assign(chest, { activated: true, waves: 4, progress: 0 });
  Object.assign(g.player, { x: chest.x, y: chest.y });
  g.enemies = [];
  const guard = g.spawn({
    x: chest.x + 380,
    y: chest.y,
    goalId: chest.id,
    skin: 3,
  });
  const hint = g.objective();
  assert.equal(hint.target, chest, "mission focus remains the same chest");
  assert.equal(
    hint.waypoint,
    guard,
    "last guard has an explicit navigation target",
  );
  for (let n = 0; n < 200; n++) g.updateEnemies(0.05);
  assert.ok(
    range(guard, chest) < 245,
    "a ranged guard returns from outside the objective area",
  );
  g.updateMission(2);
  assert.equal(
    chest.done,
    false,
    "wave four alone does not open a guarded chest",
  );
  g.hitEnemy(guard, 1e9);
  for (let n = 0; n < 32; n++) g.updateMission(0.05);
  assert.equal(chest.done, true);
  assert.match(g.objective().detail, /^1 \/ 3/);
  assert.equal(g.cacheStatus(chest).ratio, 1);
  assert.notEqual(g.objective().target.id, chest.id);
});
test("full-bag first-clear loot is couriered once and survives stage change and reload", () => {
  const g = fresh();
  g.profile.unlocked = 7;
  g.enter(7);
  while (g.profile.inventory.length < 120)
    g.profile.inventory.push(makeItem(g.profile, g.random));
  const ids = [];
  for (let n = 0; n < 130; n++) {
    const item = makeItem(g.profile, g.random);
    ids.push(item.uid);
    g.drop(0, 0, "item", { item });
  }
  g.mission.finished = true;
  assert.equal(g.nextStage(), true);
  assert.equal(g.stageId, 8);
  assert.equal(g.profile.inventory.length, 120);
  assert.equal(g.profile.vault.length, 131);
  assert.equal(g.profile.essence, 2);
  const coins = g.profile.coins,
    restored = new Game(g.toSave(), seeded(922));
  restored.start();
  assert.equal(restored.profile.vault.length, 131);
  assert.equal(restored.profile.coins, coins);
  assert.ok(
    ids.every((uid) => restored.profile.vault.some((i) => i.uid === uid)),
  );
  const take = restored.profile.vault[0].uid;
  restored.profile.inventory.pop();
  assert.equal(restored.takeVault(take), true);
  assert.ok(restored.profile.inventory.some((i) => i.uid === take));
  assert.ok(!restored.profile.vault.some((i) => i.uid === take));
});
test("pickup quality filter converts only uncultivated fodder, including when the bag is full", () => {
  const g = fresh(),
    p = g.profile;
  p.settings.salvageFloor = 2;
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
  for (const kind of ["forged", "socketed", "high"]) {
    const safe = makeItem(p, g.random, 0, { tier: kind === "high" ? 4 : 0 });
    if (kind === "forged") safe.forge = 1;
    if (kind === "socketed") safe.gems = ["ruby:1"];
    g.drop(0, 0, "item", { item: safe });
    g.pickup(g.drops.at(-1));
  }
  assert.equal(p.vault.length, 3);
  const before = p.vault.length;
  g.bulkSalvage(4, "vault");
  assert.equal(
    p.vault.length,
    before - 1,
    "cultivated vault equipment remains protected",
  );
  const saved = JSON.parse(JSON.stringify(g.toSave()));
  saved.vault.push(saved.inventory[0]);
  const clean = cleanProfile(saved);
  assert.equal(clean.vault.length, 2);
  assert.equal(clean.settings.salvageFloor, 2);
  const uid = makeItem(clean, g.random).uid;
  assert.ok(![...clean.inventory, ...clean.vault].some((i) => i.uid === uid));
});
test("first patrol guarantees a core before the boss, but cannot be farmed by reopening rewards", () => {
  const g = fresh();
  g.mission.finished = true;
  g.claimVictory();
  assert.equal(g.profile.essence, 1);
  assert.equal(g.mission.firstClear, true);
  g.claimVictory();
  assert.equal(g.profile.essence, 1);
  g.enter(0);
  g.mission.finished = true;
  g.claimVictory();
  assert.equal(g.profile.essence, 1);
});
