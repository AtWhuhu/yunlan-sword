import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { makeItem, bulkSalvageEquipment, equipped } from "../src/equipment.js";
import { seeded } from "../src/world.js";
import { View } from "../src/render.js";
const game = () => {
  const g = new Game(null, seeded(918));
  g.start();
  g.entryGrace = 0;
  g.world.props = [];
  g.enemies = [];
  g.spawnClock = Infinity;
  g.ambientClock = Infinity;
  return g;
};
const weapon = (g, trait) => {
  const w = makeItem(g.profile, g.random, 0, { slot: "weapon", tier: 1 });
  w.trait = trait;
  g.profile.inventory.push(w);
  g.equip(w.uid);
  return w;
};
const enemy = (g, x, y, hp = 1e4) => {
  const e = g.spawn({ x, y });
  e.hp = e.maxHP = hp;
  return e;
};
const tick = (g, t) => {
  for (let i = 0; i < t * 20; i++) {
    g.update(0.05);
    g.events = [];
  }
};
test("piercing gear reaches and hits five aligned enemies, not just a higher attack score", () => {
  const g = game();
  weapon(g, "pierce");
  const group = Array.from({ length: 5 }, (_, n) =>
    enemy(g, g.player.x, g.player.y - 100 - n * 48),
  );
  g.autoAttack();
  assert.equal(g.projectiles[0].pierce, 5);
  for (let n = 0; n < 18; n++) g.updateProjectiles(0.05);
  assert.equal(group.filter((e) => e.hp < e.maxHP).length, 5);
});
test("return-slash gear delays an area hit until the third attack", () => {
  const g = game();
  weapon(g, "echo");
  const a = enemy(g, 0, 820),
    b = enemy(g, 60, 820);
  g.autoAttack();
  g.autoAttack();
  assert.equal(g.areas.length, 0);
  g.autoAttack();
  assert.equal(g.areas.length, 1);
  assert.equal(a.hp, a.maxHP);
  g.updateAreas(0.31);
  assert.ok(a.hp < a.maxHP);
  assert.ok(b.hp < b.maxHP);
});
test("pursuit gear creates two tracking blades on a kill and caps recursive triggers", () => {
  const g = game();
  weapon(g, "chase");
  const a = enemy(g, 0, 820, 1),
    b = enemy(g, 90, 820),
    c = enemy(g, -90, 820);
  g.hitEnemy(a, 1000);
  assert.equal(g.projectiles.filter((s) => s.targetId).length, 2);
  g.hitEnemy(b, 1e8);
  assert.equal(g.projectiles.filter((s) => s.targetId).length, 2);
  g.updateProjectiles(0.05);
  assert.ok(c.hp > 0);
  assert.equal(g.traitClock, 1);
  const restored = new Game(JSON.parse(JSON.stringify(g.toSave())), seeded(4));
  restored.start();
  assert.equal(
    restored.profile.inventory.find(
      (i) => equipped(restored.profile, i.uid) && i.slot === "weapon",
    ).trait,
    "chase",
  );
});
test("bulk salvage previews exact returns through earth grade while preserving crafted, worn and heaven gear", () => {
  const g = game(),
    p = g.profile;
  for (let n = 0; n < 60; n++)
    p.inventory.push(makeItem(p, g.random, 20, { tier: n % 6 }));
  const forged = p.inventory[7],
    socketed = p.inventory[8];
  forged.forge = 1;
  socketed.gems = ["ruby:1"];
  const protectedIDs = p.inventory
    .filter(
      (i) => equipped(p, i.uid) || i.forge || i.gems.length || i.tier === 5,
    )
    .map((i) => i.uid);
  const before = JSON.stringify(p),
    count = p.inventory.length,
    coins = p.coins,
    ore = p.ore,
    plan = bulkSalvageEquipment(p, 4);
  assert.equal(JSON.stringify(p), before);
  assert.ok(plan.count > 40);
  assert.deepEqual(bulkSalvageEquipment(p, 4, true), plan);
  assert.equal(p.inventory.length, count - plan.count);
  assert.equal(p.coins, coins + plan.coins);
  assert.equal(p.ore, ore + plan.ore);
  for (const uid of protectedIDs)
    assert.ok(p.inventory.some((i) => i.uid === uid));
});
test("zero spell stamina does not disable dodge; two independent charges refill over time", () => {
  const g = game();
  g.player.stamina = 0;
  assert.ok(g.dodge());
  assert.equal(g.player.stamina, 0);
  assert.equal(g.dodgeCharges, 1);
  tick(g, 0.85);
  assert.ok(g.dodge());
  tick(g, 0.85);
  assert.equal(g.dodge(), false);
  assert.equal(g.dodgeCharges, 0);
  tick(g, 3);
  assert.equal(g.dodgeCharges, 1);
  assert.ok(g.dodge());
});
test("contested lamps always progress, and kills nearby accelerate purification", () => {
  const g = game();
  g.profile.unlocked = 1;
  g.enter(1);
  g.world.props = [];
  g.enemies = [];
  const o = g.world.objects[0];
  g.player.x = o.x;
  g.player.y = o.y;
  const enemies = [
    enemy(g, o.x + 40, o.y),
    enemy(g, o.x - 40, o.y),
    enemy(g, o.x, o.y + 40),
  ];
  g.updateMission(1);
  assert.ok(o.progress > 0 && o.progress < 1);
  const before = o.progress;
  g.hitEnemy(enemies[0], 1e8);
  assert.equal(o.progress, before + 2);
  for (let n = 0; n < 54; n++) g.updateMission(1);
  assert.ok(o.done);
});
test("legacy battlefield migration carries ground loot and unclaimed boss rewards forward", () => {
  const g = game();
  g.profile.unlocked = 7;
  g.enter(7);
  g.mission.finished = true;
  const ground = makeItem(g.profile, g.random, 7);
  g.drop(300, 200, "item", { item: ground });
  const saved = JSON.parse(JSON.stringify(g.toSave()));
  saved.checkpoint.worldVersion = 3;
  const restored = new Game(saved, seeded(14));
  restored.start();
  assert.ok(restored.profile.completed.includes(7));
  assert.ok(restored.mission.claimed);
  assert.ok(restored.profile.inventory.some((i) => i.uid === ground.uid));
  assert.equal(restored.profile.essence, 2);
  assert.equal(restored.claimVictory(), false);
});
test("the stay-and-loot button claims the victory before closing the dialog", () => {
  const g = game();
  g.mission.finished = true;
  g.mode = "victory";
  const gradient = { addColorStop() {} };
  const ctx = new Proxy(
    { measureText: (s) => ({ width: String(s).length * 7 }) },
    {
      get: (o, k) =>
        o[k] || (() => (String(k).startsWith("create") ? gradient : undefined)),
      set: (o, k, v) => ((o[k] = v), true),
    },
  );
  const v = new View({ getContext: () => ctx }, g, {});
  v.result();
  v.buttons.find((b) => b.id === "keepLooting").action();
  assert.equal(g.mode, "playing");
  assert.ok(g.mission.claimed);
  assert.ok(g.profile.completed.includes(0));
});
