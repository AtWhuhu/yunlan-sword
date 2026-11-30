// Deterministic balance smoke-test using only movement, combat and paid progression actions.
// This is accelerated engine simulation, not evidence of human retention or UI usability.
import { Game } from "../src/engine.js";
import { seeded, range, clamp, canStand, pathTo } from "../src/world.js";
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
import { newProfile, breakthrough, trainSkill, claimAchievement } from "../src/profile.js";
import { ACHIEVEMENTS } from "../src/content.js";
import { beginFarming, settleOffline } from "../src/farming.js";
import { writeFile } from "node:fs/promises";
const role = process.argv[2] || "sword",
  seed = Number(process.argv[3] || 17339),
  g = new Game(null, seeded(seed));
g.selectedClass = role;
g.start();
const minutes = process.env.SIM_MINUTES ? Number(process.env.SIM_MINUTES) : 180;
let balance = g.profile.coins,
  earned = 0,
  spent = 0;
const openingBalance = balance;
Object.defineProperty(g.profile, "coins", {
  enumerable: true,
  get: () => balance,
  set: (next) => {
    earned += Math.max(0, next - balance);
    spent += Math.max(0, balance - next);
    balance = next;
  },
});
let route = [],
  routeKey = "",
  routeWorld = null,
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
  for (const slot of (process.env.SIM_MINUTES ? SLOTS : ["weapon"])) {
    const item = p.inventory.find((i) => i.uid === p.equipped[slot]);
    if (item)
      for (let n = 0; n < (slot === "weapon" ? 4 : 1); n++)
        if (forgeEquipment(p, item.uid).error) break;
  }
  for (let n = 0; n < 8 && p.potions < 15 && p.coins >= 80; n++) {
    p.coins -= 80;
    p.potions += 3;
  }
  g.refreshStats(true);
}
function go(target, radius = 48, force = false) {
  if (range(g.player, target) < radius) {
    g.setMove(0, 0);
    return;
  }
  const key = Math.round(target.x / 70) + ":" + Math.round(target.y / 70);
  if (routeWorld !== g.world || routeKey !== key || !route.length || force) {
    routeWorld = g.world;
    routeKey = key;
    route = pathTo(g.world, g.player, target);
  }
  while (route.length && range(g.player, route[0]) < 25) route.shift();
  const next = route[0] || target,
    a = Math.atan2(next.y - g.player.y, next.x - g.player.x);
  g.setMove(Math.cos(a), Math.sin(a));
}
for (let frame = 0; frame < 20 * 60 * minutes; frame++) {
  if (g.boonOffer) {
    g.chooseBoon(0);
    continue;
  }
  g.unleash();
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
      coins: balance,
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
      if (target.activated)
        target =
          g.enemies
            .filter((e) => e.hp > 0 && e.goalId === target.id)
            .sort((a, b) => range(a, g.player) - range(b, g.player))[0] ||
          target;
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
      `Stage ${g.stageId} stalled: ${JSON.stringify({ p: g.player, objective: g.objective(), enemies: g.enemies.map((e) => ({ x: e.x, y: e.y, goalId: e.goalId, hp: e.hp, skin: e.skin })), stuck })}`,
    );
}
const report = {
  role,
  seed,
  completed: results.length,
  minutes: +(totalTime / 60).toFixed(1),
  deaths: g.profile.stats.deaths,
  retries: results.reduce((n, r) => n + r.deaths, 0),
  finalPower: g.stats.power,
  finalRealm: g.profile.realm,
  kills: g.profile.stats.kills,
  stones: { opening: openingBalance, earned, spent, closing: balance },
  stages: results,
};
console.log(JSON.stringify(report));
if (process.argv[4])
  await writeFile(process.argv[4], JSON.stringify(report, null, 2));
if (!process.env.SIM_MINUTES && results.length !== 48) process.exitCode = 1;

if (process.env.SIM_MINUTES) {
  const p = newProfile(role, seeded(seed));
  p.completed = [0, 1];
  p.unlocked = 2;
  p.coins = 30000;
  const opening = p.coins;
  let earned = 0, spent = 0, kills = 0;
  for (let start = 0; start < minutes * 60; start += 900) {
    const seconds = Math.min(900, minutes * 60 - start);
    const now = 1e6 + start * 1000 + seed;
    const { error } = beginFarming(p, { power: 900, hp: 1000, def: 100 },
      { kind: "offline", stageId: 0, budget: 3000, seconds }, now);
    if (error) throw Error(error);
    const run = settleOffline(p, now + seconds * 1000);
    earned += run.earned;
    spent += run.spent;
    kills += run.kills;
  }
  console.log(JSON.stringify({
    offlineMinutes: minutes, kills, cultivation: p.cultivation, ore: p.ore,
    stones: { opening, earned, spent, closing: p.coins },
  }));
}
