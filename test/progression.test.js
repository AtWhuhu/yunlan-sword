import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { cleanProfile, characterStats } from "../src/profile.js";
import {
  grantProgression,
  advanceProgression,
  progressionCost,
  progressionUnlocked,
  researchThresholds,
  recordProgressionKill,
  codexStars,
  cleanProgression,
} from "../src/progression.js";
import { beginFarming, settleOffline } from "../src/farming.js";
import { seeded } from "../src/world.js";
import { View } from "../src/render.js";
function fixture(level = 12) {
  const g = new Game(null, seeded(271));
  g.start();
  Object.assign(g.profile, {
    completed: Array.from({ length: level - 1 }, (_, i) => i),
    unlocked: Math.max(0, level - 1),
    coins: 100000,
    ore: 100000,
    realm: 2,
  });
  grantProgression(g.profile);
  g.refreshStats();
  return g;
}
test("late unlock migration grants earned supplies once, not encounters or fabricated research", () => {
  const g = fixture(9),
    raw = JSON.parse(JSON.stringify(g.profile));
  delete raw.progression;
  assert.equal(cleanProfile(raw).progression.feathers, 0);
  raw.completed.push(8);
  const ten = cleanProfile(raw);
  assert.equal(ten.progression.feathers, 12);
  assert.equal(ten.progression.ink, 0);
  ten.completed.push(9, 10);
  const twelve = cleanProfile(ten);
  assert.equal(twelve.progression.ink, 12);
  assert.deepEqual(twelve.progression.codex, {});
  assert.deepEqual(cleanProfile(twelve).progression, twelve.progression);
  twelve.progression.codex = {
    "0:0": { kills: 0, stars: 3 },
    "9:boss": { kills: 100, stars: 3 },
  };
  twelve.progression.flights = { constructor: 99, leaf: -1 };
  const q = cleanProfile(twelve).progression;
  assert.equal(q.codex["0:0"].stars, 0);
  assert.equal(q.codex["9:boss"], undefined);
  assert.deepEqual(q.flights, {});
});
test("flight training is stage gated, bounded and atomic on invalid or unaffordable requests", () => {
  const locked = fixture(9);
  const before = JSON.stringify(locked.profile);
  assert.ok(locked.advance("awaken", "leaf").error);
  assert.equal(JSON.stringify(locked.profile), before);
  const g = fixture(10),
    p = g.profile;
  assert.ok(!g.advance("awaken", "leaf").error);
  assert.equal(p.progression.feathers, 8);
  p.progression.feathers = 999;
  for (let n = 1; n < 10; n++)
    assert.ok(!g.advance("flightLevel", "leaf").error);
  assert.equal(p.progression.flights.leaf, 10);
  const snapshot = JSON.stringify(p);
  assert.ok(g.advance("flightLevel", "leaf").error);
  assert.equal(JSON.stringify(p), snapshot);
  p.coins = 0;
  const poor = JSON.stringify(p);
  assert.ok(g.advance("awaken", "ember").error);
  assert.equal(JSON.stringify(p), poor);
  assert.ok(g.advance("equipFlight", "__proto__").error);
});
test("riding changes actual movement and switching progression never heals by toggling", () => {
  const g = fixture(12);
  g.advance("awaken", "leaf");
  g.enter(0, { camp: true });
  g.world.props = [];
  g.enemies = [];
  const start = { x: g.player.x, y: g.player.y },
    base = g.stats.speed;
  g.setMove(1, 0);
  for (let i = 0; i < 15; i++) g.update(1 / 60);
  const walk = g.player.x - start.x;
  g.player.x = start.x;
  g.player.y = start.y;
  g.player.hp = 47;
  g.advance("ride");
  assert.ok(g.stats.speed > base);
  for (let i = 0; i < 15; i++) g.update(1 / 60);
  assert.ok(g.player.x - start.x > walk + 5);
  g.player.hp = 47;
  g.advance("title", "path");
  g.advance("title", null);
  g.advance("ride");
  assert.ok(g.player.hp <= 47);
  const resumed = new Game(JSON.parse(JSON.stringify(g.toSave())));
  resumed.start();
  assert.equal(resumed.profile.progression.flights.leaf, 1);
});
test("one title and researched codex stars stack with equipment, not with other unselected titles", () => {
  const g = fixture(17),
    p = g.profile,
    base = characterStats(p);
  g.advance("title", "path");
  assert.ok(g.stats.atk > base.atk);
  g.advance("title", "traveler");
  assert.equal(g.stats.atk, base.atk);
  assert.equal(g.stats.speed, base.speed + 8);
  assert.ok(g.advance("title", "summit").error);
  g.advance("title", null);
  p.progression.codex["0:0"] = { kills: 100, stars: 0 };
  p.progression.ink = 20;
  for (let i = 0; i < 3; i++) assert.ok(!g.advance("research", "0:0").error);
  assert.equal(codexStars(p), 3);
  assert.ok(g.stats.atk > base.atk);
  assert.ok(g.stats.hp > base.hp);
  const snapshot = JSON.stringify(p);
  assert.ok(g.advance("research", "0:0").error);
  assert.equal(JSON.stringify(p), snapshot);
});
test("codex kill thresholds and region/species records represent actual encounters", () => {
  const g = fixture(12),
    p = g.profile;
  for (const e of [{ skin: 2 }, { skin: 3, elite: true }, { boss: true }]) {
    p.stats.kills++;
    recordProgressionKill(p, e, 18);
  }
  for (const k of ["2:2", "2:elite", "2:boss"])
    assert.equal(p.progression.codex[k].kills, 1);
  assert.equal(p.progression.codex["0:0"], undefined);
  assert.deepEqual(researchThresholds("2:boss"), [1, 3, 9]);
  assert.ok(!g.advance("research", "2:boss").error);
  const before = JSON.stringify(p);
  assert.ok(g.advance("research", "2:boss").error);
  assert.equal(JSON.stringify(p), before);
});
test("live and estimated offline harvest feed unlocked progression without changing played time", () => {
  const g = fixture(12),
    p = g.profile;
  g.enter(0, { freeEntry: true });
  p.stats.kills = 11;
  const feathers = p.progression.feathers,
    e = g.spawn({ x: g.player.x, y: g.player.y - 70 });
  g.kill(e);
  assert.equal(p.progression.feathers, feathers + 1);
  assert.equal(
    Object.values(p.progression.codex).reduce((n, c) => n + c.kills, 0),
    1,
  );
  const played = p.played,
    oldCount = p.stats.kills,
    run = beginFarming(
      p,
      g.stats,
      { kind: "offline", stageId: 0, budget: 1000, seconds: 300 },
      10000,
    );
  assert.ok(!run.error);
  const report = settleOffline(p, 100000);
  assert.ok(report.kills > 0);
  assert.equal(p.played, played);
  assert.equal(p.stats.kills, oldCount + report.kills);
  assert.equal(
    Object.values(p.progression.codex).reduce((n, c) => n + c.kills, 0),
    1 + report.kills,
  );
  const saved = JSON.stringify(p);
  settleOffline(p, 100000);
  assert.equal(JSON.stringify(p), saved);
});
test("locked progression never applies imported flight or title bonuses", () => {
  const g = fixture(9),
    base = characterStats(g.profile);
  g.profile.progression.flight = "leaf";
  g.profile.progression.flights.leaf = 10;
  g.profile.progression.riding = true;
  g.profile.progression.title = "path";
  assert.deepEqual(characterStats(g.profile), base);
  assert.equal(progressionUnlocked(g.profile, "flight"), false);
});
test("progression panels expose usable flight and codex actions and honest future-system locks", () => {
  const g = fixture(12),
    gradient = { addColorStop() {} },
    noop = () => {};
  const ctx = new Proxy(
    {
      measureText: (t) => ({ width: String(t).length * 7 }),
      createLinearGradient: () => gradient,
      createRadialGradient: () => gradient,
    },
    { get: (o, k) => (k in o ? o[k] : noop) },
  );
  const v = new View({ getContext: () => ctx }, g);
  v.open("cultivation");
  v.draw();
  assert.ok(v.buttons.some((b) => b.id === "tabprogression"));
  v.open("progression");
  v.draw();
  assert.ok(v.buttons.some((b) => b.id === "flightTrain"));
  v.lateTab = "collection";
  v.draw();
  assert.ok(v.buttons.some((b) => b.id === "titlepath"));
  v.collectionTab = "codex";
  v.draw();
  assert.ok(v.buttons.some((b) => b.id === "codexRegion"));
  assert.ok(v.buttons.some((b) => b.id === "research0:boss"));
  for (const id of ["sets", "meridians", "trials"]) {
    v.lateTab = id;
    v.draw();
    assert.ok(v.buttons.some((b) => b.id === "lateContinue"));
  }
});
