import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { seeded } from "../src/world.js";
import { makeItem } from "../src/equipment.js";
const wonBoss = () => {
  const g = new Game(null, seeded(42));
  g.start();
  g.profile.unlocked = 7;
  g.enter(7);
  g.mission.finished = true;
  g.mode = "playing";
  return g;
};
test("leaving a finished battlefield through stage select settles all first-clear rewards once", () => {
  const g = wonBoss(),
    coins = g.profile.coins,
    ore = g.profile.ore,
    xp = g.profile.cultivation,
    items = g.profile.inventory.length;
  const reward = g.stage;
  assert.equal(g.enter(8), true);
  assert.ok(g.profile.completed.includes(7));
  assert.equal(g.profile.unlocked, 8);
  assert.equal(g.profile.coins, coins + reward.coins);
  assert.equal(g.profile.ore, ore + reward.ore);
  assert.equal(g.profile.cultivation, xp + reward.xp);
  assert.equal(g.profile.inventory.length, items + 1);
  assert.equal(g.profile.essence, 2);
  assert.equal(g.profile.gems["ruby:1"], 1);
  const saved = JSON.parse(JSON.stringify(g.toSave()));
  const restored = new Game(saved, seeded(42));
  restored.start();
  assert.equal(restored.profile.coins, g.profile.coins);
  assert.equal(restored.profile.completed.filter((s) => s === 7).length, 1);
  assert.equal(restored.claimVictory(), false);
});
test("a full bag and full vault prevent exits from destroying the guaranteed reward drop", () => {
  const g = wonBoss();
  while (g.profile.inventory.length < 120)
    g.profile.inventory.push(makeItem(g.profile, g.random));
  while (g.profile.vault.length < 600)
    g.profile.vault.push(makeItem(g.profile, g.random));
  assert.equal(g.enter(8), false);
  assert.equal(g.stageId, 7);
  assert.ok(g.mission.claimed);
  const gift = g.drops.find((d) => d.kind === "item");
  assert.ok(gift);
  const coins = g.profile.coins;
  g.profile.inventory.pop();
  assert.equal(g.enter(8), true);
  assert.equal(g.profile.coins, coins);
  assert.ok(g.profile.inventory.some((i) => i.uid === gift.item.uid));
});
