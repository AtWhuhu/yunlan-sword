import test from "node:test";
import assert from "node:assert/strict";
import {
  Game,
  STAGES,
  ESCORT_FOLLOW_RADIUS,
} from "../src/engine.js";
import { MAP_OPENERS } from "../src/content.js";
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

test("escort exposes continuous route progress, stop reason, follow radius and boat attackers", () => {
  const g = setupStage(4, 19);
  const boat = g.world.objects[0];
  assert.equal(boat.type, "escort");

  // Player starts within follow radius: boat advances and progress increases smoothly
  g.player.x = boat.x;
  g.player.y = boat.y;
  const startStatus = g.escortStatus(boat);
  assert.equal(startStatus.inRange, true);
  assert.equal(startStatus.stopped, false);
  assert.equal(startStatus.followRadius, ESCORT_FOLLOW_RADIUS);
  assert.ok(startStatus.totalDistance > 1000);
  assert.ok(startStatus.remainingSteps > 0);

  for (let i = 0; i < 40; i++) {
    g.player.x = boat.x;
    g.player.y = boat.y;
    g.updateMission(0.1);
  }
  const movedStatus = g.escortStatus(boat);
  assert.ok(movedStatus.ratio > startStatus.ratio);
  assert.ok(movedStatus.remainingDistance < startStatus.remainingDistance);
  assert.match(g.objective().title, /护送灵舟 · \d+%/);
  assert.match(g.objective().detail, /余\d+步/);

  // Player walks outside follow radius: boat stops and reports why
  const xBefore = boat.x,
    yBefore = boat.y;
  g.player.x = boat.x + ESCORT_FOLLOW_RADIUS + 40;
  g.player.y = boat.y;
  g.updateMission(0.2);
  assert.equal(boat.x, xBefore);
  assert.equal(boat.y, yBefore);
  const stoppedStatus = g.escortStatus(boat);
  assert.equal(stoppedStatus.stopped, true);
  assert.equal(stoppedStatus.state, "stopped");
  assert.ok(stoppedStatus.stopReason.includes("离舟"));
  assert.ok(g.objective().detail.includes("离舟已停"));

  // Enemy hitting the boat is tracked in attackers and reflected in objective
  g.player.x = boat.x;
  g.player.y = boat.y;
  const attacker = g.spawn({ x: boat.x + 20, y: boat.y, skin: 1 });
  attacker.cooldown = 0;
  const hpBefore = boat.hp;
  g.updateMission(0.05);
  assert.ok(boat.hp < hpBefore);
  const attackedStatus = g.escortStatus(boat);
  assert.equal(attackedStatus.attackers.length, 1);
  assert.equal(attackedStatus.attackers[0].id, attacker.id);
  assert.equal(attackedStatus.state, "attacked");
  assert.ok(g.objective().detail.includes("受攻1妖"));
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
