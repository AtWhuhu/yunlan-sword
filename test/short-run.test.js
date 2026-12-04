import test from "node:test";
import assert from "node:assert/strict";
import { Game, STAGES, RUN_PHASES, phaseAt, BOSS_ARRIVAL, ELITE_SCHEDULE } from "../src/engine.js";
import { newProfile } from "../src/profile.js";
import { makeItem } from "../src/equipment.js";
import { seeded } from "../src/world.js";
import {
  BOSS_STAR_GATE, stageStars, regionStars, bossUnlocked, starFlags, countStars, recordStars, cleanStars,
} from "../src/stars.js";

const game = (stage = 0, stars = 3) => {
  const p = newProfile("sword", seeded(71));
  p.unlocked = stage;
  for (let i = 0; i < stage; i++) p.stars[i] = stars;
  const g = new Game(p, seeded(72));
  g.start();
  if (stage) assert.ok(g.enter(stage));
  return g;
};
const quiet = (g) => {
  g.enemies = [];
  g.spawnClock = Infinity;
  g.attackClock = Infinity;
  g.runPlan = null;
  g.affixClock = Infinity;
  g.profile.settings.autoSkills = false;
};
const play = (g, seconds) => {
  for (let i = 0; i < seconds * 20 && g.mode === "playing"; i++) {
    if (g.boonOffer) g.chooseBoon(0);
    g.update(0.05);
  }
};

test("every stage follows the fixed clear/hold/boss layout with its region hazard", () => {
  const hazards = ["quake", "poison", "frost", "fire", "feather", "vortex"];
  for (const s of STAGES) {
    assert.equal(s.type, ["clear", "clear", "hold", "clear", "clear", "hold", "clear", "boss"][s.index]);
    assert.equal(s.target, s.type === "clear" ? 40 + s.region * 8 : s.type === "hold" ? 75 : 1);
    assert.equal(s.hazard, hazards[s.region]);
    assert.ok(s.story.length > 0);
    assert.equal(!!s.opener, s.index === 0 && s.region > 0);
    if (s.opener) assert.deepEqual(Object.keys(s.opener).sort(), ["color", "hazard", "ruleHint", "ruleName", "stageName", "story"]);
  }
});

test("the run clock walks through vanguard, elite and finale and pauses with the menu", () => {
  assert.deepEqual(RUN_PHASES.map((p) => [p.id, p.from]), [["vanguard", 0], ["elite", 25], ["finale", 60]]);
  assert.equal(phaseAt(24.9), "vanguard");
  assert.equal(phaseAt(25), "elite");
  assert.equal(phaseAt(59.9), "elite");
  assert.equal(phaseAt(60), "finale");
  const g = game();
  quiet(g);
  const seen = new Set();
  for (let i = 0; i < 65 * 20; i++) {
    if (g.boonOffer) g.chooseBoon(0);
    g.update(0.05);
    seen.add(g.mission.phase);
  }
  assert.deepEqual([...seen], ["vanguard", "elite", "finale"]);
  assert.equal(g.mission.limit, 90);
  const at = g.mission.clock;
  g.uiPaused = true;
  play(g, 5);
  assert.equal(g.mission.clock, at);
  assert.equal(g.objective().phase, "finale");
});

test("spawning follows the timeline: edge packs early, scheduled elites mid-run, the boss at the finale", () => {
  const g = game();
  g.profile.settings.autoSkills = false;
  g.attackClock = Infinity;
  play(g, 3);
  assert.ok(g.enemies.length > 0, "vanguard packs arrive");
  assert.ok(g.enemies.every((e) => !e.elite && e.aggro === "chase"));
  play(g, ELITE_SCHEDULE.clear[0] - g.mission.clock + 0.2);
  assert.ok(g.enemies.some((e) => e.elite), "first elite arrives in the elite phase");
  const b = game(7);
  quiet(b);
  b.mission.time = BOSS_ARRIVAL - 2.1;
  b.updateMission(0.05);
  assert.equal(b.mission.bossIntro, null);
  b.updateMission(0.1);
  assert.equal(b.mission.bossIntro.name, b.region.boss, "a two-second name banner precedes the boss");
  assert.ok(b.events.some((e) => e.type === "bossIntro"));
  assert.ok(!b.enemies.some((e) => e.boss));
  b.mission.time = BOSS_ARRIVAL;
  b.updateMission(0.05);
  assert.equal(b.enemies.filter((e) => e.boss).length, 1);
  b.updateMission(0.05);
  assert.equal(b.enemies.filter((e) => e.boss).length, 1, "only one boss");
});

test("each stage hangs its region hazard on a timer without new hazard kinds", () => {
  const kinds = {};
  for (let region = 0; region < 6; region++) {
    const g = game(region * 8);
    quiet(g);
    g.affixClock = 0;
    g.updateAffix(0.05);
    const tagged = [...g.hazards, ...g.projectiles].filter((h) => h.affix === g.stage.hazard);
    assert.ok(tagged.length > 0, `region ${region} hazard`);
    kinds[g.stage.hazard] = [...new Set(tagged.map((h) => h.kind))].sort().join();
    assert.ok(g.affixClock > 0);
  }
  assert.deepEqual(kinds, {
    quake: "circle", poison: "poison", frost: "frost,ice", fire: "fire", feather: "feather", vortex: "vortex",
  });
});

test("a clear run that misses its target fails at 90 seconds; a hold run wins at 75 seconds", () => {
  const g = game();
  quiet(g);
  g.mission.kills = g.stage.target - 1;
  play(g, 89.9);
  assert.equal(g.mode, "playing");
  play(g, 0.3);
  assert.equal(g.mode, "dead");
  assert.equal(g.mission.failed, true);
  assert.equal(g.mission.failReason, "timeout");
  assert.equal(g.mission.downed, false);
  assert.ok(g.player.hp > 0);
  assert.equal(g.profile.completed.length, 0);
  const h = game(2);
  quiet(h);
  play(h, 74.9);
  assert.equal(h.mode, "playing");
  play(h, 0.3);
  assert.equal(h.mode, "victory");
  assert.equal(h.mission.finished, true);
  assert.ok(h.mission.clock >= 75 && h.mission.clock < 75.2);
  assert.ok(h.profile.completed.includes(2));
  assert.equal(h.objective().ratio, 1);
});

test("stars: one for the clear, one for 60 seconds (hold: half health), one for never being downed", () => {
  assert.deepEqual(starFlags({ type: "clear", clock: 59 }), [true, true, true]);
  assert.deepEqual(starFlags({ type: "clear", clock: 61 }), [true, false, true]);
  assert.deepEqual(starFlags({ type: "hold", clock: 75, hpRatio: 0.49 }), [true, false, true]);
  assert.deepEqual(starFlags({ type: "hold", clock: 75, hpRatio: 0.5 }), [true, true, true]);
  assert.deepEqual(starFlags({ type: "boss", clock: 80, downed: true }), [true, false, false]);
  assert.deepEqual(starFlags({ type: "clear", won: false }), [false, false, false]);
  assert.equal(countStars([true, false, true]), 2);
  const g = game(2);
  quiet(g);
  g.player.hp = g.stats.hp * 0.4;
  g.mission.time = 75;
  g.updateMission(0.05);
  assert.equal(g.mission.stars, 2);
  assert.deepEqual(g.mission.starFlags, [true, false, true]);
  assert.equal(stageStars(g.profile, 2), 2);
  const p = newProfile();
  assert.equal(recordStars(p, 3, 2), 2);
  assert.equal(recordStars(p, 3, 1), 2, "best result kept");
  assert.equal(recordStars(p, 3, 3), 3);
  assert.deepEqual(cleanStars({ 3: 9, 99: 2, x: 1, 4: -1 }, [0, 3]), { 0: 1, 3: 3 });
});

test("a failed run keeps half of the uncollected drops and never takes anything away", () => {
  const g = game();
  quiet(g);
  const p = g.profile;
  const items = Array.from({ length: 5 }, (_, i) => makeItem(p, g.random, 0, { tier: i % 2 }));
  for (const item of items) g.drop(0, 0, "item", { item });
  const starter = makeItem(p, g.random, 0, { tier: 1 });
  g.drop(0, 0, "item", { item: starter, starterWeapon: true });
  g.drop(0, 0, "ore", { amount: 3 });
  g.drop(0, 0, "ore", { amount: 4 });
  g.drop(0, 0, "gem", { key: "ruby:1", amount: 1 });
  g.drop(0, 0, "gem", { key: "ruby:1", amount: 1 });
  const before = { coins: p.coins, ore: p.ore, bag: p.inventory.length, ruby: p.gems["ruby:1"] || 0 };
  g.mission.time = 90;
  g.updateMission(0.05);
  assert.equal(g.mission.failReason, "timeout");
  assert.equal(g.mission.loot.kept, 0.5);
  assert.equal(g.drops.length, 0);
  assert.equal(p.inventory.length, before.bag + 1 + 3, "starter weapon plus the better half of five items");
  assert.ok(p.inventory.includes(starter));
  assert.equal(p.ore, before.ore + 3, "half of seven ore, rounded down");
  assert.equal(p.gems["ruby:1"], before.ruby + 1);
  assert.ok(p.coins >= before.coins);
  assert.equal(g.mission.loot.items.length, 4);
});

test("dying fails the run as downed and keeps half the drops", () => {
  const g = game();
  quiet(g);
  for (let i = 0; i < 2; i++) g.drop(0, 0, "item", { item: makeItem(g.profile, g.random, 0) });
  const bag = g.profile.inventory.length;
  g.player.invincible = 0;
  g.hurt(1e9);
  assert.equal(g.mode, "dead");
  assert.equal(g.mission.failReason, "downed");
  assert.equal(g.mission.downed, true);
  assert.equal(g.profile.inventory.length, bag + 1);
  assert.equal(g.profile.stats.deaths, 1);
  const clock = g.mission.clock;
  g.update(0.05);
  g.updateMission(0.05);
  assert.equal(g.mission.clock, clock, "no further timeline after a failure");
});

test("the boss stage needs 16 stars in its region unless it was already cleared", () => {
  assert.equal(BOSS_STAR_GATE, 16);
  const g = game(0);
  const p = g.profile;
  p.unlocked = 7;
  for (let i = 0; i < 7; i++) p.stars[i] = 2;
  assert.equal(regionStars(p, 0), 14);
  assert.equal(bossUnlocked(p, 0), false);
  assert.equal(g.enter(7), false);
  assert.equal(g.stageId, 0);
  p.stars[0] = 3;
  p.stars[1] = 3;
  assert.equal(regionStars(p, 0), 16);
  assert.equal(bossUnlocked(p, 0), true);
  assert.equal(g.enter(7), true);
  assert.equal(g.stage.type, "boss");
  p.stars = {};
  p.completed.push(7);
  assert.ok(g.enter(6));
  assert.equal(g.enter(7), true, "a cleared boss can be replayed");
  assert.equal(regionStars(p, 1), 0);
});

test("two boon offers are guaranteed in every run even without kills", () => {
  const g = game();
  quiet(g);
  play(g, 24);
  assert.equal(g.runBoons.offers, 0);
  play(g, 2);
  assert.equal(g.runBoons.offers, 1, "25-second floor");
  play(g, 36);
  assert.equal(g.runBoons.offers, 2, "60-second floor");
});
