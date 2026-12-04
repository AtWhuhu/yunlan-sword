// Deterministic per-stage timing simulation for the 90-second short runs.
// Each stage is played with a character built to that stage's recommended power,
// auto-hunt + auto-skills on, the first boon card picked, and hazards side-stepped.
// This is accelerated engine simulation, not evidence of human feel or UI usability.
// Usage: node scripts/playthrough.mjs [role|all] [seed] [out.json] [powerScale]
import { Game, STAGES } from "../src/engine.js";
import { seeded, range } from "../src/world.js";
import { SLOTS, makeItem } from "../src/equipment.js";
import { newProfile, characterStats } from "../src/profile.js";
import { recommendedPower } from "../src/combat-balance.js";
import { realmCap, regionGearTierCap } from "../src/progression-caps.js";
import { writeFile } from "node:fs/promises";

const roleArg = process.argv[2] || "sword",
  seed = Number(process.argv[3] || 17339),
  out = process.argv[4],
  scale = Number(process.argv[5] || 1);
const roles = roleArg === "all" ? ["sword", "thunder", "spear"] : [roleArg];

// Builds a profile whose character power sits as close as possible to the target.
function buildProfile(role, stage, target, random = seeded(seed + stage.id)) {
  const p = newProfile(role, random);
  for (let i = 0; i < stage.id; i++) {
    p.completed.push(i);
    p.stars[i] = 3;
  }
  p.unlocked = stage.id;
  p.stage = stage.id;
  p.starterWeaponPending = false;
  p.realm = realmCap(p);
  const skill = Math.min(5, 1 + stage.region);
  p.skillLevels[role] = [skill, skill, p.realm >= 1 ? skill : 0];
  p.settings.autoHunt = true;
  p.settings.autoSkills = true;
  const dress = (tier, level) => {
    p.inventory = [];
    p.equipped = {};
    for (const slot of SLOTS) {
      const item = makeItem(p, seeded(seed * 31 + stage.id * 7 + slot.length), stage.id, { tier, slot, level });
      p.inventory.push(item);
      p.equipped[slot] = item.uid;
    }
    return characterStats(p).power;
  };
  let best = null;
  for (let tier = regionGearTierCap(stage.region); tier >= 0 && !best; tier--) {
    let lo = 1, hi = 99;
    if (dress(tier, lo) > target) continue;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (dress(tier, mid) <= target) lo = mid;
      else hi = mid - 1;
    }
    best = { tier, level: lo };
  }
  best ||= { tier: 0, level: 1 };
  dress(best.tier, best.level);
  // 等级封顶后仍不足时，按部位轮流淬炼补足（锻造是推荐武力表的主要来源）。
  for (let n = 0; n < 12 * SLOTS.length && characterStats(p).power < target * 0.97; n++) {
    const item = p.inventory[n % SLOTS.length];
    item.forge = Math.min(12, (item.forge || 0) + 1);
  }
  return p;
}

function playStage(role, stage) {
  const target = Math.round(recommendedPower(stage) * scale);
  const p = buildProfile(role, stage, target);
  const g = new Game(p, seeded(seed + stage.id * 13));
  g.start();
  if (!g.enter(stage.id, { freeEntry: true })) throw Error(`cannot enter ${stage.id}`);
  for (let frame = 0; frame < 20 * 140 && g.mode === "playing"; frame++) {
    if (g.boonOffer) g.chooseBoon(0);
    const danger = g.hazards.find(
      (h) => h.delay < 0.7 && h.life > 0 && h.kind !== "charge" && range(h, g.player) < h.r + 20,
    );
    if (danger) {
      let dx = g.player.x - danger.x, dy = g.player.y - danger.y;
      if (Math.hypot(dx, dy) < 5) { dx = 1; dy = 0.4; }
      const d = Math.hypot(dx, dy);
      g.setMove(dx / d, dy / d);
      g.dodge();
    } else if (Math.hypot(g.move.x, g.move.y) > 0) g.setMove(0, 0);
    g.update(0.05);
    g.events.length = 0;
  }
  const m = g.mission;
  return {
    role,
    stage: stage.id,
    title: stage.title,
    type: stage.type,
    target: stage.target,
    power: g.stats.power,
    recommended: target,
    result: m.finished ? "win" : m.failReason || g.mode,
    seconds: +m.clock.toFixed(1),
    kills: m.kills,
    hp: +(g.player.hp / g.stats.hp).toFixed(2),
    stars: m.stars,
    boons: g.runBoons?.offers || 0,
  };
}

const results = [];
for (const role of roles)
  for (const stage of STAGES) {
    const r = playStage(role, stage);
    results.push(r);
    console.log(
      `${r.role.padEnd(7)} ${r.title.padEnd(12)} ${r.type.padEnd(5)} 武力${String(r.power).padStart(6)}/${String(r.recommended).padStart(6)} ` +
        `${r.result.padEnd(7)} ${String(r.seconds).padStart(5)}s 斩${String(r.kills).padStart(3)}/${r.type === "clear" ? r.target : "-"} 血${r.hp} ★${r.stars} 玉简${r.boons}`,
    );
  }
const clears = results.filter((r) => r.type === "clear");
const summary = {
  seed,
  scale,
  stages: results.length,
  wins: results.filter((r) => r.result === "win").length,
  clear: {
    count: clears.length,
    wins: clears.filter((r) => r.result === "win").length,
    inWindow: clears.filter((r) => r.result === "win" && r.seconds >= 60 && r.seconds <= 90).length,
    under60: clears.filter((r) => r.result === "win" && r.seconds < 60).length,
    avgSeconds: +(clears.reduce((n, r) => n + r.seconds, 0) / Math.max(1, clears.length)).toFixed(1),
  },
  failures: results.filter((r) => r.result !== "win").map((r) => `${r.role} ${r.title} ${r.result}`),
};
console.log(JSON.stringify(summary));
if (out) await writeFile(out, JSON.stringify({ summary, results }, null, 2));
