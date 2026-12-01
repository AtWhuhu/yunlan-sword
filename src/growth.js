import { GEM_TYPES } from "./equipment.js";
import { petLevelCap, petStarCap, artifactLevelCap } from "./progression-caps.js";
const owns = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

export const SYSTEMS = [
  { id: "gems", name: "灵晶共鸣", level: 3 },
  { id: "pets", name: "灵宠", level: 4 },
  { id: "artifacts", name: "独立法宝", level: 6 },
  { id: "mind", name: "功法心法", level: 8 },
];
export const PETS = {
  ember: {
    name: "焰羽雀",
    color: "#ffb183",
    desc: "焰羽散射 · 追击成群妖物",
    skill: "焰羽",
    cd: 4.2,
  },
  moss: {
    name: "苔角狸",
    color: "#a7e6b8",
    desc: "青息回护 · 治疗并震退近敌",
    skill: "青息",
    cd: 7,
  },
  mist: {
    name: "巡雾獾",
    color: "#b9caff",
    desc: "雾团束足 · 群体减速",
    skill: "雾团",
    cd: 5.5,
  },
};
export const ARTIFACTS = {
  seal: {
    name: "悬阳印",
    color: "#ffd78c",
    desc: "数道阳芒贯穿前方，三级起增加射线",
    cd: 16,
  },
  mirror: {
    name: "澄波镜",
    color: "#a1e6ed",
    desc: "护体水镜与环形震波，三级起增加波数",
    cd: 19,
  },
  bell: {
    name: "逐岚铃",
    color: "#d4c3ff",
    desc: "牵引附近普通妖物，再以风环连斩",
    cd: 18,
  },
};
export const MIND_NODES = [
  { id: "edge", path: "锋行", name: "锋意", desc: "每层攻击提升4%" },
  {
    id: "spark",
    path: "锋行",
    name: "照隙",
    desc: "每层暴击提升1.8%",
    requires: "edge",
  },
  {
    id: "cascade",
    path: "锋行",
    name: "余响",
    desc: "暴击可引出追斩，层数提升伤害",
    requires: "spark",
  },
  { id: "breathe", path: "养息", name: "吐纳", desc: "每层体力恢复提升0.8" },
  {
    id: "flow",
    path: "养息",
    name: "流转",
    desc: "每层法诀冷却缩短2.5%",
    requires: "breathe",
  },
  {
    id: "restore",
    path: "养息",
    name: "生发",
    desc: "击杀恢复气血，有触发间隔",
    requires: "flow",
  },
  { id: "vigor", path: "守一", name: "归元", desc: "每层气血提升55" },
  {
    id: "stone",
    path: "守一",
    name: "凝甲",
    desc: "每层防御提升5",
    requires: "vigor",
  },
  {
    id: "shelter",
    path: "守一",
    name: "留影",
    desc: "闪避后获得护盾，层数提升护盾量",
    requires: "stone",
  },
];
const int = (value, min = 0, max = 999999) =>
  Number.isFinite(value)
    ? Math.max(min, Math.min(max, Math.floor(value)))
    : min;
export function growthLevel(p) {
  return Math.min(49, Math.max(1, ...(p.completed || []).map((s) => s + 2)));
}
export function growthUnlocked(p, id) {
  const system = SYSTEMS.find((s) => s.id === id);
  return !!system && growthLevel(p) >= system.level;
}
export function newGrowth() {
  return {
    eggs: 0,
    petFood: 0,
    petSigils: 0,
    artifactDust: 0,
    pets: {},
    pet: null,
    artifacts: {},
    artifact: null,
    nodes: {},
    resets: 0,
    storyClaims: [],
  };
}
export function mindPoints(p) {
  if (!growthUnlocked(p, "mind")) return 0;
  return Math.min(15, 1 + Math.floor((growthLevel(p) - 8) / 3) + p.realm * 2);
}
export function cleanGrowth(raw, p) {
  const legacy = raw === undefined || raw === null;
  raw = raw && typeof raw === "object" ? raw : {};
  const g = newGrowth();
  if (legacy) {
    const n = (p.completed || []).length;
    g.petFood = n * 6;
    g.artifactDust = n * 2;
    g.petSigils = Math.floor(n / 3) * 2;
    g.eggs = p.completed?.includes(2) ? 1 : 0;
  }
  for (const k of ["eggs", "petFood", "petSigils", "artifactDust", "resets"])
    if (!legacy) g[k] = int(raw[k]);
  for (const id of Object.keys(PETS)) {
    if (raw.pets?.[id] && typeof raw.pets[id] === "object")
      g.pets[id] = {
        level: int(raw.pets[id].level, 1, 15),
        star: int(raw.pets[id].star, 0, 5),
      };
  }
  for (const id of Object.keys(ARTIFACTS)) {
    if (raw.artifacts?.[id] && typeof raw.artifacts[id] === "object")
      g.artifacts[id] = { level: int(raw.artifacts[id].level, 1, 9) };
  }
  g.pet = owns(g.pets, raw.pet) ? raw.pet : null;
  g.artifact = owns(g.artifacts, raw.artifact) ? raw.artifact : null;
  let remaining = mindPoints(p);
  for (const node of MIND_NODES) {
    const n = int(raw.nodes?.[node.id], 0, Math.min(3, remaining));
    if (n && (!node.requires || g.nodes[node.requires])) {
      g.nodes[node.id] = n;
      remaining -= n;
    }
  }
  g.storyClaims = Array.from(
    new Set(
      (Array.isArray(raw.storyClaims) ? raw.storyClaims : []).filter(
        (id) => typeof id === "string" && /^story-[0-5]-[0-2]$/.test(id),
      ),
    ),
  );
  return g;
}
export function gemSets(p) {
  const counts = Object.fromEntries(Object.keys(GEM_TYPES).map((t) => [t, 0]));
  for (const item of p.inventory)
    if (p.equipped[item.slot] === item.uid)
      for (const gem of item.gems) {
        const type = gem.split(":")[0];
        if (type in counts) counts[type]++;
      }
  return counts;
}
export function growthBonuses(p) {
  const b = {
    atk: 0,
    hp: 0,
    def: 0,
    crit: 0,
    haste: 0,
    regen: 0,
    speed: 0,
    stamina: 0,
    atkMul: 0,
    hpMul: 0,
    defMul: 0,
    skillHaste: 0,
    burstRange: 0,
    burstAmp: 0,
    chain: 0,
    ward: 0,
    healKill: 0,
  };
  const g = p.growth || newGrowth();
  if (growthUnlocked(p, "gems")) {
    const c = gemSets(p);
    if (c.ruby >= 3) b.atkMul += 0.05;
    if (c.jade >= 3) b.defMul += 0.08;
    if (c.amber >= 3) b.hpMul += 0.08;
    if (c.moon >= 3) b.crit += 0.03;
    if (c.ruby >= 6) {
      b.burstRange += 28;
      b.burstAmp += 0.28;
    }
    if (c.jade >= 6) b.ward += 0.06;
    if (c.amber >= 6) b.healKill += 0.008;
    if (c.moon >= 6) b.chain++;
  }
  const pet = growthUnlocked(p, "pets") && g.pets[g.pet];
  if (pet) {
    if (g.pet === "ember") b.atk += pet.level * 2 + pet.star * 4;
    if (g.pet === "moss") b.hp += pet.level * 20 + pet.star * 30;
    if (g.pet === "mist") {
      b.def += pet.level * 2 + pet.star * 3;
      b.speed += pet.level;
    }
  }
  const artifact = growthUnlocked(p, "artifacts") && g.artifacts[g.artifact];
  if (artifact) {
    if (g.artifact === "seal") b.atk += artifact.level * 3;
    if (g.artifact === "mirror") b.hp += artifact.level * 40;
    if (g.artifact === "bell") {
      b.speed += artifact.level * 2;
      b.def += artifact.level * 2;
    }
  }
  if (growthUnlocked(p, "mind")) {
    const n = g.nodes;
    b.atkMul += (n.edge || 0) * 0.04;
    b.crit += (n.spark || 0) * 0.018;
    b.chain += n.cascade || 0;
    b.regen += (n.breathe || 0) * 0.8;
    b.skillHaste += (n.flow || 0) * 0.025;
    b.healKill += (n.restore || 0) * 0.002;
    b.hp += (n.vigor || 0) * 55;
    b.def += (n.stone || 0) * 5;
    b.ward += (n.shelter || 0) * 0.015;
  }
  return b;
}
const RESOURCE_NAMES = {
  coins: "灵石",
  eggs: "灵卵",
  petFood: "灵饵",
  petSigils: "灵契碎片",
  artifactDust: "器纹砂",
};
export function growthCost(p, action, id) {
  const g = p.growth;
  if (action === "hatch") return { eggs: 1, coins: 60 };
  if (action === "petLevel") {
    const level = g.pets[id]?.level || 1;
    return { petFood: 2 + level * 2, coins: 18 + level * 14 };
  }
  if (action === "petStar") {
    const star = g.pets[id]?.star || 0;
    return { petSigils: 12 + star * 8, coins: 120 + star * 160 };
  }
  if (action === "awaken") return { artifactDust: 10, coins: 120 };
  if (action === "artifactLevel") {
    const level = g.artifacts[id]?.level || 1;
    return { artifactDust: 3 + level * 2, coins: 50 + level * 60 };
  }
  if (action === "mindLearn") return { coins: 60 + (g.nodes[id] || 0) * 35 };
  if (action === "mindReset")
    return {
      coins: g.resets
        ? 80 + Object.values(g.nodes).reduce((a, b) => a + b, 0) * 20
        : 0,
    };
  return {};
}
export function planGrowth(p, action, id) {
  const g = p.growth,
    system = ["hatch", "petLevel", "petStar", "summon"].includes(action)
      ? "pets"
      : ["awaken", "artifactLevel", "artifactEquip"].includes(action)
        ? "artifacts"
        : ["mindLearn", "mindReset"].includes(action)
          ? "mind"
          : null;
  if (!g || !system) return { error: "未知养成操作" };
  if (!growthUnlocked(p, system))
    return { error: `历练${SYSTEMS.find((s) => s.id === system).level}级解锁` };
  if (system === "pets" && !owns(PETS, id))
    return { error: "未知灵宠" };
  if (system === "artifacts" && !owns(ARTIFACTS, id))
    return { error: "未知法宝" };
  if (action === "hatch" && g.pets[id])
    return { error: "已拥有这只灵宠，培养或选择其他灵卵" };
  if (["petLevel", "petStar", "summon"].includes(action) && !g.pets[id])
    return { error: "请先孵化这只灵宠" };
  if (action === "petLevel") {
    const cap = petLevelCap(p);
    if (g.pets[id].level >= cap)
      return {
        error:
          cap >= 15
            ? "灵宠已满级"
            : `当前境灵宠上限 ${cap} 级，开荒后续秘境可继续升级`,
      };
  }
  if (action === "petStar") {
    const cap = petStarCap(p);
    if (g.pets[id].star >= cap)
      return {
        error:
          cap >= 5
            ? "灵宠已满星"
            : `当前境灵宠上限 ${cap} 星，开荒后续秘境可继续升星`,
      };
  }
  if (action === "awaken" && g.artifacts[id])
    return { error: "已经唤醒这件法宝" };
  if (["artifactLevel", "artifactEquip"].includes(action) && !g.artifacts[id])
    return { error: "请先唤醒这件法宝" };
  if (action === "artifactLevel") {
    const cap = artifactLevelCap(p);
    if (g.artifacts[id].level >= cap)
      return {
        error:
          cap >= 9
            ? "法宝已满级"
            : `当前境法宝上限 ${cap} 级，开荒后续秘境可继续培养`,
      };
  }
  if (action === "mindLearn") {
    const node = MIND_NODES.find((n) => n.id === id);
    if (!node) return { error: "未知心法" };
    if ((g.nodes[id] || 0) >= 3) return { error: "已参悟三层" };
    if (node.requires && !g.nodes[node.requires])
      return { error: "先参悟同系前一道心法" };
    if (Object.values(g.nodes).reduce((a, b) => a + b, 0) >= mindPoints(p))
      return { error: "心法点已用尽，历练或破境可增加" };
  }
  if (action === "mindReset" && !Object.keys(g.nodes).length)
    return { error: "尚未分配心法点" };
  const cost = growthCost(p, action, id);
  for (const [key, amount] of Object.entries(cost)) {
    const bag = key === "coins" ? p : g;
    if ((bag[key] || 0) < amount)
      return { error: `${RESOURCE_NAMES[key]}不足，需要${amount}` };
  }
  return { cost };
}
export function grow(p, action, id) {
  const plan = planGrowth(p, action, id);
  if (plan.error) return plan;
  const g = p.growth;
  for (const [key, amount] of Object.entries(plan.cost))
    (key === "coins" ? p : g)[key] -= amount;
  if (action === "hatch") {
    g.pets[id] = { level: 1, star: 0 };
    g.pet = id;
  }
  if (action === "petLevel") g.pets[id].level++;
  if (action === "petStar") g.pets[id].star++;
  if (action === "summon") g.pet = g.pet === id ? null : id;
  if (action === "awaken") {
    g.artifacts[id] = { level: 1 };
    g.artifact = id;
  }
  if (action === "artifactLevel") g.artifacts[id].level++;
  if (action === "artifactEquip") g.artifact = g.artifact === id ? null : id;
  if (action === "mindLearn") g.nodes[id] = (g.nodes[id] || 0) + 1;
  if (action === "mindReset") {
    g.nodes = {};
    g.resets++;
  }
  return { done: true };
}
