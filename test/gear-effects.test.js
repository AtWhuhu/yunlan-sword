import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { AudioMixer } from "../src/audio.js";
import { makeItem, bulkSalvageEquipment, equipped } from "../src/equipment.js";
import { seeded } from "../src/world.js";
import { upgradeModel } from "../cocos/assets/scripts/game/ui/model/hud.js";
const game = () => {
  const g = new Game(null, seeded(918));
  g.start();
  g.entryGrace = 0;
  g.world.props = [];
  g.enemies = [];
  g.spawnClock = Infinity;
  g.ambientClock = Infinity;
  return g;
};
const weapon = (g, trait) => {
  const w = makeItem(g.profile, g.random, 0, { slot: "weapon", tier: 1 });
  w.trait = trait;
  g.profile.inventory.push(w);
  g.equip(w.uid);
  return w;
};
const enemy = (g, x, y, hp = 1e4) => {
  const e = g.spawn({ x, y });
  e.hp = e.maxHP = hp;
  return e;
};
const tick = (g, t) => {
  for (let i = 0; i < t * 20; i++) {
    g.update(0.05);
    g.events = [];
  }
};
test("piercing gear reaches and hits five aligned enemies, not just a higher attack score", () => {
  const g = game();
  weapon(g, "pierce");
  const group = Array.from({ length: 5 }, (_, n) =>
    enemy(g, g.player.x, g.player.y - 100 - n * 48),
  );
  g.autoAttack();
  assert.equal(g.projectiles[0].pierce, 5);
  for (let n = 0; n < 18; n++) g.updateProjectiles(0.05);
  assert.equal(group.filter((e) => e.hp < e.maxHP).length, 5);
});test("return-slash gear delays an area hit until the third attack", () => {
  const g = game();
  weapon(g, "echo");
  const a = enemy(g, g.player.x, g.player.y - 100),
    b = enemy(g, g.player.x + 60, g.player.y - 100);
  g.autoAttack();
  g.autoAttack();
  assert.equal(g.areas.length, 0);
  g.autoAttack();
  assert.equal(g.areas.length, 1);
  assert.equal(a.hp, a.maxHP);
  g.updateAreas(0.31);
  assert.ok(a.hp < a.maxHP);
  assert.ok(b.hp < b.maxHP);
});test("pursuit gear creates two tracking blades on a kill and caps recursive triggers", () => {
  const g = game();
  weapon(g, "chase");
  const a = enemy(g, g.player.x, g.player.y - 100, 1),
    b = enemy(g, g.player.x + 90, g.player.y - 100),
    c = enemy(g, g.player.x - 90, g.player.y - 100);
  g.hitEnemy(a, 1000);
  assert.equal(g.projectiles.filter((s) => s.targetId).length, 2);
  g.hitEnemy(b, 1e8);
  assert.equal(g.projectiles.filter((s) => s.targetId).length, 2);
  g.updateProjectiles(0.05);
  assert.ok(c.hp > 0);
  assert.equal(g.traitClock, 1);
  const restored = new Game(JSON.parse(JSON.stringify(g.toSave())), seeded(4));
  restored.start();
  assert.equal(
    restored.profile.inventory.find(
      (i) => equipped(restored.profile, i.uid) && i.slot === "weapon",
    ).trait,
    "chase",
  );
});test("bulk salvage previews exact returns through earth grade while preserving crafted, worn and heaven gear", () => {
  const g = game(),
    p = g.profile;
  for (let n = 0; n < 60; n++)
    p.inventory.push(makeItem(p, g.random, 20, { tier: n % 6 }));
  const forged = p.inventory[7],
    socketed = p.inventory[8];
  forged.forge = 1;
  socketed.gems = ["ruby:1"];
  const protectedIDs = p.inventory
    .filter(
      (i) => equipped(p, i.uid) || i.forge || i.gems.length || i.tier === 5,
    )
    .map((i) => i.uid);
  const before = JSON.stringify(p),
    count = p.inventory.length,
    coins = p.coins,
    ore = p.ore,
    plan = bulkSalvageEquipment(p, 4);
  assert.equal(JSON.stringify(p), before);
  assert.ok(plan.count > 40);
  assert.deepEqual(bulkSalvageEquipment(p, 4, true), plan);
  assert.equal(p.inventory.length, count - plan.count);
  assert.equal(p.coins, coins + plan.coins);
  assert.equal(p.ore, ore + plan.ore);
  for (const uid of protectedIDs)
    assert.ok(p.inventory.some((i) => i.uid === uid));
});test("zero spell stamina does not disable dodge; two independent charges refill over time", () => {
  const g = game();
  g.player.stamina = 0;
  assert.ok(g.dodge());
  assert.equal(g.player.stamina, 0);
  assert.equal(g.dodgeCharges, 1);
  tick(g, 0.85);
  assert.ok(g.dodge());
  tick(g, 0.85);
  assert.equal(g.dodge(), false);
  assert.equal(g.dodgeCharges, 0);
  tick(g, 3);
  assert.equal(g.dodgeCharges, 1);
  assert.ok(g.dodge());
});test("cache nests open rapidly once guards are cleared without slow lamp channeling", () => {
  const g = game();
  g.profile.unlocked = 2;
  g.enter(2);
  g.world.props = [];
  g.enemies = [];
  const o = g.world.objects[0];
  g.player.x = o.x;
  g.player.y = o.y;
  g.updateMission(0.05);
  assert.equal(o.activated, true);
  for (const e of g.enemies.filter((e) => e.hp > 0)) g.kill(e);
  g.enemies = [];
  o.waves = 2;
  g.updateMission(0.25);
  assert.ok(o.done);
});test("legacy battlefield migration carries ground loot and unclaimed boss rewards forward", () => {
  const g = game();
  g.profile.unlocked = 7;
  g.enter(7);
  g.mission.finished = true;
  const ground = makeItem(g.profile, g.random, 7);
  g.drop(300, 200, "item", { item: ground });
  const saved = JSON.parse(JSON.stringify(g.toSave()));
  saved.checkpoint.worldVersion = 3;
  const restored = new Game(saved, seeded(14));
  restored.start();
  assert.ok(restored.profile.completed.includes(7));
  assert.ok(restored.mission.claimed);
  assert.ok(restored.profile.inventory.some((i) => i.uid === ground.uid));
  assert.equal(restored.profile.essence, 2);
  assert.equal(restored.claimVictory(), false);
});

test("AudioMixer maps all system & combat SFX events and system actions trigger celebrateUpgrade", () => {
  const played = [];
  const mixer = new AudioMixer(
    () => ({ src: "", volume: 1, loop: false, play() { played.push(this.src); }, pause() {} }),
    () => ({ music: true, sound: true }),
    "",
  );
  mixer.unlock();
  const cases = [
    [{ type: "impact", crit: true }, "sfx-crit.mp3"],
    [{ type: "parry" }, "sfx-parry.mp3"],
    [{ type: "breakthrough" }, "sfx-breakthrough.mp3"],
    [{ type: "boonOffer" }, "sfx-card.mp3"],
    [{ type: "salvage" }, "sfx-coin.mp3"],
    [{ type: "gem" }, "sfx-gem.mp3"],
    [{ type: "reward" }, "sfx-reward.mp3"],
    [{ type: "enemyCast" }, "sfx-warn.mp3"],
    [{ type: "defeat" }, "sfx-defeat.mp3"],
    [{ type: "uiClick" }, "sfx-click.mp3"],
    [{ type: "uiTab" }, "sfx-tab.mp3"],
    [{ type: "uiPanel" }, "sfx-panel.mp3"],
    [{ type: "uiError" }, "sfx-error.mp3"],
  ];
  for (const [ev, expected] of cases) {
    played.length = 0;
    mixer.event(ev);
    assert.deepEqual(played, [expected], `event ${ev.type} -> ${expected}`);
  }

  const g = game();
  g.profile.completed.push(0);
  g.events = [];
  const res = g.claimStory("s0_0");
  if (!res.error) {
    assert.equal(g.upgradeFx?.action, "story");
    assert.equal(upgradeModel(g)?.action, "story");
    assert.ok(g.events.some((e) => e.type === "reward"));
  }
  g.profile.gems["ruby:1"] = 2;
  g.events = [];
  assert.ok(g.socketBest() > 0);
  assert.equal(g.upgradeFx?.action, "socketBest");
  assert.ok(g.events.some((e) => e.type === "gem"));
});

