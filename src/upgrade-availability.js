import { CLASSES } from "./content.js";
import {
  equipped, forgeCost, itemPower, mergeCandidates, mergeEquipment, mergeGem, planSocket, socketedGems,
} from "./equipment.js";
import { canEquipItem, forgeCap, mergeTierCap } from "./progression-caps.js";
import { ARTIFACTS, MIND_NODES, PETS, planGrowth } from "./growth.js";
import { FLIGHTS, GEAR_SETS, MERIDIANS, TITLES } from "./late-content.js";
import { breakthrough, characterStats, trainSkill } from "./profile.js";
import { progressionCost, progressionUnlocked, titleAvailable, withProgression } from "./progression.js";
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
  const basePower = (item) => item ? itemPower({ ...item, forge: 0, gems: [] }) : -1;
  const fCap = forgeCap(p);
  const mCap = mergeTierCap(p);
  // 换装自动继承强化与灵晶，行囊红点只提示当前境界可穿且底子更好的装备
  const betterBase = (item) =>
    !equipped(p, item.uid) &&
    canEquipItem(p, item) &&
    basePower(item) > basePower(p.inventory.find((i) => i.uid === p.equipped[item.slot]));
  const bagItem = (item) => {
    mark("bagItem", item.uid);
    add("bagFilter", item.slot === "weapon" ? "weapon" :
      ["robe", "boots", "crown"].includes(item.slot) ? "armor" : "jewel");
  };
  for (const item of p.inventory) {
    if (!equipped(p, item.uid) && canEquipItem(p, item) && equipmentGain(item) > 0) mark("equip", item.uid);
    if (item.forge < fCap && afford(forgeCost(item), balance)) mark("forge", item.uid);
    for (const key of gems) {
      const plan = planSocket(p, item.uid, key);
      if (plan.error) continue;
      const next = { ...item, gems: socketedGems(item, key, plan.replace) };
      const better = equipped(p, item.uid)
        ? gainsPower({ ...p, inventory: p.inventory.map((i) => (i === item ? next : i)) })
        : itemPower(next) > itemPower(item);
      if (!better) continue;
      add("socketGem", item.uid, key);
      mark("socket", item.uid);
    }
    if (betterBase(item)) bagItem(item);
    else if (equipped(p, item.uid) && (has("forge", item.uid) || has("socket", item.uid)))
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
    if (growth("hatch", id)) add("petHatch", id);
    if (growth("petLevel", id)) add("petLevel", id);
    if (growth("petStar", id)) add("petStar", id);
    if (growthSwitch("summon", "pet", id)) add("petSummon", id);
    if (["petHatch", "petLevel", "petStar", "petSummon"].some((action) => has(action, id)))
      mark("pets", id);
  }
  for (const id of Object.keys(ARTIFACTS)) {
    if (growth("awaken", id)) add("artifactAwaken", id);
    if (growth("artifactLevel", id)) add("artifactLevel", id);
    if (growthSwitch("artifactEquip", "artifact", id)) add("artifactEquip", id);
    if (["artifactAwaken", "artifactLevel", "artifactEquip"].some((action) => has(action, id)))
      mark("artifacts", id);
  }
  for (const { id } of MIND_NODES)
    if (growth("mindLearn", id)) mark("mind", id);

  const q = p.progression;
  const canAdvance = (action, id, uid) =>
    afford(progressionCost(p, action, id, uid), (key) => key in q ? q[key] : p[key]);
  const progressionSwitch = (field, id) =>
    q[field] !== id && gainsPower({ ...p, progression: { ...q, [field]: id } });
  if (progressionUnlocked(p, "flight")) {
    for (const id of Object.keys(FLIGHTS)) {
      if (canAdvance(q.flights[id] ? "flightLevel" : "awaken", id)) add("flightTrain", id);
      if (q.flights[id] && progressionSwitch("flight", id)) add("flightEquip", id);
      if (has("flightTrain", id) || has("flightEquip", id)) mark("flight", id);
    }
    if (q.flights[q.flight] && !q.riding) {
      add("flightRide");
      add("flight");
    }
  }
  if (progressionUnlocked(p, "collection")) {
    for (const { id } of TITLES)
      if (titleAvailable(p, id) && progressionSwitch("title", id)) mark("titles", id);
    for (const id of Object.keys(q.codex)) {
      if (!canAdvance("research", id)) continue;
      mark("codex", id);
    }
    if (any("titles", "codex")) add("collection");
  }
  if (progressionUnlocked(p, "meridians"))
    for (const { id } of MERIDIANS)
      if (canAdvance("meridian", id)) mark("meridians", id);
  if (progressionUnlocked(p, "sets")) {
    if (q.reroll) {
      const gear = [...p.inventory, ...p.vault].find((item) => item.uid === q.reroll.uid);
      if (gear && itemPower({ ...gear, affixes: q.reroll.affixes }) > itemPower(gear)) {
        add("rerollAccept");
        add("sets");
      }
    } else {
      const current = withProgression(p);
      for (const item of p.inventory) {
        if (item.tier < 2) continue;
        if (canAdvance("reroll", item.uid)) mark("rerollGenerate", item.uid);
        if (worn.includes(item)) {
          for (const id of Object.keys(GEAR_SETS)) {
            if (!canAdvance("imprint", id, item.uid)) continue;
            const inventory = p.inventory.map((gear) =>
              gear === item ? { ...item, setId: id } : gear);
            const next = withProgression({ ...p, inventory });
            if (Object.values(next).some(Boolean) &&
              Object.keys(next).some((key) => next[key] > (current[key] || 0)) &&
              Object.keys(current).every((key) => current[key] <= (next[key] || 0))) {
              add("imprintChoice", item.uid, id);
              mark("imprint", item.uid);
            }
          }
        }
        if (has("imprint", item.uid) || has("rerollGenerate", item.uid))
          mark("sets", item.slot);
      }
    }
  }
  if (any("train", "sealSkill")) add("skills");
  if (workshop.some((item) => has("forge", item.uid))) add("workshopForge");
  if (has("socketBest") || workshop.some((item) => has("socket", item.uid)))
    add("workshopSocket");
  if (any("workshopSocket", "gemMerge")) add("gems");
  if (any("pets", "artifacts", "mind", "gems")) add("growth");
  if (any("flight", "sets", "collection", "meridians")) add("progression");
  if (any("breakthrough", "skills", "growth", "progression")) add("cultivation");
  if (any("bagItem", "gearItem", "equipBest", "quickMerge")) add("bag");
  if (any("merge", "gemMerge", "workshopForge", "workshopSocket")) add("workshop");
  if (any("bag", "cultivation", "workshop")) add("more");
  return { has };
}
