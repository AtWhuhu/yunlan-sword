import test from "node:test";
import assert from "node:assert/strict";
import * as S from "../cocos/assets/scripts/game/sync.js";
import { project, GROUND } from "../src/space.js";
import { Game } from "../src/engine.js";
import { seeded } from "../src/world.js";
import { QUALITY, GEM_TYPES } from "../src/equipment.js";
import { castLift } from "../src/visual-data.js";
import { enemyActorIndex } from "../src/visual-data.js";
import { range, clamp } from "../src/world.js";

import { readFile, access } from "node:fs/promises";

const D = { project, GROUND, enemyActorIndex, QUALITY, GEM_TYPES,
  castLift, range, clamp };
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
  g.enter(0);
  // Arena runs spawn from the edge over time; describe a synthetic enemy near the hero.
  const e = g.enemies[0] || { id: 501, x: g.player.x + 40, y: g.player.y + 20, hp: 10, maxHP: 10,
    skin: 0, elite: false, boss: false, radius: 20, facing: 0, aggro: "chase" };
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

test("tileRange clips to the arena plus the painted decor margin and one tile of apron", () => {
  const layout = { width: 900, height: 1400 }, hw = 450 + S.ARENA_DECOR, hh = 700 + S.ARENA_DECOR;
  const far = S.tileRange({ x: 5000, y: -5000 }, 800, GROUND, layout);
  assert.ok(far.endX < far.startX || far.startX >= Math.floor(-hw / 256) - 1);
  const mid = S.tileRange({ x: 0, y: 0 }, 800, GROUND, layout);
  assert.ok(mid.startX >= Math.floor(-hw / 256) - 1 && mid.endX <= Math.ceil(hw / 256));
  assert.ok(mid.startY >= Math.floor(-hh / 256) - 1 && mid.endY <= Math.ceil(hh / 256));
  assert.ok(mid.endX >= mid.startX && mid.endY >= mid.startY);
  const open = S.tileRange({ x: 0, y: 0 }, 800, GROUND);
  assert.ok(open.endX - open.startX >= mid.endX - mid.startX, "no layout keeps the legacy window");
});

test("arena boundary rings the arena with outward mist and an opaque cloud sea", () => {
  const b = S.arenaBoundary({ width: 900, height: 1400 });
  assert.equal(b.mist.length, 4);
  assert.deepEqual(b.mist.map((m) => m.angle), [180, 0, 90, -90]);
  const hw = 450 + S.ARENA_DECOR, hh = 700 + S.ARENA_DECOR;
  assert.ok(b.mist[0].x < -hw && b.mist[1].x > hw && b.mist[2].y < -hh && b.mist[3].y > hh);
  assert.deepEqual(b.rim, { x: -450, y: -700, w: 900, h: 1400 });
  assert.deepEqual(b.ground, { x: -hw, y: -hh, w: hw * 2, h: hh * 2 });
  // A portrait screen (~1870 world units tall) fits inside the painted ground.
  assert.ok(b.ground.h >= 800 / 0.46 + 100);
  // Cloud sea never overlaps the painted ground.
  for (const r of b.sea) {
    const overlapX = r.x < hw && r.x + r.w > -hw, overlapY = r.y < hh && r.y + r.h > -hh;
    assert.ok(!(overlapX && overlapY), JSON.stringify(r));
  }
});

test("legacy escort / cache / altar / rift / boat objects are no longer described", async () => {
  const { g, pos } = setup();
  g.world.objects = [{ id: "c0", type: "cache", x: 0, y: 0 }, { id: "b", type: "escort", x: 10, y: 10 }];
  const actors = S.collectActors(g);
  assert.ok(!actors.some((a) => a.kind === "object"), "world.objects are not drawn");
  const frame = S.describeFrame(g, pos, D, W, 800);
  assert.equal(frame.escort, undefined);
  assert.equal(S.describeEscort, undefined);
  const layer = await readFile(new URL("../cocos/assets/scripts/game/battle/BattleLayer.ts", import.meta.url), "utf8");
  assert.doesNotMatch(layer, /spirit-boat-art|three-bridges-art|escort|altarHoldTime/);
  for (const name of ["spirit-boat-art.js", "three-bridges-art.js"])
    await assert.rejects(access(new URL("../cocos/assets/scripts/game/battle/" + name, import.meta.url)));
  const sync = await readFile(new URL("../cocos/assets/scripts/game/sync.js", import.meta.url), "utf8");
  assert.doesNotMatch(sync, /escortStatus|cacheStatus|layout\.route|vanguard/);
});

test("regional affix hazards keep distinct telegraph colours", () => {
  const { g, pos } = setup();
  g.hazards.length = 0;
  for (const [i, kind] of ["circle", "poison", "frost", "fire", "vortex"].entries())
    g.hazards.push({ id: 900 + i, x: i * 50, y: 0, r: 60, delay: 0.5, originalDelay: 1, kind, affix: kind });
  const colors = S.describeFrame(g, pos, D, W, 800).hazards.map((h) => h.rings[0].stroke.slice(0, 7));
  assert.equal(new Set(colors).size, 5);
});
