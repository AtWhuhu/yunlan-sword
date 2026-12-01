// Fixed encounter tables, never scaled to the player's current equipment.
// Outgearing old maps remains useful; fresh maps should not be basic-hit fodder.
export const COMBAT_BALANCE_VERSION = 4;
export const NORMAL_VITALITY_FACTOR = 0.48;
export const REGION_HP_MULT = Object.freeze([1, 1.5, 2.0, 2.8, 3.8, 4.6]);
export const REGION_DMG_MULT = Object.freeze([1, 2.6, 4.8, 8.2, 13.5, 19.0]);
export const REGION_BOSS_HP_MULT = Object.freeze([1, 1.25, 1.75, 2.5, 3.6, 4.5]);
export const EQUIPMENT_DROP_RATES = Object.freeze({normal:.085,elite:.65,boss:1});
export const equipmentDropChance = e => EQUIPMENT_DROP_RATES[e.boss?"boss":e.elite?"elite":"normal"];
// 挂机保持旧收益曲线。
export const FARMING_DROP_RATES = Object.freeze({normal:.025,elite:.18,boss:1});
export const farmingDropChance = e => FARMING_DROP_RATES[e.boss?"boss":e.elite?"elite":"normal"];
export const BOSS_EQUIPMENT_DROPS = 2;
export const CACHE_WAVES = 2;
export const CACHE_WAVE_INTERVAL = 3.5;
export const FIRST_ALTAR_STAGE = 1;
const FIRST_REGION_POWER = [300, 350, 550, 750, 780, 780, 950, 1450];
export const recommendedPower = stage => FIRST_REGION_POWER[stage.id] ?? stage.power;
export const isUnderpowered = (power, stage, cleared = false) =>
  power < recommendedPower(stage) * (cleared ? 0.75 : 1);
export const BOSS_TECHNIQUES = ["地脉震裂", "毒阵伏地", "寒翎扇射", "烬甲冲阵", "金羽环射", "玄潮卷浪"];
export const altarHoldTime = stage => stage.id === FIRST_ALTAR_STAGE ? 10 : 13;
export function enemyVitality(stage, enemy = {}, version = COMBAT_BALANCE_VERSION) {
  const s = stage.id, region = stage.region;
  if (enemy.boss) {
    const bossMult = version === true || version === 1 ? 1 : REGION_BOSS_HP_MULT[region];
    return Math.round((5800 + s * 330) * (1 + region * 0.36) * 3.5 * (region === 0 ? 0.55 : region === 1 ? 0.8 : 1) * bossMult);
  }
  if (version === 1 || version === true)
    return Math.round((44 + s * 8) * (1 + region * 0.2) * (enemy.elite ? 24 : 1));
  const vitality = s === FIRST_ALTAR_STAGE && version >= 3 ? 138 : 125 + s * 38;
  const regionHpMult = !enemy.trial && version >= 4 ? REGION_HP_MULT[region] : 1;
  return Math.round(vitality * (1 + region * 0.42) * (enemy.elite ? 12 : version >= 4 && !enemy.trial ? NORMAL_VITALITY_FACTOR : 1) * regionHpMult);
}
export const normalEnemyDamage = (stage, trial = false) =>
  (15 + stage.id * (stage.id === FIRST_ALTAR_STAGE ? 0.8 : 2.8)) *
  (1 + stage.region * 0.2) *
  (trial ? 1 : (stage.id === 0 ? 0.33 : 0.42) * REGION_DMG_MULT[stage.region]);
