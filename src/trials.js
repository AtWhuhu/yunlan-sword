import { DAILY_TRIALS } from "./late-content.js";
import { progressionUnlocked } from "./progression.js";
import { towerFloorCap } from "./progression-caps.js";
const owns = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
export const trialDay = (now = Date.now()) =>
  Math.floor((now + 8 * 3600e3) / 86400e3);
export function trialError(p, kind, id, now = Date.now()) {
  if (!progressionUnlocked(p, "trials")) return "历练24级开放";
  if (kind === "tower") {
    const cap = towerFloorCap(p);
    if (
      Number.isInteger(id) &&
      id > cap &&
      id <= 30 &&
      id <= p.progression.tower.best + 1
    ) {
      return `当前境引阙塔开放至第 ${cap} 层，开荒后续秘境可继续登塔`;
    }
    return Number.isInteger(id) &&
      id >= 1 &&
      id <= Math.min(cap, p.progression.tower.best + 1)
      ? null
      : "须逐层通关，最高三十层";
  }
  if (kind !== "daily" || !owns(DAILY_TRIALS, id)) return "未找到这道秘境";
  const day = trialDay(now),
    daily = p.progression.daily;
  if (day < daily.maxDay) return "时钟早于上次秘境日期，请校准后再来";
  return daily.claims[day]?.includes(id) ? "此秘境今日已领取，明日再来" : null;
}
function advanceDay(q, day) {
  if (day > q.maxDay) q.maxDay = day;
  for (const key of Object.keys(q.claims))
    if (+key < q.maxDay - 2) delete q.claims[key];
}
export function newChallenge(p, kind, id, now = Date.now()) {
  const error = trialError(p, kind, id, now);
  if (error) return { error };
  return {
    kind,
    id,
    day: trialDay(now),
    wave: 0,
    clock: 2.5,
    finished: false,
    claimed: false,
    rewarded: false,
    returnStage: p.stage || 0,
  };
}
export function recordChallengeStart(p, c) {
  if (c.kind === "daily") advanceDay(p.progression.daily, c.day);
}
export function cleanChallenge(raw, p) {
  if (!raw || !progressionUnlocked(p, "trials")) return null;
  if (
    raw.kind === "daily"
      ? !owns(DAILY_TRIALS, raw.id)
      : raw.kind !== "tower" ||
        !Number.isInteger(raw.id) ||
        raw.id < 1 ||
        raw.id > Math.min(30, p.progression.tower.best + 1)
  )
    return null;
  if (
    !Number.isInteger(raw.day) ||
    raw.day < 0 ||
    !Number.isInteger(raw.wave) ||
    raw.wave < 0 ||
    raw.wave > 3
  )
    return null;
  return {
    kind: raw.kind,
    id: raw.id,
    day: raw.day,
    wave: raw.wave,
    clock: Number.isFinite(raw.clock)
      ? Math.min(5, Math.max(0, raw.clock))
      : 2.5,
    finished: raw.finished === true,
    claimed: raw.claimed === true,
    rewarded: raw.rewarded === true,
    returnStage: Number.isInteger(raw.returnStage)
      ? Math.min(p.unlocked, Math.max(0, raw.returnStage))
      : 0,
  };
}
export function challengeName(c) {
  return c.kind === "daily" ? DAILY_TRIALS[c.id].name : `引阙塔 · 第${c.id}层`;
}
export function trialRewards(c) {
  return c.kind === "daily"
    ? { ...DAILY_TRIALS[c.id].rewards, ore: 20, cultivation: 150 }
    : {
        feathers: 2 + (c.id % 3),
        ink: 2 + Math.floor(c.id / 5),
        setDust: 1 + (c.id % 2),
        washSand: 2,
        tokens: 2 + (c.id % 5 === 0 ? 2 : 0),
        cultivation: 80 + c.id * 15,
      };
}
export function claimChallenge(p, c, now = Date.now()) {
  if (!cleanChallenge(c, p) || !c.finished || c.wave !== 3 || c.claimed)
    return { error: "试炼未完成或已经结算" };
  let fresh = false;
  if (c.kind === "daily") {
    const d = p.progression.daily,
      day = trialDay(now);
    if (day < d.maxDay || c.day > day || c.day < Math.max(day, d.maxDay) - 2)
      return { error: "试炼日期已过期或时钟有变，请重新入境" };
    advanceDay(d, day);
    d.claims[c.day] ||= [];
    fresh = !d.claims[c.day].includes(c.id);
    if (fresh) d.claims[c.day].push(c.id);
  } else {
    const t = p.progression.tower;
    fresh = c.id === t.best + 1;
    if (fresh) {
      t.best = c.id;
      t.claimed.push(c.id);
    }
  }
  const rewards = fresh ? trialRewards(c) : {};
  for (const [k, n] of Object.entries(rewards))
    if (k in p.progression) p.progression[k] += n;
    else p[k] += n;
  c.claimed = true;
  c.rewarded = fresh;
  return { ok: true, rewards, practice: !fresh };
}
