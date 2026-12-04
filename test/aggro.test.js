import test from "node:test";
import assert from "node:assert/strict";
import {
  awarenessRanges,
  initAwareness,
  awarenessIntent,
  provokeEnemy,
} from "../src/aggro.js";
import { Game } from "../src/engine.js";
import { seeded, range, makeWorld, canStand } from "../src/world.js";

const enemy = (options = {}) =>
  initAwareness({
    id: 3,
    x: 0,
    y: 0,
    hp: 100,
    maxHP: 100,
    skin: 0,
    ...options,
  });

test("unaware enemies patrol locally and do not chase a distant player", () => {
  const e = enemy(),
    player = { x: 600, y: 0 };
  for (let i = 0; i < 300; i++) {
    const intent = awarenessIntent(e, player, 0.05, i * 0.05);
    assert.equal(intent.kind, "idle");
    assert.ok(Math.hypot(intent.target.x, intent.target.y) <= 35);
  }
  assert.equal(awarenessIntent(e, { x: 180, y: 0 }, 0.05, 16).kind, "chase");
});

test("entry grace suppresses proximity aggro but a deliberate hit provokes", () => {
  const e = enemy(),
    player = { x: 50, y: 0 };
  assert.equal(awarenessIntent(e, player, 0.05, 0, 3).kind, "idle");
  provokeEnemy(e);
  assert.equal(awarenessIntent(e, player, 0.05, 0, 3).kind, "chase");
});

test("leashing cancels a pending attack and ignores a hit until safely home", () => {
  const e = enemy({
    aggro: "chase",
    x: 250,
    home: { x: 0, y: 0 },
    aimShot: { delay: 0.1 },
    windup: 0.2,
  });
  assert.equal(awarenessIntent(e, { x: 600, y: 0 }, 0.05, 5).kind, "return");
  assert.equal(e.aimShot, null);
  assert.equal(e.windup, 0);
  assert.equal(provokeEnemy(e), false);
  Object.assign(e, { x: 0, y: 0 });
  assert.equal(awarenessIntent(e, { x: 600, y: 0 }, 0.05, 6).kind, "reset");
  assert.equal(e.aggro, "idle");
});

test("goal guards return to their post; elites and bosses have wider detection", () => {
  const e = enemy({ goalId: "o1", x: 400, home: { x: 400, y: 0 } }),
    post = { x: 0, y: 0 };
  const intent = awarenessIntent(e, { x: 400, y: 0 }, 0.05, 0, 0, post);
  assert.equal(intent.kind, "return");
  assert.equal(intent.target, post);
  assert.ok(
    awarenessRanges(enemy({ elite: true })).detect >
      awarenessRanges(enemy()).detect,
  );
  assert.ok(
    awarenessRanges(enemy({ boss: true })).detect >
      awarenessRanges(enemy({ elite: true })).detect,
  );
});

test("awareness survives a checkpoint and corrupt transient state is discarded", () => {
  const e = enemy();
  provokeEnemy(e);
  const restored = initAwareness(JSON.parse(JSON.stringify(e)));
  assert.equal(restored.aggro, "chase");
  assert.deepEqual(restored.home, { x: 0, y: 0 });
  assert.equal(
    initAwareness({
      id: 1,
      x: 12,
      y: 15,
      aggro: "bad",
      home: { x: null, y: NaN },
    }).aggro,
    "idle",
  );
});

test("game enemies idle, chase, disengage and return without attacks or map-wide assistance", () => {
  const g = new Game(null, seeded(894));
  g.start();
  g.world.props = [];
  g.enemies = [];
  g.entryGrace = 0;
  Object.assign(g.player, { x: 0, y: 400 });
  const a = g.spawn({ x: 0, y: 0, skin: 0 }),
    b = g.spawn({ x: 85, y: 0, skin: 0 }),
    c = g.spawn({ x: 300, y: 0, skin: 0 });
  // Leash rules apply to non-arena enemies (farm grounds); arena runs chase everywhere.
  for (const e of [a, b, c]) e.arena = false;
  for (let n = 0; n < 80; n++) g.updateEnemies(0.05);
  assert.equal(a.aggro, "idle");
  assert.ok(range(a, a.home) <= 40);
  assert.equal(g.hazards.length, 0);
  g.hitEnemy(a, 1);
  assert.equal(a.aggro, "chase");
  assert.equal(b.aggro, "chase");
  assert.equal(
    c.aggro,
    "idle",
    "assist does not propagate through an entire map",
  );
  Object.assign(g.player, { x: 0, y: 320 });
  for (let n = 0; n < 20; n++) g.updateEnemies(0.05);
  Object.assign(g.player, { x: 0, y: 540 });
  g.updateEnemies(0.05);
  assert.equal(a.aggro, "return");
  const hp = a.hp;
  g.hitEnemy(a, 1e6);
  assert.equal(
    a.hp,
    hp,
    "evading targets cannot be chipped down from outside their leash",
  );
  for (let n = 0; n < 100; n++) g.updateEnemies(0.05);
  assert.equal(a.aggro, "idle");
  assert.equal(a.hp, a.maxHP);
  assert.ok(range(a, a.home) < 45);
});

test("arena run enemies never leash back home across the whole arena", () => {
  const g = new Game(null, seeded(894));
  g.start();
  g.world.props = [];
  g.enemies = [];
  g.entryGrace = 0;
  const l = g.world.layout;
  Object.assign(g.player, { x: 0, y: l.height / 2 - 60 });
  const e = g.spawn({ x: 0, y: -l.height / 2 + 60, rush: true });
  assert.equal(e.arena, true);
  for (let n = 0; n < 40; n++) g.updateEnemies(0.05);
  assert.equal(e.aggro, "chase");
  assert.ok(e.y > -l.height / 2 + 120, "it closes in instead of returning");
});

test("ambient spawns in all six layouts stay outside the arrival area", () => {
  for (let region = 0; region < 6; region++) {
    const g = new Game(null, seeded(650 + region));
    g.start();
    g.profile.unlocked = 47;
    g.enter(region * 8);
    assert.ok(g.enemies.every(e => range(e,g.player) >= 190 && e.aggro === "idle"));
    g.enemies = [];
    for (let n = 0; n < 30; n++) g.spawn();
    assert.ok(g.enemies.length > 0);
    for (const e of g.enemies) {
      assert.ok(
        range(e, g.player) >= 285,
        `${region}: arrival pack ${range(e, g.player)}`,
      );
      assert.equal(e.aggro, "idle");
    }
  }
});

test("arenas keep scenery on the edges, camp has none, and ambient packs have room to read", () => {
  const world = makeWorld(0);
  for (let id = 0; id < 48; id += 8)
    assert.ok(makeWorld(id).props.every((p) => Math.abs(p.x) >= makeWorld(id).layout.width / 2 - 140));
  assert.deepEqual(makeWorld(0, true).props, []);
  assert.ok(canStand(world, world.layout.width / 2, 0));
  assert.equal(canStand(world, world.layout.width / 2 + 1, 0), false);
  const g = new Game(null, seeded(650));
  g.start();
  g.enter(0, { freeEntry: true });
  g.enemies = [];
  g.spawnPack(12);
  assert.equal(g.enemies.length, 12);
  for (const [i, e] of g.enemies.entries()) {
    assert.ok(Math.abs(e.y) <= world.layout.height / 2 - 70);
    for (const other of g.enemies.slice(i + 1))
      assert.ok(Math.hypot(e.x - other.x, (e.y - other.y) * .78) >= 54);
  }
  const [a, b] = g.enemies;
  g.enemies = [a, b];
  Object.assign(a, { x: 10, y: 0, aggro: "chase" });
  Object.assign(b, { x: 10, y: 0, aggro: "chase" });
  g.separateCourtyardEnemies(.05);
  assert.ok(a.x < 10 && b.x > 10);
});
