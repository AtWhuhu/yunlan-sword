// Menu view-models: pure data + actions ported from cloudwake-view.js
// (home/nav/bag) and render.js (vault/lootFilter/salvage/detail/settings/
// help). No painter imports — widgets consume these plain objects.
import { W, CLASSES, REALMS, STAGES } from "../../../../../../src/content.js";
import {
  SLOTS,
  SLOT_NAMES,
  QUALITY,
  itemPower,
  equipped,
  statText,
  levelText,
  itemStats,
  quickMergeEquipment,
  bulkSalvageEquipment,
  STAT_NAMES,
  AFFIX_STYLE_NAMES,
  WEAPON_TRAITS,
  GEM_TYPES,
  socketLimit,
} from "../../../../../../src/equipment.js";
import {
  canEquipItem,
  equipMinRealm,
} from "../../../../../../src/progression-caps.js";
import { GEAR_SETS } from "../../../../../../src/late-content.js";
import { growthLevel } from "../../../../../../src/growth.js";
import {
  STORY_CHAPTERS,
  nextStoryNode,
  storyReady,
  storyStatus,
} from "../../../../../../src/story.js";
import { clamp } from "../../../../../../src/world.js";
import { REGIONS } from "../../../../../../src/content.js";
import { systemRoomIndex } from "./layout.js";

export const P = {
  ink: "#423224",
  muted: "#72563d",
  silver: "#6b513a",
  coral: "#a45a23",
  deep: "#fff8e7",
  line: "#b58b553b",
  violet: "#b9a6ed",
  gold: "#97501e",
  red: "#c84b27",
  jade: "#69507b",
};
export const QUALITY_COLORS = QUALITY.map((q) => q.color);

// ---------------------------------------------------------------- home
export function homeModel(g, ui) {
  const p = g.profile;
  const m = {
    hasProfile: !!p,
    clsTitle: g.cls.title,
    heroIndex: Math.floor(g.cls.hero / 4),
    ready: ui.ready(),
    error: !!ui.assets.error,
    sparkSeeds: 8,
  };
  if (p) {
    m.coins = p.coins.toLocaleString("zh-CN");
    m.clsRealm = `${g.cls.name} · ${REALMS[p.realm]}`;
    m.power = g.stats.power.toLocaleString("zh-CN");
    m.growth = `历练 ${growthLevel(p)} 级`;
    const node = nextStoryNode(p);
    const stage = STAGES[node.stage];
    m.story = {
      title: `主线 · ${STORY_CHAPTERS[node.region].title}`,
      sub:
        storyStatus(p, node) === "ready"
          ? "一段山海已落笔 · 前往领赏"
          : `${node.title} · ${stage.name}`,
      tap: () => ui.open("story"),
    };
    m.systems = [
      ["growth", "养成阁", "灵晶与灵宠", "pet"],
      ["progression", "进阶阁", "飞剑与经脉", "flight"],
      ["farming", "巡猎挂机", "在线 / 离线", "mind"],
    ].map(([id, label, sub, icon], i) => ({
      id, label, sub, icon, x: 20 + i * 133,
      upgrade: ui.hasUpgrade(id),
      tap: () => ui.open(id),
    }));
    m.settingsTap = () => ui.open("settings");
    m.storyTap = m.story.tap;
    m.startLabel = m.ready ? "继续历练" : "山海绘卷载入中…";
  } else {
    m.classes = CLASSES.map((cls, i) => ({
      id: cls.id,
      x: 20 + i * 133,
      name: cls.name,
      desc: cls.desc.split(" · ")[0],
      selected: cls.id === g.selectedClass,
      tap: () => {
        g.selectedClass = cls.id;
        g.emit("equip");
      },
    }));
    m.startLabel = m.ready ? "踏入仙途" : "山海绘卷载入中…";
    m.helpTap = () => ui.open("help");
  }
  m.startTap = () => {
    if (m.ready) {
      g.start();
      ui.close();
    }
  };
  m.retryTap = () => ui.assets.retry?.();
  return m;
}

// ---------------------------------------------------------------- camp
export const CAMP_BUILDINGS = [
  { id: "map", panel: "map", title: "秘境阵台", sub: "六境历练 · 入境", icon: "map", palette: "gold", nx: 0.50, ny: 0.22 },
  { id: "cultivation", panel: "cultivation", title: "悟道灵泉", sub: "破境 · 法诀 · 转修", icon: "mind", palette: "mint", upgradeKey: "cultivation", nx: 0.21, ny: 0.36 },
  { id: "story", panel: "story", title: "云岚行记", sub: "主线 · 领赏", icon: "story", palette: "coral", nx: 0.79, ny: 0.36 },
  { id: "progression", panel: "progression", title: "进阶剑阁", sub: "飞剑 · 经脉 · 试炼", icon: "flight", palette: "gold", upgradeKey: "progression", nx: 0.50, ny: 0.49 },
  { id: "forge", panel: "forge", title: "炼器工坊", sub: "淬火 · 合成 · 灵晶", icon: "forge", palette: "coral", upgradeKey: "workshop", nx: 0.22, ny: 0.58 },
  { id: "growth", panel: "growth", title: "养成灵阁", sub: "灵宠 · 法宝 · 心法", icon: "pet", palette: "mint", upgradeKey: "growth", nx: 0.78, ny: 0.60 },
  { id: "bag", panel: "bag", title: "宗门藏库", sub: "行囊 · 装备 · 宝库", icon: "robe", palette: "paper", upgradeKey: "bag", nx: 0.25, ny: 0.76 },
  { id: "farming", panel: "farming", title: "巡猎剑台", sub: "巡猎 · 挂机", icon: "coins", palette: "paper", nx: 0.75, ny: 0.78 },
];

export function campModel(g, ui) {
  const p = g.profile;
  const stageIdx = clamp(p?.unlocked ?? g.stageId ?? 0, 0, STAGES.length - 1);
  const stage = STAGES[stageIdx];
  const region = REGIONS[stage.region];
  return {
    title: "云岚宗",
    clsRealm: p ? `${g.cls.name} · ${REALMS[p.realm]}` : g.cls.title,
    power: g.stats.power.toLocaleString("zh-CN"),
    coins: p ? p.coins.toLocaleString("zh-CN") : "0",
    ore: p ? p.ore.toLocaleString("zh-CN") : "0",
    stageLabel: `${region.name} · ${stage.name}`,
    buildings: CAMP_BUILDINGS.map((b) => {
      let upgrade = false;
      if (p) {
        if (b.id === "story") upgrade = storyReady(p);
        else if (b.id === "farming") upgrade = !!(p.farming?.last?.unread || p.farming?.pending?.kind === "offline");
        else if (b.upgradeKey) upgrade = ui.hasUpgrade(b.upgradeKey);
      }
      return {
        ...b,
        upgrade,
        tap: () => ui.open(b.panel),
      };
    }),
    enterTap: () => {
      const target = STAGES[Math.min(47, p?.unlocked || 0)];
      ui.confirmEntry(target, () => { if (g.enter(target.id)) ui.close(); });
    },
    homeTap: () => {
      ui.close();
      g.home();
    },
    settingsTap: () => ui.open("settings"),
  };
}

// ---------------------------------------------------------------- nav
export const NAV_TABS = [
  ["home", "归山", "home"],
  ["bag", "行囊", "robe"],
  ["map", "秘境", "story"],
  ["cultivation", "修行", "orbit"],
  ["forge", "工坊", "forge"],
];
export function navTop(ui) {
  const off = ui.contentOffset ? ui.contentOffset() : 0;
  return (ui.viewportHeight || 800) - off - (ui.bottomPad || 0) - 65;
}

export function navModel(g, ui) {
  return {
    top: navTop(ui),
    height: 65 + (ui.bottomPad || 0),
    tabs: NAV_TABS.map(([id, label, icon], i) => ({
      id,
      label,
      icon,
      x: (i * W) / 5,
      selected: id === "home" ? g.mode === "home" && !ui.panel : ui.panel === id,
      upgrade: ui.hasUpgrade(id === "forge" ? "workshop" : id),
      tap: () => {
        if (id === "home") {
          ui.close();
          g.home();
        } else if (ui.panel === id) ui.close();
        else ui.open(id, { replace: true });
      },
    })),
  };
}

// ---------------------------------------------------------- panel shell
export function shellModel(g, ui, title, subtitle) {
  const p = g.profile;
  return {
    room: systemRoomIndex(ui),
    title,
    subtitle,
    coins: p ? `灵石 ${p.coins}` : "",
    ore: p ? `玄铁 ${p.ore}` : "",
    essence: p ? `核心 ${p.essence}` : "",
    closeTap: () => ui.back(),
  };
}

// ---------------------------------------------------------------- bag
export const BAG_FILTERS = [
  ["all", "全部"],
  ["weapon", "武器"],
  ["armor", "衣冠履"],
  ["jewel", "戒与符"],
];
export function bagItems(g, ui) {
  const p = g.profile;
  const bag = p.inventory.filter((i) => !equipped(p, i.uid));
  let items = bag
    .filter(
      (i) =>
        ui.bagFilter === "all" ||
        (ui.bagFilter === "weapon" && i.slot === "weapon") ||
        (ui.bagFilter === "armor" && ["robe", "boots", "crown"].includes(i.slot)) ||
        (ui.bagFilter === "jewel" && ["ring", "charm"].includes(i.slot)),
    )
    .sort((a, b) => itemPower(b) - itemPower(a));
  if (ui.bagFilter === "all") {
    const groups = SLOTS.map((slot) => items.filter((item) => item.slot === slot));
    items = Array.from(
      { length: Math.max(0, ...groups.map((a) => a.length)) },
      (_, rank) => groups.flatMap((a) => (a[rank] ? [a[rank]] : [])),
    ).flat();
  }
  return { bag, items };
}
const tileModel = (g, ui, item, slot) => ({
  uid: item?.uid || null,
  slot: item?.slot || slot,
  tier: item ? item.tier : -1,
  color: item ? QUALITY_COLORS[item.tier] : "#777e9d",
  forge: item?.forge || 0,
  compact: item ? `${QUALITY[item.tier].name[0]}·${levelText(item)}` : "",
  worn: item ? !!equipped(g.profile, item.uid) : false,
  upgrade: item
    ? ui.hasUpgrade(equipped(g.profile, item.uid) ? "gearItem" : "bagItem", item.uid)
    : false,
  name: item
    ? (item.name.replace(/\s+/g, "").length > 6
        ? item.name.replace(/\s+/g, "").slice(0, 5) + "…"
        : item.name.replace(/\s+/g, ""))
    : "",
  nameColor: item ? QUALITY_COLORS[item.tier] || P.silver : P.silver,
  tap: item ? () => { ui.itemId = item.uid; g?.emit?.("uiClick"); } : null,
});
export const BAG_COLUMNS = 4;
export const BAG_PAGE_SIZE = BAG_COLUMNS * 3;
export const BAG_GRID_TOP = 472;
export const BAG_GRID_BOTTOM = 702;

export const bagPages = (g, ui) => Math.max(1, Math.ceil(bagItems(g, ui).items.length / BAG_PAGE_SIZE));

export function bagModel(g, ui) {
  const p = g.profile;
  const { bag, items } = bagItems(g, ui);
  const perPage = BAG_PAGE_SIZE,
    pages = Math.max(1, Math.ceil(items.length / perPage));
  ui.page = clamp(ui.page, 0, pages - 1);
  const left = ["weapon", "crown", "ring"],
    right = ["robe", "boots", "charm"];
  return {
    shell: shellModel(g, ui, "行囊", "器 藏 山 海 · 锋 芒 自 成"),
    previewName: items[ui.page * perPage]?.name || "",
    coins: p.coins.toLocaleString("zh-CN"),
    heroIndex: Math.floor(g.cls.hero / 4),
    clsRealm: `${g.cls.name} · ${REALMS[p.realm]}`,
    power: `武力  ${g.stats.power.toLocaleString("zh-CN")}`,
    stats: [
      ["攻击", g.stats.atk],
      ["气血", g.stats.hp],
      ["防御", g.stats.def],
      ["暴击", statText("crit", g.stats.crit)],
    ],
    gear: [left, right].map((list, col) =>
      list.map((slot, row) => {
        const item = p.inventory.find((a) => a.uid === p.equipped[slot]);
        return {
          slot,
          x: col ? 340 : 28,
          y: 99 + row * 71,
          slotName: SLOT_NAMES[slot],
          labelX: col ? -10 : 72,
          labelAlign: col ? "right" : "left",
          item: tileModel(g, ui, item, slot),
        };
      }),
    ),
    count: `${bag.length} / ${120 - (p.inventory.length - bag.length)}`,
    page: ui.page,
    pages,
    filter: ui.bagFilter,
    tabs: BAG_FILTERS.map(([id, label], i) => ({
      id,
      label,
      x: 22 + i * 98,
      selected: ui.bagFilter === id,
      upgrade:
        id === "all" ? ui.hasUpgrade("bagItem") : ui.hasUpgrade("bagFilter", id),
      tap: () => {
        ui.bagFilter = id;
        ui.page = 0;
        g?.emit?.("uiTab");
      },
    })),
    items: items
      .slice(ui.page * perPage, ui.page * perPage + perPage)
      .map((item, i) => ({
        x: 26 + (i % BAG_COLUMNS) * 99,
        y: BAG_GRID_TOP + Math.floor(i / BAG_COLUMNS) * 76,
        item: tileModel(g, ui, item, item.slot),
      })),
    empty: !items.length,
    guideTap: () => ui.open("gearGuide"),
    prevTap: () => { ui.page--; g?.emit?.("uiClick"); },
    nextTap: () => { ui.page++; g?.emit?.("uiClick"); },
    prevDisabled: ui.page === 0,
    nextDisabled: ui.page === pages - 1,
    equipBestTap: () => g.equipBest(),
    equipBestUpgrade: ui.hasUpgrade("equipBest"),
    mergeTap: () => {
      const plan = quickMergeEquipment(p);
      if (!plan.count) {
        g.notify("没有可安全合成的三件套，或灵石不足");
        g?.emit?.("uiError");
        return;
      }
      ui.confirm(
        "批量安全合成",
        `合成 ${plan.count} 次，消耗 ${plan.cost} 灵石。仅使用未穿戴、未锻造、未镶嵌的凡／良／灵品；高品质与已培养装备保留。`,
        () => g.quickMerge(),
      );
    },
    mergeUpgrade: ui.hasUpgrade("quickMerge"),
    salvageTap: () => {
      ui.salvageSource = "bag";
      ui.open("salvage");
    },
    vaultTap: () => ui.open("vault"),
    vaultCount: p.vault.length,
  };
}

// ---------------------------------------------------------------- vault
export function vaultModel(g, ui) {
  const p = g.profile,
    items = [...p.vault].sort((a, b) => itemPower(b) - itemPower(a));
  ui.page = clamp(ui.page, 0, Math.max(0, Math.ceil(items.length / 7) - 1));
  return {
    shell: shellModel(g, ui, "宗门宝库",
      `满包灵器自动寄存 · ${items.length} / 600 件 · 随存档保留`),
    takeTap: () => g.takeVault(),
    takeDisabled: !items.length,
    salvageTap: () => {
      ui.salvageSource = "vault";
      ui.open("salvage");
    },
    filterTap: () => {
      ui.lootReturn = "vault";
      ui.open("lootFilter");
    },
    items: items.slice(ui.page * 7, ui.page * 7 + 7).map((item, i) => {
      const color = QUALITY[item.tier].color;
      return {
        y: 279 + i * 54,
        slot: item.slot,
        tier: item.tier,
        color,
        name: item.name + " +" + item.forge,
        sub: `${QUALITY[item.tier].name} · ${SLOT_NAMES[item.slot]} · 武力 ${itemPower(item)}`,
        takeTap: () => {
          if (g.takeVault(item.uid)) {
            ui.open("bag");
            ui.itemId = item.uid;
          }
        },
      };
    }),
    empty: !items.length,
    page: ui.page,
    pages: Math.max(1, Math.ceil(items.length / 7)),
    prevTap: () => ui.page--,
    nextTap: () => ui.page++,
    prevDisabled: ui.page === 0,
    nextDisabled: ui.page >= Math.ceil(items.length / 7) - 1,
  };
}

// ------------------------------------------------------------ lootFilter
export function lootFilterModel(g, ui) {
  const p = g.profile;
  return {
    shell: shellModel(g, ui, "掉落整理",
      "只影响之后拾取的地面装备，不会改动现有行囊或宝库"),
    floors: QUALITY.slice(0, 5).map((q, i) => ({
      label: i ? "保留" + q.name + "及以上" : "全部保留",
      x: 24 + (i % 2) * 196,
      y: 205 + Math.floor(i / 2) * 55,
      selected: p.settings.salvageFloor === i,
      tap: () => {
        p.settings.salvageFloor = i;
        g.saveNow();
      },
    })),
    current:
      "当前：" +
      (p.settings.salvageFloor
        ? "低于" + QUALITY[p.settings.salvageFloor].name + "自动分解"
        : "不自动分解任何装备"),
    backTap: () => ui.open("vault"),
  };
}

// --------------------------------------------------------------- salvage
export function salvageModel(g, ui) {
  const p = g.profile,
    tier = ui.salvageTier ?? 1,
    plan = bulkSalvageEquipment(
      ui.salvageSource === "vault" ? { ...p, inventory: p.vault } : p,
      tier,
    );
  return {
    shell: shellModel(
      g,
      ui,
      ui.salvageSource === "vault" ? "宝库批量分解" : "批量分解",
      "按品质筛选；穿戴中、已锻造、已镶嵌的装备一律保留",
    ),
    tier,
    tiers: QUALITY.slice(0, 5).map((q, i) => ({
      label: `${q.name}及以下`,
      x: 24 + (i % 3) * 131,
      y: 199 + Math.floor(i / 3) * 45,
      selected: tier === i,
      tap: () => (ui.salvageTier = i),
    })),
    count: `可分解 ${plan.count} 件`,
    yield: `回收玄铁 ${plan.ore} · 灵石 ${plan.coins}`,
    nowLabel: `分解 ${plan.count} 件`,
    nowDisabled: !plan.count,
    nowTap: () =>
      ui.confirm(
        "确认批量分解",
        `分解 ${plan.count} 件${QUALITY[tier].name}及以下闲置装备，回收 ${plan.ore} 玄铁与 ${plan.coins} 灵石；此操作不可撤销。`,
        () => g.bulkSalvage(tier, ui.salvageSource),
      ),
    backLabel: ui.salvageSource === "vault" ? "返回宝库" : "返回行囊",
    backTap: () => ui.open(ui.salvageSource === "vault" ? "vault" : "bag"),
  };
}

// ---------------------------------------------------------------- detail
export function detailModel(g, ui) {
  const p = g.profile,
    item = p.inventory.find((i) => i.uid === ui.itemId);
  if (!item) {
    ui.itemId = null;
    return null;
  }
  const color = QUALITY[item.tier].color,
    gain = g.equipmentGain(item),
    canWear = canEquipItem(p, item),
    needRealm = equipMinRealm(item.tier),
    worn = p.inventory.find((i) => i.uid === p.equipped[item.slot]),
    stats = itemStats(item),
    compare = worn ? itemStats(worn) : null;
  return {
    uid: item.uid,
    color,
    tier: item.tier,
    slot: item.slot,
    title: `${item.name} +${item.forge}`,
    sub: `${QUALITY[item.tier].name} · ${levelText(item)} · ${SLOT_NAMES[item.slot]} · 灵器武力 ${itemPower(item)}`,
    gain: equipped(p, item.uid)
      ? "正在佩戴"
      : !canWear
        ? `需${REALMS[needRealm]}境方可佩戴`
        : `换上后角色武力 ${gain >= 0 ? "+" : "−"}${Math.abs(gain)}`,
    gainColor: equipped(p, item.uid)
      ? P.muted
      : !canWear
        ? P.red
        : gain > 0
          ? "#9be3b0"
          : P.red,
    setLine:
      item.setId || item.refined
        ? `${GEAR_SETS[item.setId]?.name || "无套系"}${item.refined ? " · 已精炼" : ""} · 自动整理保留`
        : "",
    statsTitle: "灵器属性",
    compareTitle: worn?.uid === item.uid ? "当前佩戴" : "与当前佩戴比较",
    stats: Object.entries(stats)
      .filter(([, value]) => value > 0)
      .map(([key, value]) => {
        const delta = value - (compare?.[key] || 0);
        return {
          text: `${STAT_NAMES[key]} ${statText(key, value)}`,
          delta:
            worn?.uid === item.uid
              ? ""
              : `${delta >= 0 ? "+" : "−"}${statText(key, Math.abs(delta))}`,
          deltaColor: delta >= 0 ? P.jade : P.red,
        };
      }),
    affixes: item.affixes.map((a, i) => ({
      text: `${i ? "副词条" : `主词条 · ${AFFIX_STYLE_NAMES[a.stat] || STAT_NAMES[a.stat]}`}  ${STAT_NAMES[a.stat]} +${statText(a.stat, a.value)}`,
      color,
    })),
    affixHint: item.affixes.length ? "" : "凡器可合成升阶，良品起多一条副词条",
    trait: WEAPON_TRAITS[item.trait]
      ? {
          title: `法宝特效 · ${WEAPON_TRAITS[item.trait].name}（不计入武力）`,
          desc: WEAPON_TRAITS[item.trait].desc,
        }
      : { title: "可锻造与镶嵌，打造自己的属性取舍", desc: "" },
    gems: Array.from({ length: socketLimit(item) }, (_, i) => {
      const key = item.gems[i],
        gem = key && GEM_TYPES[key.split(":")[0]];
      return {
        x: 84 + i * 128,
        color: gem?.color || "#bd9c6d",
        iconColor: gem?.color || "#bd9c6d",
        label: gem ? `${gem.name} ${key.split(":")[1]}阶` : "空孔位",
        labelColor: gem?.color || P.muted,
        tier: key ? Math.min(5, +key.split(":")[1] - 1) : -1,
      };
    }),
    equipLabel: equipped(p, item.uid)
      ? "正在佩戴"
      : !canWear
        ? `需${REALMS[needRealm]}境`
        : "佩戴此装备",
    equipDisabled: !!equipped(p, item.uid) || !canWear,
    equipUpgrade: ui.hasUpgrade("equip", item.uid),
    equipTap: () => g.equip(item.uid),
    forgeUpgrade: ui.hasUpgrade("forge", item.uid),
    forgeTap: () => {
      ui.selectedEquipment = item.uid;
      ui.itemId = null;
      ui.open("forge");
      ui.forgeTab = "forge";
    },
    socketUpgrade: ui.hasUpgrade("socket", item.uid),
    socketTap: () => {
      ui.selectedEquipment = item.uid;
      ui.itemId = null;
      ui.open("forge");
      ui.forgeTab = "socket";
    },
    salvageDisabled: !!equipped(p, item.uid),
    salvageTap: () =>
      ui.confirm("分解灵器", `分解${item.name}，获得玄铁与灵石，全部灵晶返还。`, () => {
        g.transact("salvage", item.uid);
        ui.itemId = null;
      }),
    closeTap: () => (ui.itemId = null),
  };
}

// -------------------------------------------------------------- settings
export function settingsModel(g, ui) {
  const p = g.profile;
  return {
    shell: shellModel(g, ui, "山门补给",
      "进度保存在当前设备；换设备前请导出存档，不含账号或云同步"),
    toggles: [
      ["music", "场景音乐"],
      ["sound", "战斗音效"],
      ["shake", "命中震屏"],
      ["pickup", "靠近自动拾取"],
    ].map(([id, label], i) => ({
      id,
      label,
      y: 202 + i * 53,
      on: !!p.settings[id],
      tap: () => {
        p.settings[id] = !p.settings[id];
        g.emit("settings");
        g.saveNow();
      },
    })),
    potions: p.potions,
    buyTap: () => g.buyPotion(),
    exportTap: () => {
      g.saveNow();
      g.emit("export");
    },
    importTap: () => g.emit("import"),
    helpTap: () => ui.open("help"),
    homeTap: () => {
      ui.close();
      g.home();
    },
  };
}

// ------------------------------------------------------------------ help
export function helpModel(g, ui) {
  const touch = ui.touch !== false;
  return {
    shell: shellModel(g, ui, "修行小笺",
      "武力不会随击杀数自动升级，装备与修炼才是你的成长来源"),
    notes: [
      [
        "壹 · 探索与历练",
        touch
          ? "触摸空地前往，按住拖动走位，松手停止。法诀默认自动释放，需要时展开切换手动。攒材料、升阶装备和养成是修行核心。"
          : "WASD或方向键移动，点击地面也可前往；法诀默认自动释放，可展开切换手动。积攒材料和叠加养成提升武力。",
      ],
      [
        "贰 · 气血与体力",
        "气血归零会暂退，已拾取物品不掉落。法诀消耗体力并遵守冷却，体力自然恢复。战斗中点回春丹可补充气血与体力。",
      ],
      [
        "叁 · 爆装与拾取",
        "普通妖灵有概率掉装，领主和首领必掉。靠近地面光柱拾取，打开行囊比较属性，或一键穿戴最优装备。",
      ],
      [
        "肆 · 工坊三术",
        "三件同部位同品质闲置装备合成升品质；锻造必成功；灵晶镶嵌可拆回。分解闲置装备可获得玄铁。",
      ],
      [
        "伍 · 手动修行",
        "积攒修为、灵石、灵脉核心，在修行中手动破境、提升法诀。三职业在宗门可自由转修，法诀进度独立。",
      ],
      [
        "陆 · 探索与存档",
        "按金色箭头寻踪刷怪、追猎领主或直奔首领决战。每五秒自动存档，菜单暂停时战斗停下；换设备先导出。音效与特效来源：vinish.dev (CC BY 4.0)。",
      ],
    ],
    hint1: touch
      ? "触摸移动 · 法诀自动 · 积材料升阶"
      : "Q / E / F 手动法诀 · R 回春丹",
    hint2: touch
      ? "底部打开行囊、秘境、修行与工坊"
      : "I 行囊 · M 秘境 · C 修行 · B 工坊 · P 暂停",
  };
}

// --------------------------------------------------------- farmingResult
export function farmingResultModel(g, ui) {
  const run = g.profile?.farming.last;
  if (!run) return null;
  const rewards = run.rewards,
    net = run.earned - run.spent,
    place = REGIONS[STAGES[run.stageId].region].name,
    duration = (s) => `${Math.floor(s / 60)}分${Math.floor(s % 60)}秒`,
    signed = (v) => `${v >= 0 ? "+" : ""}${v}`;
  return {
    shell: shellModel(g, ui, "巡猎结算",
      `${place} · ${run.kind === "offline" ? "离线巡猎" : "在线挂机"} · ${run.reason}`),
    lines1: [
      [`用时 ${duration(run.elapsed)} · 斩妖 ${run.kills}`, P.gold, 17],
      [`修为 +${rewards.cultivation}`, P.jade, 15],
      [`玄铁 +${rewards.ore}  ·  灵脉核心 +${rewards.essence}`, P.ink, 14],
      [`灵晶 +${rewards.gems}  ·  回春丹 +${rewards.potions}（用 ${run.potionsUsed}）`, P.ink, 14],
      [`装备留存 ${run.kept} 件  ·  售出 ${run.sold} 件`, P.ink, 14],
    ],
    lines2: [
      [`灵石净变动 ${signed(net)}`, P.gold, 17],
      [`预留 ${run.budget}  ·  消耗 ${run.spent}  ·  未用退回 ${run.refunded}`, P.ink, 14],
      [`斩妖与售装所得 +${run.earned}`, P.jade, 13],
    ],
    note: "入场和斩妖扣预算，未用全退。每次最多15分钟；预算不足、气血危险或行囊与宝库均满会提前结束。",
    closeTap: () => ui.close(),
  };
}
