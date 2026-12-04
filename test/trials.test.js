import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import {
  newChallenge,
  claimChallenge,
  cleanChallenge,
  towerOpen,
  towerError,
  challengeName,
} from "../src/trials.js";
import { TOWER_LIMIT } from "../src/trials.js";
import { towerFloorCap } from "../src/progression-caps.js";
import { towerUnlocked, towerDay, towerFloorRewards } from "../src/progression.js";
import { cleanProfile } from "../src/profile.js";
import { seeded } from "../src/world.js";

function fixture(completed = 24) {
  const g = new Game(null, seeded(9791));
  g.start();
  Object.assign(g.profile, {
    completed: Array.from({ length: completed }, (_, i) => i),
    unlocked: Math.max(0, completed - 1),
    coins: 40000,
    ore: 10000,
    cultivation: 10000,
    realm: 2,
  });
  g.refreshStats();
  g.enter(Math.max(0, completed - 1), { camp: true });
  return g;
}
function finish(c) {
  c.wave = 3;
  c.finished = true;
  return c;
}
function clearWaves(g) {
  for (let n = 0; n < 15 && !g.mission.finished; n++) {
    g.updateMission(3);
    for (const e of [...g.enemies]) g.kill(e);
    g.enemies = g.enemies.filter((e) => e.hp > 0);
  }
  assert.equal(g.mission.finished, true);
}

test("tower unlocks only after clearing 1-8 and respects the region floor cap", () => {
  const g = fixture(7);
  assert.equal(towerUnlocked(g.profile), false);
  assert.equal(towerOpen(g.profile), false);
  assert.ok(towerError(g.profile, 1).includes("通关 1-8"));
  assert.ok(newChallenge(g.profile, "tower", 1).error);
  g.profile.completed.push(7);
  assert.equal(towerUnlocked(g.profile), true);
  assert.equal(towerFloorCap(g.profile), 5, "region 1 caps at floor 5");
  assert.equal(towerOpen(g.profile), true);
  assert.equal(towerError(g.profile, 1), null);
  assert.ok(towerError(g.profile, 6).includes("第 5 层"));
  assert.ok(towerError(g.profile, 2), "must clear floors in order");
  g.profile.progression.tower.best = 4;
  assert.equal(towerError(g.profile, 5), null);
});

test("floors are sequential, first-clear pays once, repeats are rewardless", () => {
  const p = fixture(24).profile;
  const day = towerDay();
  assert.ok(newChallenge(p, "tower", 2).error);
  let ore = p.ore, cult = p.cultivation;
  for (let floor = 1; floor <= 3; floor++) {
    const c = newChallenge(p, "tower", floor);
    const r = claimChallenge(p, finish(c));
    assert.ok(r.ok);
    assert.equal(r.fresh, true);
    // same-day first clears of fresh floors do not double beyond the first.
    const expect = towerFloorRewards(floor, p);
    const mult = floor === 1 ? 2 : 1;
    ore += expect.ore * mult;
    cult += expect.cultivation * mult;
    assert.equal(p.ore, ore);
    assert.equal(p.cultivation, cult);
    assert.equal(p.progression.tower.best, floor);
    assert.ok(claimChallenge(p, c).error, "claimed challenge rejects reuse");
  }
  assert.equal(p.progression.tower.dailyBonusDay, day);
  assert.ok(newChallenge(p, "tower", 5).error, "floor 4 must clear first");
  // redoing a claimed floor yields no rewards.
  const replay = newChallenge(p, "tower", 1);
  const snapshot = JSON.stringify({ ore: p.ore, cult: p.cultivation, gems: p.gems, tower: p.progression.tower });
  const r2 = claimChallenge(p, finish(replay));
  assert.ok(r2.ok);
  assert.equal(r2.fresh, false);
  assert.deepEqual(r2.rewards, {});
  assert.equal(JSON.stringify({ ore: p.ore, cult: p.cultivation, gems: p.gems, tower: p.progression.tower }), snapshot);
});

test("daily first challenge at the highest floor doubles once per Beijing day", () => {
  const p = fixture(24).profile,
    t = Date.UTC(2026, 10, 20, 15, 59, 0);
  // clear floor 1 first so the day's boost is spent there
  claimChallenge(p, finish(newChallenge(p, "tower", 1)), t - 86400e3);
  const rewards = towerFloorRewards(2, p);
  const ore = p.ore;
  const r = claimChallenge(p, finish(newChallenge(p, "tower", 2)), t);
  assert.equal(r.doubled, true);
  assert.equal(p.ore - ore, rewards.ore * 2);
  // a second clear of the same day (next fresh floor) is not doubled
  const ore2 = p.ore;
  const r2 = claimChallenge(p, finish(newChallenge(p, "tower", 3)), t);
  assert.equal(r2.fresh, true);
  assert.equal(r2.doubled, false);
  assert.equal(p.ore - ore2, towerFloorRewards(3, p).ore);
  // the next Beijing day the doubling is available again
  const ore3 = p.ore;
  const r3 = claimChallenge(p, finish(newChallenge(p, "tower", 4)), t + 86400e3);
  assert.equal(r3.doubled, true);
  assert.equal(p.ore - ore3, towerFloorRewards(4, p).ore * 2);
});

test("every fifth floor flags a gear reward once, handed out by the engine", () => {
  const p = fixture(24).profile;
  for (let floor = 1; floor <= 5; floor++) {
    const r = claimChallenge(p, finish(newChallenge(p, "tower", floor)), towerDay() - floor);
    assert.equal(!!r.rewards.gear, floor % 5 === 0);
  }
});

test("engine run: waves come in threes, clean within 60s pays, timeout fails the floor", () => {
  const g = fixture(24);
  assert.ok(g.beginTrial("tower", 1).ok);
  assert.equal(g.world.props.length, 0);
  const coins = g.profile.coins;
  g.updateMission(3);
  assert.equal(g.mission.challenge.wave, 1);
  assert.ok(g.enemies.length >= 12);
  g.kill(g.enemies[0]);
  g.enemies = g.enemies.filter((e) => e.hp > 0);
  assert.equal(g.profile.coins, coins, "trial kills yield no campaign coins");
  clearWaves(g);
  assert.equal(g.mode, "victory");
  assert.equal(g.profile.progression.tower.best, 1);
  assert.ok(g.profile.ore > 10000);
  const again = new Game(JSON.parse(JSON.stringify(g.toSave())));
  again.start();
  assert.ok(again.inCamp, "reload abandons the trial and returns to camp");
  // timeout: simulate exceeding the limit
  const h = fixture(24);
  assert.ok(h.beginTrial("tower", 1).ok);
  h.mission.challenge.time = TOWER_LIMIT;
  h.updateMission(0.1);
  assert.equal(h.mode, "dead");
  assert.equal(h.mission.failed, true);
  assert.equal(h.profile.progression.tower.best, 0);
});

test("challenge structure cleanup rejects malformed or out-of-order floors", () => {
  const p = fixture(24).profile;
  p.progression.tower.best = 3;
  const good = newChallenge(p, "tower", 4);
  assert.ok(cleanChallenge(good, p));
  assert.equal(cleanChallenge(null, p), null);
  assert.equal(cleanChallenge({ ...good, kind: "daily" }, p), null);
  assert.equal(cleanChallenge({ ...good, id: 6 }, p), null, "floor beyond best+1 rejected");
  assert.equal(cleanChallenge({ ...good, id: 99 }, p), null);
  assert.equal(cleanChallenge({ ...good, wave: 9 }, p), null);
  p.completed = [0, 1];
  assert.equal(cleanChallenge(good, p), null, "locked tower rejects everything");
  assert.equal(challengeName(good), "问剑塔 · 第4层");
});
