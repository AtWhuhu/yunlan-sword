import test from "node:test";
import assert from "node:assert/strict";
import { swordSpriteRotation, enemyActorIndex, castLift, mountedFlight } from "../src/visual-data.js";

function assertTipFollowsMotion(tip, dx, dy) {
  assert.ok(Math.cos(tip - Math.atan2(dy, dx)) > 0.999999);
}

test("battle sword sprite points its blade tip along the supplied heading", () => {
  // The atlas blade tip points -3π/4, so the drawn rotation must equal the
  // heading plus that constant — the same contract drawSword() used.
  for (const heading of [0, Math.PI / 2, Math.PI, -0.7])
    assertTipFollowsMotion(swordSpriteRotation(heading) + 3 * Math.PI / 4, Math.cos(heading), Math.sin(heading));
});

test("regional actor picks stay inside the shared 12-cell atlas", () => {
  for (let region = 0; region < 6; region++)
    for (const skin of [0, 1, 2, 3]) {
      const i = enemyActorIndex(region, skin);
      assert.ok(i >= 0 && i < 12);
    }
  assert.equal(enemyActorIndex(99, 0), 1, "unknown regions fall back to region 0");
  for (let region = 0; region < 6; region++)
    assert.equal(enemyActorIndex(region, 0, true), enemyActorIndex(region, 2, true));
});

test("cast lift only raises during the strike window and scales by skill", () => {
  const cast = { at: 10, index: 1 };
  assert.equal(castLift(9, cast), 0);
  assert.equal(castLift(11, cast), 0);
  assert.ok(castLift(10.4, cast) > 0);
  assert.ok(castLift(10.4, { at: 10, index: 2 }) > castLift(10.4, cast));
  assert.equal(castLift(10.4, null), 0);
});
