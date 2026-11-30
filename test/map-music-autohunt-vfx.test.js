import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { Game, REGIONS, STAGES } from "../src/engine.js";
import { cleanProfile } from "../src/profile.js";
import { seeded, range } from "../src/world.js";

class Sink {
  constructor() { this.commands = []; this.lowQuality = false; }
  beginFrame() { this.commands = []; }
  emit(c) { this.commands.push(c); }
  measureText(text) { return String(text).length * 8; }
}

function setupBattle(classId = "sword", stageId = 0) {
  const g = new Game(null, seeded(88));
  g.selectedClass = classId;
  g.start();
  g.profile.unlocked = 47;
  g.profile.completed = Array.from({ length: 48 }, (_, i) => i);
  g.profile.coins = 50000;
  g.enter(stageId, { freeEntry: true });
  g.enemies = [];
  g.entryGrace = 0;
  return g;
}

test("every region has its own unique music track synced to assets and Cocos sound bundle", () => {
  const keys = REGIONS.map((r) => r.music);
  assert.equal(keys.length, 6);
  assert.equal(new Set(keys).size, 6);
  for (const key of [...keys, "camp", "battle", "boss"]) {
    const srcFile = path.resolve("assets", `music-${key}.mp3`);
    const cocosFile = path.resolve("cocos/assets/bundles/sound", `music-${key}.mp3`);
    assert.ok(fs.existsSync(srcFile), `missing ${srcFile}`);
    assert.ok(fs.statSync(srcFile).size > 20_000, `empty ${srcFile}`);
    assert.ok(fs.existsSync(cocosFile), `missing ${cocosFile}`);
  }
  const g = setupBattle("sword", 0);
  for (let region = 0; region < REGIONS.length; region++) {
    const stage = STAGES.find((s) => s.region === region);
    g.events = [];
    assert.equal(g.enter(stage.id, { freeEntry: true }), true);
    const sceneEvent = g.events.find((e) => e.type === "scene");
    assert.equal(sceneEvent?.music, REGIONS[region].music);
  }
  g.events = [];
  assert.equal(g.enter(0, { camp: true, freeEntry: true }), true);
  assert.equal(g.events.find((e) => e.type === "scene")?.music, "camp");
});test("auto skills stagger class casts instead of dumping all three skills on the same frame", () => {
  const g = setupBattle("sword", 0);
  g.profile.skillLevels.sword = [2, 2, 2];
  g.player.x = 0;
  g.player.y = 0;
  g.player.stamina = 200;
  const e = g.spawn({ x: 90, y: 0 });
  e.x = 90; e.y = 0; e.hp = e.maxHP = 1e7; e.aggro = "chase";

  g.update(0.05);
  assert.ok(g.cooldowns[0] > 0, "first skill opens immediately");
  assert.equal(g.cooldowns[1], 0, "second skill waits for cadence gap");
  assert.equal(g.cooldowns[2], 0, "third skill waits for cadence gap");

  // Keep stamina topped up and tick past first cadence gap (1.15s)
  for (let i = 0; i < 24; i++) {
    g.player.stamina = 200;
    g.update(0.05);
  }
  assert.ok(g.cooldowns[1] > 0, "second skill fires after stagger gap");
  assert.equal(g.cooldowns[2], 0, "third skill still waits for next gap");

  for (let i = 0; i < 24; i++) {
    g.player.stamina = 200;
    g.update(0.05);
  }
  assert.ok(g.cooldowns[2] > 0, "third skill fires on third beat");

  // Manual casts remain immediate even while autoCastGap is active
  g.cooldowns = [0, 0, 0];
  g.autoCastGap = 1.1;
  g.player.stamina = 200;
  assert.equal(g.cast(2), true);
  assert.ok(g.cooldowns[2] > 0);
});




