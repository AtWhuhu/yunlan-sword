// 存档 v4 灵宠与破境系统：法宝、灵晶共鸣、心法、灵卵与材料已全部移除。
// 保留灵宠（修为+灵石培养）与新增的破境心性（每次破境挑一，共七次）。
import { GEM_TYPES } from "./equipment.js";
import { petLevelCap, petStarCap } from "./progression-caps.js";
const owns = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

export const SYSTEMS = [{ id: "pets", name: "灵宠", level: 4 }];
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
// 通关赠宠：1-3 焰羽雀、2-8 苔角狸、4-8 巡雾獾；已拥有时依次补下一只。
export const STAGE_PET_GRANTS = Object.freeze({ 2: "ember", 15: "moss", 31: "mist" });
export function grantStagePet(p, stageId) {
  if (!p || !p.growth) return null;
  const order = ["ember", "moss", "mist"],
    orderIdx = order.indexOf(STAGE_PET_GRANTS[stageId]);
  if (orderIdx < 0) return null;
  const id = order.slice(orderIdx).find((i) => !p.growth.pets[i]);
  if (!id) return null;
  p.growth.pets[id] = { level: 1, star: 0 };
  if (!p.growth.pet) p.growth.pet = id;
  return id;
}
// 破境心性：三条道途各三阶。第 i 次破境（talents[i]，i 从 0）可挑一阶
// tier ≤ i 的节点；requires 需同道途前置已选。重修清空全部并收灵石。
export const TALENTS = [
  {
    id: "edge",
    path: "锋行",
    name: "锋意",
    tier: 0,
    desc: "攻击提升4%",
    bonuses: { atkMul: 0.04 },
  },
  {
    id: "spark",
    path: "锋行",
    name: "照隙",
    tier: 1,
    requires: "edge",
    desc: "暴击提升1.8%",
    bonuses: { crit: 0.018 },
  },
  {
    id: "cascade",
    path: "锋行",
    name: "余响",
    tier: 2,
    requires: "spark",
    desc: "暴击追斩加一段",
    bonuses: { chain: 1 },
  },
  {
    id: "breathe",
    path: "养息",
    name: "吐纳",
    tier: 0,
    desc: "体力回复+0.8 · 体力上限+10",
    bonuses: { regen: 0.8, stamina: 10 },
  },
  {
    id: "flow",
    path: "养息",
    name: "流转",
    tier: 1,
    requires: "breathe",
    desc: "法诀冷却缩短2.5%",
    bonuses: { skillHaste: 0.025 },
  },
  {
    id: "restore",
    path: "养息",
    name: "生发",
    tier: 2,
    requires: "flow",
    desc: "击杀回复0.4%气血",
    bonuses: { healKill: 0.004 },
  },
  {
    id: "vigor",
    path: "守一",
    name: "归元",
    tier: 0,
    desc: "气血提升55",
    bonuses: { hp: 55 },
  },
  {
    id: "stone",
    path: "守一",
    name: "凝甲",
    tier: 1,
    requires: "vigor",
    desc: "防御提升5",
    bonuses: { def: 5 },
  },
  {
    id: "shelter",
    path: "守一",
    name: "留影",
    tier: 2,
    requires: "stone",
    desc: "减伤2% · 击杀回复0.2%气血",
    bonuses: { ward: 0.02, healKill: 0.002 },
  },
];
export const TALENT_RESET_COST = 120;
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
    pets: {},
    pet: null,
    // 第 i 位 = 第 i 次破境所选心性 id，null 表示尚未挑选。
    talents: [],
    talentResets: 0,
    storyClaims: [],
  };
}
// 心性可挑条件：位次有效、该位尚空、阶数不越位次、同道途前置已选。
export function talentPickError(g, index, id) {
  const t = TALENTS.find((t) => t.id === id);
  if (!t) return "未知心性";
  if (!Number.isInteger(index) || index < 0 || index >= g.talents.length)
    return "请先破境获得心性位";
  if (g.talents[index]) return "该次破境已挑选心性，重修后可改选";
  if (t.tier > index) return "此心性阶数过高，需要更靠后的破境";
  if (t.requires && !g.talents.includes(t.requires))
    return "先选中同道途前置心性";
  return null;
}
export function cleanGrowth(raw, p) {
  raw = raw && typeof raw === "object" ? raw : {};
  const g = newGrowth();
  for (const id of Object.keys(PETS)) {
    if (raw.pets?.[id] && typeof raw.pets[id] === "object")
      g.pets[id] = {
        level: int(raw.pets[id].level, 1, 15),
        star: int(raw.pets[id].star, 0, 5),
      };
  }
  // 旧存档无 growth 段时，把已过的赠宠关补发回来。
  if (p) for (const stageId of Object.keys(STAGE_PET_GRANTS))
    if (p.completed?.includes(+stageId))
      grantStagePet({ growth: g }, +stageId);
  // 存档里出战灵宠合法则以存档为准，否则保留补发阶段自动选中的首宠。
  if (owns(g.pets, raw.pet)) g.pet = raw.pet;
  g.talentResets = int(raw.talentResets);
  const realm = p ? int(p.realm, 0, 7) : 0,
    list = Array.isArray(raw.talents) ? raw.talents : [];
  for (let i = 0; i < Math.min(7, realm); i++) {
    const id = typeof list[i] === "string" ? list[i] : null,
      t = id && TALENTS.find((n) => n.id === id);
    g.talents.push(
      id &&
        t &&
        t.tier <= i &&
        (!t.requires || g.talents.includes(t.requires)) &&
        !g.talents.slice(0, i).includes(id)
        ? id
        : null,
    );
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
  const pet = growthUnlocked(p, "pets") && g.pets[g.pet];
  if (pet) {
    if (g.pet === "ember") b.atk += pet.level * 2 + pet.star * 4;
    if (g.pet === "moss") b.hp += pet.level * 20 + pet.star * 30;
    if (g.pet === "mist") {
      b.def += pet.level * 2 + pet.star * 3;
      b.speed += pet.level;
    }
  }
  for (const id of g.talents) {
    const t = id && TALENTS.find((n) => n.id === id);
    if (t)
      for (const [k, n] of Object.entries(t.bonuses)) b[k] = (b[k] || 0) + n;
  }
  return b;
}
const RESOURCE_NAMES = { coins: "灵石", cultivation: "修为" };
export function growthCost(p, action, id) {
  const g = p.growth;
  if (action === "petLevel") {
    const level = g.pets[id]?.level || 1;
    return { cultivation: 10 + level * 6, coins: 12 + level * 8 };
  }
  if (action === "petStar") {
    const star = g.pets[id]?.star || 0;
    return { cultivation: 30 + star * 10, coins: 90 + star * 60 };
  }
  return {};
}
export function planGrowth(p, action, id) {
  const g = p.growth,
    system = ["petLevel", "petStar", "summon"].includes(action) ? "pets" : null;
  if (!g || !system) return { error: "未知养成操作" };
  if (!growthUnlocked(p, system))
    return { error: `历练${SYSTEMS.find((s) => s.id === system).level}级解锁` };
  if (!owns(PETS, id)) return { error: "未知灵宠" };
  if (!g.pets[id]) return { error: "先通关对应秘境获得这只灵宠" };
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
  const cost = growthCost(p, action, id);
  for (const [key, amount] of Object.entries(cost))
    if ((p[key] || 0) < amount)
      return { error: `${RESOURCE_NAMES[key]}不足，需要${amount}` };
  return { cost };
}
export function grow(p, action, id) {
  const plan = planGrowth(p, action, id);
  if (plan.error) return plan;
  const g = p.growth;
  for (const [key, amount] of Object.entries(plan.cost)) p[key] -= amount;
  if (action === "petLevel") g.pets[id].level++;
  if (action === "petStar") g.pets[id].star++;
  if (action === "summon") g.pet = g.pet === id ? null : id;
  return { done: true };
}
// 破境心性挑选与重修（契约 §3.2：返回 { ok, reason? }）。
export function chooseTalent(p, index, id) {
  if (!p || !p.growth) return { ok: false, reason: "未找到存档" };
  const reason = talentPickError(p.growth, index, id);
  if (reason) return { ok: false, reason };
  p.growth.talents[index] = id;
  return { ok: true };
}
export function resetTalents(p) {
  if (!p || !p.growth) return { ok: false, reason: "未找到存档" };
  const g = p.growth;
  if (!g.talents.some(Boolean))
    return { ok: false, reason: "尚未挑选心性" };
  const cost = TALENT_RESET_COST + g.talentResets * 40;
  if (p.coins < cost)
    return { ok: false, reason: `灵石不足，需要${cost}` };
  p.coins -= cost;
  g.talents = g.talents.map(() => null);
  g.talentResets++;
  return { ok: true, cost };
}
