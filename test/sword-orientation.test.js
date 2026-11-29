import test from "node:test";
import assert from "node:assert/strict";
import { Scene } from "../src/scene.js";
import { drawCastEcho } from "../src/skill-art.js";

function trackBlades() {
  const blades = [];
  let x, y, angle;
  const ctx = {
    globalAlpha: 1,
    save() {},
    restore() {},
    translate(px, py) { x = px; y = py; },
    rotate(rotation) { angle = rotation; },
    drawImage() { blades.push({ x, y, tip: angle + 3 * Math.PI / 4 }); },
  };
  const assets = { cloudwakeIcons: { width: 1024 } };
  return { blades, ctx, assets };
}

function assertTipFollowsMotion(tip, dx, dy) {
  assert.ok(Math.cos(tip - Math.atan2(dy, dx)) > 0.999999);
}

test("battle sword sprite points its blade tip along the supplied heading", () => {
  const { blades, ctx, assets } = trackBlades();
  const scene = new Scene({ getContext: () => ctx }, {}, assets);
  for (const heading of [0, Math.PI / 2, Math.PI, -0.7])
    scene.drawSword(0, 0, heading);
  [0, Math.PI / 2, Math.PI, -0.7].forEach((heading, i) =>
    assertTipFollowsMotion(blades[i].tip, Math.cos(heading), Math.sin(heading)),
  );
});

test("cast-echo sword sprites point along orbit and falling trajectories", () => {
  function frame(spell, t) {
    const { blades, ctx, assets } = trackBlades();
    drawCastEcho({ ctx, assets, pos: (x, y) => ({ x, y }), atlas() {} },
      { x: 0, y: 0, spell }, t);
    return blades;
  }

  for (const [spell, count] of [["orbit", 6], ["meteor", 2]]) {
    const before = frame(spell, 0.4);
    const after = frame(spell, 0.40001);
    assert.equal(before.length, count);
    for (const [i, blade] of before.entries())
      assertTipFollowsMotion(blade.tip, after[i].x - blade.x, after[i].y - blade.y);
  }
});
