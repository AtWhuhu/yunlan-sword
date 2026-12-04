import test from "node:test";
import assert from "node:assert/strict";
import { newProfile, cleanProfile } from "../src/profile.js";
import {
  newProgression,
  cleanProgression,
  progressionUnlocked,
  towerUnlocked,
  towerDay,
  towerFloorRewards,
  towerError,
  claimTowerFloor,
  towerGearTier,
  TOWER_GEM_TYPES,
} from "../src/progression.js";
import { towerFloorCap } from "../src/progression-caps.js";
import { seeded } from "../src/world.js";

// 通关 1-8 的存档位：completed 0..7，unlocked 8。
const profile = (completes = 8) => {
  const p = newProfile("sword", seeded(7));
  p.completed = Array.from({ length: completes }, (_, i) => i);
  p.unlocked = Math.max(0, completes);
  return p;
};

test("progression schema is only the tower, cleaned and idempotent", () => {
  const q = newProgression();
  assert.deepEqual(q, { tower: { best: 0, claimed: [], dailyBonusDay: -1 } });
  const p = profile();
  p.progression.tower = {
    best: 3,
    claimed: [1, 2, 3, 9, -4],
    dailyBonusDay: 42,
  };
  const cleaned = cleanProfile(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(cleaned.progression.tower, {
    best: 3,
    claimed: [1, 2, 3],
    dailyBonusDay: 42,
  });
  cleaned.progression.tower.best = 99;
  const recleaned = cleanProfile(JSON.parse(JSON.stringify(cleaned)));
  assert.equal(
    recleaned.progression.tower.best,
    towerFloorCap(cleaned),
    "best clamped to the realm cap",
  );
  const dirty = cleanProgression(
    { tower: { best: "x", claimed: "y", dailyBonusDay: "z" } },
    p,
  );
  assert.deepEqual(dirty.tower, { best: 0, claimed: [], dailyBonusDay: -1 });
});

test("tower unlocks at 1-8 and progressionUnlocked defers to LATE_SYSTEMS", () => {
  const p = profile(6);
  assert.equal(towerUnlocked(p), false);
  assert.equal(progressionUnlocked(p, "tower"), false);
  assert.equal(progressionUnlocked(p, "flight"), false);
  p.completed.push(7);
  p.unlocked = 8;
  assert.equal(towerUnlocked(p), true);
  assert.equal(progressionUnlocked(p, "tower"), true);
});

test("towerDay follows the UTC+8 daily boundary used for the double bonus", () => {
  const day = 86400000;
  assert.equal(towerDay(0), 0);
  assert.equal(towerDay(day - 28800000 - 1), 0);
  assert.equal(towerDay(day - 28800000), 1);
  assert.equal(towerDay(10 * day), 10);
});

test("floor rewards scale, gear drops every five floors, gem type follows region", () => {
  const p = profile(48);
  const r1 = towerFloorRewards(1, p);
  assert.equal(r1.ore, 3);
  assert.equal(r1.cultivation, 95);
  assert.equal(r1.gear, false);
  assert.equal(r1.gems["jade:1"], 1);
  const r10 = towerFloorRewards(10, p);
  assert.equal(r10.gear, true);
  assert.equal(r10.gems["jade:2"], 2);
  const early = profile(8);
  early.unlocked = 0;
  early.completed = [];
  const low = towerFloorRewards(1, early);
  assert.equal(low.gems["ruby:1"], 1);
  const mid = towerFloorRewards(1, profile(8));
  assert.equal(mid.gems["jade:1"], 1);
  assert.deepEqual(TOWER_GEM_TYPES, [
    "ruby",
    "jade",
    "amber",
    "moon",
    "ruby",
    "jade",
  ]);
  assert.equal(towerGearTier(early), 1, "一境顶品为良品");
  assert.equal(towerGearTier(profile(8)), 2, "二境顶品为灵品");
});

test("towerError orders locked, malformed, realm-cap and sequential checks", () => {
  const p = profile(8);
  const locked = profile(7);
  assert.match(towerError(locked, 1), /通关 1-8/);
  assert.match(towerError(p, 1.5), /逐层/);
  assert.match(towerError(p, 0), /逐层/);
  assert.match(towerError(p, 31), /逐层/);
  assert.equal(towerFloorCap(p), 5);
  assert.match(towerError(p, 6), /第 5 层/);
  assert.equal(towerError(p, 1), null);
  p.progression.tower.best = 1;
  p.progression.tower.claimed = [1];
  assert.match(towerError(p, 3), /逐层/);
  assert.equal(towerError(p, 2), null);
});

test("claiming the tower grants once, doubles the daily first clear and never respends", () => {
  const p = profile(48);
  p.progression.tower = { best: 0, claimed: [], dailyBonusDay: -1 };
  const now = 8 * 3600000; // day 1 in the UTC+8 tower calendar
  const first = claimTowerFloor(p, 1, now);
  assert.equal(first.ok, true);
  assert.equal(first.fresh, true);
  assert.equal(first.doubled, true);
  assert.equal(p.ore, 12 + 6);
  assert.equal(p.cultivation, 190);
  assert.equal(p.gems["jade:1"], 2);
  assert.equal(p.progression.tower.best, 1);
  assert.equal(p.progression.tower.dailyBonusDay, towerDay(now));

  // 同日第二层不翻倍；重复领取不加仓也不报错。
  const second = claimTowerFloor(p, 2, now);
  assert.equal(second.doubled, false);
  const saved = JSON.stringify(p);
  const again = claimTowerFloor(p, 1, now);
  assert.equal(again.ok, true);
  assert.equal(again.fresh, false);
  assert.deepEqual(again.rewards, {});
  assert.equal(JSON.stringify(p), saved);

  // 跨日重新触发翻倍；跳过层与越境封顶被拒绝。
  const nextDay = claimTowerFloor(p, 3, now + 86400000);
  assert.equal(nextDay.doubled, true);
  assert.equal(p.progression.tower.dailyBonusDay, towerDay(now + 86400000));
  assert.match(claimTowerFloor(p, 5, now).error, /逐层/);
});
