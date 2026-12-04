// 关卡星级：★ 通关；★★ 60 秒内通关（坚守关为结束时气血 ≥ 50%）；★★★ 全程未倒下。
export const BOSS_STAR_GATE = 16;
export const STAR_FAST_SECONDS = 60;
export const STAR_HOLD_HP = 0.5;
const STAGE_COUNT = 48, PER_REGION = 8;
export function cleanStars(raw, completed = []) {
  const out = {};
  if (raw && typeof raw === "object")
    for (const [key, value] of Object.entries(raw)) {
      const id = Number(key), n = Math.floor(Number(value));
      if (Number.isInteger(id) && id >= 0 && id < STAGE_COUNT && n > 0) out[id] = Math.min(3, n);
    }
  // 旧存档已通关的关卡至少记一星。
  for (const id of completed) if (Number.isInteger(id) && id >= 0 && id < STAGE_COUNT && !out[id]) out[id] = 1;
  return out;
}
export const stageStars = (profile, stageId) =>
  Math.max(0, Math.min(3, Math.floor(Number(profile?.stars?.[stageId]) || 0)));
export function regionStars(profile, region) {
  let total = 0;
  for (let i = 0; i < PER_REGION; i++) total += stageStars(profile, region * PER_REGION + i);
  return total;
}
export const bossUnlocked = (profile, region) => regionStars(profile, region) >= BOSS_STAR_GATE;
// flags: [通关, 60 秒内（坚守关为气血 ≥ 50%）, 未倒下]
export function starFlags({ type, clock = 0, hpRatio = 1, downed = false, won = true } = {}) {
  if (!won) return [false, false, false];
  return [true, type === "hold" ? hpRatio >= STAR_HOLD_HP : clock <= STAR_FAST_SECONDS, !downed];
}
export const countStars = (flags) => flags.filter(Boolean).length;
export function recordStars(profile, stageId, stars) {
  if (!profile.stars || typeof profile.stars !== "object") profile.stars = {};
  const best = Math.max(stageStars(profile, stageId), Math.min(3, Math.max(0, stars | 0)));
  if (best > 0) profile.stars[stageId] = best;
  return best;
}
