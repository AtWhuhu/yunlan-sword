import test from "node:test";
import assert from "node:assert/strict";
import {
  Game,
  STAGES,
  ESCORT_FOLLOW_RADIUS,
} from "../src/engine.js";
import { MAP_OPENERS } from "../src/content.js";
import { MAPS } from "../src/maps.js";
import { seeded, range } from "../src/world.js";

function setupStage(stageId, seed = 17) {
  const g = new Game(null, seeded(seed));
  g.start();
  g.profile.unlocked = 47;
  g.profile.realm = 4;
  g.enter(stageId);
  g.enemies = [];
  return g;
}

test("all 48 stages exclude altar/escort/rift and enlarged maps pre-populate distant idle monster camps", () => {
  assert.equal(STAGES.length, 48);
  for (const s of STAGES) {
    assert.ok(
      !["altar", "escort", "rift"].includes(s.type),
      `关卡 ${s.title} 不应包含灵灯/护舟/封隙，实际 type=${s.type}`,
    );
  }
  for (let region = 0; region < 6; region++) {
    const layout = MAPS[region];
    assert.ok(layout.width >= 4000 && layout.height >= 4000, `${layout.name} 应扩幅至 >= 4000`);
  }
  const g = new Game(null, seeded(19));
  g.start();
  g.profile.unlocked = 47;
  g.profile.realm = 4;
  g.enter(0);
  assert.ok(g.enemies.length >= 24, `大地图开局应预布足够巡逻妖群，实际 ${g.enemies.length}`);
  assert.ok(g.enemies.every((e) => e.aggro === "idle" && range(e, g.player) >= 190));
  assert.ok(g.enemies.some((e) => range(e, g.player) >= 480), "远端锚点应有预布妖群");
});

test("each new map opener (2-1 to 6-1) introduces a distinct vanguard enemy and region rule near spawn", () => {
  const names = new Set(),
    enemies = new Set(),
    hazards = new Set();

  for (let region = 1; region < 6; region++) {
    const stage = STAGES[region * 8];
    assert.equal(stage.type, "vanguard");
    assert.ok(stage.opener, `region ${region} has opener config`);
    assert.equal(stage.opener, MAP_OPENERS[region]);
    names.add(stage.name);
    enemies.add(stage.opener.enemyName);
    hazards.add(stage.opener.hazard);

    const g = setupStage(stage.id, 31 + region);
    const o = g.world.objects[0];
    assert.equal(o.type, "vanguard");
    // Vanguard encounter sits right ahead of spawn rather than at a far corner
    assert.ok(
      range(g.world.layout.spawn, o) <= 320,
      `region ${region} vanguard should start near spawn`,
    );

    // Approaching triggers wave 1 of region-specific vanguard enemies
    g.player.x = o.x;
    g.player.y = o.y;
    g.updateMission(0.05);
    assert.equal(o.activated, true);
    assert.equal(o.waves, 1);
    const wave1 = g.enemies.filter((e) => e.vanguard && e.hp > 0);
    assert.equal(wave1.length, 3);
    assert.equal(wave1[0].vanguardName, stage.opener.enemyName);

    // Vanguard enemies trigger their region-specific rule ability
    wave1[0].aggro = "chase";
    wave1[0].abilityClock = 0;
    const beforeHazards = g.hazards.length,
      beforeShots = g.projectiles.length;
    g.updateEnemies(0.05);
    assert.ok(
      g.hazards.length > beforeHazards || g.projectiles.length > beforeShots,
      `region ${region} vanguard enemy triggers its signature rule`,
    );

    // Clearing all 3 waves spawns the leader on wave 3 and completes the stage
    for (const wave of [1, 2, 3]) {
      assert.equal(o.waves, wave);
      if (wave === 3) {
        assert.ok(
          g.enemies.some((e) => e.vanguardLeader && e.vanguardName === stage.opener.leaderName),
        );
      }
      for (const e of g.enemies.filter((e) => e.hp > 0)) g.kill(e);
      g.enemies = [];
      g.updateMission(0.05);
    }
    assert.equal(g.mode, "victory");
  }

  assert.equal(names.size, 5);
  assert.equal(enemies.size, 5);
  assert.equal(hazards.size, 5);
});
