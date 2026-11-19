// Deterministic balance smoke-test using only movement, combat and paid progression actions.
// This is accelerated engine simulation, not evidence of human retention or UI usability.
import { Game } from "../src/engine.js";
import { seeded, range, clamp, canStand } from "../src/world.js";
import {
  SLOTS,
  equipped,
  itemPower,
  forgeEquipment,
  mergeCandidates,
  mergeEquipment,
  socketEquipment,
  salvageEquipment,
  mergeGem,
} from "../src/equipment.js";
import { breakthrough, trainSkill, claimAchievement } from "../src/profile.js";
import { ACHIEVEMENTS } from "../src/content.js";
import { writeFile } from "node:fs/promises";
const role = process.argv[2] || "sword",
  seed = Number(process.argv[3] || 17339),
  g = new Game(null, seeded(seed));
g.selectedClass = role;
g.start();
let route = [],
  routeKey = "",
  routeWorld = null,
  tiles = null,
  totalTime = 0,
  attempts = 0,
  lastX = 0,
  lastY = 0,
  stuck = 0;
const results = [];
function upgrade() {
  const p = g.profile;
  for (const a of ACHIEVEMENTS) claimAchievement(p, a.id);
  g.equipBest();
  for (let n = 0; n < 12; n++) {
    const group = mergeCandidates(p).find(
      (r) => r.count >= 3 && p.coins >= 35 * (r.items[0].tier + 1),
    );
    if (!group) break;
    mergeEquipment(
      p,
      group.items.slice(0, 3).map((i) => i.uid),
    );
    g.equipBest();
  }
  for (const i of [...p.inventory])
    if (!equipped(p, i.uid) && i.tier <= 1 && i.forge === 0)
      salvageEquipment(p, i.uid);
  while (!breakthrough(p).error) {}
  for (const i of [0, 1, 2]) {
    for (let n = 0; n < 2; n++) if (trainSkill(p, i).error) break;
  }
  for (const key of Object.keys(p.gems))
    while ((p.gems[key] || 0) >= 3 && +key.split(":")[1] < 5) mergeGem(p, key);
  const gems = Object.keys(p.gems).sort(
    (a, b) => +b.split(":")[1] - +a.split(":")[1],
  );
  for (const slot of SLOTS) {
    const item = p.inventory.find((i) => i.uid === p.equipped[slot]);
    if (!item) continue;
    for (const key of gems)
      while (p.gems[key] > 0 && !socketEquipment(p, item.uid, key).error) {}
  }
  const weapon = p.inventory.find((i) => i.uid === p.equipped.weapon);
  if (weapon)
    for (let n = 0; n < 4; n++) if (forgeEquipment(p, weapon.uid).error) break;
  for (let n = 0; n < 8 && p.potions < 15 && p.coins >= 80; n++) {
    p.coins -= 80;
    p.potions += 3;
  }
  g.refreshStats(true);
}
function prepareGrid() {
  if (routeWorld === g.world) return;
  routeWorld = g.world;
  route = [];
  routeKey = "";
  tiles = new Uint8Array(51 * 51);
  for (let y = 0; y < 51; y++)
    for (let x = 0; x < 51; x++) {
      const px = x * 50 - 1250,
        py = y * 50 - 1250;
      tiles[y * 51 + x] = g.world.props.some(
        (p) => Math.hypot(px - p.x, py - p.y) < p.radius + 28,
      )
        ? 1
        : 0;
    }
}
function go(target, radius = 48, force = false) {
  prepareGrid();
  if (range(g.player, target) < radius) {
    g.setMove(0, 0);
    return;
  }
  const gx = clamp(Math.round((target.x + 1250) / 50), 0, 50),
    gy = clamp(Math.round((target.y + 1250) / 50), 0, 50),
    key = `${gx}:${gy}`;
  if (routeKey !== key || !route.length || force) {
    routeKey = key;
    const sx = clamp(Math.round((g.player.x + 1250) / 50), 0, 50),
      sy = clamp(Math.round((g.player.y + 1250) / 50), 0, 50),
      start = sy * 51 + sx;
    const queue = [start],
      previous = new Int32Array(2601).fill(-1);
    previous[start] = start;
    let found = -1;
    for (let n = 0; n < queue.length; n++) {
      const index = queue[n],
        x = index % 51,
        y = Math.floor(index / 51);
      if (Math.abs(gx - x) + Math.abs(gy - y) <= 1 && !tiles[index]) {
        found = index;
        break;
      }
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1],
      ]) {
        const xx = x + dx,
          yy = y + dy,
          next = yy * 51 + xx;
        if (
          xx < 0 ||
          xx > 50 ||
          yy < 0 ||
          yy > 50 ||
          tiles[next] ||
          previous[next] >= 0
        )
          continue;
        if (dx && dy && (tiles[y * 51 + xx] || tiles[yy * 51 + x])) continue;
        previous[next] = index;
        queue.push(next);
      }
    }
    route = [];
    if (found >= 0) {
      for (let index = found; index !== start; index = previous[index])
        route.push({
          x: (index % 51) * 50 - 1250,
          y: Math.floor(index / 51) * 50 - 1250,
        });
      route.reverse();
    }
  }
  while (route.length && range(g.player, route[0]) < 30) route.shift();
  const next = route[0] || target,
    d = range(g.player, next),
    a = Math.atan2(next.y - g.player.y, next.x - g.player.x);
  // Recover if a combat dash left the player between conservative grid cells.
  let chosen = a;
  for (const delta of [
    0,
    0.4,
    -0.4,
    0.8,
    -0.8,
    1.2,
    -1.2,
    1.7,
    -1.7,
    2.3,
    -2.3,
    Math.PI,
  ]) {
    const angle = a + delta;
    if (
      [14, 32, 48].every((step) =>
        canStand(
          g.world,
          g.player.x + Math.cos(angle) * step,
          g.player.y + Math.sin(angle) * step,
        ),
      )
    ) {
      chosen = angle;
      break;
    }
  }
  g.setMove(Math.cos(chosen), Math.sin(chosen));
}
for (let frame = 0; frame < 20 * 60 * 180; frame++) {
  if (g.mode === "dead") {
    attempts++;
    console.error(
      `retry stage ${g.stageId} after ${g.mission.time.toFixed(1)}s`,
    );
    if (attempts > 3)
      throw Error(`Balance run repeatedly died at stage ${g.stageId}`);
    upgrade();
    g.enter(g.stageId);
    routeWorld = null;
  }
  if (g.mode === "victory") {
    const entry = {
      stage: g.stageId,
      name: g.stage.name,
      type: g.stage.type,
      seconds: +g.mission.time.toFixed(1),
      kills: g.mission.kills,
      power: g.stats.power,
      hp: Math.round(g.player.hp),
      potions: g.profile.potions,
      deaths: attempts,
    };
    results.push(entry);
    console.log(JSON.stringify(entry));
    g.claimVictory();
    upgrade();
    if (g.stageId === 47) break;
    if (!g.nextStage()) throw Error("Bag prevented progression");
    attempts = 0;
    routeWorld = null;
  }
  if (g.player.hp < g.stats.hp * 0.6) g.usePotion();
  const danger = g.hazards.find(
    (h) => h.delay < 0.7 && h.life > 0 && range(h, g.player) < h.r + 20,
  );
  if (danger && danger.kind !== "charge") {
    let dx = g.player.x - danger.x,
      dy = g.player.y - danger.y;
    if (Math.hypot(dx, dy) < 5) {
      dx = 1;
      dy = 0.4;
    }
    const d = Math.hypot(dx, dy);
    g.setMove(dx / d, dy / d);
    g.dodge();
    routeKey = "";
  } else if (g.stage.type === "boss" && g.enemies.some((e) => e.boss)) {
    const boss = g.enemies.find((e) => e.boss),
      a = Math.atan2(g.player.y - boss.y, g.player.x - boss.x) + 0.11;
    go({ x: boss.x + Math.cos(a) * 175, y: boss.y + Math.sin(a) * 175 }, 28);
  } else {
    const objective = g.objective();
    if (objective.target) {
      let target = objective.target;
      if (g.stage.type === "elite" && target.activated)
        target = g.enemies.find((e) => e.goalId === target.id) || target;
      go(
        target,
        g.stage.type === "escort" ? 90 : g.stage.type === "elite" ? 95 : 44,
        stuck > 2,
      );
    } else {
      const drop = g.drops
          .filter((d) => d.kind === "item" && range(d, g.player) < 450)
          .sort((a, b) => range(a, g.player) - range(b, g.player))[0],
        enemy = g.nearest(400);
      if (drop) go(drop, 30);
      else if (enemy) go(enemy, role === "spear" ? 80 : 150);
      else
        go(
          {
            x: Math.sin(g.visualTime * 0.18) * 200,
            y: 720 + Math.cos(g.visualTime * 0.18) * 100,
          },
          30,
        );
    }
  }
  for (const i of [1, 0, 2])
    if (
      g.profile.skillLevels[role][i] &&
      g.player.stamina > g.cls.skills[i].cost + 12
    )
      g.cast(i);
  g.update(0.05);
  g.events.length = 0;
  totalTime += 0.05;
  if (frame % 40 === 0) {
    const moved = Math.hypot(g.player.x - lastX, g.player.y - lastY);
    stuck = moved < 6 && Math.hypot(g.move.x, g.move.y) > 0.1 ? stuck + 2 : 0;
    lastX = g.player.x;
    lastY = g.player.y;
  }
  if (g.mission.time > 600)
    throw Error(
      `Stage ${g.stageId} stalled: ${JSON.stringify({ p: g.player, objective: g.objective(), stuck })}`,
    );
}
const report = {
  role,
  seed,
  completed: results.length,
  minutes: +(totalTime / 60).toFixed(1),
  deaths: g.profile.stats.deaths,
  finalPower: g.stats.power,
  finalRealm: g.profile.realm,
  kills: g.profile.stats.kills,
  stages: results,
};
console.log(JSON.stringify(report));
if (process.argv[4])
  await writeFile(process.argv[4], JSON.stringify(report, null, 2));
if (results.length !== 48) process.exitCode = 1;
