import test from "node:test";
import assert from "node:assert/strict";
import { Game, STAGES } from "../src/engine.js";
import { seeded, makeWorld, pathTo, canStand, range } from "../src/world.js";
import { makeItem, quickMergeEquipment } from "../src/equipment.js";
import { newProfile, cleanProfile } from "../src/profile.js";
import { View } from "../src/render.js";

const fresh = (role = "sword") => {
  const g = new Game(null, seeded(17339));
  g.selectedClass = role;
  g.start();
  return g;
};
const run = (g, seconds, action = () => {}) => {
  for (let n = 0; n < seconds * 20 && g.mode === "playing"; n++) {
    action(g, n);
    g.update(0.05);
    g.events.length = 0;
  }
};

for (const role of ["sword", "thunder", "spear"]) {
  test(`${role}: automatic entry is safe; with auto skills off an idle character cannot clear stage one`, () => {
    const g = fresh(role);
    run(g, 3);
    assert.equal(g.player.hp, g.stats.hp);
    assert.equal(g.mission.kills, 0);
    g.profile.settings.autoSkills=false;
    run(g, 150);
    assert.notEqual(g.mode, "victory");
    assert.ok(g.mission.kills < g.stage.target);
  });
  test(`${role}: deliberately pulling a dense camp deals real damage without spells`, () => {
    const g = fresh(role);
    g.profile.settings.autoSkills=false;
    g.world.props = [];
    g.enemies = [];
    g.entryGrace = 0;
    for (let n = 0; n < 18; n++) {
      const a = (n * Math.PI * 2) / 18;
      g.spawn({
        x: g.player.x + Math.cos(a) * 110,
        y: g.player.y + Math.sin(a) * 110,
        skin: 0,
      });
    }
    run(g, 40);
    assert.ok(g.player.hp < g.stats.hp || g.mode === "dead");
    assert.equal(g.profile.stats.clears, 0);
  });
  test(`${role}: movement and active spells can clear with starter resources`, () => {
    const g = fresh(role);
    run(g, 180, (g, n) => {
      const commander = g.enemies.find((e) => e.hp > 0 && e.huntCaptain);
      if (commander) {
        const d = range(g.player, commander);
        if (d > 140)
          g.setMove(
            (commander.x - g.player.x) / d,
            (commander.y - g.player.y) / d,
          );
        else {
          const angle =
            Math.atan2(g.player.y - commander.y, g.player.x - commander.x) +
            0.3;
          const target = {
            x: commander.x + Math.cos(angle) * 135,
            y: commander.y + Math.sin(angle) * 135,
          };
          g.setMove((target.x - g.player.x) / 45, (target.y - g.player.y) / 45);
        }
      } else g.setMove(Math.cos(n * 0.05 * 0.75), Math.sin(n * 0.05 * 0.75));
      g.cast(0);
      g.cast(1);
      if (g.player.hp < g.stats.hp * 0.6) g.usePotion();
    });
    assert.equal(g.mode, "victory");
    assert.ok(g.mission.commanders >= 1);
    assert.ok(g.player.hp > 0);
    assert.ok(g.mission.time < 180);
    assert.equal(g.profile.stats.deaths, 0);
  });
}
test("six realms have different layouts, task order and physically connected objectives", () => {
  const orders = [];
  for (let region = 0; region < 6; region++) {
    const world = makeWorld(region * 8),
      start = world.layout.spawn;
    orders.push(
      STAGES.slice(region * 8, region * 8 + 8)
        .map((s) => s.type)
        .join(),
    );
    for (const target of [
      ...world.layout.points,
      world.layout.boss,
      ...world.layout.route,
    ]) {
      const route = pathTo(world, start, target);
      assert.ok(
        route.length,
        `${world.layout.name}: ${JSON.stringify(target)}`,
      );
      for (let i = 1; i < route.length; i++) {
        assert.ok(canStand(world, route[i].x, route[i].y));
        const a = route[i - 1],
          b = route[i];
        for (let t = 0; t <= 1; t += 0.2)
          assert.ok(
            canStand(world, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t),
          );
      }
      assert.ok(range(route.at(-1), target) < 90);
    }
  }
  assert.equal(new Set(orders).size, 6);
  const floating = makeWorld(32);
  assert.equal(
    canStand(floating, 1100, 1000),
    false,
    "the space between islands is not walkable",
  );
});
test("boss cannot be one-shot through phase change and its guards must be broken first", () => {
  const g = fresh();
  g.profile.unlocked = 7;
  g.enter(7);
  g.enemies = [];
  const boss = g.spawn({ boss: true, x: 0, y: 700 });
  g.hitEnemy(boss, 1e8);
  assert.ok(boss.hp > 0);
  g.updateEnemies(0.05);
  const guards = g.enemies.filter((e) => e.guardFor === boss.id);
  assert.equal(guards.length, 2);
  assert.equal(g.objective().waypoint, guards[0]);
  const hp = boss.hp;
  g.hitEnemy(boss, 1e8);
  assert.equal(boss.hp, hp);
  for (const e of guards) g.hitEnemy(e, 1e8);
  assert.equal(g.objective().waypoint, boss);
  g.hitEnemy(boss, 1e8);
  assert.equal(boss.hp, 0);
});
test("magnet pickup attracts visible loot; manual gathering works when auto pickup is off", () => {
  const g = fresh();
  g.enemies = [];
  g.spawnClock = Infinity;
  g.profile.settings.pickup = false;
  const item = makeItem(g.profile, g.random, 0);
  g.drop(g.player.x + 320, g.player.y, "item", { item });
  run(g, 1);
  assert.equal(g.drops.length, 1);
  g.gather();
  run(g, 2);
  assert.equal(g.drops.length, 0);
  assert.ok(g.profile.inventory.some((i) => i.uid === item.uid));
});
test("safe batch merge previews without mutation and protects equipped, forged and socketed gear", () => {
  const p = newProfile("sword", seeded(3));
  p.coins = 10000;
  const add = (options = {}) => {
    const i = makeItem(p, seeded(p.seq + 1), 0, {
      slot: "weapon",
      tier: 0,
      ...options,
    });
    p.inventory.push(i);
    return i;
  };
  const forged = add();
  forged.forge = 1;
  const socketed = add();
  socketed.gems = ["ruby:1"];
  const rare = add({ tier: 3 });
  for (let n = 0; n < 9; n++) add();
  const protectedIDs = [
    ...Object.values(p.equipped),
    forged.uid,
    socketed.uid,
    rare.uid,
  ];
  const before = JSON.stringify(p),
    count = p.inventory.length,
    coins = p.coins;
  const plan = quickMergeEquipment(p);
  assert.equal(JSON.stringify(p), before);
  assert.ok(plan.count > 0);
  assert.deepEqual(quickMergeEquipment(p, true), plan);
  assert.equal(p.coins, coins - plan.cost);
  assert.equal(p.inventory.length, count - plan.count * 2);
  for (const uid of protectedIDs)
    assert.ok(p.inventory.some((i) => i.uid === uid));
  p.coins = 0;
  const empty = JSON.stringify(p);
  assert.equal(quickMergeEquipment(p, true).count, 0);
  assert.equal(JSON.stringify(p), empty);
});
test("new drop names have distinct attribute identities and survive save validation", () => {
  const p = newProfile("sword", seeded(11)),
    r = seeded(9),
    names = new Set();
  for (let n = 0; n < 40; n++) {
    const item = makeItem(p, r, 0, { slot: "weapon", tier: n % 6 });
    p.inventory.push(item);
    names.add(item.name);
  }
  assert.ok(names.size >= 4);
  const clean = cleanProfile(p);
  assert.deepEqual(clean.inventory, p.inventory);
});
test("old-world checkpoints reset only battlefield progress, keeping character possessions", () => {
  const g = fresh();
  g.profile.coins = 531;
  g.profile.unlocked = 9;
  g.profile.stage = 9;
  const saved = JSON.parse(JSON.stringify(g.toSave()));
  saved.checkpoint.stageId = 9;
  saved.checkpoint.worldVersion = 3;
  saved.checkpoint.player.x = 1700;
  const restored = new Game(saved, seeded(99));
  restored.start();
  assert.equal(restored.stageId, 9);
  assert.deepEqual(restored.player.x, restored.world.layout.spawn.x);
  assert.deepEqual(restored.profile.inventory, saved.inventory);
  assert.equal(restored.profile.coins, 531);
});
test("touch UI uses touch instructions and exposes gathering, while keyboard hints remain on desktop", () => {
  const texts = [],
    gradient = { addColorStop() {} };
  const ctx = new Proxy(
    {
      measureText: (s) => ({ width: String(s).length * 7 }),
      fillText: (s) => texts.push(String(s)),
    },
    {
      get: (o, k) =>
        k in o
          ? o[k]
          : String(k).startsWith("create")
            ? () => gradient
            : () => {},
      set: (o, k, v) => ((o[k] = v), true),
    },
  );
  const g = fresh(),
    v = new View({ getContext: () => ctx }, g, {});
  v.touch = true;
  v.battleSkillsOpen=true;
  v.hud();
  v.helpScreen();
  assert.ok(!texts.some((s) => /Q \/|Q ·|E ·|空格|WASD|I 行囊/.test(s)));
  assert.ok(texts.includes("自动"));
  assert.ok(texts.some((s) => s.includes("未领悟")));
  texts.length = 0;
  v.touch = false;
  v.helpScreen();
  assert.ok(texts.some(s=>s.includes("Q / E / F")));
});
