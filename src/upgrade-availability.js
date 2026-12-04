// 存档 v4 红点：只覆盖装备/锻造/合成/镶嵌、破境与法诀、灵宠、破境心性与问剑塔。
// 飞剑、铭套、洗炼、藏录、经脉、法宝、心法已全部移除。
import { CLASSES } from "./content.js";
import {
  equipped, forgeCost, mergeCandidates, mergeEquipment, mergeGem, planSocket, socketedGems,
} from "./equipment.js";
import { canEquipItem, forgeCap, mergeTierCap, towerFloorCap } from "./progression-caps.js";
import { PETS, TALENTS, planGrowth, talentPickError } from "./growth.js";
import { breakthrough, characterStats, trainSkill } from "./profile.js";
import { towerUnlocked } from "./progression.js";
import { equipBestItems, socketBestGems } from "./recovery.js";
import { placeSkillSeal, SKILL_SEALS, skillSealSlots } from "./skill-seals.js";

const afford = (cost, balance) =>
  !!cost && Object.entries(cost).every(([key, amount]) => balance(key) >= amount);
const keyFor = (action, ...ids) => [action, ...ids].join("/");

export function upgradeAvailability(p, equipmentGain) {
  const ready = new Set();
  const has = (action, ...ids) => ready.has(keyFor(action, ...ids));
  const add = (action, ...ids) => ready.add(keyFor(action, ...ids));
  const any = (...actions) => actions.some((action) => has(action));
  const mark = (action, ...ids) => {
    add(action, ...ids);
    add(action);
  };
  if (!p) return { has };

  const power = characterStats(p).power;
  const gainsPower = (next) => characterStats(next).power > power;
  const balance = (key) => p[key];
  const gems = Object.keys(p.gems).filter((key) => p.gems[key] > 0);
  const worn = p.inventory.filter((item) => equipped(p, item.uid));
  const workshop = worn.some((item) => item.uid === p.equipped.weapon) ? worn :
    [...worn, ...p.inventory.slice(0, 1)];
  const fCap = forgeCap(p);
  const mCap = mergeTierCap(p);
  const bagItem = (item) => {
    mark("bagItem", item.uid);
    add("bagFilter", item.slot === "weapon" ? "weapon" :
      ["robe", "boots", "crown"].includes(item.slot) ? "armor" : "jewel");
  };
  for (const item of p.inventory) {
    const isWorn = equipped(p, item.uid);
    // Unworn bag items only show a dot when equipping actually increases character power; never prompt forge/socket on unworn gear.
    if (!isWorn) {
      if (canEquipItem(p, item) && equipmentGain(item) > 0) {
        mark("equip", item.uid);
        bagItem(item);
      }
      continue;
    }
    if (item.forge < fCap && afford(forgeCost(item), balance)) mark("forge", item.uid);
    for (const key of gems) {
      const plan = planSocket(p, item.uid, key);
      if (plan.error) continue;
      const next = { ...item, gems: socketedGems(item, key, plan.replace) };
      if (!gainsPower({ ...p, inventory: p.inventory.map((i) => (i === item ? next : i)) }))
        continue;
      add("socketGem", item.uid, key);
      mark("socket", item.uid);
    }
    if (has("forge", item.uid) || has("socket", item.uid))
      mark("gearItem", item.uid);
  }
  const best = {
    ...p,
    equipped: { ...p.equipped },
    gems: { ...p.gems },
    inventory: p.inventory.map((item) => ({ ...item, gems: [...item.gems] })),
  };
  if (equipBestItems(best) && gainsPower(best)) add("equipBest");
  const gemmed = {
    ...p,
    gems: { ...p.gems },
    inventory: p.inventory.map((item) => ({ ...item, gems: [...item.gems] })),
  };
  if (socketBestGems(gemmed)) add("socketBest");
  for (const { key, items } of mergeCandidates(p)) {
    if (items.length < 3 || p.coins < 35 * (items[0].tier + 1)) continue;
    const uids = items.slice(0, 3).map((item) => item.uid);
    const copy = { ...p, gems: { ...p.gems }, stats: { ...p.stats } };
    if (!mergeEquipment(copy, uids).error) mark("merge", key);
    if (items.filter((item) => item.tier < Math.min(3, mCap) && !item.forge && !item.gems.length &&
      !item.setId && !item.refined).length >= 3) add("quickMerge");
  }
  for (const key of gems)
    if (p.gems[key] >= 3 && !mergeGem({ ...p, gems: { ...p.gems } }, key).error)
      mark("gemMerge", key);

  if (!breakthrough({ ...p }).error) add("breakthrough");
  const cls = CLASSES.find((cls) => cls.id === p.classId);
  cls.skills.forEach((_, index) => {
    const levels = [...p.skillLevels[p.classId]];
    const capacity = skillSealSlots(levels[index]);
    if (!trainSkill({ ...p, skillLevels: { [p.classId]: levels } }, index).error)
      mark("train", index);
    const slots = p.skillSeals[p.classId][index];
    for (let slot = 0; slot < capacity; slot++) {
      if (slots[slot]) continue;
      for (const id of Object.keys(SKILL_SEALS)) {
        const skillSeals = { [p.classId]: [...p.skillSeals[p.classId]] };
        skillSeals[p.classId][index] = [...slots];
        if (!placeSkillSeal({ ...p, skillSeals }, index, slot, id).error) {
          add("seal", index, slot, id);
          add("sealSlot", index, slot);
          mark("sealSkill", index);
        }
      }
    }
  });

  const growth = (action, id) => !planGrowth(p, action, id).error;
  const growthSwitch = (action, field, id) => p.growth[field] !== id &&
    growth(action, id) && gainsPower({ ...p, growth: { ...p.growth, [field]: id } });
  for (const id of Object.keys(PETS)) {
    if (growth("petLevel", id)) add("petLevel", id);
    if (growth("petStar", id)) add("petStar", id);
    if (growthSwitch("summon", "pet", id)) add("petSummon", id);
    if (["petLevel", "petStar", "petSummon"].some((action) => has(action, id)))
      mark("pets", id);
  }
  // 破境心性：任一心性位空着且存在可挑节点即亮。
  const g = p.growth;
  for (let index = 0; index < g.talents.length; index++) {
    if (g.talents[index]) continue;
    const pick = TALENTS.find((t) => !talentPickError(g, index, t.id));
    if (pick) {
      add("talent", index, pick.id);
      mark("talents", index);
    }
  }
  // 问剑塔：已开放且最高可挑战层未通即亮（每日翻倍层也算）。
  if (towerUnlocked(p)) {
    const next = p.progression.tower.best + 1;
    if (next <= towerFloorCap(p)) {
      add("towerFloor", next);
      add("tower");
    }
  }
  if (any("train", "sealSkill")) add("skills");
  if (workshop.some((item) => has("forge", item.uid))) add("workshopForge");
  if (has("socketBest") || workshop.some((item) => has("socket", item.uid)))
    add("workshopSocket");
  if (any("workshopSocket", "gemMerge")) add("gems");
  if (any("pets")) add("growth");
  if (any("breakthrough", "skills", "growth", "talents")) add("cultivation");
  if (any("bagItem", "gearItem", "equipBest", "quickMerge")) add("bag");
  if (any("merge", "gemMerge", "workshopForge", "workshopSocket")) add("workshop");
  if (any("bag", "cultivation", "workshop", "tower")) add("more");
  return { has };
}
