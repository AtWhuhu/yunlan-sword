import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { View } from "../src/render.js";
import { seeded } from "../src/world.js";
function setup() {
  const gradient = { addColorStop() {} },
    ctx = new Proxy(
      { globalAlpha: 1, measureText: (s) => ({ width: String(s).length * 7 }) },
      {
        get: (a, k) =>
          k in a
            ? a[k]
            : String(k).startsWith("create")
              ? () => gradient
              : () => {},
        set: (a, k, v) => ((a[k] = v), true),
      },
    );
  const g = new Game(null, seeded(7));
  g.start();
  return { g, v: new View({ getContext: () => ctx }, g), ctx };
}
function tap(v, id) {
  const b = v.buttons.find((b) => b.id === id);
  assert.ok(b, id);
  v.pointerDown(9, b.x + b.w / 2, b.y + b.h / 2);
  v.pointerUp(9);
}
test("battle gear stays in a fixed bottom grid, collapses, and opens paused real item details", () => {
  const { g, v } = setup();
  v.draw();
  const slots = () =>
    v.buttons.filter((b) =>
      /^battleGear(weapon|robe|crown|boots|ring|charm)$/.test(b.id),
    );
  assert.equal(slots().length, 6);
  assert.ok(slots().every((b) => b.y >= 519));
  assert.equal(
    v.buttons.filter((b) => b.id.startsWith("battleLoot")).length,
    6,
  );
  tap(v, "battleGearToggle");
  v.draw();
  assert.equal(slots().length, 0);
  v.pointerDown(1, 60, 413);
  v.pointerMove(1, 100, 413);
  assert.ok(g.move.x > 0.5);
  v.pointerDown(2, 274, 440);
  v.pointerUp(2);
  assert.ok(g.cooldowns[0] > 0);
  assert.ok(g.move.x > 0.5);
  v.pointerUp(1);
  tap(v, "battleGearToggle");
  v.draw();
  const uid = g.profile.equipped.weapon;
  tap(v, "battleGearweapon");
  assert.equal(v.panel, "bag");
  assert.equal(v.itemId, uid);
  assert.equal(g.uiPaused, true);
  assert.equal(v.joystick, null);
  assert.equal(g.move.x, 0);
  const before = g.mission.time;
  g.update(0.05);
  assert.equal(g.mission.time, before);
});
test("bottom system entries lead to real tabs and blank dock areas cannot move the hero", () => {
  const { g, v } = setup();
  v.draw();
  v.pointerDown(3, 5, 602);
  assert.equal(g.moveTarget, null);
  tap(v, "battleSystempets");
  assert.equal(v.panel, "growth");
  assert.equal(v.growthTab, "pets");
  v.close();
  v.draw();
  tap(v, "battleSystemmeridians");
  assert.equal(v.panel, "progression");
  assert.equal(v.lateTab, "meridians");
});
