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
});test("all story rewards can be earned once and survive save cleaning without resetting the claim chain", () => {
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
});test("growth import and action IDs cannot select inherited pets", () => {
  const g = new Game(null, seeded(86));
  g.start();
  g.profile.completed = Array.from({ length: 8 }, (_, i) => i);
  const p = JSON.parse(JSON.stringify(g.profile));
  p.growth.pet = "constructor";
  p.growth.artifact = "__proto__";
  p.growth.storyClaims = [["story-0-0"], "story-0-0", "story-0-0", null];
  const checked = cleanProfile(p);
  // stage 2 sits inside completed so cleaning auto-grants ember; the polluted
  // "constructor" string must never survive as the selected pet.
  assert.equal(checked.growth.pet, "ember");
  assert.ok(!("artifact" in checked.growth), "artifacts removed in v4");
  assert.deepEqual(checked.growth.storyClaims, ["story-0-0"]);
  const early = JSON.parse(JSON.stringify(g.profile));
  early.completed = [];
  early.growth.pet = "constructor";
  assert.equal(cleanProfile(early).growth.pet, null);
  assert.ok(g.grow("petLevel", "constructor").error);
});test("story rewards use only coins, ore, cultivation and gems in v4", () => {
  const banned = ["essence", "eggs", "petSigils", "artifactDust", "petFood"];
  for (const node of STORY_NODES)
    for (const key of Object.keys(node.reward))
      assert.ok(!banned.includes(key), `${node.id} rewards banned key ${key}`);
  const step1 = STORY_NODES.find((n) => n.step === 1);
  assert.ok(step1.reward.coins > 0 && step1.reward.cultivation > 0);
});

