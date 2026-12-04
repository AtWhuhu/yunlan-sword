import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { newProfile } from "../src/profile.js";
import { seeded } from "../src/world.js";
import { boonEffects } from "../src/boons.js";
import {
  BURST_MAX,
  BURST_GAIN,
  BURST_DURATION,
  PARRY_COOLDOWN,
  UNLEASH_RADIUS,
  newBurstState,
  cleanBurstState,
  gainBurst,
  parryThreat,
} from "../src/burst.js";

const game = (role = "sword", stage = 1) => {
  const p = newProfile(role, seeded(91));
  p.unlocked = stage;
  const g = new Game(p, seeded(391));
  g.start();
  g.enter(stage);
  return g;
};
function sterile(g) {
  g.enemies = [];
  g.spawnClock = Infinity;
  g.attackClock = Infinity;
}

test("pure helpers: cleanBurstState clamps gauge, gainBurst caps and skips while active", () => {
  const s = cleanBurstState({ gauge: 240 });
  assert.equal(s.gauge, BURST_MAX);
  assert.equal(s.active, 0);
  assert.equal(cleanBurstState(null).gauge, 0);
  gainBurst(s, 30);
  assert.equal(s.gauge, BURST_MAX);
  s.active = 3;
  s.gauge = 10;
  gainBurst(s, 30);
  assert.equal(s.gauge, 10, "no charge during burst");
});

test("hit gauge is throttled: one AOE volley over 10 enemies charges a single hit tick", () => {
  const g = game("sword");
  sterile(g);
  const p = g.player;
  for (let i = 0; i < 10; i++)
    g.spawn({ x: p.x + 40 + (i % 5) * 12, y: p.y + Math.floor(i / 5) * 12 });
  g.radialDamage(p.x, p.y, 200, 1);
  assert.equal(g.burstState.gauge, BURST_GAIN.hit);
  g.burstState.hitClock = 0;
  g.radialDamage(p.x, p.y, 200, 1);
  assert.equal(g.burstState.gauge, BURST_GAIN.hit * 2);
});

test("kill and elite charge the gauge, scaled by cm_intent", () => {
  const g = game("sword");
  sterile(g);
  g.kill(g.spawn({ x: 0, y: 0 }));
  assert.equal(g.burstState.gauge, BURST_GAIN.kill);
  g.kill(g.spawn({ elite: true, x: 0, y: 0 }));
  assert.equal(g.burstState.gauge, BURST_GAIN.kill + BURST_GAIN.elite);
  g.burstState.gauge = 0;
  g.runBoons.ranks.cm_intent = 1;
  g.boonFx = boonEffects(g.runBoons);
  g.kill(g.spawn({ x: 0, y: 0 }));
  assert.ok(
    Math.abs(g.burstState.gauge - BURST_GAIN.kill * 1.4) < 1e-9,
    `cm_intent 1.4x, got ${g.burstState.gauge}`,
  );
});

test("unleash refuses below 100, then blasts: hitstop, damage, cleared shots and pending hazards, emits", () => {
  const g = game("sword");
  sterile(g);
  const p = g.player;
  assert.equal(g.unleash(), false, "below full gauge");
  g.burstState.gauge = BURST_MAX;
  const near = g.spawn({ x: p.x + 80, y: p.y });
  const far = g.spawn({ x: 0, y: -g.world.layout.height / 2 + 30 });
  assert.ok(Math.hypot(far.x - p.x, far.y - p.y) > UNLEASH_RADIUS + far.radius);
  const nearHp = near.hp,
    farHp = far.hp;
  g.projectiles.push({
    id: 9991, x: p.x + 30, y: p.y, angle: Math.PI, speed: 300, life: 2,
    damage: 10, width: 10, kind: "orb", owner: "enemy", hits: [], pierce: 1,
  });
  g.hazards.push({
    x: p.x + 50, y: p.y, r: 90, delay: 0.5, life: 1, damage: 5,
    kind: "circle", clock: 0,
  });
  const landedHazard = {
    x: p.x + 50, y: p.y, r: 90, delay: -0.1, life: 1, damage: 5,
    kind: "circle", clock: 0,
  };
  g.hazards.push(landedHazard);
  assert.equal(g.unleash(), true);
  assert.equal(g.burstState.gauge, 0);
  assert.ok(g.burstState.active >= BURST_DURATION - 1e-9);
  assert.ok(g.hitstop >= 0.2);
  assert.ok(near.hp < nearHp, "radial blast damaged enemy in radius");
  assert.equal(near.hp, 0, "full-screen unleash clears normal mobs in range");
  assert.equal(far.hp, farHp, "enemy outside radius untouched");
  assert.ok(UNLEASH_RADIUS >= 600, "unleash covers full screen");
  assert.ok(g.unleashFlash > 0, "unleash triggers screen flash");
  assert.ok(g.effects.filter((f) => f.type === "unleashStrike").length >= 8, "unleash spawns multi-strike barrage");
  assert.equal(g.projectiles.find((s) => s.id === 9991).life, 0);
  assert.ok(!g.hazards.some((h) => h.delay > 0), "pending hazards cleared");
  assert.ok(g.hazards.includes(landedHazard), "landed hazard kept");
  assert.ok(g.events.some((e) => e.type === "unleash"));
});

test("burst buffs: cooldowns drain 2x, forceCrit always crits, end emits unleashEnd", () => {
  const g = game("sword");
  sterile(g);
  g.burstState.gauge = BURST_MAX;
  g.unleash();
  g.hitstop = 0;
  g.cooldowns = [1, 0, 0];
  g.update(0.05);
  assert.ok(
    Math.abs(1 - g.cooldowns[0] - 0.1) < 0.03,
    `cooldown drained ~2x, remaining ${g.cooldowns[0]}`,
  );
  const e = g.spawn({ x: 0, y: 0 });
  g.random = () => 0.99;
  const crits = [];
  const orig = g.recordDamage.bind(g);
  g.recordDamage = (en, d, c) => { crits.push(c); return orig(en, d, c); };
  g.hitEnemy(e, 10, { forceCrit: true });
  assert.equal(crits[0], true, "forceCrit lands a crit");
  g.burstState.active = 0.03;
  g.hitstop = 0;
  g.update(0.05);
  assert.equal(g.burstState.active, 0);
  assert.ok(g.events.some((ev) => ev.type === "unleashEnd"));
});

test("auto-hunt unleashes at full gauge near enemies, and only with the setting on", () => {
  const g = game("sword");
  sterile(g);
  g.profile.settings.autoHunt = false;
  g.burstState.gauge = BURST_MAX;
  g.spawn({ x: g.player.x + 100, y: g.player.y });
  g.update(0.05);
  assert.equal(g.burstState.active, 0, "no auto unleash when setting off");
  g.profile.settings.autoHunt = true;
  g.allowAutoHunt = false;
  g.update(0.05);
  assert.equal(g.burstState.active, 0, "drag-only clients ignore saved auto-hunt preferences");
  assert.equal(g.autoHuntClock, 0);
  g.allowAutoHunt = true;
  g.update(0.05);
  assert.ok(g.burstState.active > 0, "auto unleashed");
});

test("dodge inside a threat window triggers 凌波破招: gauge, invincible, forced-crit counter, cooldown", () => {
  const g = game("sword");
  sterile(g);
  const p = g.player;
  g.hazards.push({
    x: p.x + 30, y: p.y, r: 90, delay: 0.3, life: 1, damage: 5,
    kind: "circle", clock: 0,
  });
  const t = g.spawn({ x: p.x + 120, y: p.y });
  assert.equal(g.dodge(), true);
  assert.equal(g.burstState.gauge, BURST_GAIN.parry);
  assert.ok(p.invincible >= 0.84, `invincible ${p.invincible}`);
  assert.ok(g.burstState.parryClock > 0);
  assert.ok(g.events.some((e) => e.type === "parry"));
  assert.ok(
    g.projectiles.some((s) => s.forceCrit && s.pierce === 6),
    "sword counter shot fired",
  );
  // cooldown blocks a second parry right away.
  g.dodgeCooldown = 0;
  g.dodgeCharges = 1;
  g.dodge();
  assert.equal(g.burstState.parryClock > 0, true);
  assert.equal(g.burstState.gauge, BURST_GAIN.parry, "no second parry gain");
});

test("dodge with no threat does not parry", () => {
  const g = game("sword");
  sterile(g);
  assert.equal(g.dodge(), true);
  assert.equal(g.burstState.gauge, 0);
  assert.equal(g.burstState.parryClock, 0);
  assert.ok(!g.events.some((e) => e.type === "parry"));
});

test("parryThreat senses telegraphed hazards, incoming enemy shots and windup melee", () => {
  const p = { x: 0, y: 0 };
  assert.equal(
    parryThreat(p, [{ x: 20, y: 0, r: 60, delay: 0.3, kind: "circle" }], [], []),
    true,
  );
  assert.equal(
    parryThreat(p, [{ x: 20, y: 0, r: 60, delay: 0.9, kind: "circle" }], [], []),
    false,
    "telegraph too far out",
  );
  const shot = {
    owner: "enemy", x: 100, y: 0, angle: Math.PI, speed: 500,
    life: 2, width: 10,
  };
  assert.equal(parryThreat(p, [], [shot], []), true, "shot lands in window");
  const slow = { ...shot, x: 400, speed: 100 };
  assert.equal(parryThreat(p, [], [slow], []), false);
  assert.equal(
    parryThreat(p, [], [], [{ x: 30, y: 0, hp: 5, windup: 0.4, radius: 18 }]),
    true,
  );
  assert.equal(
    parryThreat(p, [], [], [{ x: 200, y: 0, hp: 5, windup: 0.4, radius: 18 }]),
    false,
  );
});

test("camp and farming runs have no burst state and unleash refuses", () => {
  const camp = game("sword", 0);
  camp.enter(0, { camp: true });
  assert.equal(camp.burstState, null);
  assert.equal(camp.unleash(), false);
  const farm = game("sword", 1);
  farm.enter(1, { farming: true });
  assert.equal(farm.burstState, null);
  assert.equal(farm.unleash(), false);
});

test("burst gauge belongs to one run and does not survive a reload", () => {
  const g = game("sword");
  sterile(g);
  g.burstState.gauge = 63.5;
  const again = new Game(g.toSave(), seeded(391));
  again.start();
  assert.equal(again.inCamp, true);
  assert.equal(again.burstState, null);
  assert.ok(again.enter(1));
  assert.equal(again.burstState.gauge, 0);
});
