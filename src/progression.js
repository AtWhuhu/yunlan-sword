// 存档 v4 局外系统：只保留问剑塔。飞剑、藏录、铭套、洗炼、经脉、
// 每日试炼、称号与材料（feathers/ink/setDust/washSand/tokens）已全部移除。
import { growthLevel } from "./growth.js";
import {
  towerFloorCap,
  regionGearTierCap,
  unlockedRegion,
} from "./progression-caps.js";
import { LATE_SYSTEMS } from "./late-content.js";
const int = (v, max = 999999) =>
  Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0;
export function newProgression() {
  return {
    // best 已通关最高层；claimed 首通已结算层；dailyBonusDay 当日翻倍已用日序
    tower: { best: 0, claimed: [], dailyBonusDay: -1 },
  };
}
export function progressionUnlocked(p, id) {
  const s = LATE_SYSTEMS.find((s) => s.id === id);
  return !!s && growthLevel(p) >= s.level;
}
export function cleanProgression(raw, p) {
  const q = newProgression();
  if (raw && typeof raw === "object") {
    const cap = p ? towerFloorCap(p) : 30;
    q.tower.best = Math.min(int(raw.tower?.best, 30), Math.max(0, cap));
    q.tower.claimed = Array.from(
      new Set(
        (Array.isArray(raw.tower?.claimed) ? raw.tower.claimed : []).filter(
          (f) => Number.isInteger(f) && f >= 1 && f <= q.tower.best,
        ),
      ),
    );
    q.tower.dailyBonusDay = Number.isInteger(raw.tower?.dailyBonusDay)
      ? Math.max(-1, Math.min(1e8, raw.tower.dailyBonusDay))
      : -1;
  }
  return q;
}
export function withProgression(p, b = {}) {
  // 已无局外加成系统；接口保留供 profile.characterStats 聚合用。
  return b;
}
// 问剑塔：通关 1-8 开放，每层 60 秒，逐层开荒。
export function towerUnlocked(p) {
  return !!p && p.completed.includes(7);
}
// 北京时区日序（与旧 trialDay 同算法）。
export function towerDay(now = Date.now()) {
  return Math.floor((now + 8 * 3600e3) / 86400e3);
}
// 每层首通奖励：玄铁随层数增长；灵晶色按境轮换（与主线同表）、
// 品阶随层数提升、枚数按 1 + 层/10；每 5 层额外掉一件本境顶品装备。
export const TOWER_GEM_TYPES = Object.freeze([
  "ruby",
  "jade",
  "amber",
  "moon",
  "ruby",
  "jade",
]);
export function towerFloorRewards(floor, p) {
  const region = p ? unlockedRegion(p) : 0,
    type = TOWER_GEM_TYPES[Math.min(5, region)],
    rank = Math.min(5, 1 + Math.floor(floor / 8));
  return {
    ore: 2 + floor,
    cultivation: 80 + floor * 15,
    gems: { [`${type}:${rank}`]: 1 + Math.floor(floor / 10) },
    gear: floor % 5 === 0,
  };
}
// 塔层可达性：须已开放、未越本境封顶、且至多挑战 best+1。
export function towerError(p, floor) {
  if (!towerUnlocked(p)) return "通关 1-8 后开放问剑塔";
  const cap = towerFloorCap(p);
  if (!Number.isInteger(floor) || floor < 1 || floor > 30)
    return "须逐层通关，最高三十层";
  if (floor > cap)
    return `当前境问剑塔开放至第 ${cap} 层，开荒后续秘境可继续登塔`;
  if (floor > p.progression.tower.best + 1) return "须逐层通关，最高三十层";
  return null;
}
// 仅此一处结算：首通 best+1 记 best/claimed 并发 towerFloorRewards；
// 重复层无奖励；当日首次挑战当前最高层（dailyBonusDay 未用）奖励翻倍。
export function claimTowerFloor(p, floor, now = Date.now()) {
  const error = towerError(p, floor);
  if (error) return { error };
  const t = p.progression.tower,
    fresh = floor === t.best + 1 && !t.claimed.includes(floor),
    doubled = t.dailyBonusDay !== towerDay(now) && floor === t.best + 1;
  let rewards = {};
  if (fresh) {
    rewards = towerFloorRewards(floor, p);
    if (doubled) {
      rewards = {
        ...rewards,
        ore: rewards.ore * 2,
        cultivation: rewards.cultivation * 2,
        gems: Object.fromEntries(
          Object.entries(rewards.gems).map(([k, n]) => [k, n * 2]),
        ),
      };
      t.dailyBonusDay = towerDay(now);
    }
    p.ore += rewards.ore;
    p.cultivation += rewards.cultivation;
    for (const [k, n] of Object.entries(rewards.gems))
      p.gems[k] = (p.gems[k] || 0) + n;
    t.best = floor;
    t.claimed.push(floor);
  }
  return { ok: true, fresh, doubled, rewards };
}
// gear 层建议用 makeItem(p, random, floor - 1, { boss: true, guaranteedTop: true })
// 生成，品级由 towerFloorRewards 的产出方再按 regionGearTierCap 检查。
export function towerGearTier(p) {
  return regionGearTierCap(p ? unlockedRegion(p) : 0);
}
