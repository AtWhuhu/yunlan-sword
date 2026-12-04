import { test } from "node:test";
import assert from "node:assert/strict";
import { MIGRATION_RATES, migrateV3 } from "../src/migration-v4.js";
import { cleanProfile } from "../src/profile.js";

// 满系统 v3 存档：飞剑、经脉、藏录、铭套（刻铭 + 洗炼）、法宝、心法全部有投入，
// 六种被删材料都有余量，装备与开荒进度应原样保留。
function fullV3() {
  return {
    version: 3,
    classId: "thunder",
    seq: 20,
    realm: 3,
    cultivation: 100,
    coins: 500,
    ore: 40,
    essence: 4,
    potions: 6,
    unlocked: 17,
    stage: 17,
    completed: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    stars: { 0: 3, 1: 2, 3: 0 },
    inventory: [
      {
        uid: "i1",
        slot: "weapon",
        tier: 2,
        trait: "pierce",
        level: 12,
        forge: 4,
        setId: "night",
        refined: true,
        name: "夜渡·长锋",
        gems: ["ruby:2"],
        affixes: [{ stat: "atk", value: 6.2 }],
      },
      {
        uid: "i2",
        slot: "robe",
        tier: 2,
        trait: null,
        level: 8,
        forge: 0,
        setId: "clear",
        refined: false,
        name: "清霁·云衣",
        gems: [],
        affixes: [],
      },
      {
        uid: "i3",
        slot: "boots",
        tier: 1,
        trait: null,
        level: 5,
        forge: 2,
        setId: null,
        refined: false,
        name: "凡品·踏云",
        gems: [],
        affixes: [],
      },
    ],
    vault: [
      {
        uid: "i9",
        slot: "weapon",
        tier: 3,
        trait: "echo",
        level: 20,
        forge: 0,
        setId: "ember",
        refined: false,
        name: "烬枝·鸣弦",
        gems: [],
        affixes: [{ stat: "hp", value: 40 }],
      },
    ],
    equipped: { weapon: "i1", robe: "i2", boots: "i3" },
    starterWeaponPending: false,
    gems: { "ruby:2": 3, "jade:1": 1 },
    growth: {
      eggs: 2,
      petFood: 7,
      petSigils: 3,
      artifactDust: 9,
      pets: {
        ember: { level: 9, star: 3 },
        mist: { level: 12, star: 5 },
      },
      pet: "ember",
      artifacts: { seal: { level: 3 }, mirror: { level: 1 } },
      artifact: "seal",
      nodes: { edge: 2, spark: 1 },
      resets: 1,
      storyClaims: ["story-0-0"],
    },
    farming: {
      sequence: 4,
      config: { stageId: 3, budget: 300, seconds: 900, sellFloor: 1, reserve: 100 },
      pending: null,
      last: {
        stageId: 3,
        seconds: 900,
        sellFloor: 1,
        id: "f1",
        kind: "online",
        startAt: 1000,
        seed: 7,
        earned: 120,
        kills: 30,
        sold: 5,
        kept: 2,
        budget: 300,
        spent: 200,
        available: 100,
        reserved: 100,
        potionsUsed: 2,
        rewards: { cultivation: 30, ore: 2, essence: 1, gems: 1, potions: 1 },
        elapsed: 900,
        eliteAt: 24,
        snapshot: { power: 120, maxHP: 900, hp: 400, def: 20, loadout: "" },
      },
    },
    progression: {
      grants: ["flight", "collection"],
      feathers: 5,
      ink: 3,
      flights: { leaf: 3, ember: 1 },
      flight: "leaf",
      riding: true,
      title: "hunter",
      codex: { "0:path": { kills: 40, stars: 2 } },
      setDust: 4,
      washSand: 2,
      tokens: 6,
      nodes: { edge: 3, gleam: 2 },
      reroll: null,
      tower: { best: 6, claimed: [1, 2, 3, 4, 5, 6] },
      daily: { maxDay: 12, claims: { 12: ["flight"] } },
    },
    skillLevels: { sword: [3, 2, 1], thunder: [2, 2, 0], spear: [1, 1, 0] },
    skillSeals: { sword: [null, null, null], thunder: [null, null, null], spear: [null, null, null] },
    claimed: ["first-blood"],
    stats: {
      kills: 400,
      eliteKills: 20,
      bossKills: 3,
      loot: 90,
      forges: 5,
      merges: 2,
      sockets: 3,
      clears: 10,
      deaths: 1,
    },
    played: 3600,
    movementHintSeen: true,
    settings: {
      sound: false,
      music: true,
      shake: true,
      pickup: true,
      autoSkills: true,
      autoHunt: true,
      salvageFloor: 2,
    },
    checkpoint: null,
    createdAt: 1700000000000,
    savedAt: 1700000100000,
  };
}

// 与 src/migration-v4.js 独立算出的期望值（单价表见 .rework/p1-src 的 cost 函数）。
const EXPECTED = { coins: 7646, cultivation: 4938, ore: 127 };

test("migrateV3 返回 version 4 且不修改入参", () => {
  const raw = fullV3();
  const snapshot = JSON.parse(JSON.stringify(raw));
  const p = migrateV3(raw);
  assert.equal(p.version, 4);
  assert.deepEqual(raw, snapshot, "入参不得被修改");
  assert.notEqual(p, raw);
});

test("装备、锻造、灵晶、境界、法诀、印记、进度、首通原样保留", () => {
  const raw = fullV3();
  const p = migrateV3(raw);
  assert.equal(p.classId, raw.classId);
  assert.equal(p.realm, raw.realm);
  assert.equal(p.unlocked, raw.unlocked);
  assert.equal(p.stage, raw.stage);
  assert.deepEqual(p.completed, raw.completed);
  assert.equal(p.seq, raw.seq);
  assert.equal(p.played, raw.played);
  assert.deepEqual(p.equipped, raw.equipped);
  assert.deepEqual(p.gems, raw.gems);
  assert.deepEqual(p.skillLevels, raw.skillLevels);
  assert.deepEqual(p.skillSeals, raw.skillSeals);
  assert.deepEqual(p.stats, raw.stats);
  assert.deepEqual(p.settings, raw.settings);
  assert.equal(p.createdAt, raw.createdAt);
  assert.equal(p.savedAt, raw.savedAt);
  assert.equal(p.checkpoint, null);
  assert.equal(p.inventory.length, 3);
  assert.equal(p.vault.length, 1);
  for (const [i, item] of p.inventory.entries()) {
    const src = raw.inventory[i];
    assert.equal(item.uid, src.uid);
    assert.equal(item.slot, src.slot);
    assert.equal(item.tier, src.tier);
    assert.equal(item.level, src.level);
    assert.equal(item.forge, src.forge);
    assert.equal(item.name, src.name);
    assert.deepEqual(item.gems, src.gems);
    assert.equal(item.trait, src.trait);
  }
  assert.equal(p.inventory[2].trait, raw.inventory[2].trait);
  assert.deepEqual(p.vault[0].gems, raw.vault[0].gems);
});

test("折算数额与 MIGRATION_RATES 一致", () => {
  const raw = fullV3();
  const p = migrateV3(raw);
  assert.equal(p.coins, EXPECTED.coins);
  assert.equal(p.cultivation, EXPECTED.cultivation);
  assert.equal(p.ore, EXPECTED.ore);

  // 比例常量本身：灵石投入 40% 返灵石、12% 折修为，玄铁 50% 折灵石。
  assert.equal(MIGRATION_RATES.coins, 0.4);
  assert.equal(MIGRATION_RATES.cultivation, 0.12);
  assert.equal(MIGRATION_RATES.ore, 0.5);
  // 灵脉核心只折修为，不折灵石。
  assert.equal(MIGRATION_RATES.materials.essence.coins, 0);
  assert.ok(MIGRATION_RATES.materials.essence.cultivation > 0);

  // 只改投入、不改基础余额时，折算差额应与比例严格成比例。
  const bare = fullV3();
  bare.coins = 0;
  bare.ore = 0;
  bare.cultivation = 0;
  const q = migrateV3(bare);
  assert.equal(p.coins - q.coins, raw.coins);
  assert.equal(p.cultivation - q.cultivation, raw.cultivation);
  assert.equal(p.ore - q.ore, raw.ore);
});

test("被删字段与材料余量全部清掉", () => {
  const p = migrateV3(fullV3());
  for (const key of ["essence", "potions", "claimed"])
    assert.equal(Object.prototype.hasOwnProperty.call(p, key), false, key);
  for (const key of [
    "eggs",
    "petFood",
    "petSigils",
    "artifactDust",
    "artifacts",
    "artifact",
    "nodes",
    "resets",
  ])
    assert.equal(
      Object.prototype.hasOwnProperty.call(p.growth, key),
      false,
      `growth.${key}`,
    );
  for (const key of [
    "grants",
    "feathers",
    "ink",
    "flights",
    "flight",
    "riding",
    "title",
    "codex",
    "setDust",
    "washSand",
    "tokens",
    "nodes",
    "reroll",
    "daily",
  ])
    assert.equal(
      Object.prototype.hasOwnProperty.call(p.progression, key),
      false,
      `progression.${key}`,
    );
  assert.equal(p.farming.config.budget, undefined);
  assert.equal(p.farming.config.reserve, undefined);
  for (const key of [
    "budget",
    "spent",
    "available",
    "reserved",
    "potionsUsed",
  ])
    assert.equal(p.farming.last[key], undefined, `farming.last.${key}`);
  assert.equal(p.farming.last.rewards.essence, undefined);
  assert.equal(p.farming.last.rewards.potions, undefined);
  assert.equal(p.farming.last.rewards.cultivation, 30);
});

test("铭套套装效果转一条同价值副词条，setId 与 refined 清空", () => {
  const p = migrateV3(fullV3());
  const [weapon, robe, boots] = p.inventory;
  assert.equal(weapon.setId, null);
  assert.equal(weapon.refined, false);
  assert.equal(weapon.affixes.length, 2, "原有 1 条 + 套装 1 条");
  assert.deepEqual(weapon.affixes[0], { stat: "atk", value: 6.2 });
  assert.equal(weapon.affixes[1].stat, "crit");
  assert.ok(weapon.affixes[1].value > 0);
  assert.equal(robe.setId, null);
  assert.equal(robe.affixes.length, 1, "原无词条的铭套补一条");
  assert.equal(robe.affixes[0].stat, "hp");
  assert.equal(boots.setId, null);
  assert.equal(boots.affixes.length, 0, "普通装备不补词条");
  assert.equal(p.vault[0].setId, null);
  assert.equal(p.vault[0].affixes.length, 2);
  // 词条不超过 3 条上限。
  for (const item of [...p.inventory, ...p.vault])
    assert.ok(item.affixes.length <= MIGRATION_RATES.setAffix.maxAffixes);
});

test("心法清空，talents 长度等于当前境界且全为 null", () => {
  const p = migrateV3(fullV3());
  assert.equal(p.growth.talents.length, 3);
  assert.ok(p.growth.talents.every((t) => t === null));
  assert.equal(p.growth.talentResets, 1, "由 v3 growth.resets 迁入");
  assert.deepEqual(p.growth.storyClaims, ["story-0-0"]);

  const low = fullV3();
  low.realm = 0;
  assert.equal(migrateV3(low).growth.talents.length, 0);

  const high = fullV3();
  high.realm = 7;
  assert.equal(migrateV3(high).growth.talents.length, 7);
});

test("已通关关卡星级不足 1 的记 1 星，已有的星级不动", () => {
  const p = migrateV3(fullV3());
  assert.equal(p.stars[0], 3);
  assert.equal(p.stars[1], 2);
  assert.equal(p.stars[3], 1, "0 星补到 1 星");
  for (const id of p.completed) assert.ok(p.stars[id] >= 1, `stage ${id}`);
  assert.equal(p.stars[10], undefined, "未通关的关卡不补");
});

test("灵宠保留并按封顶截断，指向已拥有的灵宠", () => {
  const p = migrateV3(fullV3());
  assert.deepEqual(Object.keys(p.growth.pets).sort(), ["ember", "mist"]);
  // unlocked=17 → 区域 2，等级封顶 10、星级封顶 3。
  assert.deepEqual(p.growth.pets.ember, { level: 9, star: 3 });
  assert.deepEqual(p.growth.pets.mist, { level: 10, star: 3 });
  assert.equal(p.growth.pet, "ember");
  const orphan = fullV3();
  orphan.growth.pet = "moss";
  assert.equal(migrateV3(orphan).growth.pet, null);
});

test("问剑塔保留 best/claimed，dailyBonusDay 记 -1", () => {
  const p = migrateV3(fullV3());
  assert.deepEqual(p.progression.tower, {
    best: 6,
    claimed: [1, 2, 3, 4, 5, 6],
    dailyBonusDay: -1,
  });
});

test("非 v3 输入原样返回", () => {
  for (const value of [
    null,
    undefined,
    0,
    "v3",
    [],
    { version: 1 },
    { version: 2, coins: 1 },
    { version: 5 },
    {},
  ])
    assert.equal(migrateV3(value), value);
});

test("v4 输入幂等，返回深拷贝且不共享引用", () => {
  const once = migrateV3(fullV3());
  const twice = migrateV3(once);
  assert.deepEqual(twice, once);
  assert.notEqual(twice, once);
  twice.inventory[0].affixes.push({ stat: "def", value: 1 });
  assert.equal(once.inventory[0].affixes.length, 2);
});

test("迁移结果能被 cleanProfile 完整清洗，不丢装备与进度", () => {
  const raw = fullV3();
  const p = cleanProfile(migrateV3(raw));
  assert.ok(p);
  assert.equal(p.version, 4);
  assert.equal(p.classId, "thunder");
  assert.equal(p.realm, 3);
  assert.equal(p.unlocked, 17);
  assert.equal(p.completed.length, raw.completed.length);
  assert.equal(p.inventory.length, 3);
  assert.equal(p.vault.length, 1);
  assert.equal(p.coins, EXPECTED.coins);
  assert.equal(p.cultivation, EXPECTED.cultivation);
  assert.equal(p.ore, EXPECTED.ore);
  assert.equal(p.growth.talents.length, 3);
  assert.ok(p.growth.talents.every((t) => t === null));
  assert.equal(p.progression.tower.best, 6);
  assert.deepEqual(p.equipped, raw.equipped);
  assert.equal(p.inventory[0].affixes[1].stat, "crit");
});

test("空 v3 存档不抛错", () => {
  const p = migrateV3({ version: 3 });
  assert.equal(p.version, 4);
  assert.deepEqual(p.growth.talents, []);
  assert.deepEqual(p.growth.pets, {});
  assert.equal(p.growth.pet, null);
  assert.deepEqual(p.progression.tower, {
    best: 0,
    claimed: [],
    dailyBonusDay: -1,
  });
  assert.deepEqual(p.stars, {});
});
