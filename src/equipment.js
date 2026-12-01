import { GEAR_SETS } from "./late-content.js";
import {
  stageDropTierCap,
  mergeTierCap,
  forgeCap,
  gemRankCap,
  canEquipItem,
  equipMinRealm,
  equipRequirementError,
  TIER_NAMES,
} from "./progression-caps.js";
export { canEquipItem, equipMinRealm, equipRequirementError };
export const SLOTS = ["weapon", "robe", "crown", "boots", "ring", "charm"];
export const SLOT_NAMES = {
  weapon: "武器",
  robe: "法衣",
  crown: "冠饰",
  boots: "履靴",
  ring: "灵戒",
  charm: "护符",
};
export const QUALITY = [
  { name: "凡品", color: "#d1d8cb", mult: 1 },
  { name: "良品", color: "#8ee5a3", mult: 1.35 },
  { name: "灵品", color: "#82bfff", mult: 1.85 },
  { name: "玄品", color: "#d5a0fa", mult: 2.6 },
  { name: "地品", color: "#ffc978", mult: 3.6 },
  { name: "天品", color: "#ff9f8b", mult: 5.1 },
];
export const GEM_TYPES = {
  ruby: {
    name: "赤曜晶",
    stat: "atk",
    label: "攻击",
    base: 5,
    color: "#f3a586",
  },
  jade: {
    name: "苍璧晶",
    stat: "def",
    label: "防御",
    base: 4,
    color: "#90e2b5",
  },
  amber: {
    name: "暖阳晶",
    stat: "hp",
    label: "气血",
    base: 35,
    color: "#f4d38a",
  },
  moon: {
    name: "月流晶",
    stat: "crit",
    label: "暴击",
    base: 0.018,
    color: "#c7bcfa",
  },
};
const ATTACK_SLOTS = ["weapon", "ring", "charm"],
  ARMOR_SLOTS = ["robe", "crown", "boots"];
export const GEM_SLOTS = {
  ruby: ATTACK_SLOTS,
  moon: ATTACK_SLOTS,
  jade: ARMOR_SLOTS,
  amber: ARMOR_SLOTS,
};
export const GEM_SLOT_HINT = "攻击、暴击灵晶镶武器与饰品；气血、防御灵晶镶法衣、冠饰、履靴";
export const gemFits = (item, key) =>
  !!GEM_SLOTS[String(key).split(":")[0]]?.includes(item.slot);
// Gems in a part they no longer fit go back to the gem pouch for free.
export function returnMisfitGems(profile) {
  let returned = 0;
  for (const item of [...profile.inventory, ...(profile.vault || [])]) {
    const keep = item.gems.filter((key) => gemFits(item, key));
    for (const key of item.gems.filter((key) => !gemFits(item, key))) {
      profile.gems[key] = (profile.gems[key] || 0) + 1;
      returned++;
    }
    item.gems = keep;
  }
  return returned;
}
const BASE_NAMES = {
  weapon: ["松风剑", "碧篁刃", "霜华锋", "烬砂刃", "浮岚剑", "归墟刃"],
  robe: ["归云袍", "青竹衣", "霜纹裳", "玄火袍", "流岚衣", "沧浪袍"],
  crown: ["素玉冠", "竹叶簪", "凝霜冠", "赤砂冠", "流金冠", "海月冠"],
  boots: ["踏青履", "逐叶靴", "踏霜履", "焰行靴", "乘风履", "分潮靴"],
  ring: ["听溪戒", "翠影戒", "冰心戒", "熔金戒", "云翎戒", "渊光戒"],
  charm: ["护山符", "木心佩", "雪魄坠", "熔心佩", "天音佩", "龙鳞坠"],
};
const MODS = ["atk", "hp", "def", "crit", "haste", "leech"];
export const STAT_NAMES = {
  atk: "攻击",
  hp: "气血",
  def: "防御",
  crit: "暴击",
  haste: "攻速",
  leech: "吸血",
};
export const AFFIX_STYLE_NAMES = {
  atk: "锋锐",
  def: "厚土",
  hp: "养元",
  haste: "流光",
  crit: "月影",
};
export function levelText(item) {
  return `${item.level}级`;
}
export function statText(key, value) {
  return ["crit", "haste", "leech"].includes(key)
    ? `${(value * 100).toFixed(1)}%`
    : `${Math.round(value)}`;
}
export const WEAPON_TRAITS = {
  pierce: {
    name: "穿云",
    desc: "普攻射程延长并额外贯穿三名敌人；枪修刺出远程枪芒。",
  },
  echo: {
    name: "回斩",
    desc: "每第三次普攻在目标处留下回旋剑印，短暂延迟后再斩一片。",
  },
  chase: {
    name: "追击",
    desc: "击杀后放出两枚追魂灵刃，自动追踪附近敌人；每秒最多触发一次。",
  },
};
export function makeItem(profile, random, stage = 0, options = {}) {
  const n = random();
  const region = Math.max(0, Math.min(5, Math.floor((stage || 0) / 8)));
  const cap = stageDropTierCap(profile, stage);
  let tier;
  if (options.guaranteedTop) {
    tier = options.tier ?? cap;
  } else if (options.tier !== undefined) {
    tier = Math.max(0, Math.min(5, options.tier));
  } else if (cap <= 0) {
    tier = 0;
  } else if (cap === 1) {
    tier = options.boss ? (n < 0.35 ? 0 : 1) : (n < 0.7 ? 0 : 1);
  } else {
    tier = options.boss
      ? (n < 0.42 ? cap - 1 : cap)
      : (n < 0.2 ? cap - 2 : n < 0.72 ? cap - 1 : cap);
  }
  const slot =
    options.slot ||
    (options.guaranteedTop
      ? SLOTS[Math.floor(random() * SLOTS.length)]
      : random() < 0.27
        ? "weapon"
        : SLOTS[Math.floor(random() * SLOTS.length)]);
  const level =
    options.level ||
    (options.guaranteedTop
      ? (region + 1) * 8
      : Math.max(1, stage + 1 + Math.floor(random() * 3) - 1));
  const styles = [
    { name: "锋锐", stat: "atk", value: 2 + level * 0.3 },
    { name: "厚土", stat: "def", value: 2 + level * 0.25 },
    { name: "养元", stat: "hp", value: 18 + level * 3 },
    { name: "流光", stat: "haste", value: 0.018 },
    { name: "月影", stat: "crit", value: 0.015 },
  ];
  const style = styles[Math.floor(random() * styles.length)];
  const trait =
    slot === "weapon" && tier >= 1
      ? Object.keys(WEAPON_TRAITS)[Math.floor(random() * 3)]
      : null;
  const affixes = [{ stat: style.stat, value: style.value }];
  for (let i = 0; i < Math.min(2, Math.floor((tier + 1) / 2)); i++) {
    const stat = MODS[Math.floor(random() * MODS.length)];
    const base = {
      atk: 2 + level * 0.5,
      hp: 17 + level * 4,
      def: 2 + level * 0.35,
      crit: 0.015,
      haste: 0.022,
      leech: 0.008,
    }[stat];
    affixes.push({ stat, value: +(base * (0.8 + random() * 0.4)).toFixed(4) });
  }
  return {
    uid: `i${++profile.seq}`,
    setId:
      tier >= 2 &&
      ((region >= 5 && options.guaranteedTop) ||
        (Math.max(-1, ...(profile.completed || [])) >= 14 &&
          (options.boss || options.guaranteedTop || random() < 0.3)))
        ? Object.keys(GEAR_SETS)[Math.min(2, Math.floor(random() * 3))]
        : null,
    refined: false,
    slot,
    tier,
    level,
    forge: 0,
    gems: [],
    affixes,
    trait,
    name: `${WEAPON_TRAITS[trait]?.name || style.name}·${BASE_NAMES[slot][Math.min(5, Math.floor(stage / 8))]}`,
  };
}
export function makeStarterWeapon(profile, random) {
  const [name, trait] = {
    sword: ["听岚剑", "echo"],
    thunder: ["引霄镜", "chase"],
    spear: ["度云枪", "pierce"],
  }[profile.classId];
  return {
    ...makeItem(profile, random, 0, { slot: "weapon", tier: 1, level: 2 }),
    name: `${WEAPON_TRAITS[trait].name}·${name}`,
    trait,
  };
}
export function socketLimit(item) {
  return Math.min(3, 1 + Math.floor(item.tier / 2));
}
export function itemStats(item) {
  const out = { atk: 0, hp: 0, def: 0, crit: 0, haste: 0, leech: 0 };
  const factor =
    QUALITY[item.tier].mult * (1 + item.forge * 0.1 + item.forge ** 2 * 0.006);
  const level = item.level;
  if (item.slot === "weapon") out.atk = (10 + level * 3) * factor;
  if (item.slot === "robe") {
    out.hp = (50 + level * 10) * factor;
    out.def = (3 + level * 0.8) * factor;
  }
  if (item.slot === "crown") {
    out.hp = (25 + level * 6) * factor;
    out.def = (2 + level * 0.5) * factor;
  }
  if (item.slot === "boots") {
    out.def = (3 + level * 0.7) * factor;
    out.haste = 0.012 * factor;
  }
  if (item.slot === "ring") {
    out.atk = (3 + level * 0.8) * factor;
    out.crit = 0.012 * factor;
  }
  if (item.slot === "charm") {
    out.hp = (25 + level * 5) * factor;
    out.atk = (2 + level * 0.5) * factor;
  }
  for (const affix of item.affixes) out[affix.stat] += affix.value;
  for (const key of item.gems) {
    const [type, rank] = key.split(":"),
      gem = GEM_TYPES[type];
    if (gem) out[gem.stat] += gem.base * 1.8 ** (+rank - 1);
  }
  return out;
}
export function forgeCost(item) {
  return {
    coins: Math.round((28 + item.level * 9) * (1 + item.forge * 0.8)),
    ore: 3 + item.forge * 2 + item.tier,
  };
}
export function itemPower(item) {
  const s = itemStats(item);
  return Math.round(
    s.atk * 4 +
      s.hp * 0.22 +
      s.def * 2 +
      s.crit * 600 +
      s.haste * 500 +
      s.leech * 900,
  );
}
export function equipped(profile, uid) {
  return Object.values(profile.equipped).includes(uid);
}
export function cultivated(item) {
  return !!(item?.forge || item?.gems?.length || item?.refined);
}
export function mergeCandidates(profile) {
  const groups = new Map();
  for (const item of profile.inventory)
    if (
      !equipped(profile, item.uid) &&
      item.tier < 5 &&
      profile.progression?.reroll?.uid !== item.uid
    ) {
      const key = `${item.slot}:${item.tier}:${item.setId || "plain"}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    }
  return Array.from(groups, ([key, items]) => ({
    key,
    items: items.sort((a, b) => itemPower(b) - itemPower(a)),
    count: items.length,
  }));
}
export function mergeEquipment(profile, uids) {
  if (!Array.isArray(uids) || uids.length !== 3 || new Set(uids).size !== 3)
    return { error: "需要三件不同的装备" };
  const items = uids.map((id) => profile.inventory.find((i) => i.uid === id));
  if (items.some((i) => !i)) return { error: "装备已不存在" };
  const main = items[0];
  if (
    main.tier >= 5 ||
    items.some(
      (i) =>
        i.slot !== main.slot ||
        i.tier !== main.tier ||
        i.setId !== main.setId ||
        profile.progression?.reroll?.uid === i.uid ||
        (i !== main && i.refined) ||
        equipped(profile, i.uid),
    )
  )
    return { error: "三件须同部位同品质同套系；待定洗炼或已精炼副料不能合成" };
  const cap = mergeTierCap(profile);
  if (main.tier + 1 > cap)
    return {
      error: `当前最高可合成${TIER_NAMES[cap]}，继续开荒秘境并突破境界可解锁更高品阶`,
    };
  const cost = 35 * (main.tier + 1);
  if (profile.coins < cost) return { error: `需要 ${cost} 灵石` };
  // Validation precedes every mutation. Strongest input keeps its forge and gems.
  const result = {
    ...main,
    uid: `i${++profile.seq}`,
    tier: main.tier + 1,
    trait:
      main.slot === "weapon"
        ? main.trait || Object.keys(WEAPON_TRAITS)[profile.seq % 3]
        : null,
    level: Math.max(...items.map((i) => i.level)),
    gems: [...main.gems],
    affixes: main.affixes.map((a) => ({ ...a })),
  };
  for (const item of items.slice(1))
    for (const gem of item.gems)
      profile.gems[gem] = (profile.gems[gem] || 0) + 1;
  profile.inventory = profile.inventory.filter((i) => !uids.includes(i.uid));
  profile.inventory.push(result);
  profile.coins -= cost;
  profile.stats.merges++;
  return { item: result };
}
export function forgeEquipment(profile, uid) {
  const item = profile.inventory.find((i) => i.uid === uid);
  if (!item) return { error: "请先选择装备" };
  if (item.forge >= 12) return { error: "已达锻造上限 +12" };
  const cap = forgeCap(profile);
  if (item.forge >= cap)
    return { error: `当前境锻造上限 +${cap}，开荒下一境可解锁更高锻造` };
  const cost = forgeCost(item);
  if (profile.coins < cost.coins || profile.ore < cost.ore)
    return { error: `需要 ${cost.coins} 灵石、${cost.ore} 玄铁` };
  profile.coins -= cost.coins;
  profile.ore -= cost.ore;
  item.forge++;
  profile.stats.forges++;
  return { item };
}
// Preview and commit use the same planner. Crafted/socketed/equipped items are never inputs.
export function quickMergeEquipment(profile, apply = false) {
  const copy = JSON.parse(JSON.stringify(profile)),
    initial = copy.coins;
  let count = 0;
  while (count < 60) {
    const group = mergeCandidates(copy)
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (i) =>
            i.tier < Math.min(3, mergeTierCap(copy)) &&
            i.forge === 0 &&
            !i.gems.length &&
            !i.setId &&
            !i.refined,
        ),
      }))
      .find(
        (g) => g.items.length >= 3 && copy.coins >= 35 * (g.items[0].tier + 1),
      );
    if (!group) break;
    const result = mergeEquipment(
      copy,
      group.items.slice(0, 3).map((i) => i.uid),
    );
    if (result.error) break;
    count++;
  }
  if (apply && count) {
    profile.inventory = copy.inventory;
    profile.coins = copy.coins;
    profile.seq = copy.seq;
    profile.stats.merges = copy.stats.merges;
  }
  return { count, cost: initial - copy.coins };
}
export function planSocket(profile, uid, key) {
  const item = profile.inventory.find((i) => i.uid === uid),
    [type, rank] = String(key).split(":");
  if (
    !item ||
    !Object.prototype.hasOwnProperty.call(GEM_TYPES, type) ||
    !Number.isInteger(+rank) ||
    +rank < 1 ||
    +rank > 5
  )
    return { error: "请选择装备与灵晶" };
  if (!(profile.gems[key] > 0)) return { error: "这枚灵晶已经用完" };
  if (!gemFits(item, key))
    return {
      error: `${GEM_TYPES[type].name}只能镶在${GEM_SLOTS[type] === ATTACK_SLOTS ? "武器与饰品" : "法衣、冠饰、履靴"}上`,
    };
  if (item.gems.length < socketLimit(item)) return { item, replace: -1 };
  const replace = weakestGemBelow(item.gems, type, +rank);
  if (replace < 0) return { error: "孔位已满，所选灵晶不比已镶嵌的更高阶" };
  return { item, replace };
}
const gemRank = (key) => +String(key).split(":")[1] || 0;
// A full item takes a higher-rank gem in place of its weakest one, same type first.
function weakestGemBelow(gems, type, rank) {
  let best = -1;
  gems.forEach((key, i) => {
    if (gemRank(key) >= rank) return;
    const score = (key.split(":")[0] === type ? 10 : 0) - gemRank(key);
    if (best < 0 || score > (gems[best].split(":")[0] === type ? 10 : 0) - gemRank(gems[best]))
      best = i;
  });
  return best;
}
export function socketedGems(item, key, replace) {
  return replace < 0
    ? [...item.gems, key]
    : item.gems.map((gem, i) => (i === replace ? key : gem));
}
export function socketEquipment(profile, uid, key) {
  const plan = planSocket(profile, uid, key);
  if (plan.error) return plan;
  const { item, replace } = plan;
  profile.gems[key]--;
  if (replace >= 0) {
    const out = item.gems[replace];
    profile.gems[out] = (profile.gems[out] || 0) + 1;
  }
  item.gems = socketedGems(item, key, replace);
  profile.stats.sockets++;
  return { item };
}
export function unsocketEquipment(profile, uid, index) {
  const item = profile.inventory.find((i) => i.uid === uid);
  if (!item || !item.gems[index]) return { error: "此处没有灵晶" };
  if (profile.coins < 15) return { error: "拆卸需要 15 灵石" };
  const [key] = item.gems.splice(index, 1);
  profile.gems[key] = (profile.gems[key] || 0) + 1;
  profile.coins -= 15;
  return { item };
}
export function mergeGem(profile, key) {
  const [type, rank] = String(key).split(":");
  if (
    !GEM_TYPES[type] ||
    !Number.isInteger(+rank) ||
    +rank < 1 ||
    +rank >= 5 ||
    !(profile.gems[key] >= 3)
  )
    return { error: "需要三枚同类同阶灵晶，最高五阶" };
  const cap = gemRankCap(profile);
  if (+rank >= cap)
    return { error: `当前境灵晶上限 ${cap} 阶，开荒下一境可继续合成` };
  const next = `${type}:${+rank + 1}`;
  profile.gems[key] -= 3;
  profile.gems[next] = (profile.gems[next] || 0) + 1;
  return { key: next };
}
// Swapping gear carries the higher forge level and the best gems onto the new
// piece; gems that do not fit its sockets go back to the gem pouch.
export function equipItem(profile, item) {
  if (!canEquipItem(profile, item)) return false;
  const worn = profile.inventory.find((i) => i.uid === profile.equipped[item.slot]);
  profile.equipped[item.slot] = item.uid;
  if (!worn || worn === item) return false;
  const forge = worn.forge > item.forge,
    all = [...worn.gems, ...item.gems],
    gems = all.filter((key) => gemFits(item, key)).sort((a, b) => gemRank(b) - gemRank(a)),
    limit = socketLimit(item);
  if (forge) [item.forge, worn.forge] = [worn.forge, item.forge];
  item.gems = gems.slice(0, limit);
  for (const key of [...gems.slice(limit), ...all.filter((key) => !gemFits(item, key))])
    profile.gems[key] = (profile.gems[key] || 0) + 1;
  const moved = forge || worn.gems.length > 0;
  worn.gems = [];
  return moved;
}
export function previewEquip(profile, item) {
  const copy = {
    ...profile,
    gems: { ...profile.gems },
    equipped: { ...profile.equipped },
    inventory: profile.inventory.map((i) => (i.slot === item.slot ? { ...i } : i)),
  };
  equipItem(copy, copy.inventory.find((i) => i.uid === item.uid));
  return copy;
}
export function salvageEquipment(profile, uid) {
  const item = profile.inventory.find((i) => i.uid === uid);
  if (!item || equipped(profile, uid)) return { error: "穿戴中的装备不能分解" };
  if (profile.progression?.reroll?.uid === uid)
    return { error: "请先处理这件灵器的待定洗炼" };
  for (const key of item.gems) profile.gems[key] = (profile.gems[key] || 0) + 1;
  profile.inventory = profile.inventory.filter((i) => i.uid !== uid);
  const ore = 2 + item.tier * 3 + Math.floor(item.forge / 2);
  profile.ore += ore;
  profile.coins += 7 + item.level * 2;
  return { ore };
}
export function bulkSalvageEquipment(profile, maxTier = 1, apply = false) {
  maxTier = Math.min(4, Math.max(0, Math.floor(maxTier)));
  const items = profile.inventory.filter(
    (i) =>
      i.tier <= maxTier &&
      !equipped(profile, i.uid) &&
      i.forge === 0 &&
      !i.gems.length &&
      !i.setId &&
      !i.refined &&
      profile.progression?.reroll?.uid !== i.uid,
  );
  const ore = items.reduce((n, i) => n + 2 + i.tier * 3, 0),
    coins = items.reduce((n, i) => n + 7 + i.level * 2, 0);
  if (apply && items.length) {
    const ids = new Set(items.map((i) => i.uid));
    profile.inventory = profile.inventory.filter((i) => !ids.has(i.uid));
    profile.ore += ore;
    profile.coins += coins;
  }
  return { count: items.length, ore, coins };
}
