// tower module: per-floor 60 second challenge lifecycle, rewards are
// arbitrated in progression.js via towerUnlocked/towerFloorCap/claimTowerFloor.
import { towerFloorCap } from "./progression-caps.js";
// namespace import keeps loading safe while p2-meta is mid-rewrite
import * as progression from "./progression.js";

export const TOWER_LIMIT = 60;

const metaTowerUnlocked =
  typeof progression.towerUnlocked === "function"
    ? progression.towerUnlocked
    : null;
const metaClaimTowerFloor =
  typeof progression.claimTowerFloor === "function"
    ? progression.claimTowerFloor
    : null;

// fallback rule before p2-meta lands: clearing stage 1-8 opens the tower
function unlocked(p) {
  if (typeof metaTowerUnlocked === "function") return metaTowerUnlocked(p);
  return (p?.completed || []).includes(7);
}

export function towerOpen(p) {
  return unlocked(p) && towerFloorCap(p) > 0;
}

export function towerError(p, floor) {
  if (!unlocked(p)) return "通关 1-8 后开放问剑塔";
  const cap = towerFloorCap(p);
  if (cap <= 0) return "开荒碧篁幽林后开放问剑塔";
  const best = Math.max(0, p?.progression?.tower?.best || 0);
  if (!Number.isInteger(floor) || floor < 1 || floor > 30)
    return "须逐层通关，最高三十层";
  if (floor > cap)
    return `当前境问剑塔开放至第 ${cap} 层，开荒后续秘境可继续登塔`;
  return floor <= best + 1 ? null : "须逐层通关，最高三十层";
}

export function newChallenge(p, kind, id, now = Date.now()) {
  if (kind !== "tower") return { error: "问剑塔之外已无秘境" };
  const error = towerError(p, id);
  if (error) return { error };
  return {
    kind: "tower",
    id,
    day: Math.floor((now + 8 * 3600e3) / 86400e3),
    wave: 0,
    clock: 2.5,
    time: 0,
    finished: false,
    timeout: false,
    claimed: false,
    rewarded: false,
    returnStage: p.stage || 0,
  };
}

export function recordChallengeStart(p, c) {
  // daily doubling is judged at settlement time, not at entry
}

export function cleanChallenge(raw, p) {
  if (!raw || !towerOpen(p)) return null;
  if (
    raw.kind !== "tower" ||
    !Number.isInteger(raw.id) ||
    raw.id < 1 ||
    raw.id > Math.min(30, towerFloorCap(p), (p?.progression?.tower?.best || 0) + 1)
  )
    return null;
  if (!Number.isInteger(raw.wave) || raw.wave < 0 || raw.wave > 3) return null;
  return {
    kind: "tower",
    id: raw.id,
    day: Number.isInteger(raw.day) ? Math.max(0, raw.day) : 0,
    wave: raw.wave,
    clock: Number.isFinite(raw.clock)
      ? Math.min(5, Math.max(0, raw.clock))
      : 2.5,
    time: Number.isFinite(raw.time) ? Math.max(0, raw.time) : 0,
    finished: raw.finished === true,
    timeout: raw.timeout === true,
    claimed: raw.claimed === true,
    rewarded: raw.rewarded === true,
    returnStage: Number.isInteger(raw.returnStage)
      ? Math.min(p.unlocked, Math.max(0, raw.returnStage))
      : 0,
  };
}

export function challengeName(c) {
  return `问剑塔 · 第${c.id}层`;
}

// settlement: claimTowerFloor already credits ore/cultivation/gems, so this
// layer never double-pays; gear floors are dropped by the engine
export function claimChallenge(p, c, now = Date.now()) {
  if (!cleanChallenge(c, p) || !c.finished || c.claimed)
    return { error: "试炼未完成或已经结算" };
  let result;
  if (typeof metaClaimTowerFloor === "function") {
    result = metaClaimTowerFloor(p, c.id, now);
  } else {
    const t = p.progression.tower,
      day = Math.floor((now + 8 * 3600e3) / 86400e3),
      fresh = c.id === t.best + 1 && !t.claimed.includes(c.id),
      doubled = t.dailyBonusDay !== day && c.id === t.best + 1;
    let rewards = {};
    if (fresh) {
      const rank = Math.min(5, 1 + Math.floor(c.id / 8)),
        mult = doubled ? 2 : 1;
      rewards = {
        ore: (2 + c.id) * mult,
        cultivation: (80 + c.id * 15) * mult,
        gems: { [`ruby:${rank}`]: (1 + Math.floor(c.id / 10)) * mult },
        gear: c.id % 5 === 0,
      };
      if (doubled) t.dailyBonusDay = day;
      p.ore += rewards.ore;
      p.cultivation += rewards.cultivation;
      for (const [key, n] of Object.entries(rewards.gems))
        p.gems[key] = (p.gems[key] || 0) + n;
      t.best = c.id;
      t.claimed.push(c.id);
    }
    result = { ok: true, fresh, doubled, rewards };
  }
  if (result.error) return result;
  c.claimed = true;
  c.rewarded = !!result.fresh;
  return { ok: true, ...result };
}
