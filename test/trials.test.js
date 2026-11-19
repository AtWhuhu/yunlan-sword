import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { grantProgression } from "../src/progression.js";
import {
  newChallenge,
  claimChallenge,
  trialDay,
  trialError,
  recordChallengeStart,
} from "../src/trials.js";
import { cleanProfile } from "../src/profile.js";
import { makeItem, SLOTS } from "../src/equipment.js";
import { seeded } from "../src/world.js";
import { View } from "../src/render.js";
function fixture(level = 24) {
  const g = new Game(null, seeded(9791));
  g.start();
  Object.assign(g.profile, {
    completed: Array.from({ length: level - 1 }, (_, i) => i),
    unlocked: Math.max(0, level - 1),
    coins: 40000,
    ore: 10000,
    cultivation: 10000,
    realm: 2,
    potions: 30,
  });
  grantProgression(g.profile);
  g.refreshStats();
  g.enter(level - 1, { camp: true });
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
test("daily gating is per theme and Beijing date, survives reloads and blocks backward-clock duplication", () => {
  const g = fixture(),
    p = g.profile,
    t = Date.UTC(2026, 10, 20, 15, 59, 59),
    q = p.progression;
  assert.equal(trialDay(t + 2000), trialDay(t) + 1);
  const c = newChallenge(p, "daily", "flight", t);
  recordChallengeStart(p, c);
  assert.equal(q.feathers, 12);
  assert.ok(claimChallenge(p, c, t).error);
  finish(c);
  const old = p.coins;
  assert.ok(claimChallenge(p, c, t + 2000).ok);
  assert.equal(q.feathers, 20);
  assert.equal(p.coins, old);
  const restored = cleanProfile(p);
  assert.ok(trialError(restored, "daily", "flight", t));
  assert.ok(!trialError(restored, "daily", "flight", t + 2000));
  const next = newChallenge(restored, "daily", "flight", t + 2000);
  recordChallengeStart(restored, next);
  assert.ok(claimChallenge(restored, finish(next), t + 2000).ok);
  assert.ok(trialError(restored, "daily", "flight", t + 2000));
  assert.ok(!trialError(restored, "daily", "forge", t + 2000));
  const snapshot = JSON.stringify(restored);
  assert.ok(claimChallenge(restored, next, t + 2000).error);
  assert.equal(JSON.stringify(restored), snapshot);
});
test("thirty tower floors are sequential, reward once, and old floors stay rewardless even without receipts", () => {
  const p = fixture().profile;
  assert.ok(newChallenge(p, "tower", 2).error);
  for (let floor = 1; floor <= 30; floor++) {
    const c = newChallenge(p, "tower", floor);
    assert.ok(claimChallenge(p, finish(c)).ok);
    assert.equal(p.progression.tower.best, floor);
    assert.ok(claimChallenge(p, c).error);
  }
  assert.ok(newChallenge(p, "tower", 31).error);
  p.progression.tower.claimed = [];
  const before = JSON.stringify(p),
    practice = newChallenge(p, "tower", 1);
  const result = claimChallenge(p, finish(practice));
  assert.equal(result.practice, true);
  assert.deepEqual(result.rewards, {});
  assert.equal(JSON.stringify(p), before);
});
test("three real arena waves exclude normal campaign, coin, core and equipment rewards across save and victory", () => {
  const g = fixture(),
    p = g.profile,
    oldCompleted = [...p.completed],
    coins = p.coins,
    food = p.growth.petFood,
    essence = p.essence;
  assert.ok(g.beginTrial("daily", "forge").ok);
  assert.equal(g.world.props.length, 0);
  assert.equal(g.world.objects.length, 0);
  assert.equal(g.enemies.length, 0);
  g.updateMission(3);
  assert.equal(g.mission.challenge.wave, 1);
  assert.equal(g.enemies.length, 12);
  assert.ok(g.enemies.every((e) => e.trial));
  const remaining = g.enemies.length;
  g.updateMission(30);
  assert.equal(g.enemies.length, remaining);
  assert.equal(g.mission.challenge.wave, 1);
  g.kill(g.enemies[0]);
  g.enemies = g.enemies.filter((e) => e.hp > 0);
  assert.equal(p.coins, coins);
  assert.equal(p.cultivation, 10000);
  assert.equal(g.drops.length, 0);
  const resumed = new Game(JSON.parse(JSON.stringify(g.toSave())));
  resumed.start();
  assert.equal(resumed.mission.challenge.wave, 1);
  assert.equal(resumed.enemies.length, 11);
  assert.equal(resumed.world.props.length, 0);
  clearWaves(resumed);
  assert.equal(resumed.mode, "victory");
  assert.ok(resumed.mission.challenge.rewarded);
  assert.equal(resumed.profile.progression.setDust, p.progression.setDust + 5);
  assert.equal(resumed.profile.coins, coins);
  assert.equal(resumed.profile.growth.petFood, food);
  assert.equal(resumed.profile.essence, essence);
  assert.equal(resumed.drops.length, 0);
  assert.deepEqual(resumed.profile.completed, oldCompleted);
  const awarded = JSON.stringify(resumed.profile);
  assert.equal(resumed.claimVictory(), false);
  assert.equal(JSON.stringify(resumed.profile), awarded);
  assert.ok(resumed.returnCamp());
  assert.equal(resumed.stageId, 23);
  assert.ok(resumed.inCamp);
});
test("arena enemies beyond normal cleanup distance persist and cannot be skipped by running to a corner", () => {
  const g = fixture();
  g.beginTrial("daily", "flight");
  g.updateMission(3);
  const ids = g.enemies.map((e) => e.id);
  assert.equal(ids.length, 12);
  g.player.x = 500;
  g.player.y = 500;
  for (const e of g.enemies) {
    e.x = -500;
    e.y = -500;
    e.home = { x: -500, y: -500 };
  }
  g.updateEnemies(0);
  assert.deepEqual(
    g.enemies.map((e) => e.id),
    ids,
  );
  assert.equal(g.mission.kills, 0);
  g.updateMission(3);
  assert.equal(g.mission.challenge.wave, 1);
  assert.equal(g.mission.finished, false);
  const resumed = new Game(g.toSave(), seeded(23));
  resumed.start();
  assert.equal(resumed.enemies.length, 12);
  assert.ok(resumed.enemies.every((e) => e.trial));
});
test("fifth tower floor uses real boss half-health guard mechanics and surviving actors persist", () => {
  const g = fixture();
  g.profile.progression.tower.best = 4;
  assert.ok(g.beginTrial("tower", 5).ok);
  for (let wave = 0; wave < 2; wave++) {
    g.updateMission(3);
    for (const e of g.enemies) g.kill(e);
    g.enemies = [];
  }
  g.updateMission(3);
  const boss = g.enemies.find((e) => e.boss);
  assert.ok(boss);
  g.hitEnemy(boss, 1e9);
  assert.ok(boss.hp > 0);
  g.updateEnemies(0.01);
  assert.equal(boss.phase, 2);
  const guards = g.enemies.filter((e) => e.guardFor === boss.id);
  assert.equal(guards.length, 2);
  const hp = boss.hp;
  g.hitEnemy(boss, 1e9);
  assert.equal(boss.hp, hp);
  const saved = new Game(JSON.parse(JSON.stringify(g.toSave())));
  saved.start();
  const b = saved.enemies.find((e) => e.boss);
  assert.equal(b.phase, 2);
  assert.equal(saved.enemies.filter((e) => e.guardFor === b.id).length, 2);
  saved.hitEnemy(b, 1e9);
  assert.equal(b.hp, hp);
  for (const e of saved.enemies.filter((e) => !e.boss)) saved.kill(e);
  saved.hitEnemy(b, 1e9);
  saved.enemies = saved.enemies.filter((e) => e.hp > 0);
  saved.updateMission(0.1);
  assert.equal(saved.profile.progression.tower.best, 5);
  assert.equal(saved.drops.length, 0);
});
test("challenge deaths and reloads never manufacture first-clear or material rewards", () => {
  const g = fixture(),
    p = g.profile,
    q = structuredClone(p.progression);
  g.beginTrial("daily", "meridian");
  g.updateMission(3);
  g.player.invincible = 0;
  g.hurt(1e8);
  assert.equal(g.mode, "dead");
  for (const e of g.enemies) g.kill(e);
  g.enemies = [];
  g.mission.challenge.wave = 3;
  g.updateMission(3);
  assert.equal(g.mode, "dead");
  assert.equal(g.mission.finished, false);
  const resumed = new Game(JSON.parse(JSON.stringify(g.toSave())));
  resumed.start();
  assert.equal(resumed.mode, "dead");
  assert.equal(resumed.mission.finished, false);
  assert.equal(resumed.profile.progression.tokens, q.tokens);
  assert.equal(resumed.profile.progression.ink, q.ink);
  assert.equal(resumed.profile.completed.length, 23);
  assert.ok(resumed.beginTrial("daily", "meridian").ok);
});
test("locked or malformed challenge checkpoints do not turn into paid campaign victories", () => {
  const g = fixture(3),
    raw = g.toSave();
  raw.checkpoint.mission.challenge = {
    kind: "daily",
    id: "__proto__",
    day: trialDay(),
    wave: 3,
    finished: true,
  };
  raw.checkpoint.mission.finished = true;
  const resumed = new Game(raw);
  resumed.start();
  assert.ok(resumed.inCamp);
  assert.equal(resumed.mission.finished, false);
  assert.equal(resumed.profile.completed.length, 2);
  assert.ok(resumed.beginTrial("daily", "flight").error);
});
test("daily and tower UI give actual start, result, replay and safe-return actions", () => {
  const g = fixture(),
    noop = () => {},
    gradient = { addColorStop() {} };
  const ctx = new Proxy(
      {
        measureText: (t) => ({ width: String(t).length * 7 }),
        createLinearGradient: () => gradient,
        createRadialGradient: () => gradient,
      },
      { get: (o, k) => (k in o ? o[k] : noop) },
    ),
    v = new View({ getContext: () => ctx }, g);
  v.open("progression");
  v.lateTab = "trials";
  v.draw();
  assert.ok(v.buttons.some((b) => b.id === "dailyflight"));
  v.trialTab = "tower";
  v.draw();
  assert.ok(v.buttons.some((b) => b.id === "towerStart"));
  assert.ok(g.beginTrial("tower", 1).ok);
  v.close();
  clearWaves(g);
  v.draw();
  assert.ok(v.buttons.some((b) => b.id === "trialAgain"));
  assert.ok(v.buttons.some((b) => b.id === "trialBook"));
  assert.ok(v.buttons.some((b) => b.id === "trialCamp"));
});
