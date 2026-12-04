import test from "node:test";
import assert from "node:assert/strict";
import { makeItem, mergeCandidates, itemPower, equipped } from "../src/equipment.js";
import { characterStats, newProfile, realmCost, skillCost, trainSkill } from "../src/profile.js";
import { upgradeAvailability } from "../src/upgrade-availability.js";
import { seeded } from "../src/world.js";

// equipmentGain 等价实现：候选件与当前同部位已穿件的差值（未穿该部位按 0 基线）。
function availability(profile) {
  const gain = (item) => {
    const wornUid = profile.equipped?.[item.slot];
    const worn = profile.inventory.find((i) => i.uid === wornUid);
    return itemPower(item) - (worn ? itemPower(worn) : 0);
  };
  return upgradeAvailability(profile, gain);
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
  Object.assign(p, { coins: 1000, ore: 100, cultivation: cost.cultivation });
  assert.equal(availability(p).has("train", 2), false);
  p.realm = 1;
  p.growth.talents = [null];
  assert.equal(availability(p).has("train", 2), true);
  assert.equal(availability(p).has("sealSkill", 2), false);
  assert.equal(trainSkill(p, 2).level, 1);
  assert.equal(availability(p).has("seal", 2, 0, "reach"), true);
  p.unlocked = 8;
  p.completed = [0, 1, 2, 3, 4, 5, 6, 7];
  const next = realmCost(p);
  Object.assign(p, {
    cultivation: next.cultivation,
    coins: Math.max(p.coins, next.coins),
  });
  assert.equal(availability(p).has("breakthrough"), true);
  p.cultivation = 0;
  assert.equal(availability(p).has("breakthrough"), false);
});

test("pets light only after unlock and ownership, and need their cultivation cost", () => {
  const p = newProfile("sword", seeded(5));
  Object.assign(p, { coins: 2000, cultivation: 500 });
  const early = availability(p).has;
  assert.equal(early("growth"), false);
  assert.equal(early("pets"), false);

  p.completed = [0, 1, 2];
  p.unlocked = 3;
  p.growth.pets.ember = { level: 1, star: 0 };
  const { has } = availability(p);
  assert.equal(has("petLevel", "ember"), true);
  assert.equal(has("pets", "ember"), true);
  assert.equal(has("growth"), true);
  assert.equal(has("petStar", "ember"), true);

  p.cultivation = 0;
  const broke = availability(p).has;
  assert.equal(broke("petLevel", "ember"), false);
  assert.equal(broke("petStar", "ember"), false);
  assert.equal(broke("petSummon", "ember"), true, "免费出阵点亮仍可操作");
  assert.equal(broke("growth"), true, "summon 免费，灵宠页仍亮");
});

test("breakthrough talents: an empty slot with a pickable node lights talents and cultivation", () => {
  const p = newProfile("sword", seeded(7));
  p.realm = 2;
  p.growth.talents = [null, null];
  const { has } = availability(p);
  assert.equal(has("talent", 0, "edge"), true);
  assert.equal(has("talents", 0), true);
  assert.equal(has("cultivation"), true);
  p.growth.talents = ["edge", "edge"];
  const dark = availability(p).has;
  assert.equal(dark("talents", 0), false);
});

test("tower dot appears once unlocked with an unbeaten floor", () => {
  const p = newProfile("sword", seeded(9));
  assert.equal(availability(p).has("tower"), false);
  p.completed = [0, 1, 2, 3, 4, 5, 6, 7];
  p.unlocked = 8;
  const { has } = availability(p);
  assert.equal(has("tower"), true);
  assert.equal(has("towerFloor", 1), true);
  p.progression.tower.best = 5;
  const capped = availability(p).has;
  assert.equal(capped("tower"), false, "一境封顶五层，无层可打不亮");
});

test("workshop gemMerge and socket dots light up workshop without falsely lighting cultivation or growth", () => {
  const random = seeded(37), p = newProfile("sword", random);
  Object.assign(p, { coins: 0, ore: 0, cultivation: 0, gems: { "ruby:1": 3 } });
  const { has } = availability(p);
  assert.equal(has("gemMerge", "ruby:1"), true);
  assert.equal(has("workshop"), true);
  assert.equal(has("growth"), false);
  assert.equal(has("cultivation"), false);
});

test("empty-bag weapons only light equip on an actual power gain", () => {
  const random = seeded(41), p = newProfile("sword", random);
  const wornWeapon = p.inventory.find((i) => i.uid === p.equipped.weapon);
  const wornRobe = p.inventory.find((i) => i.uid === p.equipped.robe);
  const bagWeapon = makeItem(p, random, 0, {
    slot: "weapon",
    tier: 0,
    level: 1,
  });
  p.inventory.push(bagWeapon);
  Object.assign(p, { coins: 500, ore: 50, gems: { "ruby:1": 1 } });
  const { has } = availability(p);
  assert.equal(has("bagItem", bagWeapon.uid), false);
  assert.equal(has("equip", bagWeapon.uid), false);
  assert.equal(has("forge", bagWeapon.uid), false);
  assert.equal(has("socket", bagWeapon.uid), false);
});
