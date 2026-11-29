import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { seeded } from "../src/world.js";
import {
  STORY_CHAPTERS,
  STORY_NODES,
  storyStatus,
  claimStory,
} from "../src/story.js";
import { cleanProfile } from "../src/profile.js";
import { View } from "../src/render.js";

test("six original chapters use eighteen sequential milestones and do not award locked or duplicate quests", () => {
  const g = new Game(null, seeded(84));
  g.start();
  const p = g.profile,
    node = STORY_NODES[0],
    before = JSON.stringify(p);
  assert.equal(STORY_CHAPTERS.length, 6);
  assert.equal(new Set(STORY_NODES.map((n) => n.id)).size, 18);
  assert.ok(claimStory(p, node.id).error);
  assert.equal(JSON.stringify(p), before);
  p.completed = [0];
  assert.equal(storyStatus(p, node), "ready");
  const gems = p.gems["ruby:1"] || 0;
  assert.ok(claimStory(p, node.id).done);
  assert.equal(p.gems["ruby:1"], gems + 3);
  const claimed = JSON.stringify(p);
  assert.ok(claimStory(p, node.id).error);
  assert.equal(JSON.stringify(p), claimed);
  p.completed = [0, 1, 2];
  assert.equal(storyStatus(p, STORY_NODES[1]), "ready");
  assert.ok(
    claimStory(p, STORY_NODES[3].id).error,
    "cannot skip the first realm's ending",
  );
});
test("all story rewards can be earned once and survive save cleaning without resetting the claim chain", () => {
  const g = new Game(null, seeded(85));
  g.start();
  g.profile.completed = Array.from({ length: 48 }, (_, i) => i);
  for (const node of STORY_NODES)
    assert.ok(g.claimStory(node.id).done, node.id);
  const raw = JSON.parse(JSON.stringify(g.toSave())),
    restored = cleanProfile(raw);
  assert.equal(restored.growth.storyClaims.length, 18);
  const before = JSON.stringify(restored);
  for (const node of STORY_NODES)
    assert.ok(claimStory(restored, node.id).error);
  assert.equal(JSON.stringify(restored), before);
});
test("growth import and action IDs cannot select inherited pets or artifacts", () => {
  const g = new Game(null, seeded(86));
  g.start();
  g.profile.completed = Array.from({ length: 8 }, (_, i) => i);
  const p = JSON.parse(JSON.stringify(g.profile));
  p.growth.pet = "constructor";
  p.growth.artifact = "__proto__";
  p.growth.storyClaims = [["story-0-0"], "story-0-0", "story-0-0", null];
  const checked = cleanProfile(p);
  assert.equal(checked.growth.pet, null);
  assert.equal(checked.growth.artifact, null);
  assert.deepEqual(checked.growth.storyClaims, ["story-0-0"]);
  assert.ok(g.grow("petLevel", "constructor").error);
  assert.ok(g.grow("artifactLevel", "__proto__").error);
});
test("story is reachable from the map and its first ready reward has a visible action", () => {
  const g = new Game(null, seeded(87));
  g.start();
  g.profile.completed = [0];
  const gradient = { addColorStop() {} },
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
  v.open("map");
  v.draw();
  assert.ok(v.buttons.some((b) => b.id === "storyOpen"));
  v.open("story");
  v.draw();
  assert.ok(v.buttons.some((b) => b.id === "story-0-0"));
  g.profile.completed = [0, 2, 7, 8, 10];
  for (const node of STORY_NODES.slice(0, 4)) assert.ok(g.claimStory(node.id).done);
  v.draw();
  v.buttons.find((b) => b.id === "tab5").action();
  assert.equal(v.storyChapter, 5);
  v.close();
  const button = v.button.bind(v);
  const primary = [];
  v.button = (...args) => {
    if (args[7] === "primary") primary.push(args[0]);
    button(...args);
  };
  v.open("story");
  v.draw();
  assert.equal(v.storyChapter, 1);
  assert.deepEqual(primary, ["story-1-1"]);
  assert.equal(v.buttons.find((b) => b.id === "story-1-1").disabled, false);
});
