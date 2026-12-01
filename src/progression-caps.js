import { REALMS, REGIONS } from "./content.js";

// 装备品质名称（与 equipment.js 的 QUALITY 保持完全一致，避免循环依赖）
export const TIER_NAMES = Object.freeze([
  "凡品",
  "良品",
  "灵品",
  "玄品",
  "地品",
  "天品",
]);

// 各品质装备所需的最低修仙境界索引（0炼气 1筑基 2结丹 3元婴 4化神 5洞虚 6合道 7渡劫）
export const EQUIP_MIN_REALM = Object.freeze([0, 0, 1, 2, 3, 4]);

// 各修仙境界可佩戴的最高装备品质索引
export const REALM_EQUIP_TIER_CAP = Object.freeze([1, 2, 3, 4, 5, 5, 5, 5]);

// 六大地图区域允许产出与合成的最高装备品质索引
export const REGION_GEAR_TIER_CAP = Object.freeze([1, 2, 3, 4, 5, 5]);

// 六大地图区域允许突破的最高境界索引（五境默认洞虚5，通关5-4开放合道6，六境开放渡劫7）
export const REGION_REALM_CAP = Object.freeze([1, 2, 3, 4, 6, 7]);

// 各大境对应的外挂系统阶梯上限
export const FORGE_CAPS = Object.freeze([3, 5, 7, 9, 11, 12]);
export const GEM_RANK_CAPS = Object.freeze([2, 2, 3, 4, 5, 5]);
export const PET_LEVEL_CAPS = Object.freeze([4, 7, 10, 12, 14, 15]);
export const PET_STAR_CAPS = Object.freeze([1, 2, 3, 4, 5, 5]);
export const ARTIFACT_LEVEL_CAPS = Object.freeze([3, 4, 6, 7, 8, 9]);
export const FLIGHT_LEVEL_CAPS = Object.freeze([0, 3, 5, 7, 9, 10]);
export const TOWER_FLOOR_CAPS = Object.freeze([0, 0, 10, 18, 25, 30]);

/**
 * 计算玩家当前已开荒到达的最高大境索引（0..5）
 */
export function unlockedRegion(profile) {
  let maxStage = Number.isInteger(profile?.unlocked) ? profile.unlocked : 0;
  for (const s of profile?.completed || []) {
    if (s + 1 > maxStage) maxStage = s + 1;
  }
  return Math.max(0, Math.min(5, Math.floor(maxStage / 8)));
}

/**
 * 当前开荒进度下可突破的最高境界索引
 */
export function realmCap(profile) {
  const r = unlockedRegion(profile);
  if (r === 4) {
    const passedMid =
      (profile?.completed || []).includes(35) || (profile?.unlocked || 0) >= 36;
    return passedMid ? 6 : 5;
  }
  return REGION_REALM_CAP[r];
}

/**
 * 返回突破到目标境界所需的前置开荒提示
 */
export function realmUnlockRequirement(targetRealm) {
  const map = {
    2: "需通关青崖古庭（1-8 镇庭墨将）解锁",
    3: "需通关碧篁幽林（2-8 幽林妖尊）解锁",
    4: "需通关霜华废墟（3-8 霜华古灵）解锁",
    5: "需通关赤砂地脉（4-8 赤砂炎君）解锁",
    6: "需通关浮岚天阙（5-4）解锁",
    7: "需通关浮岚天阙（5-8 浮岚天将）解锁",
  };
  return map[targetRealm] || "";
}

/**
 * 指定品质装备所需的最低修仙境界索引
 */
export function equipMinRealm(tier) {
  const t = Math.max(0, Math.min(5, Math.floor(tier || 0)));
  return EQUIP_MIN_REALM[t];
}

/**
 * 角色当前境界允许佩戴的最高装备品质索引
 */
export function equipTierCap(profileOrRealm) {
  const raw =
    typeof profileOrRealm === "number"
      ? profileOrRealm
      : profileOrRealm?.realm || 0;
  const realm = Math.max(0, Math.min(7, Math.floor(raw)));
  return REALM_EQUIP_TIER_CAP[realm];
}

/**
 * 判断角色当前境界是否满足佩戴该装备的条件
 */
export function canEquipItem(profile, item) {
  return !!item && (profile?.realm || 0) >= equipMinRealm(item.tier);
}

/**
 * 返回无法佩戴该装备时的中文原因；满足条件时返回 null
 */
export function equipRequirementError(profile, item) {
  if (!item) return "装备不存在";
  if (canEquipItem(profile, item)) return null;
  const need = equipMinRealm(item.tier);
  return `需达到${REALMS[need]}境方可佩戴${TIER_NAMES[item.tier]}灵器`;
}

/**
 * 指定大地图允许掉落的最高装备品质索引
 */
export function regionGearTierCap(region) {
  const r = Math.max(0, Math.min(5, Math.floor(region || 0)));
  return REGION_GEAR_TIER_CAP[r];
}

/**
 * 关卡掉落上限：受“当前地图上限”与“角色当前可佩戴上限”双向锁定
 */
export function stageDropTierCap(profile, stageId = 0) {
  const region = Math.floor((stageId || 0) / 8);
  return Math.min(regionGearTierCap(region), equipTierCap(profile));
}

/**
 * 工坊合成上限：受“已开荒最高大境”与“角色可佩戴上限”双向锁定
 */
export function mergeTierCap(profile) {
  return Math.min(regionGearTierCap(unlockedRegion(profile)), equipTierCap(profile));
}

export function forgeCap(profile) {
  return FORGE_CAPS[unlockedRegion(profile)];
}

export function gemRankCap(profile) {
  return GEM_RANK_CAPS[unlockedRegion(profile)];
}

export function petLevelCap(profile) {
  return PET_LEVEL_CAPS[unlockedRegion(profile)];
}

export function petStarCap(profile) {
  return PET_STAR_CAPS[unlockedRegion(profile)];
}

export function artifactLevelCap(profile) {
  return ARTIFACT_LEVEL_CAPS[unlockedRegion(profile)];
}

export function flightLevelCap(profile) {
  return FLIGHT_LEVEL_CAPS[unlockedRegion(profile)];
}

export function towerFloorCap(profile) {
  return TOWER_FLOOR_CAPS[unlockedRegion(profile)];
}

/**
 * 提示玩家下一步开荒可解锁哪些上限
 */
export function nextRegionUnlockHint(profile) {
  const r = unlockedRegion(profile);
  if (r < 5) {
    return `通关${REGIONS[r].name}终关（${r + 1}-8）解锁下一境上限`;
  }
  return "已解锁六境全部上限";
}
