import test from "node:test";
import assert from "node:assert/strict";
import { newProfile, cleanProfile } from "../src/profile.js";
import { STAGES } from "../src/content.js";
import { makeItem, forgeCost, forgeEquipment } from "../src/equipment.js";
import { seeded } from "../src/world.js";
import {
  beginFarming,
  FARM_LIMIT,
  settleOffline,
  farmingQuote,
  canAutoSell,
  saleValue,
  receiveFarmItem,
  finishFarming,
  cleanFarming,
} from "../src/farming.js";

// 存档 v4 巡猎只认「该关满三星」。completed 代表通关，stars 记星数。
const profile = (stages = 8, stars = 3) => {
  const p = newProfile("sword", seeded(16));
  p.completed = Array.from({ length: stages }, (_, i) => i);
  p.unlocked = stages;
  for (let i = 0; i < stages; i++) p.stars[i] = stars;
  p.realm = 2;
  p.coins = 3000;
  return p;
};
const stats = { power: 9999, hp: 9999, def: 999 };

test("巡猎门槛：未满三星、未通关、重复挂单、收纳全满全部拒绝且不耗灵石", () => {
  const p = profile(8, 3);
  const two = profile(8, 2);
  assert.match(farmingQuote(two, stats, { stageId: 0 }).error, /满三星/);
  const zero = profile(8, 0);
  assert.match(farmingQuote(zero, stats, { stageId: 0 }).error, /满三星/);
  const before = JSON.stringify(p);
  assert.ok(beginFarming(p, stats, { stageId: 10 }).error);
  assert.ok(beginFarming(p, stats, { kind: "payment", stageId: 0 }).error);
  assert.equal(JSON.stringify(p), before);
  assert.ok(beginFarming(p, { power: 1, hp: 1, def: 0 }, { stageId: 0 }).error);
  const dup = beginFarming(p, stats, { kind: "offline", stageId: 0 });
  assert.ok(dup.done);
  const saved = JSON.stringify(p);
  assert.ok(beginFarming(p, stats, { kind: "online", stageId: 0 }).error);
  assert.equal(JSON.stringify(p), saved);
  const full = profile(8, 3);
  while (full.inventory.length < 120)
    full.inventory.push(makeItem(full, seeded(1), 0));
  while (full.vault.length < 600)
    full.vault.push(makeItem(full, seeded(1), 0));
  assert.match(
    farmingQuote(full, stats, { stageId: 0 }).error,
    /行囊与宝库均满/,
  );
});

test("巡猎免费：挂单与结算不动灵石，收益只有修为、玄铁与灵晶", () => {
  const p = profile(8, 3);
  const before = p.coins;
  const start = 100000;
  const run = beginFarming(
    p,
    stats,
    { kind: "offline", stageId: 0, seconds: 10800, sellFloor: 4 },
    start,
  );
  assert.ok(run.done);
  assert.equal(p.coins, before, "开巡猎不再预扣预算");
  assert.ok(!("budget" in p.farming.pending));
  assert.ok(!("spent" in p.farming.pending));
  assert.equal(p.farming.config.seconds, FARM_LIMIT);
  const report = settleOffline(p, start + 20 * 3600 * 1000);
  assert.ok(report.kills > 0 && report.kills <= 3600);
  assert.equal(report.elapsed, FARM_LIMIT);
  assert.equal(report.reason, "达到时限");
  assert.deepEqual(Object.keys(report.rewards).sort(), [
    "cultivation",
    "gems",
    "ore",
  ]);
  assert.ok(!("refunded" in report) && !("budget" in report));
  assert.equal(p.coins, before + report.earned);
  assert.equal(settleOffline(p, start + 30 * 3600 * 1000), null);
});

test("时钟回拨产出零遭遇；危险快照保守收兵且理由可读", () => {
  const p = profile(8, 3);
  beginFarming(p, stats, { kind: "offline", stageId: 0 }, 100000);
  const r = settleOffline(p, 99999);
  assert.equal(r.kills, 0);
  beginFarming(p, stats, { kind: "offline", stageId: 0 }, 100000);
  p.farming.pending.snapshot.hp = 0;
  const danger = settleOffline(p, 100000 + 600000);
  assert.equal(danger.kills, 0);
  assert.ok(danger.reason.includes("危险"));
});

test("结算账本与实发一一对应：修为、玄铁、灵晶逐项可核", () => {
  const p = profile(8, 3);
  const sumGems = () => Object.values(p.gems).reduce((a, b) => a + b, 0);
  const start = 100000;
  const before = { cultivation: p.cultivation, ore: p.ore, gems: sumGems() };
  beginFarming(
    p,
    stats,
    { kind: "offline", stageId: 0, seconds: 10800 },
    start,
  );
  const report = settleOffline(p, start + 6 * 3600 * 1000);
  assert.equal(
    report.rewards.cultivation,
    p.cultivation - before.cultivation,
  );
  assert.ok(report.rewards.cultivation >= 3 * report.kills);
  assert.equal(report.rewards.ore, p.ore - before.ore);
  assert.equal(report.rewards.gems, sumGems() - before.gems);
  assert.equal(report.unread, true);
  const cleaned = cleanProfile(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(cleaned.farming.last.rewards, report.rewards);
  assert.equal(cleaned.farming.last.unread, true);
});

test("存档清洗剔除预算系字段并只认合规猎场", () => {
  const p = profile(8, 3);
  beginFarming(p, stats, { kind: "offline", stageId: 0 }, 100000);
  const raw = JSON.parse(JSON.stringify(p.farming));
  raw.config.budget = 300;
  raw.config.reserve = 100;
  raw.pending.budget = 300;
  raw.pending.spent = 50;
  raw.pending.available = 250;
  raw.pending.potionsUsed = 3;
  raw.pending.reserved = { x: 1 };
  raw.pending.rewards.essence = 9;
  raw.pending.rewards.potions = 2;
  const cleaned = cleanFarming(raw, p);
  for (const key of ["budget", "spent", "available", "potionsUsed", "reserved"])
    assert.ok(!(key in cleaned.pending), `${key} 应被清除`);
  for (const key of ["budget", "reserve"])
    assert.ok(!(key in cleaned.config), `${key} 应被清除`);
  assert.deepEqual(Object.keys(cleaned.pending.rewards).sort(), [
    "cultivation",
    "gems",
    "ore",
  ]);
  // 未通关的猎场脏档作废
  raw.pending.stageId = 10;
  const again = cleanFarming(raw, p);
  assert.equal(again.pending, null);
});

test("收纳分拣：自动售卖只动应卖品，收获优先行囊、次选宝库、满则拒收", () => {
  const p = profile(8, 3);
  const run = beginFarming(
    p,
    stats,
    { kind: "offline", stageId: 0, sellFloor: 4 },
    1,
  ).run;
  const worn = p.inventory[0];
  const base = makeItem(p, seeded(2), 0, { tier: 3 });
  assert.equal(canAutoSell(p, worn, 4), false);
  assert.equal(canAutoSell(p, base, 4), true);
  for (const item of [
    { ...base, forge: 1 },
    { ...base, gems: ["ruby:1"] },
    { ...base, tier: 5 },
    { ...base, setId: "cloud" },
    { ...base, refined: true },
  ])
    assert.equal(canAutoSell(p, item, 4), false);
  assert.equal(canAutoSell(p, base, -1), false);
  const coins = p.coins;
  assert.equal(receiveFarmItem(p, run, base), true);
  assert.equal(run.sold, 1);
  assert.equal(p.coins, coins + saleValue(base));
  const keep = makeItem(p, seeded(3), 20, { tier: 5 });
  assert.equal(receiveFarmItem(p, run, keep), true);
  assert.equal(run.kept, 1);
  assert.ok(p.inventory.some((i) => i.uid === keep.uid));
  while (p.inventory.length < 120) p.inventory.push(makeItem(p, seeded(4), 0));
  const vaultItem = makeItem(p, seeded(5), 20, { tier: 5 });
  assert.equal(receiveFarmItem(p, run, vaultItem), true);
  assert.ok(p.vault.some((i) => i.uid === vaultItem.uid));
  while (p.vault.length < 600) p.vault.push(makeItem(p, seeded(6), 0));
  const overflow = makeItem(p, seeded(7), 20, { tier: 5 });
  assert.equal(receiveFarmItem(p, run, overflow), false);
  const report = finishFarming(p, "test", 2000);
  assert.equal(finishFarming(p), null);
  assert.equal(p.farming.last, report);
});

test("锻造仍按等级递增要价，与巡猎解耦", () => {
  const p = newProfile("sword", seeded(9));
  const weapon = makeItem(p, seeded(16), 24, { slot: "weapon" });
  const opening = 10000;
  p.inventory.push(weapon);
  p.coins = opening;
  p.ore = 100;
  const first = forgeCost(weapon);
  assert.ok(first.coins > forgeCost({ ...weapon, level: 1 }).coins);
  assert.equal(forgeEquipment(p, weapon.uid).error, undefined);
  const second = forgeCost(weapon);
  assert.ok(second.coins > first.coins);
  assert.equal(forgeEquipment(p, weapon.uid).error, undefined);
  assert.equal(p.coins, opening - first.coins - second.coins);
});
