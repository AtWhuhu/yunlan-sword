// Fixed encounter tables, never scaled to the player's current equipment.
// Outgearing old maps remains useful; fresh maps should not be basic-hit fodder.
export const COMBAT_BALANCE_VERSION = 2;
export const EQUIPMENT_DROP_RATES = Object.freeze({normal:.025,elite:.18,boss:1});
export const equipmentDropChance = e => EQUIPMENT_DROP_RATES[e.boss?"boss":e.elite?"elite":"normal"];
export function enemyVitality(stage, enemy = {}, legacy = false) {
  const s=stage.id,region=stage.region;
  if(enemy.boss)return Math.round((5800+s*330)*(1+region*.36)*3.5*(region===0?.55:region===1?.8:1));
  return Math.round(legacy?(44+s*8)*(1+region*.2)*(enemy.elite?24:1)
    :(125+s*38)*(1+region*.42)*(enemy.elite?12:1));
}
