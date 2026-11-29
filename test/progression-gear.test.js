import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { cleanProfile } from "../src/profile.js";
import {
  grantProgression,
  equippedSets,
  meridianPoints,
  meridianBudget,
} from "../src/progression.js";
import {
  makeItem,
  SLOTS,
  quickMergeEquipment,
  bulkSalvageEquipment,
  salvageEquipment,
  mergeEquipment,
} from "../src/equipment.js";
import { canAutoSell } from "../src/farming.js";
import { seeded } from "../src/world.js";
import { growthKill, growthHit, processDeathBursts } from "../src/growth-combat.js";
import { View } from "../src/render.js";
function fixture(level = 20) {
  const g = new Game(null, seeded(763));
  g.start();
  Object.assign(g.profile, {
    completed: Array.from({ length: level - 1 }, (_, i) => i),
    unlocked: 47,
    coins: 1e6,
    ore: 10000,
    essence: 40,
    realm: 2,
  });
  grantProgression(g.profile);
  g.refreshStats();
  g.world.props = [];
  g.enemies = [];
  return g;
}
function wear(g, setId, count = 6) {
  const p = g.profile;
  p.inventory = SLOTS.map((slot) => {
    const i = makeItem(p, g.random, 15, { slot, tier: 2 });
    i.setId = setId;
    return i;
  });
  p.equipped = {};
  p.inventory.slice(0, count).forEach((i) => (p.equipped[i.slot] = i.uid));
  g.refreshStats();
}
test("all three sets trigger actual chained damage, a stronger blast or dodge shielding", () => {
  const g = fixture();
  wear(g, "night");
  assert.equal(equippedSets(g.profile).night, 6);
  assert.ok(g.growth.chain >= 3);
  const a = g.spawn({ x: g.player.x + 50, y: g.player.y }),
    b = g.spawn({ x: g.player.x + 70, y: g.player.y + 10 }),
    c = g.spawn({ x: g.player.x + 80, y: g.player.y - 10 });
  for (const e of [a, b, c]) e.hp = e.maxHP = 10000;
  growthHit(g, a, 100, true, false);
  assert.ok(b.hp < 10000 && c.hp < 10000);
  wear(g, "ember");
  const hp = b.hp;
  growthKill(g, a);
  assert.ok(g.deathBursts[0].r > 104);
  assert.ok(g.deathBursts[0].damage > g.stats.atk * .9);
  processDeathBursts(g);
  assert.ok(b.hp < hp);
  wear(g, "clear");
  g.player.shield = 0;
  g.player.hp = g.stats.hp / 2;
  assert.ok(g.dodge());
  assert.ok(g.player.shield >= g.stats.hp * 0.1);
  growthKill(g, a);
  assert.ok(g.player.hp > g.stats.hp / 2);
  const copy = cleanProfile(g.profile);
  assert.ok(copy.inventory.every((i) => i.setId === "clear"));
});
test("imprint and two-phase reroll preserve unique gear, sockets, forge and weapon moves across saves", () => {
  const g = fixture(16),
    p = g.profile;
  const item = makeItem(p, g.random, 15, { slot: "weapon", tier: 3 });
  item.forge = 4;
  item.gems = ["ruby:2"];
  p.inventory.push(item);
  p.equipped.weapon = item.uid;
  assert.ok(!g.advance("imprint", "night", item.uid).error);
  assert.equal(item.setId, "night");
  const metadata = {
    uid: item.uid,
    forge: item.forge,
    gems: [...item.gems],
    trait: item.trait,
    setId: item.setId,
    tier: item.tier,
  };
  const old = structuredClone(item.affixes);
  assert.ok(!g.advance("reroll", item.uid).error);
  const paid = p.coins;
  assert.equal(p.progression.reroll.affixes.length, old.length);
  assert.deepEqual(item.affixes, old);
  assert.ok(g.advance("reroll", item.uid).error);
  assert.equal(p.coins, paid);
  const resumed = new Game(JSON.parse(JSON.stringify(g.toSave())));
  resumed.start();
  assert.ok(resumed.profile.progression.reroll);
  assert.ok(!resumed.advance("acceptReroll").error);
  const updated = resumed.profile.inventory.find((i) => i.uid === item.uid);
  for (const [k, v] of Object.entries(metadata))
    assert.deepEqual(updated[k], v);
  assert.equal(updated.refined, true);
  assert.equal(resumed.profile.coins, paid);
  assert.ok(resumed.advance("acceptReroll").error);
  const accepted = structuredClone(updated.affixes);
  resumed.advance("reroll", updated.uid);
  resumed.advance("rejectReroll");
  assert.deepEqual(updated.affixes, accepted);
});
test("automatic sale, salvage and merge preserve set, refined and pending-reroll items", () => {
  const g = fixture(),
    p = g.profile;
  const protectedItems = [];
  for (const type of ["set", "refined"]) {
    for (let j = 0; j < 3; j++) {
      const i = makeItem(p, g.random, 15, { tier: 2, slot: "weapon" });
      i.setId = type === "set" ? "night" : null;
      i.refined = type === "refined";
      p.inventory.push(i);
      protectedItems.push(i);
      assert.equal(canAutoSell(p, i, 4), false);
    }
  }
  const pending = makeItem(p, g.random, 15, { tier: 2, slot: "weapon" });
  pending.setId = null;
  p.inventory.push(pending);
  g.advance("reroll", pending.uid);
  protectedItems.push(pending);
  const ids = new Set(protectedItems.map((i) => i.uid));
  bulkSalvageEquipment(p, 4, true);
  quickMergeEquipment(p, true);
  for (const id of ids) assert.ok(p.inventory.some((i) => i.uid === id));
  assert.ok(salvageEquipment(p, pending.uid).error);
  assert.ok(
    mergeEquipment(p, [
      pending.uid,
      ...protectedItems.slice(0, 2).map((i) => i.uid),
    ]).error,
  );
});
test("meridians enforce rank prerequisites, finite points, costs and refund only spent tokens on reset", () => {
  const g = fixture(20),
    p = g.profile;
  p.progression.tokens = 100;
  const snapshot = JSON.stringify(p);
  assert.ok(g.advance("meridian", "gleam").error);
  assert.equal(JSON.stringify(p), snapshot);
  for (const id of ["edge", "edge", "gleam", "gleam"])
    assert.ok(!g.advance("meridian", id).error);
  assert.equal(meridianPoints(p), 0);
  assert.ok(g.advance("meridian", "rend").error);
  p.completed.push(19);
  assert.ok(!g.advance("meridian", "rend").error);
  assert.ok(g.growth.chain >= 1);
  const tokens = p.progression.tokens,
    coins = p.coins;
  assert.ok(!g.advance("resetMeridians").error);
  assert.equal(p.coins, coins - 200);
  assert.equal(p.progression.tokens, tokens + 7);
  assert.equal(meridianPoints(p), meridianBudget(p));
  const reset = JSON.stringify(p);
  assert.ok(g.advance("resetMeridians").error);
  assert.equal(JSON.stringify(p), reset);
  p.progression.nodes = { gleam: 3, return: 2, bogus: 999 };
  assert.deepEqual(cleanProfile(p).progression.nodes, {});
});
test("one-touch equipment upgrades preserve an equipped set and accept stronger pieces of that same set", () => {
  const g = fixture();
  wear(g, "night", 4);
  const p = g.profile,
    old = p.equipped.weapon;
  const plain = makeItem(p, g.random, 40, { slot: "weapon", tier: 5 });
  plain.setId = null;
  plain.forge = 12;
  p.inventory.push(plain);
  g.equipBest();
  assert.equal(p.equipped.weapon, old);
  assert.ok(g.growth.chain >= 1);
  const upgrade = makeItem(p, g.random, 23, { slot: "weapon", tier: 3 });
  upgrade.setId = "night";
  p.inventory.push(upgrade);
  g.equipBest();
  assert.equal(p.equipped.weapon, upgrade.uid);
  assert.equal(equippedSets(p).night, 6);
});
test("gear and meridian panels expose imprint, candidate decisions and gated node actions", () => {
  const g = fixture(),
    p = g.profile,
    i = makeItem(p, g.random, 15, { slot: "weapon", tier: 2 });
  p.inventory.push(i);
  p.equipped.weapon = i.uid;
  const noop = () => {},
    gradient = { addColorStop() {} };
  const ctx = new Proxy(
    {
      measureText: (t) => ({ width: String(t).length * 7 }),
      createLinearGradient: () => gradient,
      createRadialGradient: () => gradient,
    },
    { get: (o, k) => (k in o ? o[k] : noop) },
  );
  const v = new View({ getContext: () => ctx }, g);
  v.open("progression");
  v.lateTab = "sets";
  v.draw();
  assert.ok(v.buttons.some((b) => b.id === "setImprint"));
  g.advance("reroll", i.uid);
  v.draw();
  assert.ok(v.buttons.some((b) => b.id === "rerollAccept"));
  assert.ok(v.buttons.some((b) => b.id === "rerollReject"));
  v.lateTab = "meridians";
  v.draw();
  assert.ok(v.buttons.some((b) => b.id === "meridianedge"));
  assert.ok(v.buttons.some((b) => b.id === "meridianReset"));
});
