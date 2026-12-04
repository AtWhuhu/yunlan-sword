import test from "node:test";
import assert from "node:assert/strict";
import {
  makeItem,
  bulkSalvageEquipment,
  equipped,
  WEAPON_TRAITS,
} from "../src/equipment.js";
import { newProfile, cleanProfile } from "../src/profile.js";
import { FIRST_CLEAR_BONUS } from "../src/content.js";
import { seeded } from "../src/world.js";

const weapon = (p, random, trait) => {
  const w = makeItem(p, random, 0, { slot: "weapon", tier: 1 });
  w.trait = trait;
  p.inventory.push(w);
  p.equipped.weapon = w.uid;
  return w;
};

test("武器特性仅有三种合法取值，名牌与特效名实相符", () => {
  assert.deepEqual(Object.keys(WEAPON_TRAITS).sort(), [
    "chase",
    "echo",
    "pierce",
  ]);
  const p = newProfile("sword", seeded(918));
  for (const trait of ["pierce", "echo", "chase"]) {
    const w = weapon(p, seeded(1), trait);
    assert.equal(w.trait, trait);
    assert.equal(equipped(p, w.uid), true);
    assert.ok(WEAPON_TRAITS[w.trait].name);
    const clean = cleanProfile(JSON.parse(JSON.stringify(p)));
    assert.equal(
      clean.inventory.find((i) => i.uid === w.uid).trait,
      trait,
    );
  }
});

test("批量分解先预览不动档，再保锻过、镶过、灵品与在穿装备", () => {
  const p = newProfile("sword", seeded(918));
  const r = seeded(2);
  for (let n = 0; n < 60; n++)
    p.inventory.push(makeItem(p, r, 20, { tier: n % 6 }));
  const forged = p.inventory[7];
  const socketed = p.inventory[8];
  forged.forge = 1;
  socketed.gems = ["ruby:1"];
  const protectedIDs = p.inventory
    .filter(
      (i) => equipped(p, i.uid) || i.forge || i.gems.length || i.tier === 5,
    )
    .map((i) => i.uid);
  const before = JSON.stringify(p);
  const count = p.inventory.length;
  const coins = p.coins;
  const ore = p.ore;
  const plan = bulkSalvageEquipment(p, 4);
  assert.equal(JSON.stringify(p), before);
  assert.ok(plan.count > 40);
  assert.deepEqual(bulkSalvageEquipment(p, 4, true), plan);
  assert.equal(p.inventory.length, count - plan.count);
  assert.equal(p.coins, coins + plan.coins);
  assert.equal(p.ore, ore + plan.ore);
  for (const uid of protectedIDs)
    assert.ok(p.inventory.some((i) => i.uid === uid));
});

test("首通奖励并入关卡表，覆盖全部旧成就份额", () => {
  const keys = Object.keys(FIRST_CLEAR_BONUS).map(Number);
  assert.deepEqual(keys, [0, 7, 15, 23, 31, 39, 47]);
  let coins = 0,
    ore = 0;
  const gems = {};
  for (const k of keys) {
    const bonus = FIRST_CLEAR_BONUS[k];
    assert.ok(bonus.coins > 0 && bonus.ore > 0);
    coins += bonus.coins;
    ore += bonus.ore;
    for (const [g, n] of Object.entries(bonus.gems || {}))
      gems[g] = (gems[g] || 0) + n;
  }
  // 份额锁定：合计 6265 灵石、317 玄铁、8 枚灵晶
  assert.equal(coins, 6265);
  assert.equal(ore, 317);
  assert.equal(Object.values(gems).reduce((a, b) => a + b, 0), 8);
});

test("存档 v4 装备不再携铭套与洗炼标记", () => {
  const p = newProfile("sword", seeded(4));
  const r = seeded(8);
  for (let n = 0; n < 80; n++) {
    const item = makeItem(p, r, n, { boss: n % 8 === 7 });
    assert.equal(item.setId, null);
    assert.equal(item.refined, false);
  }
});
