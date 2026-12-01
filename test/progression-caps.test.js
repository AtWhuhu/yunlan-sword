import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { REALMS, STAGES } from "../src/content.js";
import {
  SLOTS,
  QUALITY,
  makeItem,
  forgeEquipment,
  mergeEquipment,
  quickMergeEquipment,
  mergeGem,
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
  artifactLevelCap,
  flightLevelCap,
  towerFloorCap,
} from "../src/progression-caps.js";
import { enemyVitality, normalEnemyDamage, recommendedPower } from "../src/combat-balance.js";
import { detailModel } from "../cocos/assets/scripts/game/ui/model/menus.js";
import { UiState } from "../cocos/assets/scripts/game/ui/model/state.js";
import { seeded } from "../src/world.js";

test("修仙境界穿戴限制与装备详情提醒严格生效", () => {
  const g = new Game(null, seeded(101));
  g.start();
  const p = g.profile;
  assert.equal(p.realm, 0);

  // 炼气期可穿良品，不可穿灵品及以上
  const good = makeItem(p, g.random, 0, { slot: "weapon", tier: 1, level: 8 });
  const spirit = makeItem(p, g.random, 8, { slot: "weapon", tier: 2, level: 12 });
  const mythic = makeItem(p, g.random, 40, { slot: "weapon", tier: 5, level: 48 });
  p.inventory.push(good, spirit, mythic);

  assert.equal(canEquipItem(p, good), true);
  assert.equal(canEquipItem(p, spirit), false);
  assert.equal(equipMinRealm(2), 1);
  assert.equal(equipMinRealm(3), 2);
  assert.equal(equipMinRealm(4), 3);
  assert.equal(equipMinRealm(5), 4);
  assert.match(equipRequirementError(p, spirit), /筑基/);

  // 炼气穿灵品会被拒绝，一键穿戴与武力预估均跳过高阶装
  assert.equal(g.equipmentGain(spirit), 0);
  assert.equal(g.equip(spirit.uid), false);
  assert.notEqual(p.equipped.weapon, spirit.uid);

  const ui = new UiState(g);
  ui.itemId = spirit.uid;
  const dm = detailModel(g, ui);
  assert.equal(dm.equipDisabled, true);
  assert.match(dm.gain, /需筑基境方可佩戴/);
  assert.match(dm.equipLabel, /需筑基境/);

  g.equipBest();
  assert.equal(p.equipped.weapon, good.uid);

  // 突破至筑基后立即允许穿灵品，但仍禁止穿玄品
  p.realm = 1;
  assert.ok(g.equipmentGain(spirit) > 0);
  assert.equal(g.equip(spirit.uid), true);
  assert.equal(p.equipped.weapon, spirit.uid);
  const profound = makeItem(p, g.random, 16, { slot: "robe", tier: 3, level: 20 });
  p.inventory.push(profound);
  assert.equal(g.equip(profound.uid), false);
});

test("装备爆出受地图上限与人物可穿上限双向锁定，一境刷千怪绝不出灵品", () => {
  const p = newProfile("sword", seeded(77));
  p.realm = 0;
  // 一境第一关 500 次模拟掉装：最高仅良品
  for (let i = 0; i < 500; i++) {
    const it = makeItem(p, seeded(i + 1), 0);
    assert.ok(it.tier <= 1, `一境不应爆出高于良品的装备，实际 tier=${it.tier}`);
  }
  // 即使炼气期硬进二境，因人物可穿上限为良品，也不会爆出穿不上的灵品
  assert.equal(stageDropTierCap(p, 8), 1);
  for (let i = 0; i < 100; i++) {
    const it = makeItem(p, seeded(i + 900), 8);
    assert.ok(it.tier <= 1);
  }
  // 突破筑基后，在二境可正常爆出灵品（且不超灵品）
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

test("六大境终关 Boss 必掉当前阶段最顶品质随机部位装备，且免受自动熔炉分解", () => {
  const expectedTopTier = [1, 2, 3, 4, 5, 5];
  for (let region = 0; region < 6; region++) {
    const g = new Game(null, seeded(300 + region));
    g.start();
    const p = g.profile;
    p.unlocked = 47;
    p.realm = 7;
    p.settings.salvageFloor = 5; // 开启最高等级自动熔炉也不能分解 Boss 必掉顶装
    const stageId = region * 8 + 7;
    g.enter(stageId);
    g.enemies = [];
    const seenSlots = new Set();
    for (let run = 0; run < 24; run++) {
      g.drops = [];
      const boss = g.spawn({ boss: true, x: g.player.x + 120, y: g.player.y });
      g.kill(boss);
      const topDrop = g.drops.find((d) => d.kind === "item" && d.guaranteedTop);
      assert.ok(topDrop, `第${region + 1}境 Boss 必产生 guaranteedTop 掉落`);
      assert.equal(topDrop.item.tier, expectedTopTier[region]);
      assert.equal(topDrop.item.level, (region + 1) * 8);
      if (region === 5) assert.ok(topDrop.item.setId, "六境终关 Boss 必掉装备应必带铭套");
      seenSlots.add(topDrop.item.slot);
      const invBefore = p.inventory.length;
      assert.equal(g.pickup(topDrop), true);
      assert.equal(p.inventory.length, invBefore + 1, "Boss 必掉顶装不能被自动熔炉销毁");
    }
    assert.ok(seenSlots.size >= 4, `第${region + 1}境 Boss 部位应随机分布，实际=${Array.from(seenSlots)}`);
  }
});

test("境界、合器、锻造、灵晶、灵宠、法宝、飞剑、引阙塔均随地图开荒进度分境封顶", () => {
  const g = new Game(null, seeded(512));
  g.start();
  const p = g.profile;
  Object.assign(p, {
    coins: 999999,
    ore: 99999,
    cultivation: 999999,
    essence: 999,
  });
  Object.assign(p.growth, { eggs: 5, petFood: 999, petSigils: 999, artifactDust: 999 });
  Object.assign(p.progression, { feathers: 999, tokens: 999 });

  // 1. 一境开局：境界最多破到筑基(1)，不可破结丹(2)
  assert.equal(realmCap(p), 1);
  assert.equal(breakthrough(p).realm, 1);
  assert.match(breakthrough(p).error, /需通关青崖古庭/);

  // 2. 一境合器：可将 3 件良品合成？一境 mergeTierCap = 1，不能合出灵品(2)
  assert.equal(mergeTierCap(p), 1);
  const greens = [0, 1, 2].map((i) => makeItem(p, g.random, 0, { slot: "ring", tier: 1, level: 5 + i }));
  p.inventory.push(...greens);
  assert.match(mergeEquipment(p, greens.map((x) => x.uid)).error, /当前最高可合成良品/);

  // 一键安全合成在一境只合凡品->良品，不越界合灵品
  for (let i = 0; i < 9; i++) p.inventory.push(makeItem(p, g.random, 0, { slot: "charm", tier: 0 }));
  const qm = quickMergeEquipment(p, true);
  assert.ok(qm.count >= 3);
  assert.ok(p.inventory.every((it) => it.tier <= 1));

  // 3. 一境锻造上限 +3，灵晶上限 2 阶
  assert.equal(forgeCap(p), 3);
  const w = p.inventory.find((i) => i.uid === p.equipped.weapon);
  for (let k = 0; k < 3; k++) assert.ok(!forgeEquipment(p, w.uid).error);
  assert.match(forgeEquipment(p, w.uid).error, /当前境锻造上限 \+3/);

  assert.equal(gemRankCap(p), 2);
  p.gems["ruby:1"] = 3;
  p.gems["ruby:2"] = 3;
  assert.equal(mergeGem(p, "ruby:1").key, "ruby:2");
  assert.match(mergeGem(p, "ruby:2").error, /当前境灵晶上限 2 阶/);

  // 4. 一境灵宠与法宝封顶
  p.completed = [0, 1, 2, 3, 4, 5, 6];
  p.unlocked = 7;
  assert.equal(petLevelCap(p), 4);
  assert.equal(petStarCap(p), 1);
  assert.equal(artifactLevelCap(p), 3);
  assert.ok(g.grow("hatch", "ember").done);
  for (let i = 1; i < 4; i++) assert.ok(g.grow("petLevel", "ember").done);
  assert.match(g.grow("petLevel", "ember").error, /当前境灵宠上限 4 级/);
  assert.ok(g.grow("petStar", "ember").done);
  assert.match(g.grow("petStar", "ember").error, /当前境灵宠上限 1 星/);
  assert.ok(g.grow("awaken", "seal").done);
  assert.ok(g.grow("artifactLevel", "seal").done);
  assert.ok(g.grow("artifactLevel", "seal").done);
  assert.match(g.grow("artifactLevel", "seal").error, /当前境法宝上限 3 级/);

  // 5. 通关 1-8 解锁二境：可破结丹、合灵品、锻造至 +5、灵宠至 7 级 2 星、飞剑 3 阶
  p.completed.push(7);
  p.unlocked = 8;
  assert.equal(realmCap(p), 2);
  assert.equal(breakthrough(p).realm, 2);
  assert.equal(mergeTierCap(p), 2);
  assert.equal(forgeCap(p), 5);
  assert.equal(flightLevelCap(p), 3);
  assert.ok(mergeEquipment(p, greens.map((x) => x.uid)).item.tier === 2);

  // 6. 五境节点拆分：初入五境最高洞虚(5)，过 5-4 开合道(6)，入六境开渡劫(7)
  p.unlocked = 32;
  assert.equal(realmCap(p), 5);
  p.completed.push(35);
  assert.equal(realmCap(p), 6);
  p.unlocked = 40;
  assert.equal(realmCap(p), 7);
  assert.equal(towerFloorCap(p), 30);
});

test("跨大境推荐战力、小怪血量与伤害单调梯升，且一境 1-1/1-2 基线零回归", () => {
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
