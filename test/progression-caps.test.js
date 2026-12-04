import test from "node:test";
import assert from "node:assert/strict";
import { STAGES } from "../src/content.js";
import {
  SLOTS,
  makeItem,
  forgeEquipment,
  mergeEquipment,
  quickMergeEquipment,
  mergeGem,
  itemPower,
} from "../src/equipment.js";
import { newProfile, breakthrough, characterStats } from "../src/profile.js";
import {
  canEquipItem,
  equipMinRealm,
  equipRequirementError,
  stageDropTierCap,
  mergeTierCap,
  forgeCap,
  gemRankCap,
  realmCap,
  petLevelCap,
  petStarCap,
  towerFloorCap,
  unlockedRegion,
} from "../src/progression-caps.js";
import {
  enemyVitality,
  normalEnemyDamage,
  recommendedPower,
  REGION_DMG_MULT,
} from "../src/combat-balance.js";
import { seeded } from "../src/world.js";

test("修仙境界穿戴限制：品质阶梯与要求文案严格生效", () => {
  const p = newProfile("sword", seeded(77));
  assert.equal(p.realm, 0);
  const good = makeItem(p, seeded(1), 0, { slot: "weapon", tier: 1, level: 8 });
  const spirit = makeItem(p, seeded(2), 8, { slot: "weapon", tier: 2, level: 12 });
  const mythic = makeItem(p, seeded(3), 40, { slot: "weapon", tier: 5, level: 48 });
  p.inventory.push(good, spirit, mythic);
  assert.equal(canEquipItem(p, good), true);
  assert.equal(canEquipItem(p, spirit), false);
  assert.equal(equipMinRealm(2), 1);
  assert.equal(equipMinRealm(3), 2);
  assert.equal(equipMinRealm(4), 3);
  assert.equal(equipMinRealm(5), 4);
  assert.match(equipRequirementError(p, spirit), /筑基/);
  p.realm = 1;
  assert.equal(canEquipItem(p, spirit), true);
  assert.equal(canEquipItem(p, mythic), false);
});

test("装备爆出受地图上限与人物可穿上限双向锁定，一境刷千怪绝不出灵品", () => {
  const p = newProfile("sword", seeded(77));
  p.realm = 0;
  for (let i = 0; i < 500; i++) {
    const it = makeItem(p, seeded(i + 1), 0);
    assert.ok(it.tier <= 1, `一境不应爆出高于良品的装备，实际 tier=${it.tier}`);
  }
  assert.equal(stageDropTierCap(p, 8), 1);
  for (let i = 0; i < 100; i++) {
    const it = makeItem(p, seeded(i + 900), 8);
    assert.ok(it.tier <= 1);
  }
  p.realm = 1;
  assert.equal(stageDropTierCap(p, 8), 2);
  const tiers = new Set();
  const rng = seeded(2000);
  for (let i = 0; i < 120; i++) {
    const it = makeItem(p, rng, 8);
    assert.ok(it.tier <= 2);
    tiers.add(it.tier);
  }
  assert.equal(tiers.has(2), true);
});

test("guaranteedTop 装备取本境最高品质、固定满级，且存档 v4 永不带铭套", () => {
  const expectedTopTier = [1, 2, 3, 4, 5, 5];
  const p = newProfile("sword", seeded(300));
  p.unlocked = 47;
  p.realm = 7;
  p.completed = Array.from({ length: 48 }, (_, i) => i);
  const seenSlots = new Set();
  for (let region = 0; region < 6; region++) {
    const stageId = region * 8 + 7;
    const item = makeItem(p, seeded(400 + region), stageId, {
      boss: true,
      guaranteedTop: true,
    });
    assert.equal(item.tier, expectedTopTier[region]);
    assert.equal(item.level, (region + 1) * 8);
    assert.equal(item.setId, null);
    assert.equal(item.refined, false);
    seenSlots.add(item.slot);
  }
  assert.ok(seenSlots.size >= 1);
});

test("境界、合器、锻造、灵晶、灵宠、问剑塔均随开荒进度分境封顶", () => {
  const p = newProfile("sword", seeded(512));
  Object.assign(p, { coins: 999999, ore: 99999, cultivation: 999999 });
  const rand = seeded(7);

  // 一境开局：境界最多破到筑基(1)
  assert.equal(realmCap(p), 1);
  assert.equal(breakthrough(p).realm, 1);
  assert.match(breakthrough(p).error, /需通关青崖古庭/);

  // 一境合器上限良品，一键安全合成不越界
  assert.equal(mergeTierCap(p), 1);
  const greens = [0, 1, 2].map((i) =>
    makeItem(p, rand, 0, { slot: "ring", tier: 1, level: 5 + i }),
  );
  p.inventory.push(...greens);
  assert.match(
    mergeEquipment(p, greens.map((x) => x.uid)).error,
    /当前最高可合成良品/,
  );
  for (let i = 0; i < 9; i++)
    p.inventory.push(makeItem(p, rand, 0, { slot: "charm", tier: 0 }));
  const qm = quickMergeEquipment(p, true);
  assert.ok(qm.count >= 3);
  assert.ok(p.inventory.every((it) => it.tier <= 1));

  // 一境锻造上限 +3，灵晶上限 2 阶
  assert.equal(forgeCap(p), 3);
  const w = p.inventory.find((i) => i.uid === p.equipped.weapon);
  for (let k = 0; k < 3; k++) assert.ok(!forgeEquipment(p, w.uid).error);
  assert.match(forgeEquipment(p, w.uid).error, /当前境锻造上限 \+3/);
  assert.equal(gemRankCap(p), 2);
  p.gems["ruby:1"] = 3;
  p.gems["ruby:2"] = 3;
  assert.equal(mergeGem(p, "ruby:1").key, "ruby:2");
  assert.match(mergeGem(p, "ruby:2").error, /当前境灵晶上限 2 阶/);

  // 灵宠与问剑塔封顶跟随开荒
  p.completed = [0, 1, 2, 3, 4, 5, 6];
  p.unlocked = 7;
  assert.equal(petLevelCap(p), 4);
  assert.equal(petStarCap(p), 1);
  assert.equal(towerFloorCap(p), 0);
  p.completed.push(7);
  p.unlocked = 8;
  assert.equal(realmCap(p), 2);
  assert.equal(mergeTierCap(p), 2);
  assert.equal(forgeCap(p), 5);
  assert.equal(towerFloorCap(p), 5);
  assert.ok(mergeEquipment(p, greens.map((x) => x.uid)).item.tier === 2);

  // 五境节点拆分：初入五境最高洞虚(5)，过 5-4 开合道(6)，入六境开渡劫(7)
  p.unlocked = 32;
  assert.equal(realmCap(p), 5);
  p.completed.push(35);
  assert.equal(realmCap(p), 6);
  p.unlocked = 40;
  assert.equal(realmCap(p), 7);
  assert.equal(towerFloorCap(p), 30);
  assert.equal(unlockedRegion(p), 5);
});

test("跨大境推荐战力、小怪血量与伤害单调梯升，且一境基线零回归", () => {
  assert.equal(enemyVitality(STAGES[0]), 60);
  assert.equal(enemyVitality(STAGES[1]), 66);
  for (let r = 1; r < 6; r++) {
    const prevEnd = STAGES[r * 8 - 1];
    const nextStart = STAGES[r * 8];
    assert.ok(recommendedPower(nextStart) > recommendedPower(prevEnd));
    assert.ok(enemyVitality(nextStart) > enemyVitality(prevEnd));
    assert.ok(normalEnemyDamage(nextStart) > normalEnemyDamage(prevEnd));
    assert.ok(
      enemyVitality(STAGES[r * 8 + 7], { boss: true }) >
        enemyVitality(prevEnd, { boss: true }),
    );
  }
});

test("存档 v4 的大境伤害系数与攻速档位均锁定为设计值", () => {
  assert.deepEqual([...REGION_DMG_MULT], [1, 1.5, 2.1, 2.9, 3.9, 4.8]);
});
