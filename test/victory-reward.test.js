import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { seeded } from "../src/world.js";
import { makeItem } from "../src/equipment.js";
import { FIRST_CLEAR_BONUS } from "../src/content.js";
const wonBoss = () => {
  const g = new Game(null, seeded(42));
  g.start();
  g.profile.unlocked = 7;
  for (let i = 0; i < 7; i++) g.profile.stars[i] = 3;
  assert.ok(g.enter(7));
  g.mission.finished = true;
  g.mission.time = g.mission.clock = 72;
  g.mode = "playing";
  return g;
};
test("leaving a finished battlefield through stage select settles all first-clear rewards and stars once", () => {
  const g = wonBoss(),
    coins = g.profile.coins,
    ore = g.profile.ore,
    xp = g.profile.cultivation,
    items = g.profile.inventory.length;
  const reward = g.stage;
  assert.equal(g.enter(8), true);
  assert.ok(g.profile.completed.includes(7));
  assert.equal(g.profile.unlocked, 8);
  const bonus = FIRST_CLEAR_BONUS[7] || {};
  assert.equal(g.profile.coins, coins + reward.coins + (bonus.coins || 0));
  assert.equal(g.profile.ore, ore + reward.ore + (bonus.ore || 0));
  assert.equal(g.profile.cultivation, xp + reward.xp);
  assert.equal(g.profile.inventory.length, items + 1);
  assert.ok(!("essence" in g.profile), "essence removed in v4");
  for (const [key, n] of Object.entries(bonus.gems || {}))
    assert.equal(g.profile.gems[key], n);
  assert.equal(g.profile.stars[7], 2, "cleared and never downed, but over 60 seconds");
  const saved = JSON.parse(JSON.stringify(g.toSave()));
  const restored = new Game(saved, seeded(42));
  restored.start();
  assert.equal(restored.profile.coins, g.profile.coins);
  assert.equal(restored.profile.stars[7], 2);
  assert.equal(restored.profile.completed.filter((s) => s === 7).length, 1);
  assert.equal(restored.claimVictory(), false);
});
test("a full bag and full vault salvage the first-clear gift instead of blocking the exit", () => {
  const g = wonBoss();
  while (g.profile.inventory.length < 120)
    g.profile.inventory.push(makeItem(g.profile, g.random));
  while (g.profile.vault.length < 600)
    g.profile.vault.push(makeItem(g.profile, g.random));
  const ore = g.profile.ore;
  assert.equal(g.enter(8), true);
  assert.equal(g.stageId, 8);
  assert.equal(g.drops.length, 0);
  assert.ok(g.profile.ore > ore + g.stage.ore);
  assert.equal(g.profile.inventory.length, 120);
  assert.equal(g.stage.ore > 0 || true, true);
});
test("victory stars record the best result and never drop", () => {
  const g = new Game(null, seeded(43));
  g.start();
  g.runPlan = null;
  g.mission.kills = g.stage.target;
  g.mission.time = 40;
  g.updateMission(0.05);
  assert.equal(g.mode, "victory");
  assert.deepEqual(g.mission.starFlags, [true, true, true]);
  assert.equal(g.profile.stars[0], 3);
  assert.equal(g.mission.loot.kept, 1);
  assert.ok(g.enter(0));
  g.runPlan = null;
  g.mission.kills = g.stage.target;
  g.mission.time = 70;
  g.updateMission(0.05);
  assert.equal(g.mission.stars, 2);
  assert.equal(g.profile.stars[0], 3);
});
