import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { Game, REGIONS, STAGES } from "../src/engine.js";
import { cleanProfile } from "../src/profile.js";
import { View } from "../src/render.js";
import { seeded, range } from "../src/world.js";
import { DrawContext } from "../cocos/assets/scripts/native/DrawContext.js";
import { skillLights } from "../cocos/assets/scripts/native/BattleLighting.js";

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
});

test("auto skills stagger class casts instead of dumping all three skills on the same frame", () => {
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

test("auto-hunt defaults off, migrates cleanly, seeks distant enemies, and yields to manual input", () => {
  const g = setupBattle("sword", 0);
  assert.equal(g.profile.settings.autoHunt, false);
  delete g.profile.settings.autoHunt;
  assert.equal(cleanProfile(g.profile).settings.autoHunt, false);
  g.profile.settings.autoHunt = true;
  assert.equal(cleanProfile(g.profile).settings.autoHunt, true);

  g.player.x = 0; g.player.y = 0;
  const foe = g.spawn({ x: 0, y: -380 });
  foe.x = 0; foe.y = -380; foe.hp = foe.maxHP = 1e6; foe.speed = 0;
  const startDist = range(g.player, foe);
  for (let i = 0; i < 30; i++) g.update(0.05);
  assert.ok(range(g.player, foe) < startDist - 80, "hero walks toward distant enemy under auto-hunt");

  // Manual joystick input overrides auto-hunt immediately
  g.setMove(1, 0);
  assert.equal(g.moveTarget, null);
  assert.ok(g.manualMoveGrace > 0);
  g.update(0.05);
  assert.equal(g.moveTarget, null);
  g.setMove(0, 0);

  // Battle HUD exposes the 1-tap autoHuntToggle button
  const sink = new Sink(), ctx = new DrawContext(sink);
  const v = new View({ getContext: () => ctx }, g, {});
  v.draw();
  const btn = v.buttons.find((b) => b.id === "autoHuntToggle");
  assert.ok(btn, "autoHuntToggle button present in battle HUD");
  btn.action();
  assert.equal(g.profile.settings.autoHunt, false);
});

test("all nine Cocos skill VFX emit GPU additive commands, balanced stacks, and spell-aware lighting", () => {
  const assets = {
    cloudwakeSpells: { width: 512, height: 512 },
    cloudwakeIcons: { width: 1024, height: 1024 },
  };
  for (const id of ["sword", "thunder", "spear"]) {
    const g = setupBattle(id, 0);
    g.profile.skillLevels[id] = [3, 3, 3];
    g.player.x = 0; g.player.y = 0;
    const foe = g.spawn({ x: 110, y: -40 });
    foe.x = 110; foe.y = -40; foe.hp = foe.maxHP = 1e6; foe.aggro = "chase";
    for (let index = 0; index < 3; index++) {
      g.effects = []; g.areas = []; g.projectiles = [];
      g.cooldowns = [0, 0, 0]; g.player.stamina = 200;
      assert.equal(g.cast(index), true);
      const sink = new Sink(), ctx = new DrawContext(sink, true);
      const v = new View({ getContext: () => ctx }, g, assets);
      g.update(0.05);
      v.draw();
      assert.equal(ctx.stack.length, 0, `${id}:${index} stack must stay balanced`);
      assert.ok(
        sink.commands.some((cmd) => cmd.blend === "lighter"),
        `${id}:${index} should emit Cocos GPU additive commands`,
      );
      const lights = skillLights(g, (x, y, z = 0) => v.pos(x, y, z), () => "#88ffd4", 432, 800, 7);
      assert.ok(lights.length > 0, `${id}:${index} should emit dynamic battle lights`);
      if (index === 2) {
        assert.ok(lights.some((l) => l.radius >= 150), `${id} ultimate should cast wider light`);
      }
    }
  }
});
