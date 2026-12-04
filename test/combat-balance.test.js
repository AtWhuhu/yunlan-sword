import test from "node:test";
import assert from "node:assert/strict";
import {
  EQUIPMENT_DROP_RATES,
  FARMING_DROP_RATES,
  equipmentDropChance,
  farmingDropChance,
  enemyVitality,
  normalEnemyDamage,
  recommendedPower,
  isUnderpowered,
  REGION_DMG_MULT,
  REGION_HP_MULT,
  BOSS_EQUIPMENT_DROPS,
  BOSS_TECHNIQUES,
} from "../src/combat-balance.js";
import { STAGES, REGIONS } from "../src/content.js";

test("装备与巡猎掉率沿用既有曲线，Boss 必定双掉装", () => {
  assert.deepEqual(EQUIPMENT_DROP_RATES, { normal: 0.085, elite: 0.65, boss: 1 });
  assert.deepEqual(FARMING_DROP_RATES, { normal: 0.025, elite: 0.18, boss: 1 });
  assert.equal(BOSS_EQUIPMENT_DROPS, 2);
  for (const type of [{}, { elite: true }, { boss: true }]) {
    assert.equal(equipmentDropChance(type), type.boss ? 1 : type.elite ? 0.65 : 0.085);
    assert.equal(farmingDropChance(type), type.boss ? 1 : type.elite ? 0.18 : 0.025);
  }
});

test("一境 1-1/1-2 基线血量与伤害零回归，跨大境单调递增", () => {
  assert.equal(enemyVitality(STAGES[0]), 60);
  assert.equal(enemyVitality(STAGES[1]), 66);
  assert.equal(enemyVitality(STAGES[0], { elite: true }), enemyVitality(STAGES[0], { elite: true }, 3));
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

test("清剿目标按 40 + 大境 x 8 增长，坚守 75 息，首领一战定胜负", () => {
  assert.equal(STAGES[0].type, "clear");
  assert.equal(STAGES[0].target, 40);
  assert.equal(STAGES.find((s) => s.type === "clear" && s.region === 2).target, 56);
  assert.equal(STAGES.find((s) => s.type === "clear" && s.region === 5).target, 80);
  assert.ok(STAGES.filter((s) => s.type === "hold").every((s) => s.target === 75));
  assert.ok(
    STAGES.filter((s) => s.type === "boss").every(
      (s) => s.target === 1 && s.index === 7,
    ),
  );
});

test("存档 v4 数值表锁定：伤害系数、血量系数、首领谱系", () => {
  assert.deepEqual([...REGION_DMG_MULT], [1, 1.5, 2.1, 2.9, 3.9, 4.8]);
  assert.deepEqual([...REGION_HP_MULT], [1, 1.5, 2.0, 2.8, 3.8, 4.6]);
  assert.equal(BOSS_TECHNIQUES.length, 6);
  assert.equal(REGIONS.length, 6);
});

test("武力预警按推荐值判定，通关后放宽至七成半", () => {
  const weak = isUnderpowered(1, STAGES[3]);
  const strong = isUnderpowered(recommendedPower(STAGES[3]) * 5, STAGES[3]);
  assert.equal(weak, true);
  assert.equal(strong, false);
  const marginal = recommendedPower(STAGES[3]) * 0.8;
  assert.equal(isUnderpowered(marginal, STAGES[3]), true);
  assert.equal(isUnderpowered(marginal, STAGES[3], true), false);
});
