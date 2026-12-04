import test from "node:test";
import assert from "node:assert/strict";
import { newProfile, cleanProfile, characterStats, breakthrough } from "../src/profile.js";
import {
  growthLevel,
  growthUnlocked,
  newGrowth,
  cleanGrowth,
  growthBonuses,
  planGrowth,
  grow,
  grantStagePet,
  STAGE_PET_GRANTS,
  TALENTS,
  talentPickError,
  chooseTalent,
  resetTalents,
  PETS,
  TALENT_RESET_COST,
} from "../src/growth.js";
import { petLevelCap, petStarCap } from "../src/progression-caps.js";
import { seeded } from "../src/world.js";

const profile = (completes = 8, realm = 1) => {
  const p = newProfile("sword", seeded(31));
  p.completed = Array.from({ length: completes }, (_, i) => i);
  p.unlocked = Math.max(0, completes);
  p.realm = realm;
  p.growth.talents = Array.from({ length: realm }, () => null);
  return p;
};

test("灵宠在历练4级解锁，按首通而非击杀数；唯余的系统只有 pets", () => {
  const p = profile(0);
  assert.equal(growthLevel(p), 1);
  assert.equal(growthUnlocked(p, "pets"), false);
  assert.equal(growthUnlocked(p, "gems"), false);
  assert.equal(growthUnlocked(p, "artifacts"), false);
  assert.equal(growthUnlocked(p, "mind"), false);
  p.completed = [0, 1, 2];
  assert.equal(growthLevel(p), 4);
  assert.equal(growthUnlocked(p, "pets"), true);
  p.stats.kills = 1e6;
  const q = profile(0);
  q.stats.kills = 1e6;
  assert.equal(growthUnlocked(q, "pets"), false);
});

test("通关赠宠发放固定灵宠、已拥有时依次补下一只、出阵不重复扣位", () => {
  assert.deepEqual({ ...STAGE_PET_GRANTS }, { 2: "ember", 15: "moss", 31: "mist" });
  const p = profile(3);
  assert.equal(grantStagePet(p, 2), "ember");
  assert.deepEqual(p.growth.pets.ember, { level: 1, star: 0 });
  assert.equal(p.growth.pet, "ember");
  assert.equal(grantStagePet(p, 2), "moss", "拥有焰羽雀后补发苔角狸");
  p.growth.pets.mist = { level: 1, star: 0 };
  assert.equal(grantStagePet(p, 31), null);
  assert.equal(grantStagePet(p, 0), null);
  assert.equal(grantStagePet(null, 2), null);
  const g = newGrowth();
  const host = { growth: g };
  assert.equal(grantStagePet(host, 15), "moss");
  assert.equal(g.pet, "moss");
});

test("cleanGrowth 按完成的赠宠关补发灵宠并宽容所有缺损字段", () => {
  const p = profile(48);
  p.growth = undefined;
  const cleaned = cleanProfile(p);
  assert.equal(cleaned.growth.pets.ember.level, 1);
  assert.ok(cleaned.growth.pets.moss && cleaned.growth.pets.mist);
  assert.equal(cleaned.growth.pet, "ember");
  const dirty = cleanGrowth({ pets: { ember: "x", bogus: {} }, pet: "bogus" }, profile(16));
  assert.deepEqual(dirty.pets, { ember: { level: 1, star: 0 }, moss: { level: 1, star: 0 } });
  assert.equal(dirty.pet, "ember");
  const rotated = cleanGrowth(
    { pets: { ember: { level: 99, star: 99 } }, pet: "ember" },
    p,
  );
  assert.equal(rotated.pets.ember.level, Math.min(15, petLevelCap(p) >= 15 ? 15 : 15));
});

test("灵宠养成消耗修为与灵石、按境封顶、失败不动存档", () => {
  const p = profile(8, 2);
  grantStagePet(p, 2);
  p.coins = 1000;
  p.cultivation = 500;
  const plan = planGrowth(p, "petLevel", "ember");
  assert.equal(plan.error, undefined);
  assert.equal(plan.cost.cultivation, 16);
  assert.equal(plan.cost.coins, 20);
  assert.ok(grow(p, "petLevel", "ember").done);
  assert.equal(p.cultivation, 500 - 16);
  assert.equal(p.coins, 1000 - 20);
  assert.equal(p.growth.pets.ember.level, 2);
  assert.ok(grow(p, "petStar", "ember").done);
  assert.equal(p.growth.pets.ember.star, 1);
  const cap = petStarCap(p);
  p.growth.pets.ember.star = cap;
  const snapshot = JSON.stringify(p);
  assert.match(grow(p, "petStar", "ember").error, /当前境灵宠上限/);
  assert.equal(JSON.stringify(p), snapshot);
  p.growth.pets.ember.level = petLevelCap(p);
  assert.match(grow(p, "petLevel", "ember").error, /当前境灵宠上限/);
  p.cultivation = 0;
  assert.match(grow(p, "petLevel", "moss").error, /先通关对应秘境/);
  assert.match(planGrowth(p, "petLevel", "bogus").error, /未知灵宠/);
  const weak = profile(1);
  weak.growth.pets.ember = { level: 1, star: 0 };
  assert.match(grow(weak, "petLevel", "ember").error, /历练4级解锁/);
});

test("出战灵宠影响 characterStats 中的攻击、气血与防御加成", () => {
  const p = profile(8, 2);
  grantStagePet(p, 2);
  p.growth.pets.ember = { level: 5, star: 2 };
  const b = growthBonuses(p);
  assert.equal(b.atk, 5 * 2 + 2 * 4);
  p.growth.pets.moss = { level: 5, star: 2 };
  p.growth.pet = "moss";
  assert.equal(growthBonuses(p).hp, 5 * 20 + 2 * 30);
  p.growth.pets.mist = { level: 5, star: 2 };
  p.growth.pet = "mist";
  const m = growthBonuses(p);
  assert.equal(m.def, 5 * 2 + 2 * 3);
  assert.equal(m.speed, 5);
  const stats = characterStats(p);
  assert.ok(stats.power > 0);
  const locked = profile(1);
  locked.growth = { ...locked.growth, pets: { ember: { level: 15, star: 5 } }, pet: "ember" };
  assert.equal(growthBonuses(locked).atk, 0, "未解锁灵宠不给加成");
});

test("破境开启心性位：每破一境多一位，共七位", () => {
  const p = profile(48, 0);
  p.completed = Array.from({ length: 48 }, (_, i) => i);
  p.unlocked = 47;
  p.cultivation = 1e7;
  p.coins = 1e7;
  for (let i = 0; i < 7; i++) {
    assert.equal(p.growth.talents.length, i);
    assert.equal(breakthrough(p).realm, i + 1);
    assert.equal(p.growth.talents.length, i + 1);
    assert.equal(p.growth.talents[i], null);
  }
});

test("心性挑选遵守位次、阶数与道途前置，cleanGrowth 容忍脏档", () => {
  const p = profile(8, 3);
  assert.equal(p.growth.talents.length, 3);
  assert.match(talentPickError(p.growth, 0, "bogus"), /未知心性/);
  assert.match(talentPickError(p.growth, 5, "edge"), /心性位/);
  assert.match(talentPickError(p.growth, 0, "spark"), /阶数过高/);
  assert.match(talentPickError(p.growth, 1, "flow"), /前置/);
  assert.equal(chooseTalent(p, 0, "edge").ok, true);
  assert.equal(chooseTalent(p, 1, "spark").ok, true);
  assert.equal(chooseTalent(p, 1, "breathe").ok, false, "已选的位不可改");
  assert.equal(chooseTalent(p, 2, "cascade").ok, true);
  assert.deepEqual(p.growth.talents, ["edge", "spark", "cascade"]);
  const b = growthBonuses(p);
  assert.ok(b.atkMul > 0 && b.crit > 0 && b.chain > 0);

  // 脏档清洗：越阶、缺前置、重复、越界 id 一律清成 null。
  const dirty = profile(8, 4);
  dirty.growth.talents = ["spark", "edge", "edge", "bogus", "shelter"];
  dirty.growth.talents.push(null);
  const cleaned = cleanProfile(JSON.parse(JSON.stringify(dirty)));
  assert.equal(cleaned.growth.talents.length, 4);
  assert.equal(cleaned.growth.talents[0], null, "spark 越阶被清");
  assert.equal(cleaned.growth.talents[1], "edge");
  assert.equal(cleaned.growth.talents[2], null, "重复被清");
});

test("重修心性清空全部所选、按次加收灵石、无选或不付费不动档", () => {
  const p = profile(8, 2);
  chooseTalent(p, 0, "breathe");
  chooseTalent(p, 1, "flow");
  p.coins = TALENT_RESET_COST;
  const r = resetTalents(p);
  assert.equal(r.ok, true);
  assert.equal(r.cost, TALENT_RESET_COST);
  assert.deepEqual(p.growth.talents, [null, null]);
  assert.equal(p.growth.talentResets, 1);
  const again = resetTalents(p);
  assert.equal(again.ok, false);
  chooseTalent(p, 0, "vigor");
  p.coins = 0;
  const poor = resetTalents(p);
  assert.equal(poor.ok, false);
  assert.match(poor.reason, /灵石不足/);
  assert.equal(p.growth.talents[0], "vigor");
});

test("心性加成进入 growthBonuses 的既有字段，存档往返后保留", () => {
  const p = profile(8, 4);
  chooseTalent(p, 0, "vigor");
  chooseTalent(p, 1, "stone");
  chooseTalent(p, 2, "breathe");
  const b = growthBonuses(p);
  assert.equal(b.hp, 55);
  assert.equal(b.def, 5);
  assert.equal(b.regen, 0.8);
  assert.equal(b.stamina, 10);
  const saved = cleanProfile(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(saved.growth.talents, ["vigor", "stone", "breathe", null]);
  assert.equal(growthBonuses(saved).hp, 55);
  // 不存在的加成键不允许出现
  for (const t of TALENTS)
    for (const k of Object.keys(t.bonuses))
      assert.ok(k in b, `未知加成键 ${k}`);
});
