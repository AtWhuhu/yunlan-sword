import { CLASSES } from "./content.js";

export const SKILL_SEALS = {
  split: { name: "分光", detail: "多一道贯穿投射", ore: 12, coins: 45, skills: ["cleave", "dragon"] },
  relay: { name: "续雷", detail: "多跃击一名妖灵", ore: 10, coins: 45, skills: ["chain"] },
  reach: { name: "扩域", detail: "扩大攻击的覆盖范围", ore: 9, coins: 40 },
  echo: { name: "回响", detail: "稍后重现一次较弱的法诀", ore: 18, coins: 70 },
  shatter: { name: "碎甲", detail: "命中留下印记，倒下时爆体", ore: 15, coins: 55 },
};

export const skillSealSlots = level => level >= 5 ? 3 : level >= 3 ? 2 : level >= 1 ? 1 : 0;

export function acceptsSkillSeal(skillId, id) {
  if (!Object.prototype.hasOwnProperty.call(SKILL_SEALS, id)) return false;
  const { skills } = SKILL_SEALS[id];
  return !skills || skills.includes(skillId);
}

export function cleanSkillSeals(raw, skillLevels) {
  return Object.fromEntries(CLASSES.map(cls => [cls.id, cls.skills.map((skill, i) => {
    const seen = new Set();
    return Array.from({ length: skillSealSlots(skillLevels[cls.id][i]) }, (_, slot) => {
      const id = raw?.[cls.id]?.[i]?.[slot];
      if (!acceptsSkillSeal(skill.id, id) || seen.has(id)) return null;
      seen.add(id);
      return id;
    });
  })]));
}

export function placeSkillSeal(p, index, slot, id) {
  const cls = CLASSES.find(c => c.id === p.classId);
  const skill = cls?.skills[index];
  const level = p.skillLevels[p.classId]?.[index];
  if (!Number.isInteger(index) || !skill || !Number.isInteger(slot) || slot < 0 || slot >= skillSealSlots(level))
    return { error: "印位尚未开启" };
  const slots = p.skillSeals[p.classId][index];
  if (id === null) {
    slots[slot] = null;
    return { ok: true };
  }
  if (!acceptsSkillSeal(skill.id, id)) return { error: "此印不适配这道法诀" };
  if (slots.includes(id)) return { error: "同一道法诀不可重复镶入此印" };
  const { ore, coins } = SKILL_SEALS[id];
  if (p.ore < ore || p.coins < coins) return { error: "玄铁或灵石不足" };
  p.ore -= ore;
  p.coins -= coins;
  slots[slot] = id;
  return { ok: true };
}
