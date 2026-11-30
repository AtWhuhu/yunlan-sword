import test from "node:test";
import assert from "node:assert/strict";
import {
  BOONS,
  FUSIONS,
  BOON_KILL_STEP,
  BOON_KILL_GROWTH,
  BOON_ELITE_KILLS,
  BOON_MAX_OFFERS,
  boonThreshold,
  newRunBoons,
  cleanRunBoons,
  boonPool,
  drawOffer,
  noteKill,
  noteStage,
  pickBoon,
  boonEffects,
} from "../src/boons.js";
import { newProfile } from "../src/profile.js";
import { seeded } from "../src/world.js";

const profile = (cls = "sword") => newProfile(cls, seeded(7));
const mulberry = (seed) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

test("boonPool gates by class, max rank, pet and artifact requirements", () => {
  const p = profile("sword");
  const run = newRunBoons();
  const pool = boonPool(run, p);
  assert.ok(pool.every((b) => !b.cls || b.cls === "sword"));
  assert.ok(!pool.some((b) => b.id === "th_chain" || b.id === "sp_flame"));
  // cm_pet / cm_artifact locked until growth unlocked + equipped.
  assert.ok(!pool.some((b) => b.requires));
  p.growth.pets = { ember: { level: 1, star: 1 } };
  p.growth.pet = "ember";
  // growthUnlocked gates still apply before enough stages are cleared.
  assert.equal(boonPool(run, p).some((b) => b.id === "cm_pet"), false);
  p.completed = [0, 1, 2, 3, 4];
  assert.ok(boonPool(run, p).some((b) => b.id === "cm_pet"));
  p.growth.artifacts = { seal: { level: 1 } };
  p.growth.artifact = "seal";
  assert.ok(boonPool(run, p).some((b) => b.id === "cm_artifact"));
  p.growth.pet = null;
  assert.equal(boonPool(run, p).some((b) => b.id === "cm_pet"), false);
  // maxed boons leave the pool.
  run.ranks.sw_split = 3;
  assert.ok(!boonPool(run, p).some((b) => b.id === "sw_split"));
});

test("drawOffer yields up to 3 unique cards, at least 2 class cards", () => {
  const p = profile("thunder");
  const run = newRunBoons();
  const rng = mulberry(42);
  for (let k = 0; k < 50; k++) {
    const offer = drawOffer(run, p, rng);
    assert.ok(offer.length >= 1 && offer.length <= 3);
    assert.equal(new Set(offer.map((c) => c.id)).size, offer.length);
    const classCards = offer.filter(
      (c) => BOONS.find((b) => b.id === c.id).cls === "thunder",
    );
    const classPool = boonPool(run, p).filter((b) => b.cls === "thunder");
    if (classPool.length >= 2) assert.ok(classCards.length >= 2);
    for (const c of offer) assert.equal(c.rank, (run.ranks[c.id] || 0) + 1);
  }
});

test("holding one fusion part heavily weights the partner card", () => {
  const count = (held, samples) => {
    const p = profile("sword");
    const run = newRunBoons();
    run.ranks.sw_split = held;
    const rng = mulberry(9);
    let n = 0;
    for (let i = 0; i < samples; i++)
      if (drawOffer(run, p, rng).some((c) => c.id === "sw_orbit")) n++;
    return n / samples;
  };
  const withPart = count(1, 2000);
  const without = count(0, 2000);
  assert.ok(withPart > without * 1.5, `${withPart} vs ${without}`);
});

test("pickBoon fuses exactly once when both parts held", () => {
  const run = newRunBoons();
  assert.equal(pickBoon(run, "sw_split", "sword").fusion, null);
  const res = pickBoon(run, "sw_orbit", "sword");
  assert.equal(res.fusion.id, "wanjian");
  assert.equal(run.fusion.name, "万剑归宗");
  // A second fusion cannot trigger again.
  run.ranks.sw_split = 0;
  assert.equal(pickBoon(run, "sw_split", "sword").fusion, null);
});

test("noteKill escalates kill thresholds, weights elites, triggers on boss, and caps offers", () => {
  const run = newRunBoons();
  assert.equal(boonThreshold(run), BOON_KILL_STEP);
  for (let i = 0; i < BOON_KILL_STEP - 1; i++)
    assert.equal(noteKill(run, {}), false);
  assert.equal(noteKill(run, {}), true);
  assert.equal(run.queue, 1);
  // Second threshold is higher so drafts space out over a run.
  const secondNeed = boonThreshold(run);
  assert.equal(secondNeed, BOON_KILL_STEP + BOON_KILL_GROWTH);
  // An elite counts as BOON_ELITE_KILLS toward the next threshold instead of interrupting immediately.
  assert.equal(noteKill(run, { elite: true }), false);
  assert.equal(run.kills, BOON_ELITE_KILLS);
  assert.equal(noteKill(run, { boss: true }), true);
  assert.equal(run.queue, 2);
  run.offers = BOON_MAX_OFFERS - run.queue;
  assert.equal(noteKill(run, { boss: true }), false);
  assert.equal(noteStage(run), false);
});

test("noteStage queues offers until the cap", () => {
  const run = newRunBoons();
  assert.ok(noteStage(run));
  run.offers = BOON_MAX_OFFERS;
  run.queue = 0;
  assert.equal(noteStage(run), false);
});

test("cleanRunBoons drops unknown ids, clamps ranks and fusion", () => {
  const raw = {
    ranks: { sw_split: 99, nope: 2, sw_orbit: 1 },
    kills: -5,
    offers: 99,
    queue: 2,
    fusion: { id: "wanjian", name: "万剑归宗" },
  };
  const c = cleanRunBoons(raw, "sword");
  assert.equal(c.ranks.sw_split, 3);
  assert.equal(c.ranks.nope, undefined);
  assert.equal(c.kills, 0);
  assert.equal(c.offers, BOON_MAX_OFFERS);
  assert.equal(c.queue, 2);
  assert.equal(c.fusion.id, "wanjian");
  // Fusion dropped when a part is missing or class mismatched.
  const noPart = cleanRunBoons(
    { ...raw, ranks: { sw_split: 1 } },
    "sword",
  );
  assert.equal(noPart.fusion, null);
  assert.equal(cleanRunBoons(raw, "thunder").fusion, null);
});

test("boonEffects is fully neutral at rank zero and scales with rank", () => {
  const z = boonEffects(newRunBoons());
  assert.equal(z.cleaveExtra, 0);
  assert.equal(z.orbitScale, 1);
  assert.equal(z.orbitDamage, 1);
  assert.equal(z.shardChance, 0);
  assert.equal(z.meteorChance, 0);
  assert.equal(z.echo, 0);
  assert.equal(z.killBlast, null);
  assert.equal(z.chainExtra, 0);
  assert.equal(z.stormBolts, 0);
  assert.equal(z.judgeExtra, 0);
  assert.equal(z.skillCdMult, 1);
  assert.equal(z.staminaRefund, 0);
  assert.equal(z.thrustScale, 1);
  assert.equal(z.spinPull, false);
  assert.equal(z.dragonExtra, 0);
  assert.equal(z.furyHaste, 0);
  assert.equal(z.pierceShot, 0);
  assert.equal(z.critBonus, 0);
  assert.equal(z.critMult, 1.75);
  assert.equal(z.petCdMult, 1);
  assert.equal(z.petDamage, 1);
  assert.equal(z.artifactCdMult, 1);
  assert.equal(z.burstGain, 1);
  assert.equal(z.burstExtra, 0);
  assert.equal(z.fusion, null);
  const run = newRunBoons();
  run.ranks = { sw_split: 1, th_chain: 2, cm_crit: 3, sw_orbit: 1 };
  const fx = boonEffects(run);
  assert.equal(fx.cleaveExtra, 2);
  assert.equal(fx.chainExtra, 6);
  assert.equal(fx.critBonus, 0.28);
  assert.equal(fx.critMult, 2.5);
  run.fusion = { id: "wanjian", name: "万剑归宗" };
  assert.equal(boonEffects(run).fusion, "wanjian");
});

test("cm_intent joins the shared pool for every class and boosts burst gain/duration", () => {
  assert.equal(BOONS.length, 22);
  for (const cls of ["sword", "thunder", "spear"]) {
    const p = profile(cls);
    assert.ok(boonPool(newRunBoons(), p).some((b) => b.id === "cm_intent"));
  }
  const run = newRunBoons();
  run.ranks.cm_intent = 2;
  const fx = boonEffects(run);
  assert.ok(Math.abs(fx.burstGain - 1.8) < 1e-9);
  assert.equal(fx.burstExtra, 3);
});
