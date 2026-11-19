import test from "node:test";
import assert from "node:assert/strict";
import { Game, RELICS, REALMS, cleanSave } from "../src/engine.js";
import { View } from "../src/render.js";
import { project, unproject } from "../src/space.js";

function seeded(seed = 7391) {
  return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}
function advance(game, until, onLoot = () => {}) {
  for (let i = 0; i < 12000 && !until(); i++) {
    if (game.mode === "loot") onLoot();
    game.tick(1 / 60);
  }
  assert.ok(until(), "simulation reached its target state");
}
function trainingTarget(game, hp = 500, x = 330) {
  game.spawn();
  const e = game.enemies.at(-1);
  Object.assign(e, { x, y: 0, speed: 0, hp, maxHP: hp });
  return e;
}
test("a malformed local save cannot poison game counters or preferences", () => {
  assert.deepEqual(cleanSave(null), {
    best: 0,
    runs: 0,
    total: 0,
    sound: true,
    shake: true,
  });
  assert.deepEqual(
    cleanSave({
      best: Infinity,
      runs: -4,
      total: 1.9,
      sound: false,
      shake: false,
    }),
    { best: 0, runs: 0, total: 1, sound: false, shake: false },
  );
  assert.equal(cleanSave({ best: 1e99 }).best, 99999);
});
test("ground projection round-trips touches and spawns surround the player", () => {
  for (const point of [
    { x: -230, y: 150 },
    { x: 160, y: -270 },
    { x: 0, y: 0 },
  ]) {
    const screen = project(point.x, point.y),
      result = unproject(screen.x, screen.y);
    assert.ok(Math.abs(result.x - point.x) < 1e-8);
    assert.ok(Math.abs(result.y - point.y) < 1e-8);
  }
  const g = new Game({}, seeded());
  g.start();
  assert.ok(g.enemies.some((e) => e.x < 0) && g.enemies.some((e) => e.x > 0));
  assert.ok(g.enemies.some((e) => e.y < 0) && g.enemies.some((e) => e.y > 0));
  const p = project(-120, 150);
  g.focusAt(p.x, p.y);
  assert.ok(
    Math.abs(g.focus.x + 120) < 1e-8 && Math.abs(g.focus.y - 150) < 1e-8,
  );
});
test("sword hit tests rotate with the attack and return from any direction", () => {
  for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2, 2.3]) {
    const g = new Game({}, seeded());
    g.start();
    g.enemies = [];
    const target = trainingTarget(g, 500, Math.cos(angle) * 250);
    target.y = Math.sin(angle) * 250;
    g.spawnClock = Infinity;
    g.attackClock = Infinity;
    g.equipment = ["return"];
    g.attack();
    for (let i = 0; i < 135; i++) g.tick(1 / 60);
    assert.equal(target.hp, 430, `outbound and return hit at angle ${angle}`);
  }
});
test("first loot interrupts combat; refining is consumed once and cannot also equip", () => {
  const g = new Game({}, seeded());
  g.start();
  assert.equal(g.enemies.length, 12);
  advance(g, () => g.mode === "loot");
  assert.equal(g.pending.id, "split");
  assert.ok(
    g.kills > 0,
    "the opening actually kills enemies before first loot",
  );
  const time = g.elapsed,
    energy = g.energy,
    kills = g.kills;
  for (let i = 0; i < 600; i++) g.tick(1 / 60);
  assert.equal(g.elapsed, time);
  assert.equal(g.kills, kills);
  assert.equal(g.takeLoot(false), true);
  assert.equal(g.energy, Math.min(100, energy + 48));
  assert.equal(g.damageBonus, 0.18);
  assert.equal(g.takeLoot(true), false);
  assert.deepEqual(g.equipment, []);
});
test("equipped relics change projectiles, chain lightning and returning hits", () => {
  const g = new Game({}, seeded());
  g.start();
  g.enemies = [];
  const target = trainingTarget(g);
  g.attack();
  assert.equal(g.waves.length, 1);
  g.waves = [];
  g.equipment = ["split"];
  g.attack();
  assert.equal(g.waves.length, 3);
  assert.equal(new Set(g.waves.map((w) => w.angle)).size, 3);
  for (let i = 0; i < 5; i++) trainingTarget(g, 500, 340 + i * 20);
  g.equipment = ["thunder"];
  g.attack();
  assert.equal(g.effects.filter((e) => e.type === "lightning").length, 5);
  assert.equal(g.enemies.filter((e) => e.hp === 471).length, 5);
  g.enemies = [target];
  target.hp = 500;
  g.equipment = ["return"];
  g.waves = [];
  g.attackClock = Infinity;
  g.spawnClock = Infinity;
  g.attack();
  let returned = false;
  for (let i = 0; i < 135; i++) {
    g.tick(1 / 60);
    returned ||= g.waves.some((w) => w.returning);
  }
  assert.ok(returned);
  assert.equal(target.hp, 430, "outbound and return each hit once");
});
test("breakthrough spends energy, clears ordinary enemies, heals and raises realm", () => {
  const g = new Game({}, seeded());
  g.start();
  assert.equal(g.cast(), false);
  g.hp = 50;
  g.energy = 100;
  assert.equal(g.cast(), true);
  assert.equal(g.realm, 1);
  assert.equal(g.hp, 68);
  assert.ok(g.enemies.every((e) => e.dead));
  assert.equal(g.kills, 12);
  assert.ok(
    g.energy < 100,
    "ordinary clear does not immediately refill the entire meter",
  );
  assert.equal(g.cast(), false);
  g.pause();
  g.energy = 100;
  assert.equal(g.cast(), false);
});
test("pause freezes gameplay and restarting does not carry over run rewards", () => {
  const g = new Game({}, seeded());
  g.start();
  g.tick(0.05);
  g.pause();
  const time = g.elapsed,
    x = g.enemies[0].x;
  for (let i = 0; i < 120; i++) g.tick(1 / 60);
  assert.equal(g.elapsed, time);
  assert.equal(g.enemies[0].x, x);
  g.pause();
  g.tick(0.05);
  assert.ok(g.elapsed > time);
  g.equipment.push("split");
  g.realm = 3;
  g.kills = 7;
  g.finish();
  g.finish();
  assert.equal(g.save.runs, 1);
  assert.equal(g.save.total, 7);
  g.start();
  assert.equal(g.kills, 0);
  assert.equal(g.realm, 0);
  assert.deepEqual(g.equipment, []);
  assert.equal(g.save.best, 7);
});
for (const choice of [true, false]) {
  test(`complete 60-second run with ${choice ? "all relics equipped" : "all relics refined"}`, () => {
    const g = new Game({}, seeded(372));
    g.start();
    let drops = 0;
    advance(
      g,
      () => g.mode === "result",
      () => {
        assert.equal(g.pending.id, RELICS[drops].id);
        g.takeLoot(choice);
        drops++;
      },
    );
    assert.equal(g.elapsed, 60);
    assert.equal(drops, 3);
    assert.ok(g.bossSpawned);
    assert.ok(g.kills > 100);
    assert.equal(g.save.runs, 1);
    assert.equal(g.save.best, g.kills);
    assert.equal(g.equipment.length, choice ? 3 : 0);
    assert.equal(g.refined, choice ? 0 : 3);
    assert.ok(g.hp > 0);
    assert.ok(g.realm < REALMS.length);
  });
}
test("help is modal and restores only a battle it paused itself", () => {
  const g = new Game({}, seeded());
  const gradient = { addColorStop() {} };
  const ctx = new Proxy(
    {},
    {
      get: (obj, key) =>
        key in obj
          ? obj[key]
          : key.startsWith("create")
            ? () => gradient
            : () => {},
      set: (obj, key, value) => ((obj[key] = value), true),
    },
  );
  const view = new View({ getContext: () => ctx }, g, null);
  view.openHelp();
  view.draw();
  assert.deepEqual(
    view.buttons.map((b) => b.id),
    ["close"],
  );
  view.click(100, 680);
  assert.equal(g.mode, "home");
  view.closeHelp();
  g.start();
  view.openHelp();
  assert.equal(g.mode, "paused");
  view.closeHelp();
  assert.equal(g.mode, "playing");
  g.pause();
  view.openHelp();
  view.closeHelp();
  assert.equal(g.mode, "paused");
  g.mode = "loot";
  g.pending = RELICS[0];
  view.draw();
  assert.deepEqual(
    view.buttons.map((b) => b.id),
    ["equip", "refine"],
  );
});
