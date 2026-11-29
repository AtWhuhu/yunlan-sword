import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { cleanProfile, characterStats } from "../src/profile.js";
import { processDeathBursts } from "../src/growth-combat.js";
import {
  growthLevel,
  growthUnlocked,
  mindPoints,
  gemSets,
} from "../src/growth.js";
import { SLOTS, makeItem } from "../src/equipment.js";
import { seeded, range } from "../src/world.js";
import { View } from "../src/render.js";

function fixture(level = 8) {
  const g = new Game(null, seeded(457));
  g.start();
  Object.assign(g.profile, {
    completed: Array.from({ length: level - 1 }, (_, i) => i),
    unlocked: 47,
    coins: 1e6,
    realm: 2,
  });
  Object.assign(g.profile.growth, {
    eggs: 5,
    petFood: 200,
    petSigils: 200,
    artifactDust: 200,
  });
  g.world.props = [];
  g.enemies = [];
  g.spawnClock = g.ambientClock = g.autoClock = Infinity;
  g.refreshStats(true);
  return g;
}
function jewels(g, color, count = 6) {
  g.profile.inventory = SLOTS.map((slot) => {
    const item = makeItem(g.profile, g.random, 0, { slot, tier: 2 });
    delete item.trait;
    item.gems = [];
    g.profile.equipped[slot] = item.uid;
    return item;
  });
  for (const item of g.profile.inventory.slice(0, count))
    item.gems = [color + ":1"];
  g.refreshStats(true);
}
function target(g, x = 0, hp = 1e5) {
  const enemy = g.spawn({ x: g.player.x + x, y: g.player.y - 120, skin: 0 });
  enemy.hp = enemy.maxHP = hp;
  return enemy;
}
function tick(g, seconds) {
  for (let n = 0; n < seconds * 20; n++) {
    g.update(0.05);
    g.events = [];
  }
}
test("systems unlock through first clears, not kill totals; rejected growth never spends resources", () => {
  const g = fixture(1),
    before = JSON.stringify(g.profile);
  g.profile.stats.kills = 100000;
  assert.equal(growthLevel(g.profile), 1);
  assert.ok(g.grow("hatch", "ember").error);
  g.profile.stats.kills = JSON.parse(before).stats.kills;
  assert.equal(JSON.stringify(g.profile), before);
  for (const [level, id] of [
    [3, "gems"],
    [4, "pets"],
    [6, "artifacts"],
    [8, "mind"],
  ]) {
    g.profile.completed = Array.from({ length: level - 2 }, (_, i) => i);
    assert.equal(growthUnlocked(g.profile, id), false);
    g.profile.completed.push(level - 2);
    assert.equal(growthUnlocked(g.profile, id), true);
  }
});
test("equipped colour sets change actual stats and six-gem kill/crit/dodge effects", () => {
  const g = fixture(2);
  jewels(g, "ruby", 3);
  const before = characterStats(g.profile);
  g.profile.completed.push(1);
  g.refreshStats();
  assert.ok(g.stats.atk >= Math.round(before.atk * 1.05) - 1);
  assert.equal(gemSets(g.profile).ruby, 3);
  jewels(g, "ruby");
  const root = target(g, 0, 1),
    next = target(g, 120);
  g.hitEnemy(root, 1000);
  processDeathBursts(g);
  assert.ok(next.hp < next.maxHP, "six red gems extend the realm burst beyond its base range");
  jewels(g, "jade");
  g.player.stamina = 0;
  assert.equal(g.dodge(), true);
  assert.ok(g.player.shield > 0);
  jewels(g, "moon");
  g.stats.crit = 1;
  g.growthChainClock = 0;
  const a = target(g, 0),
    b = target(g, 65),
    hp = b.hp;
  g.hitEnemy(a, 10);
  assert.ok(b.hp < hp, "six moon gems add a real secondary hit");
});
test("hatching, leveling, starring and deployment spend once, affect power and persist", () => {
  const g = fixture(4),
    p = g.profile,
    power = g.stats.power;
  assert.ok(g.grow("hatch", "ember").done);
  assert.equal(p.growth.eggs, 4);
  assert.ok(g.stats.power > power);
  assert.ok(g.grow("petLevel", "ember").done);
  assert.ok(g.grow("petStar", "ember").done);
  assert.deepEqual(p.growth.pets.ember, { level: 2, star: 1 });
  const saved = JSON.parse(JSON.stringify(g.toSave())),
    resumed = new Game(saved, seeded(3));
  resumed.start();
  assert.deepEqual(resumed.profile.growth.pets.ember, { level: 2, star: 1 });
  assert.equal(resumed.profile.growth.eggs, 4);
  const active = g.stats.power;
  g.grow("summon", "ember");
  assert.equal(p.growth.pet, null);
  assert.ok(g.stats.power < active);
  p.coins = 0;
  const untouched = JSON.stringify(p.growth);
  assert.ok(g.grow("petLevel", "ember").error);
  assert.equal(JSON.stringify(p.growth), untouched);
});
test("three pets follow and use distinct real offensive, healing and slow skills", () => {
  for (const id of ["ember", "moss", "mist"]) {
    const g = fixture(4);
    g.grow("hatch", id);
    g.player.hp = g.stats.hp * 0.5;
    const hp = g.player.hp,
      e = target(g);
    g.combatTimer = 30;
    g.hitEnemy(e, 1);
    g.petClock = 0;
    const enemyHP = e.hp;
    tick(g, 0.6);
    assert.ok(g.petActor);
    assert.ok(e.hp < enemyHP, id + " must damage a real enemy");
    if (id === "moss") assert.ok(g.player.hp > hp);
    if (id === "mist") assert.ok(e.slow > 0);
    g.setMove(1, 0);
    tick(g, 1);
    assert.ok(
      range(g.petActor, g.player) < 140,
      "companion follows the moving player",
    );
  }
});
test("three independent artifacts have real skills, cooldowns, upgrades and shape changes", () => {
  for (const id of ["seal", "mirror", "bell"]) {
    const g = fixture(6);
    assert.ok(g.grow("awaken", id).done);
    const e = target(g),
      hp = e.hp,
      stamina = g.player.stamina;
    assert.equal(g.castArtifact(), true);
    assert.equal(g.castArtifact(), false);
    assert.equal(g.player.stamina, stamina);
    if (id === "seal") assert.equal(g.projectiles.length, 3);
    if (id === "mirror") assert.ok(g.player.shield > 0);
    tick(g, 1);
    assert.ok(e.hp < hp, id + " skill must hit");
    g.grow("artifactLevel", id);
    g.grow("artifactLevel", id);
    g.projectiles = [];
    g.areas = [];
    g.artifactCooldown = 0;
    assert.equal(g.castArtifact(), true);
    assert.equal(
      id === "seal" ? g.projectiles.length : g.areas.length,
      id === "seal" ? 5 : 2,
    );
  }
});
test("mind branches enforce prerequisites and budget, change cooldowns and reset without free coins", () => {
  const g = fixture(8),
    p = g.profile,
    coins = p.coins;
  assert.ok(g.grow("mindLearn", "flow").error);
  assert.equal(p.coins, coins);
  g.grow("mindLearn", "breathe");
  g.grow("mindLearn", "flow");
  assert.ok(g.stats.regen > 6.5);
  g.cooldowns[0] = 0;
  g.cast(0);
  assert.ok(g.cooldowns[0] < g.cls.skills[0].cd * (1 - g.stats.haste * 0.3));
  for (let i = 0; i < 20; i++) g.grow("mindLearn", "edge");
  assert.ok(
    Object.values(p.growth.nodes).reduce((a, b) => a + b, 0) <= mindPoints(p),
  );
  const spent = p.coins;
  assert.ok(g.grow("mindReset").done);
  assert.equal(p.coins, spent);
  assert.deepEqual(p.growth.nodes, {});
  assert.equal(g.stats.skillHaste, 0);
});
test("legacy progression gets one catch-up grant; repeated loads do not refill spent materials", () => {
  const g = fixture(4),
    raw = JSON.parse(JSON.stringify(g.profile));
  delete raw.growth;
  const p = cleanProfile(raw);
  assert.equal(p.growth.eggs, 1);
  assert.equal(p.growth.petFood, 18);
  p.growth.eggs = 0;
  assert.equal(cleanProfile(JSON.parse(JSON.stringify(p))).growth.eggs, 0);
  p.growth.nodes = { cascade: 3, shelter: 3 };
  const checked = cleanProfile(p);
  assert.equal(checked.growth.nodes.cascade, undefined);
  assert.equal(checked.growth.nodes.shelter, undefined);
});
test("growth panels render with working return and actions for all four systems", () => {
  const g = fixture(),
    gradient = { addColorStop() {} },
    noop = () => {};
  const ctx = new Proxy(
    {
      measureText: (t) => ({ width: String(t).length * 7 }),
      createLinearGradient: () => gradient,
      createRadialGradient: () => gradient,
    },
    { get: (o, k) => (k in o ? o[k] : noop) },
  );
  const v = new View({ getContext: () => ctx }, g);
  v.open("growth");
  for (const [id, action] of [
    ["gems", "growthSocket"],
    ["pets", "petHatch"],
    ["artifacts", "artifactAwaken"],
    ["mind", "mindedge"],
  ]) {
    v.growthTab = id;
    v.draw();
    assert.ok(v.buttons.some((b) => b.id === "closePanel"));
    assert.ok(
      v.buttons.some((b) => b.id === action),
      id,
    );
  }
});
