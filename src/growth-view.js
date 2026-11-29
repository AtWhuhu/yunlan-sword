import {
  SYSTEMS,
  PETS,
  ARTIFACTS,
  MIND_NODES,
  growthLevel,
  growthUnlocked,
  growthCost,
  gemSets as gemResonance,
  mindPoints,
} from "./growth.js";
import { GEM_TYPES } from "./equipment.js";
import { C } from "./ui.js";
import { drawPet } from "./pet-art.js";
import { drawSystemScene, drawGrowthItem } from "./system-art.js";

const names = {
  coins: "灵石",
  petFood: "灵饵",
  petSigils: "灵契碎片",
  artifactDust: "器纹砂",
  eggs: "灵卵",
};
const cost = (p, action, id) =>
  Object.entries(growthCost(p, action, id) || {})
    .map(([k, n]) => `${names[k]}${n}`)
    .join(" · ") || "免费";
const resonance = {
  ruby: ["攻击提升5%", "破境后，爆体范围与伤害提升"],
  jade: ["防御提升8%", "闪避获得6%气血护盾"],
  amber: ["气血提升8%", "击杀回血0.8%，间隔0.6秒"],
  moon: ["暴击提升3%", "暴击引出追斩，间隔2.5秒"],
};
export function drawGrowth(v) {
  const g = v.game,
    p = g.profile,
    s = p.growth;
  v.growthTab ||= "gems";
  v.panelBase(
    "云岚养成阁",
    `历练${growthLevel(p)}级 · 首次通关解锁，不靠杀怪自动升级`,
  );
  v.tabs(
    SYSTEMS.map((x) => [x.id, x.name]),
    v.growthTab,
    (id) => (v.growthTab = id),
    197,
    (id) => v.hasUpgrade(id),
  );
  const system = SYSTEMS.find((x) => x.id === v.growthTab),
    unlocked = growthUnlocked(p, system.id);
  if (!unlocked && system.id !== "gems") {
    v.text(
      `${system.name} · 历练${system.level}级开放`,
      216,
      300,
      21,
      C.gold,
      "center",
    );
    const descriptions = {
      pets: "孵化三种灵宠，分别擅长群攻、回护和控场；出战后跟随并自动协战，灵饵升级，碎片升星。",
      artifacts:
        "法宝使用独立槽位和独立主动技，培养至3、6、9级时增加射线或波数，不占用武器。",
      mind: "锋行、养息、守一三条分支，前置节点和有限心法点决定流派；可以重置改换路线。",
    };
    v.wrap(descriptions[system.id], 45, 355, 342, 14, C.muted, 27);
    v.button("growthMap", "继续历练", 98, 520, 236, 42, () => v.open("map"));
    return;
  }
  if (system.id === "gems") {
    const sets = gemResonance(p);
    Object.entries(GEM_TYPES).forEach(([id, spec], i) => {
      const y = 248 + i * 84,
        n = sets[id] || 0;
      v.rect(24, y, 384, 76, 9, "#232b44", "#938fb244");
      v.gearIcon("gem", 48, y + 36, 30, spec.color, {
        tier: unlocked && n >= 6 ? 4 : unlocked && n >= 3 ? 2 : 0,
      });
      v.text(`${spec.name} · 已镶嵌${n}枚`, 72, y + 20, 14, C.ink);
      v.text(
        `三枚：${resonance[id][0]}`,
        70,
        y + 42,
        11,
        unlocked && n >= 3 ? C.gold : C.muted,
      );
      v.text(
        `六枚：${resonance[id][1]}`,
        70,
        y + 61,
        11,
        unlocked && n >= 6 ? C.gold : C.muted,
      );
    });
    v.text(
      unlocked
        ? "只计算已穿戴装备，同色不同级均计数"
        : "历练3级开放共鸣；基础镶嵌仍可在工坊使用",
      216,
      611,
      11,
      C.muted,
      "center",
    );
    v.button("growthSocket", "镶嵌／拆卸", 28, 641, 180, 38, () => {
      v.forgeTab = "socket";
      v.open("forge");
    }, "primary", false, v.hasUpgrade("workshopSocket"));
    v.button(
      "growthGemMerge",
      "灵晶三合一",
      222,
      641,
      180,
      38,
      () => {
        v.forgeTab = "gems";
        v.open("forge");
      },
      "secondary",
      false,
      v.hasUpgrade("gemMerge"),
    );
  } else if (system.id === "pets") {
    v.petChoice ||= "ember";
    Object.entries(PETS).forEach(([id, spec], i) =>
      v.button(
        `petPick${id}`,
        spec.name,
        26 + i * 129,
        250,
        122,
        32,
        () => (v.petChoice = id),
        id === v.petChoice ? "selected" : "secondary",
        false,
        v.hasUpgrade("pets", id),
      ),
    );
    const id = v.petChoice,
      spec = PETS[id],
      owned = s.pets[id];
    drawSystemScene(v, 2, 24, 294, 384, 145, 0.06);
    v.rect(72, 301, 288, 25, 12, "#18243bd4", "#d2c8e344");
    v.text(
      `灵卵 ${s.eggs} · 灵饵 ${s.petFood} · 灵契碎片 ${s.petSigils}`,
      216,
      312,
      12,
      C.gold,
      "center",
    );
    drawPet(v, id, 216, 397, 2.2, g.visualTime);
    v.text(spec.name, 216, 444, 23, spec.color, "center");
    v.text(spec.desc, 216, 472, 12, C.muted, "center");
    if (!owned) {
      v.button("petHatch", "选定孵化", 82, 515, 268, 40, () =>
        g.grow("hatch", id), "primary", false, v.hasUpgrade("petHatch", id));
      v.text(cost(p, "hatch", id), 216, 576, 12, C.gold, "center");
    } else {
      v.text(
        `${owned.level}级 · ${owned.star}星 · ${s.pet === id ? "正在出战" : "待命"}`,
        216,
        500,
        13,
        C.ink,
        "center",
      );
      v.button(
        "petSummon",
        s.pet === id ? "收回灵宠" : "出战",
        28,
        528,
        118,
        37,
        () => g.grow("summon", id),
        "secondary",
        false,
        v.hasUpgrade("petSummon", id),
      );
      v.button(
        "petLevel",
        "喂养升级",
        158,
        528,
        118,
        37,
        () => g.grow("petLevel", id),
        "primary",
        owned.level >= 15,
        v.hasUpgrade("petLevel", id),
      );
      v.button(
        "petStar",
        "灵契升星",
        288,
        528,
        118,
        37,
        () => g.grow("petStar", id),
        "primary",
        owned.star >= 5,
        v.hasUpgrade("petStar", id),
      );
      v.text(`升级：${cost(p, "petLevel", id)}`, 38, 594, 12, C.muted);
      v.text(`升星：${cost(p, "petStar", id)}`, 38, 619, 12, C.muted);
    }
    v.wrap(
      "只可出战一只。首次通关第三道历练获得灵卵；刷怪得灵饵，精英得碎片，首领再得灵卵。",
      36,
      659,
      360,
      11,
      C.muted,
      18,
    );
  } else if (system.id === "artifacts") {
    v.artifactChoice ||= "seal";
    Object.entries(ARTIFACTS).forEach(([id, spec], i) =>
      v.button(
        `artifactPick${id}`,
        spec.name,
        26 + i * 129,
        250,
        122,
        32,
        () => (v.artifactChoice = id),
        id === v.artifactChoice ? "selected" : "secondary",
        false,
        v.hasUpgrade("artifacts", id),
      ),
    );
    const id = v.artifactChoice,
      spec = ARTIFACTS[id],
      owned = s.artifacts[id];
    drawSystemScene(v, 3, 24, 289, 384, 151, 0.12);
    v.rect(96, 301, 240, 25, 12, "#18243bd4", "#d2c8e344");
    v.text(
      `器纹砂 ${s.artifactDust} · ${owned ? owned.level + "级" : "未唤醒"}`,
      216,
      314,
      14,
      C.gold,
      "center",
    );
    drawGrowthItem(v, {seal:6,mirror:7,bell:8}[id],216,378,137,Math.min(5,2+Math.floor((owned?.level||1)/3)));
    v.text(spec.name, 216, 451, 23, spec.color, "center");
    v.wrap(spec.desc, 45, 484, 342, 13, C.muted, 23);
    if (!owned)
      v.button("artifactAwaken", "唤醒法宝", 82, 550, 268, 40, () =>
        g.grow("awaken", id), "primary", false, v.hasUpgrade("artifactAwaken", id));
    else {
      v.button(
        "artifactEquip",
        s.artifact === id ? "卸下法宝" : "装备法宝",
        40,
        550,
        164,
        40,
        () => g.grow("artifactEquip", id),
        "secondary",
        false,
        v.hasUpgrade("artifactEquip", id),
      );
      v.button(
        "artifactLevel",
        "器纹培养",
        222,
        550,
        164,
        40,
        () => g.grow("artifactLevel", id),
        "primary",
        owned.level >= 9,
        v.hasUpgrade("artifactLevel", id),
      );
    }
    v.text(
      cost(p, owned ? "artifactLevel" : "awaken", id),
      216,
      624,
      12,
      C.gold,
      "center",
    );
    v.wrap(
      "3、6、9级改变攻击数量。装备后从战场左侧法宝按钮施放；独立冷却，不消耗法诀体力。",
      36,
      662,
      360,
      11,
      C.muted,
      18,
    );
  } else {
    const used = Object.values(s.nodes).reduce((a, b) => a + b, 0),
      total = mindPoints(p);
    ["锋行", "养息", "守一"].forEach((path, col) => {
      const x = 25 + col * 130;
      v.text(path, x + 60, 259, 17, C.gold, "center");
      MIND_NODES.filter((n) => n.path === path).forEach((node, row) => {
        const y = 280 + row * 105,
          rank = s.nodes[node.id] || 0;
        v.rect(x, y, 122, 97, 8, "#232b44", "#938fb244");
        v.button(
          `mind${node.id}`,
          `${node.name} ${rank}/3`,
          x + 3,
          y + 4,
          116,
          29,
          () => g.grow("mindLearn", node.id),
          rank ? "selected" : "secondary",
          rank >= 3 || used >= total,
          v.hasUpgrade("mind", node.id),
        );
        v.wrap(node.desc, x + 8, y + 48, 106, 10, C.muted, 16);
        v.text(
          `${node.requires && !s.nodes[node.requires] ? "需前置 · " : ""}灵石${growthCost(p, "mindLearn", node.id).coins}`,
          x + 8,
          y + 86,
          9,
          C.muted,
        );
      });
    });
    v.text(
      `心法点 ${used} / ${total} · 每点悟道消耗灵石`,
      216,
      621,
      13,
      C.gold,
      "center",
    );
    v.text(
      "首次通关与手动破境增加点数，上限15点",
      216,
      646,
      11,
      C.muted,
      "center",
    );
    v.button(
      "mindReset",
      "重修心法",
      118,
      668,
      196,
      36,
      () =>
        v.confirm(
          "重修心法",
          `消耗${cost(p, "mindReset")}，返还全部心法点，不返还悟道时投入的灵石。`,
          () => g.grow("mindReset"),
        ),
      "secondary",
      !used,
    );
  }
}
