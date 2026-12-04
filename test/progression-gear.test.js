import test from "node:test";
import assert from "node:assert/strict";
import { cleanProfile, characterStats } from "../src/profile.js";
import {
  makeItem,
  SLOTS,
  quickMergeEquipment,
  bulkSalvageEquipment,
  salvageEquipment,
  mergeEquipment,
  mergeCandidates,
  equipItem,
} from "../src/equipment.js";
import { canAutoSell } from "../src/farming.js";
import { equipBestItems, socketBestGems } from "../src/recovery.js";
import { newProfile } from "../src/profile.js";
import { seeded } from "../src/world.js";

const profile = (completes = 24, realm = 2) => {
  const p = newProfile("sword", seeded(763));
  p.completed = Array.from({ length: completes }, (_, i) => i);
  p.unlocked = 47;
  p.realm = realm;
  p.coins = 1e6;
  p.ore = 1e5;
  return p;
};

test("存档 v4 装备不再生成铭套；合器、分拣对 setId/refined 旧字段静默兼容", () => {
  const p = profile();
  const r = seeded(1);
  for (let n = 0; n < 60; n++) {
    const i = makeItem(p, r, n, { boss: n % 8 === 7 });
    assert.equal(i.setId, null);
    assert.equal(i.refined, false);
  }
  const mains = [0, 1, 2].map(() => {
    const i = makeItem(p, r, 15, { slot: "ring", tier: 2 });
    p.inventory.push(i);
    return i;
  });
  const result = mergeEquipment(p, mains.map((i) => i.uid));
  assert.equal(result.error, undefined);
  assert.equal(result.item.tier, 3);
  // 旧档残痕：洗炼过的副料仍不可入炉
  const fresh = [0, 1].map(() => {
    const i = makeItem(p, r, 15, { slot: "ring", tier: 2 });
    p.inventory.push(i);
    return i;
  });
  const refined = makeItem(p, r, 15, { slot: "ring", tier: 2 });
  refined.refined = true;
  p.inventory.push(refined);
  assert.ok(mergeEquipment(p, [fresh[0].uid, fresh[1].uid, refined.uid]).error);
});

test("一键择优只换更强装备且名实相符，不因旧档 setId 字段卡死换装", () => {
  const p = profile();
  const current = p.inventory.find((i) => i.uid === p.equipped.weapon);
  const better = makeItem(p, seeded(2), 30, { slot: "weapon", tier: 3, level: 40 });
  better.forge = 5;
  p.inventory.push(better);
  const power = characterStats(p).power;
  const changes = equipBestItems(p);
  assert.ok(changes >= 1);
  assert.equal(p.equipped.weapon, better.uid);
  assert.ok(characterStats(p).power > power);
  // 再跑一遍应为零变动（幂等）
  assert.equal(equipBestItems(p), 0);
  // 旧档中残存的 setId 只在换装保护中生效：穿铭套的不被异套替换
  const setPiece = makeItem(p, seeded(3), 30, { slot: "ring", tier: 3, level: 40 });
  setPiece.setId = "night";
  p.inventory.push(setPiece);
  equipItem(p, setPiece);
  const plain = makeItem(p, seeded(4), 40, { slot: "ring", tier: 5, level: 48 });
  p.inventory.push(plain);
  equipBestItems(p);
  assert.equal(p.equipped.ring, setPiece.uid, "已穿铭套的旧档件不被异套替换");
});

test("灵晶整嵌在攻击位只镶攻晶、护位只镶守晶，散晶回囊", () => {
  const p = profile();
  p.gems = { "ruby:2": 3, "jade:2": 3 };
  const before = characterStats(p).power;
  const changes = socketBestGems(p);
  assert.ok(changes > 0);
  const weapon = p.inventory.find((i) => i.uid === p.equipped.weapon);
  const robe = p.inventory.find((i) => i.uid === p.equipped.robe);
  assert.ok(weapon.gems.every((k) => ["ruby", "moon"].includes(k.split(":")[0])));
  assert.ok(robe.gems.every((k) => ["jade", "amber"].includes(k.split(":")[0])));
  assert.ok(characterStats(p).power > before);
  assert.equal(socketBestGems(p), 0, "已最优时幂等返回 0");
});

test("自动售卖与分解合成保护清单与存档 v4 字段一致", () => {
  const p = profile();
  const r = seeded(5);
  const kept = [];
  for (const mutate of [
    (i) => (i.forge = 1),
    (i) => (i.gems = ["ruby:1"]),
    (i) => (i.tier = 5),
    (i) => (i.setId = "night"),
    (i) => (i.refined = true),
  ]) {
    const i = makeItem(p, r, 15, { tier: 2, slot: "weapon" });
    mutate(i);
    p.inventory.push(i);
    kept.push(i.uid);
    assert.equal(canAutoSell(p, i, 4), false);
  }
  for (let n = 0; n < 12; n++) {
    const i = makeItem(p, r, 15, { tier: 1, slot: "charm" });
    p.inventory.push(i);
  }
  bulkSalvageEquipment(p, 4, true);
  for (const uid of kept)
    assert.ok(p.inventory.some((i) => i.uid === uid), `受保护 ${uid}`);
  assert.ok(p.inventory.every((i) => i.tier > 4 || i.forge || i.gems.length || i.setId || i.refined || Object.values(p.equipped).includes(i.uid)));
});

test("清洗档对非法 setId/refined 归零且不丢装备", () => {
  const p = profile(8, 1);
  const item = makeItem(p, seeded(6), 15, { slot: "weapon", tier: 2 });
  item.setId = "bogus";
  item.refined = true;
  p.inventory.push(item);
  const cleaned = cleanProfile(JSON.parse(JSON.stringify(p)));
  const copy = cleaned.inventory.find((i) => i.uid === item.uid);
  assert.equal(copy.setId, null);
  assert.equal(copy.refined, false);
});
