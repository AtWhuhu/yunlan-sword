import { CLASSES, REALMS, ACHIEVEMENTS } from "./content.js";
import { realmCap, realmUnlockRequirement } from "./progression-caps.js";
import { SLOTS, GEM_TYPES, itemStats, makeItem, returnMisfitGems } from "./equipment.js";
import { GEAR_SETS } from "./late-content.js";
import { newGrowth, cleanGrowth, growthBonuses } from "./growth.js";
import { newFarming, cleanFarming } from "./farming.js";
import { cleanSkillSeals } from "./skill-seals.js";
import {
  newProgression,
  cleanProgression,
  withProgression,
} from "./progression.js";
const number = (v, fallback = 0, max = 1e9) =>
  Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : fallback;
const integer = (v, fallback = 0, max = 1e9) =>
  Math.floor(number(v, fallback, max));
function cleanItems(list, limit, ids) {
  return (Array.isArray(list) ? list : []).slice(0, limit).flatMap((i) => {
    if (
      !i ||
      !/^i\d+$/.test(i.uid) ||
      ids.has(i.uid) ||
      !SLOTS.includes(i.slot)
    )
      return [];
    ids.add(i.uid);
    return [
      {
        uid: i.uid,
        slot: i.slot,
        tier: integer(i.tier, 0, 5),
        trait:
          i.slot === "weapon" && i.tier >= 1
            ? ["pierce", "echo", "chase"].includes(i.trait)
              ? i.trait
              : ["pierce", "echo", "chase"][integer(+i.uid.slice(1)) % 3]
            : null,
        level: integer(i.level, 1, 60) || 1,
        forge: integer(i.forge, 0, 12),
        setId: Object.prototype.hasOwnProperty.call(GEAR_SETS, i.setId)
          ? i.setId
          : null,
        refined: i.refined === true,
        name: typeof i.name === "string" ? i.name.slice(0, 24) : "无名灵器",
        gems: (Array.isArray(i.gems) ? i.gems : [])
          .filter(validGem)
          .slice(0, 3),
        affixes: (Array.isArray(i.affixes) ? i.affixes : [])
          .filter(
            (a) =>
              a &&
              ["atk", "hp", "def", "crit", "haste", "leech"].includes(a.stat) &&
              Number.isFinite(a.value),
          )
          .slice(0, 3)
          .map((a) => ({
            stat: a.stat,
            value: number(
              a.value,
              0,
              ["crit", "haste", "leech"].includes(a.stat) ? 0.2 : 2000,
            ),
          })),
      },
    ];
  });
}
export function newProfile(classId = "sword", random = Math.random) {
  const profile = {
    version: 3,
    classId: CLASSES.some((c) => c.id === classId) ? classId : "sword",
    seq: 0,
    realm: 0,
    cultivation: 0,
    coins: 120,
    ore: 12,
    essence: 0,
    potions: 8,
    unlocked: 0,
    stage: 0,
    completed: [],
    inventory: [],
    vault: [],
    equipped: {},
    starterWeaponPending: true,
    gems: {},
    growth: newGrowth(),
    farming: newFarming(),
    progression: newProgression(),
    skillLevels: { sword: [1, 1, 0], thunder: [1, 1, 0], spear: [1, 1, 0] },
    claimed: [],
    stats: {
      kills: 0,
      eliteKills: 0,
      bossKills: 0,
      loot: 0,
      forges: 0,
      merges: 0,
      sockets: 0,
      clears: 0,
      deaths: 0,
    },
    played: 0,
    movementHintSeen: false,
    settings: {
      sound: true,
      music: true,
      shake: true,
      pickup: true,
      autoSkills: true,
      autoHunt: false,
      salvageFloor: 0,
    },
    checkpoint: null,
    createdAt: Date.now(),
    savedAt: Date.now(),
  };
  profile.skillSeals = cleanSkillSeals(null, profile.skillLevels);
  for (const slot of ["weapon", "robe", "boots"]) {
    const item = makeItem(profile, random, 0, { tier: 0, slot, level: 1 });
    profile.inventory.push(item);
    profile.equipped[slot] = item.uid;
  }
  return profile;
}
export function cleanProfile(raw) {
  if (!raw || raw.version !== 3 || typeof raw !== "object") return null;
  const p = newProfile(raw.classId, () => 0.5);
  for (const key of [
    "seq",
    "cultivation",
    "coins",
    "ore",
    "essence",
    "potions",
    "played",
    "createdAt",
    "savedAt",
  ])
    p[key] = integer(raw[key], p[key]);
  p.realm = integer(raw.realm, 0, REALMS.length - 1);
  p.unlocked = integer(raw.unlocked, 0, 47);
  p.stage = Math.min(p.unlocked, integer(raw.stage, 0, 47));
  p.completed = Array.from(
    new Set(
      (Array.isArray(raw.completed) ? raw.completed : []).filter(
        (x) => Number.isInteger(x) && x >= 0 && x < 48,
      ),
    ),
  );
  p.claimed = Array.from(
    new Set(
      (Array.isArray(raw.claimed) ? raw.claimed : []).filter((x) =>
        ACHIEVEMENTS.some((a) => a.id === x),
      ),
    ),
  );
  const ids = new Set();
  p.inventory = cleanItems(raw.inventory, 120, ids);
  p.vault = cleanItems(raw.vault, 600, ids);
  p.starterWeaponPending = raw.starterWeaponPending === true;
  for (const item of [...p.inventory, ...p.vault])
    p.seq = Math.max(p.seq, integer(+item.uid.slice(1)));
  p.equipped = {};
  for (const slot of SLOTS)
    if (
      p.inventory.some((i) => i.uid === raw.equipped?.[slot] && i.slot === slot)
    )
      p.equipped[slot] = raw.equipped[slot];
  p.gems = {};
  for (const [key, value] of Object.entries(raw.gems || {}))
    if (validGem(key)) p.gems[key] = integer(value, 0, 9999);
  returnMisfitGems(p);
  for (const c of CLASSES)
    p.skillLevels[c.id] = [0, 1, 2].map((i) =>
      integer(raw.skillLevels?.[c.id]?.[i], i < 2 ? 1 : 0, 5),
    );
  p.skillSeals = cleanSkillSeals(raw.skillSeals, p.skillLevels);
  for (const key of Object.keys(p.stats))
    p.stats[key] = integer(raw.stats?.[key]);
  p.stats.clears = p.completed.length;
  p.movementHintSeen = raw.movementHintSeen === true;
  for (const key of Object.keys(p.settings))
    p.settings[key] =
      key === "salvageFloor"
        ? integer(raw.settings?.[key], 0, 4)
        : key === "autoHunt"
          ? raw.settings?.[key] === true
          : raw.settings?.[key] !== false;
  p.growth = cleanGrowth(raw.growth, p);
  p.farming = cleanFarming(raw.farming, p);
  p.progression = cleanProgression(raw.progression, p);
  // Checkpoint is validated separately by the world engine before use.
  p.checkpoint =
    raw.checkpoint && typeof raw.checkpoint === "object"
      ? raw.checkpoint
      : null;
  return p;
}
export function validGem(key) {
  const [type, rank] = String(key).split(":");
  return (
    !!GEM_TYPES[type] && Number.isInteger(+rank) && +rank >= 1 && +rank <= 5
  );
}
export function characterStats(profile) {
  const cls = CLASSES.find((c) => c.id === profile.classId),
    r = profile.realm;
  const s = {
    atk: 30 + r * 13,
    hp: 360 + r * 90,
    def: 8 + r * 7,
    crit: 0.055,
    haste: 0,
    leech: 0,
    stamina: 100 + r * 5,
    regen: 6.5,
    speed: cls.speed + r * 2,
  };
  for (const uid of Object.values(profile.equipped)) {
    const item = profile.inventory.find((i) => i.uid === uid);
    if (!item) continue;
    const value = itemStats(item);
    for (const key of Object.keys(value)) s[key] += value[key];
  }
  const growth = withProgression(profile, growthBonuses(profile));
  for (const key of [
    "atk",
    "hp",
    "def",
    "crit",
    "haste",
    "regen",
    "speed",
    "stamina",
  ])
    s[key] += growth[key];
  s.skillHaste = growth.skillHaste;
  s.atk = Math.round(s.atk * (1 + growth.atkMul) * cls.atk);
  s.hp = Math.round(s.hp * (1 + growth.hpMul) * cls.hp);
  s.def = Math.round(s.def * (1 + growth.defMul));
  s.crit = Math.min(0.6, s.crit);
  s.haste = Math.min(0.65, s.haste);
  s.leech = Math.min(0.06, s.leech);
  s.rawPower =
    s.atk * 4 +
      s.hp * 0.22 +
      s.def * 2 +
      s.crit * 600 +
      s.haste * 500 +
      s.leech * 900 +
      r * 40 +
      growth.regen * 16 +
      growth.speed * 2 +
      s.skillHaste * 600 +
      (growth.chain || 0) * 90 +
      (r > 0 ? 120 + growth.burstRange * 2 + growth.burstAmp * 100 : 0) +
      (growth.ward || 0) * 800 +
      (growth.healKill || 0) * 8000;
  s.power = Math.round(s.rawPower);
  return s;
}
export function realmCost(profile) {
  const r = profile.realm;
  return {
    cultivation: 280 + r * r * 260 + r * 280,
    coins: 200 + r * r * 240 + r * 170,
    essence: r + 1,
  };
}
export function breakthrough(profile) {
  if (profile.realm >= REALMS.length - 1)
    return { error: "已臻渡劫，继续淬炼灵器吧" };
  const cap = realmCap(profile);
  if (profile.realm >= cap)
    return {
      error: `当前境最高可突破至${REALMS[cap]}，${realmUnlockRequirement(profile.realm + 1)}`,
    };
  const cost = realmCost(profile);
  if (
    profile.cultivation < cost.cultivation ||
    profile.coins < cost.coins ||
    profile.essence < cost.essence
  )
    return { error: "修为、灵石或灵脉核心不足" };
  profile.cultivation -= cost.cultivation;
  profile.coins -= cost.coins;
  profile.essence -= cost.essence;
  profile.realm++;
  return { realm: profile.realm };
}
export const SKILL_MATERIALS = {
  cultivation: "修为",
  coins: "灵石",
  essence: "灵脉核心",
};
export function skillCost(profile, index) {
  const lv = profile.skillLevels[profile.classId][index];
  return {
    cultivation: (lv ? 90 + lv * lv * 65 : 160) * (index + 1),
    coins: 60 + lv * 70 + lv * lv * 30,
    essence: index === 2 && lv === 0 ? 1 : 0,
    realm: index === 2 ? 1 : Math.max(0, lv - 1),
  };
}
export function trainSkill(profile, index) {
  if (![0, 1, 2].includes(index)) return { error: "无此法诀" };
  if (profile.skillLevels[profile.classId][index] >= 5)
    return { error: "法诀已满五重" };
  const cost = skillCost(profile, index);
  if (profile.realm < cost.realm)
    return { error: `需达到${REALMS[cost.realm]}境` };
  const missing = Object.entries(SKILL_MATERIALS).flatMap(([key, name]) => {
    const shortfall = cost[key] - profile[key];
    return shortfall > 0 ? [`${name} ${shortfall}`] : [];
  });
  if (missing.length) return { error: `尚需：${missing.join(" · ")}` };
  profile.cultivation -= cost.cultivation;
  profile.coins -= cost.coins;
  profile.essence -= cost.essence;
  profile.skillLevels[profile.classId][index]++;
  return { level: profile.skillLevels[profile.classId][index] };
}
export function claimAchievement(profile, id) {
  const a = ACHIEVEMENTS.find((a) => a.id === id);
  if (!a || profile.claimed.includes(id) || profile.stats[a.stat] < a.goal)
    return { error: "历程尚未达成，或已领取" };
  profile.claimed.push(id);
  profile.coins += a.coins;
  profile.ore += a.ore;
  if (a.gem) profile.gems[a.gem] = (profile.gems[a.gem] || 0) + 1;
  return { achievement: a };
}
