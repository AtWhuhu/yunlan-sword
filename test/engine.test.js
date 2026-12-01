import test from "node:test";
import assert from "node:assert/strict";
import { Game, CLASSES, STAGES } from "../src/engine.js";
import {
  newProfile,
  cleanProfile,
  characterStats,
  realmCost,
  breakthrough,
  trainSkill,
  skillCost,
  claimAchievement,
} from "../src/profile.js";
import {
  makeItem,
  gemFits,
  socketLimit,
  itemStats,
  itemPower,
  forgeCost,
  forgeEquipment,
  mergeEquipment,
  socketEquipment,
  unsocketEquipment,
  mergeGem,
  salvageEquipment,
} from "../src/equipment.js";
import { seeded, WORLD_LIMIT, canStand } from "../src/world.js";
import { drawOffer, boonEffects } from "../src/boons.js";
import { project, unproject } from "../src/space.js";
const game = (role = "sword", stage = 0) => {
  const p = newProfile(role, seeded(91));
  p.unlocked = stage;
  const g = new Game(p, seeded(391));
  g.start();
  if (stage) g.enter(stage);
  return g;
};
function tick(g, seconds) {
  for (let i = 0; i < Math.ceil(seconds * 20); i++) g.update(0.05);
}
function sterile(g) {
  g.enemies = [];
  g.spawnClock = Infinity;
  g.attackClock = Infinity;
}

test("new profiles, legacy saves and malformed data have bounded finite values", () => {
  assert.equal(cleanProfile({ best: 99, runs: 4 }), null);
  assert.equal(cleanProfile(null), null);
  const p = newProfile("thunder", seeded(1));
  p.coins = Infinity;
  p.realm = 100;
  p.ore = -2;
  p.completed = [1, 1, 100, -4];
  p.settings.music = false;
  p.inventory.push({ ...p.inventory[0] });
  p.equipped.weapon = "missing";
  p.gems = { "ruby:1": -4, "evil:2": 999 };
  const clean = cleanProfile(p);
  assert.equal(clean.classId, "thunder");
  assert.equal(clean.realm, 7);
  assert.equal(clean.ore, 0);
  assert.equal(clean.settings.music, false);
  assert.deepEqual(clean.completed, [1]);
  assert.equal(clean.inventory.length, 3);
  assert.equal(clean.equipped.weapon, undefined);
  assert.deepEqual(clean.gems, { "ruby:1": 0 });
  assert.ok(Object.values(characterStats(clean)).every(Number.isFinite));
});
test("world projection round-trips camera-relative touch coordinates", () => {
  for (const camera of [
    { x: 0, y: 0 },
    { x: -822, y: 627 },
  ])
    for (const p of [
      { x: -850, y: 900 },
      { x: 123, y: -934 },
    ]) {
      const screen = project(p.x, p.y, 0, camera),
        world = unproject(screen.x, screen.y, camera);
      assert.ok(
        Math.abs(world.x - p.x) < 1e-8 && Math.abs(world.y - p.y) < 1e-8,
      );
    }
});
test("manual movement moves the player and camera, respects props and map boundaries", () => {
  const g = game();
  sterile(g);
  const y = g.player.y;
  g.setMove(0, -1);
  tick(g, 2);
  assert.ok(g.player.y < y - 300);
  assert.ok(g.camera.y < y - 250);
  g.world.props = [{ x: 0, y: g.player.y - 45, radius: 24 }];
  const before = g.player.y;
  tick(g, 1);
  assert.ok(g.player.y > before - 20, "a solid prop stops movement");
  g.world.props = [];
  g.player.x = WORLD_LIMIT - 2;
  g.setMove(1, 0);
  tick(g, 2);
  assert.ok(g.player.x <= WORLD_LIMIT);
  assert.equal(canStand(g.world, WORLD_LIMIT + 1, 0), false);
});
test("there is no sixty-second ending or automatic kill-based level-up", () => {
  const g = game();
  sterile(g);
  const realm = g.profile.realm;
  tick(g, 120);
  assert.equal(g.mode, "playing");
  assert.ok(g.mission.time > 119);
  assert.equal(g.profile.realm, realm);
  g.profile.stats.kills = 99999;
  g.profile.cultivation = 99999;
  tick(g, 1);
  assert.equal(g.profile.realm, realm);
});
test("menus and manual pause freeze combat, movement, stamina and mission clocks", () => {
  const g = game();
  g.setMove(1, 0);
  g.uiPaused = true;
  const state = JSON.stringify(g.checkpoint());
  tick(g, 5);
  assert.equal(JSON.stringify(g.checkpoint()), state);
  g.uiPaused = false;
  g.pause();
  const at = g.mission.time;
  tick(g, 3);
  assert.equal(g.mission.time, at);
  g.pause();
  tick(g, 0.3);
  assert.ok(g.mission.time > at);
});
test("probability loot remains on the ground until approached, then is consumed exactly once", () => {
  const g = game();
  sterile(g);
  const count = g.profile.inventory.length;
  const item = makeItem(g.profile, seeded(99), 0, { tier: 2, slot: "weapon" });
  g.drop(200, 500, "item", { item });
  const drop = g.drops[0];
  drop.age = 1;
  g.collectNearby();
  assert.equal(g.profile.inventory.length, count);
  g.player.x = 200;
  g.player.y = 500;
  g.collectNearby();
  assert.equal(g.profile.inventory.length, count + 1);
  assert.equal(g.pickup(drop), false);
  assert.equal(g.profile.stats.loot, 1);
  const tiers = new Set();
  let itemDrops = 0;
  for (let i = 0; i < 1000; i++) {
    const e = g.spawn({ x: 0, y: 0 });
    g.kill(e);
    g.enemies = [];
    const items = g.drops.filter((d) => d.kind === "item");
    itemDrops += items.length;
    for (const d of items) tiers.add(d.item.tier);
    g.drops = [];
  }
  assert.ok(itemDrops >= 55 && itemDrops <= 120,`8.5% normal drop table: ${itemDrops}/1000`);
  assert.ok(tiers.size >= 2);
});
test("a full bag and full vault do not destroy a ground item", () => {
  const g = game();
  while (g.profile.inventory.length < 120)
    g.profile.inventory.push(makeItem(g.profile, seeded(g.profile.seq + 9)));
  while (g.profile.vault.length < 600)
    g.profile.vault.push(makeItem(g.profile, g.random));
  g.drop(g.player.x, g.player.y, "item", {
    item: makeItem(g.profile, seeded(2)),
  });
  const d = g.drops[0];
  assert.equal(g.pickup(d), false);
  assert.equal(g.drops[0], d);
  assert.equal(g.profile.inventory.length, 120);
});
test("all three classes get one blue opening weapon even with no random drops", () => {
  for (const [role, suffix, trait] of [
    ["sword", "剑", "echo"],
    ["thunder", "镜", "chase"],
    ["spear", "枪", "pierce"],
  ]) {
    const g = game(role);
    g.random = () => 0.5;
    const kill = (game) => game.kill(game.spawn({ x: 0, y: 0 }));
    g.profile.settings.salvageFloor = 4;
    kill(g);
    kill(g);
    assert.equal(g.drops.filter((d) => d.kind === "item").length, 0);
    const resumed = new Game(g.toSave(), g.random);
    resumed.start();
    kill(resumed);
    const [blue] = resumed.drops.filter((d) => d.kind === "item");
    assert.equal(blue.item.tier, 1);
    assert.equal(blue.item.slot, "weapon");
    assert.ok(blue.item.name.endsWith(suffix));
    assert.equal(blue.item.trait, trait);
    const reloaded = new Game(resumed.toSave(), g.random);
    reloaded.start();
    const drop = reloaded.drops.find((d) => d.kind === "item");
    assert.equal(drop.item.uid, blue.item.uid);
    assert.ok(reloaded.pickup(drop));
    const offer = reloaded.quickEquipOffer();
    assert.equal(offer.item.uid, blue.item.uid);
    assert.ok(offer.gain > 0);
    const before = reloaded.stats.power;
    assert.ok(reloaded.quickEquip(blue.item.uid));
    assert.equal(reloaded.profile.equipped.weapon, blue.item.uid);
    assert.equal(reloaded.stats.power - before, offer.gain);
    assert.equal(reloaded.quickEquipOffer(), null);
    const again = new Game(reloaded.toSave(), g.random);
    again.start();
    again.enter(0);
    for (let i = 0; i < 4; i++) kill(again);
    assert.equal(again.drops.filter((d) => d.kind === "item").length, 0);
  }
});
test("a stronger piece replaces cultivated gear and inherits its forge and gems", () => {
  for (const mods of [{ forge: 1 }, { gems: ["ruby:1"] }, { refined: true }]) {
    const g = game(), p = g.profile;
    p.realm = 4;
    const worn = p.inventory.find((item) => item.uid === p.equipped.weapon);
    Object.assign(worn, mods);
    g.refreshStats();
    const replacement = makeItem(p, g.random, 0, { tier: 4, level: 8, slot: "weapon" });
    g.drop(0, 0, "item", { item: replacement });
    assert.ok(g.pickup(g.drops.at(-1)));
    const gain = g.quickEquipOffer().gain;
    assert.equal(g.quickEquipOffer().item.uid, replacement.uid);
    const before = g.stats.power;
    assert.ok(g.quickEquip(replacement.uid));
    assert.equal(g.stats.power - before, gain);
    assert.equal(replacement.forge, mods.forge || 0);
    assert.deepEqual(replacement.gems, mods.gems || []);
    assert.equal(worn.forge, 0);
    assert.deepEqual(worn.gems, []);
    assert.ok(p.inventory.includes(worn));
    assert.equal(g.equipBest(), 0);
  }
});
test("one-touch equip swaps a forged low-level weapon for a stronger higher-quality one", () => {
  const g = game(), p = g.profile;
  p.realm = 4;
  const worn = makeItem(p, g.random, 0, { tier: 2, level: 3, slot: "weapon" });
  worn.forge = 7;
  worn.gems = ["ruby:3", "moon:1"];
  const sameQuality = makeItem(p, g.random, 0, { tier: 2, level: 9, slot: "weapon" });
  const higherQuality = makeItem(p, g.random, 0, { tier: 3, level: 8, slot: "weapon" });
  higherQuality.forge = 2;
  const lowQuality = makeItem(p, g.random, 0, { tier: 1, level: 10, slot: "weapon" });
  p.inventory.push(worn, sameQuality, higherQuality, lowQuality);
  g.equip(worn.uid);
  const before = g.stats.power;
  assert.ok(g.equipmentGain(lowQuality) < g.equipmentGain(higherQuality));
  const gain = g.equipmentGain(higherQuality);
  assert.ok(gain > 0);
  assert.equal(g.equipBest(), 1);
  assert.equal(p.equipped.weapon, higherQuality.uid);
  assert.equal(g.stats.power - before, gain);
  assert.equal(higherQuality.forge, 7);
  assert.equal(worn.forge, 2);
  assert.deepEqual(higherQuality.gems, ["ruby:3", "moon:1"]);
  assert.deepEqual(worn.gems, []);
});
test("one-touch equip takes two set pieces together when only the pair raises power", () => {
  const g = game(), p = g.profile;
  p.completed = [14];
  p.realm = 1;
  const pieces = ["weapon", "ring"].map((slot) => {
    const worn = makeItem(p, g.random, 0, { tier: 2, level: 20, slot });
    const set = makeItem(p, g.random, 0, { tier: 2, level: 19, slot });
    worn.setId = null;
    set.setId = "night";
    worn.affixes = set.affixes = [];
    p.inventory.push(worn, set);
    g.equip(worn.uid);
    return set;
  });
  for (const set of pieces) assert.ok(g.equipmentGain(set) <= 0);
  const before = g.stats.power;
  assert.equal(g.equipBest(), 2);
  assert.equal(p.equipped.weapon, pieces[0].uid);
  assert.equal(p.equipped.ring, pieces[1].uid);
  assert.ok(g.stats.power > before);
});
test("gems that do not fit the new piece go back to the pouch", () => {
  const g = game(), p = g.profile;
  p.realm = 4;
  const worn = makeItem(p, g.random, 0, { tier: 5, level: 3, slot: "ring" });
  worn.gems = ["ruby:1", "ruby:4", "jade:2"];
  const next = makeItem(p, g.random, 0, { tier: 1, level: 9, slot: "ring" });
  p.inventory.push(worn, next);
  g.equip(worn.uid);
  const pouch = { ...p.gems };
  g.equip(next.uid);
  assert.deepEqual(next.gems, ["ruby:4"]);
  assert.equal(p.gems["jade:2"], (pouch["jade:2"] || 0) + 1);
  assert.equal(p.gems["ruby:1"], (pouch["ruby:1"] || 0) + 1);
});
test("a higher-rank gem replaces the weakest one in a full socket", () => {
  const g = game(), p = g.profile;
  const item = p.inventory.find((i) => i.uid === p.equipped.weapon);
  item.gems = ["jade:2"];
  p.gems = { "ruby:1": 1, "ruby:3": 1 };
  g.refreshStats();
  assert.ok(g.previewSocket(item.uid, "ruby:1").error);
  const preview = g.previewSocket(item.uid, "ruby:3");
  assert.equal(preview.replaced, "jade:2");
  assert.ok(g.transact("socket", item.uid, "ruby:3").item);
  assert.deepEqual(item.gems, ["ruby:3"]);
  assert.equal(g.stats.power, preview.after);
  assert.deepEqual(p.gems, { "ruby:1": 1, "ruby:3": 0, "jade:2": 1 });
});
test("equipping changes actual combat statistics, not only a display score", () => {
  const g = game();
  g.profile.realm = 3;
  const before = { ...g.stats },
    item = makeItem(g.profile, seeded(1), 4, {
      tier: 4,
      slot: "weapon",
      level: 7,
    });
  g.profile.inventory.push(item);
  g.equip(item.uid);
  assert.ok(g.stats.atk > before.atk * 2);
  assert.ok(g.stats.power > before.power);
  assert.equal(g.profile.equipped.weapon, item.uid);
});
test("forge validates before mutation and deducts the exact price once", () => {
  const p = newProfile(),
    item = p.inventory[0],
    cost = forgeCost(item),
    before = itemPower(item),
    coins = p.coins;
  assert.equal(forgeEquipment(p, item.uid).item.forge, 1);
  assert.equal(p.coins, coins - cost.coins);
  assert.equal(p.ore, 12 - cost.ore);
  assert.ok(itemPower(item) > before);
  p.coins = 0;
  const snapshot = JSON.stringify(p);
  assert.ok(forgeEquipment(p, item.uid).error);
  assert.equal(JSON.stringify(p), snapshot);
  item.forge = 12;
  assert.ok(forgeEquipment(p, item.uid).error);
});
test("merge rejects reused, equipped or mismatched inputs and returns consumed gems", () => {
  const p = newProfile(),
    random = seeded(10);
  p.coins = 999;
  p.unlocked = 8;
  p.realm = 1;
  const a = makeItem(p, random, 0, { tier: 1, slot: "ring", level: 1 }),
    b = makeItem(p, random, 0, { tier: 1, slot: "ring", level: 3 }),
    c = makeItem(p, random, 0, { tier: 1, slot: "ring", level: 5 });
  p.inventory.push(a, b, c);
  a.forge = 3;
  a.gems = ["ruby:1"];
  b.gems = ["jade:1"];
  c.gems = ["moon:1"];
  const before = JSON.stringify(p);
  assert.ok(mergeEquipment(p, [a.uid, a.uid, c.uid]).error);
  assert.equal(JSON.stringify(p), before);
  const result = mergeEquipment(p, [a.uid, b.uid, c.uid]);
  assert.equal(result.item.tier, 2);
  assert.equal(result.item.level, 5);
  assert.equal(result.item.forge, 3);
  assert.deepEqual(result.item.gems, ["ruby:1"]);
  assert.equal(p.gems["jade:1"], 1);
  assert.equal(p.gems["moon:1"], 1);
  assert.equal(p.coins, 929);
  const after = JSON.stringify(p);
  assert.ok(mergeEquipment(p, [a.uid, b.uid, c.uid]).error);
  assert.equal(JSON.stringify(p), after);
  assert.ok(
    mergeEquipment(p, [p.inventory[0].uid, result.item.uid, p.inventory[1].uid])
      .error,
  );
});
test("socket, unsocket, gem merge and salvage conserve gems and currency", () => {
  const p = newProfile(),
    item = p.inventory[0];
  p.gems["ruby:1"] = 4;
  const attack = itemStats(item).atk;
  assert.ok(socketEquipment(p, item.uid, "ruby:1").item);
  assert.equal(p.gems["ruby:1"], 3);
  assert.equal(itemStats(item).atk, attack + 5);
  const snapshot = JSON.stringify(p);
  assert.ok(socketEquipment(p, item.uid, "ruby:1").error);
  assert.equal(JSON.stringify(p), snapshot);
  assert.ok(mergeGem(p, "ruby:1").key);
  assert.equal(p.gems["ruby:1"], 0);
  assert.equal(p.gems["ruby:2"], 1);
  const coins = p.coins;
  assert.ok(unsocketEquipment(p, item.uid, 0).item);
  assert.equal(p.coins, coins - 15);
  assert.equal(p.gems["ruby:1"], 1);
  assert.ok(unsocketEquipment(p, item.uid, 0).error);
  const spare = makeItem(p, seeded(2), 1, { slot: "ring", tier: 2 });
  spare.gems = ["ruby:2"];
  p.inventory.push(spare);
  assert.ok(salvageEquipment(p, spare.uid).ore);
  assert.equal(p.gems["ruby:2"], 2);
  assert.ok(salvageEquipment(p, item.uid).error);
});
test("socket preview is non-mutating and matches actual power for equipped and spare items", () => {
  const g = game("thunder"), p = g.profile;
  const spare = makeItem(p, g.random, 0, { slot: "weapon", tier: 2 });
  p.inventory.push(spare);
  p.gems["ruby:1"] = 2;
  for (const uid of [p.equipped.weapon, spare.uid]) {
    const item = p.inventory.find((i) => i.uid === uid);
    const snapshot = JSON.stringify(p);
    const preview = g.previewSocket(uid, "ruby:1");
    assert.equal(JSON.stringify(p), snapshot);
    assert.equal(preview.before, g.stats.power);
    assert.equal(preview.itemBefore, itemPower(item));
    assert.equal(preview.after > preview.before, uid === p.equipped.weapon);
    assert.ok(g.transact("socket", uid, "ruby:1").item);
    assert.equal(preview.after, g.stats.power);
    assert.equal(preview.itemAfter, itemPower(item));
  }
  assert.ok(g.previewSocket(spare.uid, "ruby:1").error);
});
test("breakthrough and skill training are explicit transactions with realm gates", () => {
  const p = newProfile(),
    stats = characterStats(p),
    before = JSON.stringify(p);
  assert.ok(breakthrough(p).error);
  assert.equal(JSON.stringify(p), before);
  const cost = realmCost(p);
  p.cultivation = cost.cultivation;
  p.coins = cost.coins;
  p.essence = cost.essence;
  assert.equal(breakthrough(p).realm, 1);
  assert.equal(p.cultivation, 0);
  assert.equal(p.coins, 0);
  assert.equal(p.essence, 0);
  assert.ok(characterStats(p).hp > stats.hp);
  const train = skillCost(p, 2);
  p.cultivation = train.cultivation;
  p.coins = train.coins;
  p.essence = 1;
  assert.equal(trainSkill(p, 2).level, 1);
  assert.equal(p.essence, 0);
  assert.ok(trainSkill(p, 2).error);
});
test("skill training lists only the missing resources and their shortfalls", () => {
  const p = newProfile();
  p.realm = 1;
  const cost = skillCost(p, 2);
  p.cultivation = cost.cultivation - 47;
  p.coins = cost.coins;
  p.essence = 0;
  const before = JSON.stringify(p);
  assert.deepEqual(trainSkill(p, 2), { error: "尚需：修为 47 · 灵脉核心 1" });
  assert.equal(JSON.stringify(p), before);
  p.cultivation = cost.cultivation;
  p.essence = cost.essence;
  p.coins = cost.coins - 7;
  assert.deepEqual(trainSkill(p, 2), { error: "尚需：灵石 7" });
});
test("all nine class skills deal real damage, consume stamina and respect cooldown", () => {
  for (const cls of CLASSES)
    for (let i = 0; i < 3; i++) {
      const g = game(cls.id);
      sterile(g);
      g.profile.skillLevels[cls.id] = [1, 1, 1];
      const e = g.spawn({ x: 0, y: g.player.y - 80 });
      e.hp = e.maxHP = 100000;
      e.speed = 0;
      e.damage = 0;
      const stamina = g.player.stamina;
      assert.equal(g.cast(i), true, `${cls.id} skill ${i}`);
      assert.equal(g.player.stamina, stamina - cls.skills[i].cost);
      assert.equal(g.cast(i), false);
      tick(g, 2.3);
      assert.ok(e.hp < e.maxHP, `${cls.id} skill ${i} damages a target`);
      assert.ok(g.cooldowns[i] > 0);
    }
});
test("dodge and healing consume resources, and attacks cannot hurt during invulnerability", () => {
  const g = game();
  sterile(g);
  const hp = g.player.hp;
  g.player.invincible = 0;
  assert.equal(g.dodge(), true);
  g.hurt(100);
  assert.equal(g.player.hp, hp);
  tick(g, 0.6);
  g.hurt(100);
  assert.ok(g.player.hp < hp);
  const potions = g.profile.potions;
  assert.equal(g.usePotion(), true);
  assert.equal(g.profile.potions, potions - 1);
  assert.equal(g.usePotion(), false);
  assert.equal(g.profile.potions, potions - 1);
});
test("six bosses have different telegraphed patterns and a second phase", () => {
  const signatures = new Set();
  for (let region = 0; region < 6; region++) {
    const g = game("sword", region * 8 + 7);
    sterile(g);
    const boss = g.spawn({ boss: true, x: g.player.x, y: g.player.y - 200 });
    g.bossAbility(boss);
    signatures.add(
      `${g.hazards.map((h) => h.kind).join()}/${g.projectiles.map((s) => s.kind).join()}`,
    );
    g.hitEnemy(boss, boss.maxHP);
    g.updateEnemies(0.05);
    assert.equal(boss.phase, 2);
    assert.ok(g.hazards.length || g.projectiles.length);
  }
  assert.equal(signatures.size, 6);
});
test("all 48 stages have reachable objective mechanisms and enforce sequential unlocks", () => {
  assert.equal(STAGES.length, 48);
  assert.equal(new Set(STAGES.map((s) => s.region)).size, 6);
  assert.equal(new Set(STAGES.map((s) => s.type)).size, 6);
  const locked = game();
  assert.equal(locked.enter(1), false);
  for (const stage of STAGES) {
    const g = game("sword", stage.id);
    sterile(g);
    if (stage.type === "hunt") {
      g.mission.kills = stage.target;
      g.mission.commanders = 1 + Math.floor(stage.region / 2);
      g.updateMission(0.05);
    }
    if (stage.type === "survive") {
      g.mission.time = stage.target;
      g.updateMission(0.05);
    }
    if (stage.type === "boss") {
      g.player.x = g.world.objects[0].x;
      g.player.y = g.world.objects[0].y;
      g.updateMission(0.05);
      const boss = g.enemies.find((e) => e.boss);
      assert.ok(boss);
      g.kill(boss);
      g.updateMission(0.05);
    }
    if (stage.type === "vanguard") {
      const o = g.world.objects[0];
      g.player.x = o.x;
      g.player.y = o.y;
      for (let t = 0; t < 20 && !g.mission.finished; t++) {
        g.updateMission(0.05);
        for (const e of g.enemies.filter((e) => e.hp > 0)) g.kill(e);
        g.enemies = [];
      }
    }
    if (stage.type === "altar")
      for (const o of g.world.objects) {
        g.player.x = o.x;
        g.player.y = o.y;
        for (let t = 0; t < 482; t++) g.updateMission(0.05);
      }
    if (["cache", "rift", "elite"].includes(stage.type))
      for (const o of g.world.objects) {
        g.player.x = o.x;
        g.player.y = o.y;
        for (let t = 0; t < 485; t++) {
          g.updateMission(0.05);
          for (const e of g.enemies.filter((e) => e.hp > 0)) g.kill(e);
          g.enemies = [];
        }
      }
    if (stage.type === "escort") {
      const o = g.world.objects[0];
      for (let t = 0; t < 4000 && !g.mission.finished; t++) {
        g.player.x = o.x;
        g.player.y = o.y;
        g.updateMission(0.05);
      }
    }
    assert.equal(g.mode, "victory", `${stage.id} ${stage.type} completes`);
    assert.equal(g.claimVictory(), true);
    const after = JSON.stringify(g.profile);
    assert.equal(g.claimVictory(), false);
    assert.equal(JSON.stringify(g.profile), after);
    assert.equal(g.profile.unlocked, Math.min(47, stage.id + 1));
  }
});
test("checkpoint restores player, loot and partial objective progress without duplicate rewards", () => {
  const g = game("spear", 1);
  sterile(g);
  g.player.x = -370;
  g.player.y = 530;
  g.world.objects[0].progress = 10;
  g.drop(-370, 535, "item", {
    item: makeItem(g.profile, seeded(39), 1, { tier: 3 }),
  });
  const saved = JSON.parse(JSON.stringify(g.toSave()));
  const restored = new Game(saved, seeded(4));
  restored.start();
  assert.equal(restored.profile.classId, "spear");
  assert.equal(restored.player.x, -370);
  assert.equal(restored.world.objects[0].progress, 10);
  assert.equal(restored.drops.length, 1);
  assert.equal(restored.drops[0].item.tier, 3);
  restored.world.objects.forEach((o) => (o.done = true));
  restored.updateMission(0.05);
  restored.claimVictory();
  const claimed = JSON.parse(JSON.stringify(restored.toSave())),
    again = new Game(claimed);
  again.start();
  const coins = again.profile.coins;
  assert.equal(again.claimVictory(), false);
  assert.equal(again.profile.coins, coins);
});
test("achievement rewards cannot be claimed twice and class progress survives a camp switch", () => {
  const g = game();
  const p = g.profile;
  p.stats.forges = 1;
  const coins = p.coins;
  assert.ok(claimAchievement(p, "firstForge").achievement);
  assert.equal(p.coins, coins + 90);
  assert.ok(claimAchievement(p, "firstForge").error);
  assert.equal(g.changeClass("spear"), false);
  g.returnCamp();
  p.skillLevels.sword[0] = 3;
  assert.equal(g.changeClass("thunder"), true);
  assert.equal(p.skillLevels.sword[0], 3);
  assert.equal(g.profile.classId, "thunder");
});
test("import from a paused file picker returns to a usable home and resumes the imported checkpoint", () => {
  const source = game("spear", 2);
  source.player.x = 470;
  source.player.y = -40;
  source.profile.completed = [0, 1];
  source.world.objects[0].done = true;
  const exported = JSON.parse(JSON.stringify(source.toSave()));
  const g = game();
  g.setMove(1, 0);
  g.pause();
  g.uiPaused = true;
  assert.equal(g.loadProfile(exported), true);
  assert.equal(g.mode, "home");
  assert.equal(g.paused, false);
  assert.equal(g.uiPaused, false);
  assert.deepEqual(g.move, { x: 0, y: 0 });
  assert.equal(g.profile.classId, "spear");
  assert.deepEqual(g.profile.completed, [0, 1]);
  assert.equal(g.profile.checkpoint.stageId, 2);
  g.start();
  assert.equal(g.active, true);
  assert.equal(g.stageId, 2);
  assert.equal(g.player.x, 470);
  assert.equal(g.world.objects[0].done, true);
  const snapshot = () => {
    const saved = JSON.parse(JSON.stringify(g.toSave()));
    delete saved.savedAt;
    return saved;
  };
  const before = snapshot();
  assert.equal(g.loadProfile({ broken: true }), false);
  assert.deepEqual(snapshot(), before);
});
test("gems only fit their parts and misfits go back to the pouch", () => {
  const g = game(), p = g.profile;
  const weapon = p.inventory.find((i) => i.uid === p.equipped.weapon);
  weapon.gems = [];
  p.gems = { "amber:2": 1, "jade:1": 1, "moon:1": 1 };
  assert.match(g.previewSocket(weapon.uid, "amber:2").error, /法衣/);
  assert.ok(!g.previewSocket(weapon.uid, "moon:1").error);
  const robe = makeItem(p, g.random, 0, { tier: 3, slot: "robe" });
  p.realm = 2;
  robe.gems = ["ruby:3", "jade:2"];
  p.inventory.push(robe);
  const clean = cleanProfile(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(clean.inventory.find((i) => i.uid === robe.uid).gems, ["jade:2"]);
  assert.equal(clean.gems["ruby:3"], 1);
  const next = makeItem(p, g.random, 0, { tier: 3, slot: "robe" });
  p.inventory.push(next);
  g.equip(robe.uid);
  g.equip(next.uid);
  assert.deepEqual(next.gems, ["jade:2"]);
  assert.equal(p.gems["ruby:3"], 1);
});
test("one-touch socketing fills worn sockets with the best fitting gems", () => {
  const g = game(), p = g.profile;
  const weapon = p.inventory.find((i) => i.uid === p.equipped.weapon);
  weapon.gems = ["ruby:1"];
  p.gems = { "ruby:4": 1, "amber:3": 1, "jade:5": 1 };
  g.refreshStats();
  const count = (prof) =>
    Object.values(prof.gems).reduce((a, b) => a + b, 0) +
    prof.inventory.reduce((n, i) => n + i.gems.length, 0);
  const total = count(p), before = g.stats.power;
  assert.ok(g.socketBest() > 0);
  assert.ok(weapon.gems.includes("ruby:4"));
  assert.ok(g.stats.power > before);
  assert.equal(count(p), total);
  for (const item of p.inventory) for (const key of item.gems) assert.ok(gemFits(item, key));
  assert.equal(g.socketBest(), 0);
});
test("one-touch socketing completes a gem resonance set when it beats single gems", () => {
  const g = game(), p = g.profile;
  p.completed = [1];
  for (const slot of ["weapon", "ring", "charm"]) {
    const worn = p.inventory.find((i) => i.uid === p.equipped[slot]);
    if (worn) worn.gems = [];
  }
  const armor = ["robe", "crown", "boots"].map((slot) => {
    const item = makeItem(p, g.random, 0, { tier: 0, slot });
    item.setId = null;
    p.inventory.push(item);
    g.equip(item.uid);
    return p.inventory.find((i) => i.uid === p.equipped[slot]);
  });
  for (const item of armor) item.gems = [];
  p.gems = { "jade:1": 3, "amber:1": 3 };
  g.refreshStats();
  let best = 0;
  for (let mask = 0; mask < 8; mask++) {
    armor.forEach((item, i) => (item.gems = [mask >> i & 1 ? "amber:1" : "jade:1"]));
    best = Math.max(best, characterStats(p).power);
  }
  for (const item of armor) item.gems = [];
  g.socketBest();
  assert.equal(characterStats(p).power, best);
  assert.equal(new Set(armor.map((item) => item.gems[0])).size, 1);
});
test("one-touch socketing matches the best complete gem loadout", () => {
  for (let seed = 1; seed <= 25; seed++) {
    const r = seeded(seed * 7919), g = new Game(newProfile("sword", r), r);
    g.start();
    const p = g.profile;
    p.realm = 4;
    p.completed = [Math.floor(r() * 10)];
    for (const slot of ["weapon", "robe", "crown", "boots", "ring", "charm"]) {
      const item = makeItem(p, r, 0, { tier: Math.floor(r() * 6), slot });
      item.setId = null;
      p.inventory.push(item);
      g.equip(item.uid);
    }
    const worn = p.inventory.filter((i) => p.equipped[i.slot] === i.uid);
    for (const item of worn) item.gems = [];
    p.gems = {};
    for (const type of ["ruby", "moon", "jade", "amber"])
      for (let k = 0; k < 4; k++) {
        const key = `${type}:${1 + Math.floor(r() * 5)}`;
        p.gems[key] = (p.gems[key] || 0) + 1;
      }
    const ranked = (type) => Object.keys(p.gems).filter((k) => k.startsWith(type))
      .sort((a, b) => b.split(":")[1] - a.split(":")[1]).flatMap((k) => Array(p.gems[k]).fill(k));
    const attack = worn.filter((i) => ["weapon", "ring", "charm"].includes(i.slot)),
      armor = worn.filter((i) => !attack.includes(i)),
      cap = (items) => items.reduce((n, i) => n + socketLimit(i), 0),
      place = (items, x, y, a, b) => {
        const gems = [...x.slice(0, a), ...y.slice(0, b)];
        for (const item of items) item.gems = gems.splice(0, socketLimit(item));
      };
    const [R, M, J, A] = ["ruby", "moon", "jade", "amber"].map(ranked);
    let best = characterStats(p).power;
    for (let a = 0; a <= Math.min(cap(attack), R.length); a++)
      for (let b = 0; b <= Math.min(cap(attack) - a, M.length); b++)
        for (let c = 0; c <= Math.min(cap(armor), J.length); c++)
          for (let d = 0; d <= Math.min(cap(armor) - c, A.length); d++) {
            place(attack, R, M, a, b);
            place(armor, J, A, c, d);
            best = Math.max(best, characterStats(p).power);
          }
    for (const item of worn) item.gems = [];
    g.socketBest();
    assert.equal(characterStats(p).power, best, `seed ${seed}`);
  }
});
test("below-floor loot auto-salvages into ore and coins with a gold float and salvage event", () => {
  const g = game();
  g.profile.settings.salvageFloor = 5;
  const item = makeItem(g.profile, seeded(7), 0, { tier: 0, level: 1 });
  g.drop(g.player.x, g.player.y, "item", { item });
  const drop = g.drops.at(-1),
    ore = g.profile.ore,
    coins = g.profile.coins;
  assert.ok(g.pickup(drop));
  assert.ok(g.profile.ore > ore);
  assert.ok(g.profile.coins > coins);
  const float = g.texts.find((t) => String(t.text).startsWith("+玄铁"));
  assert.ok(float, "salvage float emitted");
  assert.match(float.text, /\+玄铁\d+ \+灵石\d+/);
  assert.ok(
    g.events.some((e) => e.type === "salvage" && e.x === drop.x && e.y === drop.y),
  );
});
test("the treasure cache opens after two guard waves", () => {
  const g = game("sword", 2);
  const o = g.world.objects.find((o) => o.type === "cache");
  Object.assign(g.player, { x: o.x, y: o.y });
  g.updateMission(0.05);
  assert.equal(o.activated, true);
  assert.equal(o.waves, 1);
  g.updateMission(3.6);
  assert.equal(o.waves, 2);
  for (const e of g.enemies.filter((e) => e.goalId === o.id)) g.kill(e);
  for (let t = 0; t < 40 && !o.done; t++) g.updateMission(0.05);
  assert.equal(o.done, true);
});

// Phase 1 batch 2 — 悟道玉简 (boons) engine wiring.
test("28 normal kills open a boon offer after initial grace and enforce cooldown before next draft", () => {
  const g = game("sword", 1);
  sterile(g);
  for (let i = 0; i < 27; i++) g.kill(g.spawn({ x: 0, y: 0 }));
  g.boonCooldown = 0;
  g.update(0.05);
  assert.equal(g.boonOffer, null);
  g.kill(g.spawn({ x: 0, y: 0 }));
  g.update(0.05);
  assert.ok(g.boonOffer, "offer opened at kill 28");
  assert.equal(g.active, false, "combat pauses while drafting");
  const ids = g.boonOffer.choices.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(g.chooseBoon(0));
  assert.equal(g.boonOffer, null);
  assert.equal(g.active, true);
  assert.equal(g.runBoons.offers, 1);
  // Even if another offer is queued immediately, cooldown prevents back-to-back popups.
  g.kill(g.spawn({ boss: true, x: 0, y: 0 }));
  g.update(0.05);
  assert.equal(g.boonOffer, null, "cooldown blocks back-to-back modal");
  g.boonCooldown = 0;
  g.update(0.05);
  assert.ok(g.boonOffer, "queued offer opens once cooldown expires");
});
test("boss kills queue boon offers while elites only advance kill progress; camp and farm never do", () => {
  const g = game("sword", 1);
  sterile(g);
  g.boonCooldown = 0;
  g.kill(g.spawn({ elite: true, x: 0, y: 0 }));
  g.update(0.05);
  assert.equal(g.boonOffer, null, "single elite does not interrupt immediately");
  assert.ok(g.runBoons.kills > 1, "elite counts as bonus kills toward threshold");
  g.kill(g.spawn({ boss: true, x: 0, y: 0 }));
  g.update(0.05);
  assert.ok(g.boonOffer, "boss kill queues offer");
  const camp = game("sword", 0);
  camp.enter(0, { camp: true });
  assert.equal(camp.runBoons, null);
  for (let i = 0; i < 40; i++) camp.kill(camp.spawn({ x: 0, y: 0 }));
  camp.update(0.05);
  assert.equal(camp.boonOffer, null);
  const farm = game("sword", 1);
  farm.enter(1, { farming: true });
  assert.equal(farm.runBoons, null);
});
test("sw_split rank 1 adds two cleave projectiles", () => {
  const g = game("sword", 1);
  sterile(g);
  g.player.stamina = g.stats.stamina;
  const before = g.projectiles.length;
  g.cast(0);
  assert.equal(g.projectiles.length - before, 5);
  g.runBoons.ranks.sw_split = 1;
  g.boonFx = boonEffects(g.runBoons);
  g.cooldowns = [0, 0, 0];
  g.player.stamina = g.stats.stamina;
  const b2 = g.projectiles.length;
  g.cast(0);
  assert.equal(g.projectiles.length - b2, 7);
});
test("th_chain adds extra jumps and repeats on bosses", () => {
  const g = game("thunder", 1);
  sterile(g);
  const boss = g.spawn({ boss: true, x: g.player.x + 60, y: g.player.y });
  for (let i = 0; i < 20; i++)
    g.spawn({ x: boss.x + 30 + (i % 5) * 40, y: boss.y + Math.floor(i / 5) * 60 });
  g.player.stamina = g.stats.stamina;
  const hitSpy = [];
  const orig = g.hitEnemy.bind(g);
  g.hitEnemy = (e, d, o) => { hitSpy.push(e.id); return orig(e, d, o); };
  g.cast(0);
  for (let i = 0; i < 20; i++) g.updateWaves(0.05);
  const base = hitSpy.length;
  g.runBoons.ranks.th_chain = 2;
  g.boonFx = boonEffects(g.runBoons);
  g.cooldowns = [0, 0, 0];
  g.player.stamina = g.stats.stamina;
  hitSpy.length = 0;
  g.cast(0);
  for (let i = 0; i < 30; i++) g.updateWaves(0.05);
  assert.ok(hitSpy.length >= base + 4, `${hitSpy.length} vs ${base}`);
});
test("cm_crit widens crit chance and multiplier", () => {
  const g = game("sword", 1);
  sterile(g);
  g.runBoons.ranks.cm_crit = 1;
  g.boonFx = boonEffects(g.runBoons);
  const e = g.spawn({ x: 0, y: 0 });
  g.random = () => 0.2; // above base crit, below boosted
  const hp = e.hp;
  g.hitEnemy(e, 100);
  // crit happened only via critBonus (stats.crit < 0.2 typically)
  assert.ok(g.boonFx.critBonus > 0);
  assert.equal(g.boonFx.critMult, 2);
});
test("drafting both fusion parts emits a fusion event and banner once", () => {
  const g = game("sword", 1);
  sterile(g);
  g.runBoons.queue = 1;
  // Force both parts into the offer by pre-seeding the pool state.
  g.runBoons.ranks.sw_split = 1;
  g.boonFx = boonEffects(g.runBoons);
  let offered = null;
  for (let i = 0; i < 200 && !offered; i++) {
    const offer = drawOffer(g.runBoons, g.profile, g.random);
    if (offer.some((c) => c.id === "sw_orbit")) offered = offer;
  }
  assert.ok(offered, "partner offered under weight boost");
  const idx = offered.findIndex((c) => c.id === "sw_orbit");
  g.boonOffer = { choices: offered };
  assert.ok(g.chooseBoon(idx));
  assert.equal(g.runBoons.fusion.id, "wanjian");
  assert.ok(g.events.some((e) => e.type === "fusion" && e.id === "wanjian"));
  assert.ok(g.fusionBanner?.life > 0);
});
test("checkpoint round-trip preserves boon ranks and fusion", () => {
  const g = game("sword", 1);
  sterile(g);
  g.runBoons.ranks = { sw_split: 1, sw_orbit: 1 };
  g.runBoons.fusion = { id: "wanjian", name: "万剑归宗" };
  g.runBoons.offers = 3;
  const saved = g.toSave();
  const again = new Game(saved, seeded(391));
  again.start();
  assert.equal(again.runBoons.ranks.sw_split, 1);
  assert.equal(again.runBoons.ranks.sw_orbit, 1);
  assert.equal(again.runBoons.fusion.id, "wanjian");
  assert.equal(again.boonFx.fusion, "wanjian");
});
test("a pending boon offer is redrawn after restore", () => {
  const g = game("sword", 1);
  sterile(g);
  g.boonOffer = { choices: [{ id: "sw_split", rank: 1, fusionReady: false }] };
  const saved = g.toSave();
  const again = new Game(saved, seeded(391));
  again.start();
  assert.equal(again.boonOffer, null);
  assert.ok(again.runBoons.queue >= 1, "pending offer requeued");
  again.update(0.05);
  assert.ok(again.boonOffer, "offer redrawn");
});
