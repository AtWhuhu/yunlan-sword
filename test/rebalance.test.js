import test from "node:test";
import assert from "node:assert/strict";
import { STAGES, REGIONS } from "../src/content.js";
import { makeWorld, pathTo, canStand, range } from "../src/world.js";
import { makeItem, quickMergeEquipment, SLOTS } from "../src/equipment.js";
import { newProfile, cleanProfile } from "../src/profile.js";
import { seeded } from "../src/world.js";

test("六大境使用紧凑场地，各有地貌、机关与可行走的地面", () => {
  const names = new Set();
  const hazards = new Set();
  for (let region = 0; region < 6; region++) {
    const world = makeWorld(region * 8);
    const start = world.layout.spawn;
    assert.equal(world.layout.width, 900);
    assert.equal(world.layout.height, 1400);
    assert.equal(world.layout.route, undefined);
    assert.deepEqual(world.objects, []);
    names.add(world.layout.name);
    hazards.add(STAGES[region * 8].hazard);
    assert.deepEqual(
      STAGES.slice(region * 8, region * 8 + 8).map((s) => s.type),
      ["clear", "clear", "hold", "clear", "clear", "hold", "clear", "boss"],
    );
    for (const target of [
      { x: -380, y: -620 },
      { x: 380, y: -620 },
      { x: 0, y: -600 },
      { x: 380, y: 620 },
    ]) {
      const route = pathTo(world, start, target);
      assert.ok(route.length, `${world.layout.name}: ${JSON.stringify(target)}`);
      for (let i = 1; i < route.length; i++)
        assert.ok(canStand(world, route[i].x, route[i].y));
      assert.ok(range(route.at(-1), target) < 90);
    }
  }
  assert.equal(names.size, 6);
  assert.deepEqual([...hazards], [
    "quake",
    "poison",
    "frost",
    "fire",
    "feather",
    "vortex",
  ]);
  assert.equal(REGIONS.length, 6);
});

test("安全批量合成先预览不动档，再保护已穿、锻过与镶过的装备", () => {
  const p = newProfile("sword", seeded(3));
  p.coins = 10000;
  const add = (options = {}) => {
    const i = makeItem(p, seeded(p.seq + 1), 0, {
      slot: "weapon",
      tier: 0,
      ...options,
    });
    p.inventory.push(i);
    return i;
  };
  const forged = add();
  forged.forge = 1;
  const socketed = add();
  socketed.gems = ["ruby:1"];
  const rare = add({ tier: 3 });
  for (let n = 0; n < 9; n++) add();
  const protectedIDs = [
    ...Object.values(p.equipped),
    forged.uid,
    socketed.uid,
    rare.uid,
  ];
  const before = JSON.stringify(p);
  const count = p.inventory.length;
  const coins = p.coins;
  const plan = quickMergeEquipment(p);
  assert.equal(JSON.stringify(p), before);
  assert.ok(plan.count > 0);
  assert.deepEqual(quickMergeEquipment(p, true), plan);
  assert.equal(p.coins, coins - plan.cost);
  assert.equal(p.inventory.length, count - plan.count * 2);
  for (const uid of protectedIDs)
    assert.ok(p.inventory.some((i) => i.uid === uid));
  p.coins = 0;
  const empty = JSON.stringify(p);
  assert.equal(quickMergeEquipment(p, true).count, 0);
  assert.equal(JSON.stringify(p), empty);
});

test("新掉落装备名保持区分度，清洗存档位不丢字不改形", () => {
  const p = newProfile("sword", seeded(11));
  const r = seeded(9);
  const names = new Set();
  for (let n = 0; n < 40; n++) {
    const item = makeItem(p, r, 0, { slot: "weapon", tier: n % 6 });
    p.inventory.push(item);
    names.add(item.name);
  }
  assert.ok(names.size >= 4);
  const clean = cleanProfile(p);
  assert.deepEqual(clean.inventory, p.inventory);
  for (const item of clean.inventory) {
    assert.equal(item.setId, null);
    assert.equal(item.refined, false);
  }
});

test("存档 v4 装备只带白名单词条，三词封顶且名实相符", () => {
  const p = newProfile("sword", seeded(5));
  const r = seeded(12);
  for (let n = 0; n < 120; n++) {
    const item = makeItem(p, r, 30, { tier: n % 6 });
    assert.ok(item.affixes.length >= 1 && item.affixes.length <= 3);
    for (const a of item.affixes)
      assert.ok(
        ["atk", "hp", "def", "crit", "haste", "leech"].includes(a.stat),
      );
    assert.ok(SLOTS.includes(item.slot));
  }
});
