import test from "node:test";
import assert from "node:assert/strict";
import { portraitPoint, createPortraitMotion } from "../src/portrait-motion.js";

test("painted idle motion anchors the expression and feet while moving hair, scarf and spear tassel separately", () => {
  for (const index of [0, 1, 2])
    for (const t of [0, 0.4, 1, 2.3, 6.8])
      for (const [x, y] of [
        [232, 328],
        [310, 330],
        [270, 366],
        [160, 910],
        [400, 920],
      ])
        assert.deepEqual(portraitPoint(index, x, y, t), { x, y });
  const samples = [
    [112, 192],
    [65, 704],
    [445, 408],
  ];
  const shifts = samples.map(([x, y]) =>
    [0, 1.4, 3.1].map((t) => portraitPoint(2, x, y, t).x - x),
  );
  for (const motion of shifts)
    assert.ok(Math.max(...motion) - Math.min(...motion) > 2);
  assert.notDeepEqual(shifts[0], shifts[1]);
  assert.notDeepEqual(shifts[1], shifts[2]);
});
test("unavailable offscreen painting falls back to the original portrait without retry loops", () => {
  let tries = 0;
  const animation = createPortraitMotion(() => {
    tries++;
    return undefined;
  });
  const image = { width: 1536 };
  assert.equal(animation.draw({}, image, 2, 231, 508, 310, 0), false);
  assert.equal(animation.draw({}, image, 2, 231, 508, 310, 1), false);
  assert.equal(tries, 1);
});
