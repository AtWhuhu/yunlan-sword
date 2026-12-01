import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { makeItem, mergeCandidates } from "../src/equipment.js";
import { characterStats, newProfile, realmCost, skillCost, trainSkill } from "../src/profile.js";
import { researchThresholds } from "../src/progression.js";
import { upgradeAvailability } from "../src/upgrade-availability.js";
import { seeded } from "../src/world.js";

function availability(profile) {
  const game = new Game(null, seeded(1));
  game.profile = profile;
  game.stats = characterStats(profile);
  return upgradeAvailability(profile, (item) => game.equipmentGain(item));
}

test("equipment, forge, socket, and recipes roll up without changing the save", () => {
  const random = seeded(19), p = newProfile("sword", random);
  p.realm = 3;
  Object.assign(p, { coins: 250, ore: 25, gems: { "ruby:1": 3, "ruby:5": 3 } });
  const weapon = p.inventory.find((i) => i.uid === p.equipped.weapon);
  const better = makeItem(p, random, 12, { tier: 4, slot: "weapon" });
  p.inventory.push(better);
  for (let i = 0; i < 3; i++)
    p.inventory.push(makeItem(p, random, 0, { tier: 0, slot: "ring" }));
  const recipe = mergeCandidates(p).find((g) => g.count === 3);
  const before = JSON.stringify(p);
  const { has } = availability(p);
  for (const args of [
    ["equip", better.uid], ["equipBest"], ["forge", weapon.uid],
    ["bagItem", better.uid], ["bagFilter", "weapon"], ["bag"], ["workshop"],
    ["workshopForge"], ["workshopSocket"], ["socketGem", weapon.uid, "ruby:1"],
    ["merge", recipe.key], ["quickMerge"], ["gemMerge", "ruby:1"],
  ]) assert.equal(has(...args), true, args.join("/"));
  assert.equal(has("gemMerge", "ruby:5"), false);
  assert.equal(has("equip", weapon.uid), false);
  assert.equal(JSON.stringify(p), before);

  Object.assign(p, { coins: 0, ore: 0 });
  weapon.gems = ["ruby:5"];
  const blocked = availability(p).has;
  for (const args of [
    ["forge", weapon.uid], ["socketGem", weapon.uid, "ruby:1"],
    ["merge", recipe.key], ["quickMerge"],
  ]) assert.equal(blocked(...args), false, args.join("/"));
});

test("skills require their realm and full cost; newly opened empty seal slots count", () => {
  const p = newProfile("sword", seeded(3));
  const cost = skillCost(p, 2);
  Object.assign(p, { coins: 1000, ore: 100, cultivation: cost.cultivation, essence: 1 });
  assert.equal(availability(p).has("train", 2), false);
  p.realm = 1;
  assert.equal(availability(p).has("train", 2), true);
  assert.equal(availability(p).has("sealSkill", 2), false);
  assert.equal(trainSkill(p, 2).level, 1);
  assert.equal(availability(p).has("seal", 2, 0, "reach"), true);
  p.unlocked = 8;
  const next = realmCost(p);
  Object.assign(p, next);
  assert.equal(availability(p).has("breakthrough"), true);
  p.essence--;
  assert.equal(availability(p).has("breakthrough"), false);
});

test("growth and progression require unlocks, materials, and prerequisites", () => {
  const p = newProfile("sword", seeded(5));
  Object.assign(p, { coins: 2000, ore: 100, essence: 3 });
  Object.assign(p.growth, { eggs: 2, petFood: 10, petSigils: 15, artifactDust: 9 });
  Object.assign(p.progression, { feathers: 4, ink: 1, tokens: 1, washSand: 3, setDust: 3 });
  const codex = "0:0";
  p.progression.codex[codex] = { kills: researchThresholds(codex)[0], stars: 0 };
  assert.equal(availability(p).has("growth"), false);
  assert.equal(availability(p).has("progression"), false);

  p.completed = Array.from({ length: 20 }, (_, i) => i);
  const gear = makeItem(p, seeded(6), 10, { tier: 2, slot: "ring" });
  p.inventory.push(gear);
  const { has } = availability(p);
  for (const args of [
    ["petHatch", "ember"], ["pets"], ["mind", "edge"], ["growth"], ["flightTrain", "leaf"],
    ["titles", "path"], ["codex", codex], ["collection"], ["meridians", "edge"],
    ["rerollGenerate", gear.uid], ["sets", "ring"], ["progression"], ["cultivation"],
  ]) assert.equal(has(...args), true, args.join("/"));
  for (const args of [["artifactAwaken", "seal"], ["meridians", "gleam"], ["imprint", gear.uid]])
    assert.equal(has(...args), false, args.join("/"));
});

test("bag dots only mark unworn gear that raises character power; only worn gear gets forge and socket dots", () => {
  const random = seeded(23), p = newProfile("sword", random);
  p.realm = 2;
  Object.assign(p, { coins: 250, ore: 25, gems: { "ruby:1": 1 } });
  const weapon = p.inventory.find((i) => i.uid === p.equipped.weapon);
  weapon.forge = 0;
  const weaker = makeItem(p, random, 0, { tier: 0, level: 1, slot: "weapon" });
  weaker.affixes = [];
  const stronger = makeItem(p, random, 0, { tier: 3, level: 9, slot: "weapon" });
  p.inventory.push(weaker, stronger);
  const { has } = availability(p);
  assert.equal(has("bagItem", stronger.uid), true);
  assert.equal(has("equip", stronger.uid), true);
  assert.equal(has("forge", stronger.uid), false);
  assert.equal(has("socket", stronger.uid), false);
  assert.equal(has("socketGem", stronger.uid, "ruby:1"), false);
  assert.equal(has("bagItem", weaker.uid), false);
  assert.equal(has("equip", weaker.uid), false);
  assert.equal(has("forge", weaker.uid), false);
  assert.equal(has("socket", weaker.uid), false);
  assert.equal(has("socketGem", weaker.uid, "ruby:1"), false);
  assert.equal(has("bagItem", weapon.uid), false);
  assert.equal(has("gearItem", weapon.uid), true);
  assert.equal(has("forge", weapon.uid), true);
  assert.equal(has("socket", weapon.uid), true);
  assert.equal(has("bag"), true);
});

test("socket dots stay off when a higher-rank pouch gem would break resonance and lower power", () => {
  const random = seeded(29), p = newProfile("sword", random);
  p.realm = 4;
  p.completed = [0, 1, 2, 3, 4, 5];
  const weapon = makeItem(p, random, 12, { tier: 3, slot: "weapon" });
  weapon.gems = ["ruby:2", "ruby:2"];
  const crown = makeItem(p, random, 12, { tier: 4, slot: "crown" });
  crown.forge = 6;
  crown.gems = ["jade:2", "jade:1", "jade:1"];
  const robe = makeItem(p, random, 12, { tier: 4, slot: "robe" });
  robe.forge = 6;
  robe.gems = ["amber:2", "amber:2", "amber:2"];
  p.inventory = [weapon, crown, robe];
  p.equipped = { weapon: weapon.uid, crown: crown.uid, robe: robe.uid };
  p.gems = { "amber:2": 1, "amber:1": 1, "jade:1": 2 };
  const { has } = availability(p);
  assert.equal(has("socketBest"), false);
  assert.equal(has("socketGem", crown.uid, "amber:2"), false);
  assert.equal(has("socket", crown.uid), false);
  assert.equal(has("workshopSocket"), false);
});

test("bagItem dot stays off when an unworn piece has higher base power but equipping it lowers character power", () => {
  const random = seeded(31), p = newProfile("sword", random);
  p.realm = 4;
  p.completed = Array.from({ length: 20 }, (_, i) => i);
  const wornWeapon = makeItem(p, random, 12, { tier: 3, level: 24, slot: "weapon" });
  wornWeapon.setId = "cloud";
  wornWeapon.gems = ["ruby:4", "ruby:4", "ruby:4"];
  const wornRobe = makeItem(p, random, 12, { tier: 3, level: 24, slot: "robe" });
  wornRobe.setId = "cloud";
  const bagWeapon = makeItem(p, random, 12, { tier: 1, level: 30, slot: "weapon" });
  bagWeapon.setId = null;
  bagWeapon.atk = wornWeapon.atk + 2;
  bagWeapon.affixes = [...wornWeapon.affixes];
  p.inventory = [wornWeapon, wornRobe, bagWeapon];
  p.equipped = { weapon: wornWeapon.uid, robe: wornRobe.uid };
  Object.assign(p, { coins: 500, ore: 50, gems: { "ruby:1": 1 } });
  const { has } = availability(p);
  assert.equal(has("bagItem", bagWeapon.uid), false);
  assert.equal(has("equip", bagWeapon.uid), false);
  assert.equal(has("forge", bagWeapon.uid), false);
  assert.equal(has("socket", bagWeapon.uid), false);
});

test("workshop gemMerge and socket dots light up workshop without falsely lighting cultivation or growth", () => {
  const random = seeded(37), p = newProfile("sword", random);
  Object.assign(p, { coins: 0, ore: 0, cultivation: 0, essence: 0, gems: { "ruby:1": 3 } });
  const { has } = availability(p);
  assert.equal(has("gemMerge", "ruby:1"), true);
  assert.equal(has("workshop"), true);
  assert.equal(has("growth"), false);
  assert.equal(has("cultivation"), false);
});



