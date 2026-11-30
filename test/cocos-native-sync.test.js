import test from "node:test";
import assert from "node:assert/strict";
import * as S from "../cocos/assets/scripts/game/sync.js";
import { project, GROUND } from "../src/space.js";
import { Game } from "../src/engine.js";
import { seeded } from "../src/world.js";
import { QUALITY, GEM_TYPES } from "../src/equipment.js";
import { MAP_OPENERS } from "../src/content.js";
import { TITLES } from "../src/late-content.js";
import { castLift } from "../src/visual-data.js";
import { mountedFlight } from "../src/visual-data.js";
import { altarHoldTime } from "../src/combat-balance.js";
import { enemyActorIndex } from "../src/visual-data.js";
import { range, clamp } from "../src/world.js";

const D = { project, GROUND, enemyActorIndex, QUALITY, GEM_TYPES, MAP_OPENERS,
  TITLES, castLift, mountedFlight, altarHoldTime, range, clamp };
const W = 432;
const posOf = (g, vh = 800) => (x, y, z = 0) => {
  const p = project(x, y, z, g.camera);
  p.y += vh / 2 - GROUND.y;
  return p;
};
function setup() {
  const g = new Game(null, seeded(7));
  g.start();
  return { g, pos: posOf(g) };
}

test("collectActors is y-sorted and pools ids across kinds", () => {
  const { g } = setup();
  const actors = S.collectActors(g);
  assert.equal(actors.at(-1).kind !== undefined, true);
  for (let i = 1; i < actors.length; i++)
    assert.ok(actors[i - 1].y <= actors[i].y);
  assert.ok(actors.some(a => a.kind === "hero"));
  assert.equal(new Set(actors.map(a => a.id)).size, actors.length);
});

test("diffKeys reports only real enter/exit sets", () => {
  const live = new Set(["a", "b", "c"]);
  const { enter, exit } = S.diffKeys(live, ["b", "c", "d"]);
  assert.deepEqual(enter, ["d"]);
  assert.deepEqual(exit, ["a"]);
});

test("siblingOps emits only the nodes that actually moved", () => {
  assert.deepEqual(S.siblingOps(["a", "b", "c"], ["a", "b", "c"]), []);
  assert.deepEqual(S.siblingOps(["a", "b", "c"], ["a", "c", "b"]),
    [{ id: "c", index: 1 }, { id: "b", index: 2 }]);
  assert.deepEqual(S.siblingOps(["a"], ["a", "b"]), [{ id: "b", index: 1 }]);
});

test("enemy descriptor carries sprite, shadow, bar and nameplate", () => {
  const { g, pos } = setup();
  const e = g.enemies[0];
  e.hp = e.maxHP * 0.5;
  const d = S.describeActor({ id: "enemy:" + e.id, kind: "enemy", y: e.y, ref: e }, g, pos, D, W);
  assert.equal(d.sprite.image, "actors");
  assert.equal(d.sprite.index, enemyActorIndex(g.stage.region, e.skin, e.elite));
  assert.ok(d.sprite.h > 0);
  assert.ok(d.shadow && d.shadow.alpha > 0);
  assert.ok(d.bars.length === 1 && Math.abs(d.bars[0].v - 0.5) < 0.01);
  assert.equal(d.culled, undefined);
});

test("hero descriptor matches the canvas pose and bar contract", () => {
  const { g, pos } = setup();
  const d = S.describeActor({ id: "hero", kind: "hero", y: g.player.y, ref: g.player }, g, pos, D, W);
  assert.equal(d.sprite.image, "heroes");
  assert.ok([0, 1, 2, 3].includes(d.sprite.index - g.cls.hero));
  assert.ok(d.bars.length === 1);
  assert.ok(d.rings.length >= 1); // hero base ring
  assert.ok(d.sprite.sway === true);
});

test("small enemies occupy less visual space without shrinking elites or bosses", () => {
  assert.ok(S.enemySize({ skin: 0 }) < 62);
  assert.ok(S.enemySize({ skin: 2 }) < 72);
  assert.equal(S.enemySize({ elite: true }), 96);
  assert.equal(S.enemySize({ boss: true }), 152);
});

test("hazard telegraphs and the move target ring stay in describeFrame", () => {
  const { g, pos } = setup();
  g.hazards.push({ id: 99, x: 10, y: 20, r: 80, delay: 0, kind: "fire" });
  g.moveTarget = { x: 30, y: 40 };
  const frame = S.describeFrame(g, pos, D, W, 800);
  assert.equal(frame.hazards.length, 1);
  assert.ok(frame.hazards[0].rings.length >= 2);
  assert.ok(frame.moveTarget && frame.moveTarget.rx > 0);
});

test("drops describe beams, icons and name labels like scene.js", () => {
  const { g, pos } = setup();
  const item = { name: "青锋剑", tier: 3, slot: "weapon", uid: "u1" };
  g.drops.push({ id: 7, kind: "item", item, x: g.player.x, y: g.player.y });
  const frame = S.describeFrame(g, pos, D, W, 800);
  const d = frame.drops[0];
  assert.equal(d.beams.length, 1);
  assert.equal(d.icons[0].image, "cloudwakeIcons");
  assert.equal(d.icons[0].index, 0);
  assert.ok(d.badges.some(b => b.text.includes("青锋剑")));
});

test("tileRange mirrors the ground() coverage window", () => {
  const { g } = setup();
  const r = S.tileRange(g.camera, 800, GROUND);
  assert.ok(r.startX <= Math.floor(g.camera.x / 256));
  assert.ok(r.endX >= Math.ceil(g.camera.x / 256));
  assert.ok(r.endY > r.startY);
});
