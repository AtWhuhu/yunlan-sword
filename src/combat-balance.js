// Fixed encounter tables, never scaled to the player's current equipment.
// Outgearing old maps remains useful; fresh maps should not be basic-hit fodder.
export const COMBAT_BALANCE_VERSION = 3;
export const EQUIPMENT_DROP_RATES = Object.freeze({normal:.025,elite:.18,boss:1});
export const equipmentDropChance = e => EQUIPMENT_DROP_RATES[e.boss?"boss":e.elite?"elite":"normal"];
export const FIRST_ALTAR_STAGE = 1;
export const BOSS_TECHNIQUES = ["地脉震裂", "毒阵伏地", "寒翎扇射", "烬甲冲阵", "金羽环射", "玄潮卷浪"];
export const altarHoldTime = stage => stage.id === FIRST_ALTAR_STAGE ? 16 : 24;
export function enemyVitality(stage, enemy = {}, version = COMBAT_BALANCE_VERSION) {
  const s=stage.id,region=stage.region;
  if(enemy.boss)return Math.round((5800+s*330)*(1+region*.36)*3.5*(region===0?.55:region===1?.8:1));
  if (version === 1 || version === true)
    return Math.round((44+s*8)*(1+region*.2)*(enemy.elite?24:1));
  const vitality = s === FIRST_ALTAR_STAGE && version >= 3 ? 138 : 125+s*38;
  return Math.round(vitality*(1+region*.42)*(enemy.elite?12:1));
}
export const normalEnemyDamage = stage =>
  (15 + stage.id * (stage.id === FIRST_ALTAR_STAGE ? 0.8 : 2.8)) * (1 + stage.region * 0.2);
