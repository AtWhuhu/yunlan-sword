import { Scene } from "./scene.js";
import { C } from "./ui.js";
import {
  W,
  H,
  CLASSES,
  REALMS,
  REGIONS,
  STAGES,
  ACHIEVEMENTS,
  TIPS,
} from "./content.js";
import {
  SLOTS,
  SLOT_NAMES,
  QUALITY,
  quickMergeEquipment,
  bulkSalvageEquipment,
  WEAPON_TRAITS,
  GEM_TYPES,
  STAT_NAMES,
  statText,
  itemStats,
  itemPower,
  socketLimit,
  forgeCost,
  equipped,
  mergeCandidates,
} from "./equipment.js";
import { realmCost, skillCost } from "./profile.js";
import { clamp } from "./world.js";
import { drawGrowth } from "./growth-view.js";
import { GEAR_SETS } from "./late-content.js";
import { drawTrialResult } from "./trials-view.js";
import { drawProgression } from "./progression-view.js";
import { drawStory } from "./story-view.js";
import { storyReady } from "./story.js";
import { drawFarming } from "./farming-view.js";
import { farmingRules, repeatEntryFee } from "./farming.js";
export class View extends Scene {
  constructor(canvas, game, assets = {}) {
    super(canvas, game, assets);
    this.panel = null;
    this.dialog = null;
    this.itemId = null;
    this.page = 0;
    this.bagFilter = "all";
    this.forgeTab = "forge";
    this.cultivationTab = "realm";
    this.selectedEquipment = null;
    this.selectedGem = null;
    this.selectedRecipe = null;
    this.mapRegion = game.profile ? Math.floor(game.profile.unlocked / 8) : 0;
    this.keys = new Set();
  }
  ready() {
    return ["arena", "actors", "heroes", "props", "bosses", "terrain"].every(
      (key) =>
        this.assets[key]?.width > 0 && this.assets[key].complete !== false,
    );
  }
  open(panel) {
    this.panel = panel;
    this.page = 0;
    this.itemId = null;
    this.game.uiPaused = true;
    this.releaseInputs();
    if (panel === "map")
      this.mapRegion = Math.floor((this.game.profile?.unlocked || 0) / 8);
  }
  close() {
    this.panel = null;
    this.itemId = null;
    this.dialog = null;
    this.game.uiPaused = false;
    this.releaseInputs();
    this.game.saveNow();
  }
  openHelp() {
    this.open("help");
  }
  closeHelp() {
    this.close();
  }
  confirm(title, message, action) {
    this.dialog = { title, message, action };
    this.game.uiPaused = true;
    this.releaseInputs();
  }
  releaseInputs() {
    this.joystick = null;
    this.worldPointer = null;
    this.keys.clear();
    this.game.setMove(0, 0);
    this.game.moveTarget = null;
  }
  backdrop() {
    const c = this.ctx;
    c.fillStyle = "#123b31";
    c.fillRect(0, 0, W, H);
    if (this.assets.arena?.width)
      c.drawImage(this.assets.arena, -28, 0, W + 56, H);
    const shade = c.createLinearGradient(0, 0, 0, H);
    shade.addColorStop(0, "#082d2b9c");
    shade.addColorStop(0.42, "#0a2b2433");
    shade.addColorStop(1, "#05251de6");
    c.fillStyle = shade;
    c.fillRect(0, 0, W, H);
  }
  home() {
    const g = this.game,
      p = g.profile;
    this.backdrop();
    this.text("原 创 修 仙 · 六 境 山 海", 216, 76, 12, "#e1e6bf", "center");
    this.text("云岚剑记", 216, 135, 43, "#fff0c7", "center", "600");
    this.text("一 剑 横 山 海", 216, 181, 17, "#d1dfc1", "center");
    if (!p) {
      this.text("择一道途，即刻入山", 216, 248, 14, C.ink, "center");
      CLASSES.forEach((cls, i) => {
        const x = 15 + i * 137,
          selected = cls.id === g.selectedClass;
        this.rect(
          x,
          285,
          128,
          245,
          13,
          selected ? "#1d4c3ce6" : "#0e2d2bc9",
          selected ? "#e9cf90" : "#a5ba9744",
        );
        this.chip(cls.title, x + 15, 300, 98, selected ? C.gold : C.muted);
        this.atlas(
          "heroes",
          cls.hero,
          4,
          256,
          320,
          x + 64,
          467,
          151,
          false,
          selected ? 1 : 0.75,
        );
        this.text(
          cls.name,
          x + 64,
          480,
          20,
          selected ? C.gold : C.ink,
          "center",
          "600",
        );
        this.text(cls.desc.split(" · ")[0], x + 64, 509, 10, C.muted, "center");
        this.hotspot(`class${cls.id}`, x, 285, 128, 245, () => {
          g.selectedClass = cls.id;
          g.emit("equip");
        });
      });
      this.text(g.cls.desc, 216, 561, 13, g.cls.color, "center");
      this.text(
        "手动移动 · 概率爆装 · 修炼成长",
        216,
        590,
        12,
        C.muted,
        "center",
      );
    } else {
      this.atlas("heroes", g.cls.hero, 4, 256, 320, 216, 493, 238);
      this.ellipse(216, 497, 72, 22, "#c8ebbb11", "#d6dfa64d");
      this.rect(49, 527, 334, 73, 10, "#0d3027dd", "#bdd4a552");
      this.text(
        `${g.cls.name} · ${REALMS[p.realm]} · 武力 ${g.stats.power}`,
        216,
        550,
        17,
        C.gold,
        "center",
        "600",
      );
      this.text(
        `已通 ${p.completed.length} / 48 历练 · 本机修行 ${Math.floor(p.played / 60)} 分钟`,
        216,
        578,
        12,
        C.muted,
        "center",
      );
    }
    const ready = this.ready(),
      loaded = [
        "arena",
        "actors",
        "heroes",
        "props",
        "bosses",
        "terrain",
      ].filter((a) => this.assets[a]?.width > 0).length;
    this.button(
      "start",
      ready ? (p ? "继续历练" : "踏入仙途") : `山海载入中 ${loaded} / 6`,
      77,
      633,
      278,
      53,
      () => {
        if (ready) {
          g.start();
          this.close();
        }
      },
      "primary",
      !ready,
    );
    if (this.assets.error)
      this.button(
        "retryAssets",
        "资源加载失败 · 点击重试",
        83,
        697,
        266,
        29,
        () => this.assets.retry?.(),
        "secondary",
      );
    else
      this.text(
        "本机自动存档 · 无需登录 · 点击后开启场景音乐",
        216,
        712,
        10,
        "#bfd0b9",
        "center",
      );
    this.button(
      "homeHelp",
      "修行小笺",
      168,
      747,
      96,
      28,
      () => this.open("help"),
      "secondary",
    );
  }
  nav() {
    this.rect(0, 738, W, 62, 0, "#0c2925", "#91ae8555");
    const tabs = [
      ["map", "秘境", "charm"],
      ["bag", "行囊", "robe"],
      ["cultivation", "修行", "orbit"],
      ["forge", "工坊", "weapon"],
      ["settings", "补给", "potion"],
    ];
    tabs.forEach(([id, label, icon], i) => {
      const x = (i * W) / 5,
        selected = this.panel === id;
      if (selected) this.rect(x + 7, 744, W / 5 - 14, 49, 9, "#335c4c");
      this.gearIcon(icon, x + W / 10, 758, 20, selected ? C.gold : "#bad0b9");
      this.text(
        label,
        x + W / 10,
        782,
        11,
        selected ? C.gold : C.muted,
        "center",
      );
      this.hotspot(`nav${id}`, x, 738, W / 5, 62, () => {
        if (this.panel === id) this.close();
        else this.open(id);
      });
    });
    const p = this.game.profile;
    if (
      p.inventory.some((i) => {
        const current = p.inventory.find((a) => a.uid === p.equipped[i.slot]);
        return !current || itemPower(i) > itemPower(current);
      })
    )
      this.circle(147, 750, 3.5, C.gold);
    if (
      ACHIEVEMENTS.some(
        (a) => !p.claimed.includes(a.id) && p.stats[a.stat] >= a.goal,
      )
    )
      this.circle(233, 750, 3.5, C.gold);
  }
  panelBase(title, subtitle) {
    const c = this.ctx;
    this.backdrop();
    c.fillStyle = "#0c2923e8";
    c.fillRect(0, 0, W, 738);
    this.text("云 岚 仙 籍", 22, 28, 11, C.muted);
    this.text(title, 22, 65, 28, C.gold, "left", "600");
    this.wrap(subtitle, 23, 103, 342, 11, C.muted, 18);
    const p = this.game.profile;
    if (p) {
      this.text(`灵石 ${p.coins}`, 24, 155, 12, C.gold);
      this.text(`玄铁 ${p.ore}`, 161, 155, 12, C.muted);
      this.text(`核心 ${p.essence}`, 300, 155, 12, C.muted);
    }
    this.line({ x: 24, y: 180 }, { x: 408, y: 180 }, C.line);
    this.button(
      "closePanel",
      "返回",
      347,
      38,
      64,
      31,
      () => this.close(),
      "secondary",
    );
  }
  pager(count, perPage, y = 704, key = "page") {
    const pages = Math.max(1, Math.ceil(count / perPage));
    this.page = clamp(this.page, 0, pages - 1);
    this.button(
      `${key}Prev`,
      "上一页",
      64,
      y,
      83,
      26,
      () => this.page--,
      "secondary",
      this.page <= 0,
    );
    this.text(
      `${this.page + 1} / ${pages}`,
      216,
      y + 13,
      11,
      C.muted,
      "center",
    );
    this.button(
      `${key}Next`,
      "下一页",
      285,
      y,
      83,
      26,
      () => this.page++,
      "secondary",
      this.page >= pages - 1,
    );
  }
  gearTile(item, x, y, w = 56, h = 66, action = null, selected = false) {
    const color = item ? QUALITY[item.tier].color : "#739581";
    this.rect(
      x,
      y,
      w,
      h,
      7,
      selected ? "#386449" : "#183b30",
      selected ? C.gold : color + "88",
    );
    this.gearIcon(item?.slot || "charm", x + w / 2, y + h * 0.4, 27, color);
    if (item) {
      this.text(`+${item.forge}`, x + w - 4, y + 9, 9, C.gold, "right");
      this.text(
        SLOT_NAMES[item.slot],
        x + w / 2,
        y + h - 14,
        10,
        color,
        "center",
      );
    } else this.text("未佩戴", x + w / 2, y + h - 14, 9, C.muted, "center");
    if (action) this.hotspot(`gear${item?.uid || x}`, x, y, w, h, action);
  }
  bag() {
    const g = this.game,
      p = g.profile;
    this.panelBase(
      "行囊灵器",
      `已用 ${p.inventory.length} / 120 · 装备不会自动替换，由你选择构筑`,
    );
    SLOTS.forEach((slot, i) => {
      const item = p.inventory.find((a) => a.uid === p.equipped[slot]);
      this.gearTile(item, 18 + i * 67, 195, 61, 70, () => {
        if (item) this.itemId = item.uid;
      });
    });
    const stats = [
      ["攻击", g.stats.atk],
      ["气血", g.stats.hp],
      ["防御", g.stats.def],
      ["暴击", statText("crit", g.stats.crit)],
      ["攻速", `+${statText("haste", g.stats.haste)}`],
      ["武力", g.stats.power],
    ];
    stats.forEach(([label, value], i) => {
      this.text(
        `${label}  ${value}`,
        30 + (i % 3) * 132,
        286 + Math.floor(i / 3) * 25,
        12,
        i === 5 ? C.gold : C.muted,
      );
    });
    this.button("equipBest", "保套择装", 22, 333, 92, 34, () => g.equipBest());
    this.button(
      "vault",
      `宝库(${p.vault.length})`,
      316,
      333,
      94,
      34,
      () => this.open("vault"),
      "secondary",
    );
    this.button(
      "salvageAll",
      "分解闲置",
      218,
      333,
      92,
      34,
      () => {
        this.salvageSource = "bag";
        this.open("salvage");
      },
      "secondary",
    );
    this.button(
      "quickMerge",
      "安全合成",
      120,
      333,
      92,
      34,
      () => {
        const plan = quickMergeEquipment(p);
        if (!plan.count) {
          g.notify("没有可安全合成的三件套，或灵石不足");
          return;
        }
        this.confirm(
          "批量安全合成",
          `合成 ${plan.count} 次，消耗 ${plan.cost} 灵石。仅使用未穿戴、未锻造、未镶嵌的凡／良／灵品；高品质与已培养装备保留。`,
          () => g.quickMerge(),
        );
      },
      "secondary",
    );
    [
      ["all", "全部"],
      ["weapon", "武器"],
      ["armor", "衣冠履"],
      ["jewel", "戒与符"],
    ].forEach(([id, label], i) =>
      this.button(
        `filter${id}`,
        label,
        23 + i * 98,
        382,
        92,
        26,
        () => {
          this.bagFilter = id;
          this.page = 0;
        },
        this.bagFilter === id ? "selected" : "secondary",
      ),
    );
    const items = p.inventory
      .filter(
        (i) =>
          this.bagFilter === "all" ||
          (this.bagFilter === "weapon" && i.slot === "weapon") ||
          (this.bagFilter === "armor" &&
            ["robe", "boots", "crown"].includes(i.slot)) ||
          (this.bagFilter === "jewel" && ["ring", "charm"].includes(i.slot)),
      )
      .sort((a, b) => itemPower(b) - itemPower(a));
    this.page = clamp(
      this.page,
      0,
      Math.max(0, Math.ceil(items.length / 5) - 1),
    );
    items.slice(this.page * 5, this.page * 5 + 5).forEach((item, i) => {
      const y = 421 + i * 53,
        color = QUALITY[item.tier].color;
      this.rect(23, y, 386, 47, 8, "#1c4033", color + "55");
      this.gearIcon(item.slot, 48, y + 24, 29, color);
      this.text(
        `${item.name} +${item.forge}`,
        73,
        y + 15,
        13,
        color,
        "left",
        "600",
      );
      this.text(
        `${QUALITY[item.tier].name} · ${item.level}阶 · 武力 ${itemPower(item)}`,
        73,
        y + 34,
        10,
        C.muted,
      );
      if (equipped(p, item.uid)) this.chip("已佩戴", 338, y + 13, 58, C.jade);
      else {
        const current = p.inventory.find(
          (a) => a.uid === p.equipped[item.slot],
        );
        this.text(
          !current || itemPower(item) > itemPower(current)
            ? "武力 ↑"
            : "详情 ›",
          389,
          y + 24,
          10,
          !current || itemPower(item) > itemPower(current) ? C.gold : C.muted,
          "right",
        );
      }
      this.hotspot(
        `item${item.uid}`,
        23,
        y,
        386,
        47,
        () => (this.itemId = item.uid),
      );
    });
    if (!items.length)
      this.text(
        "这里还没有装备，入山斩妖拾取吧",
        216,
        512,
        13,
        C.muted,
        "center",
      );
    this.pager(items.length, 5);
  }
  vault() {
    const g = this.game,
      p = g.profile,
      items = [...p.vault].sort((a, b) => itemPower(b) - itemPower(a));
    this.panelBase(
      "宗门宝库",
      `满包灵器自动寄存 · ${items.length} / 600 件 · 随存档保留`,
    );
    this.button(
      "vaultTake",
      "取出至行囊",
      24,
      198,
      120,
      35,
      () => g.takeVault(),
      "primary",
      !items.length,
    );
    this.button(
      "vaultSalvage",
      "批量分解",
      154,
      198,
      120,
      35,
      () => {
        this.salvageSource = "vault";
        this.open("salvage");
      },
      "secondary",
    );
    this.button(
      "lootFilter",
      "拾取过滤",
      284,
      198,
      124,
      35,
      () => {
        this.lootReturn = "vault";
        this.open("lootFilter");
      },
      "secondary",
    );
    this.text(
      "行囊有空位才能取出；也可直接批量分解宝库闲置",
      216,
      258,
      11,
      C.muted,
      "center",
    );
    this.page = clamp(
      this.page,
      0,
      Math.max(0, Math.ceil(items.length / 7) - 1),
    );
    items.slice(this.page * 7, this.page * 7 + 7).forEach((item, i) => {
      const y = 279 + i * 54,
        color = QUALITY[item.tier].color;
      this.rect(24, y, 384, 48, 8, "#1c4033", color + "55");
      this.gearIcon(item.slot, 49, y + 24, 30, color);
      this.text(item.name + " +" + item.forge, 75, y + 17, 12, color);
      this.text(
        QUALITY[item.tier].name +
          " · " +
          SLOT_NAMES[item.slot] +
          " · 武力 " +
          itemPower(item),
        75,
        y + 36,
        10,
        C.muted,
      );
      this.button(
        "vaultItem" + item.uid,
        "取出",
        328,
        y + 10,
        65,
        29,
        () => {
          if (g.takeVault(item.uid)) {
            this.open("bag");
            this.itemId = item.uid;
          }
        },
        "secondary",
      );
    });
    if (!items.length)
      this.text(
        "宝库为空，行囊装满后拾取会自动寄存",
        216,
        381,
        13,
        C.muted,
        "center",
      );
    this.pager(items.length, 7);
  }
  lootFilter() {
    const g = this.game,
      p = g.profile;
    this.panelBase(
      "掉落整理",
      "只影响之后拾取的地面装备，不会改动现有行囊或宝库",
    );
    QUALITY.slice(0, 5).forEach((q, i) =>
      this.button(
        "lootFloor" + i,
        i ? "保留" + q.name + "及以上" : "全部保留",
        24 + (i % 2) * 196,
        205 + Math.floor(i / 2) * 55,
        188,
        40,
        () => {
          p.settings.salvageFloor = i;
          g.saveNow();
        },
        p.settings.salvageFloor === i ? "selected" : "secondary",
      ),
    );
    this.wrap(
      "低于保留品质的闲置装备，拾取时直接分解成灵石和玄铁。已锻造或已镶嵌的装备不会自动分解。行囊满时，其余装备自动寄存宝库。",
      36,
      412,
      360,
      13,
      C.muted,
      25,
    );
    this.text(
      "当前：" +
        (p.settings.salvageFloor
          ? "低于" + QUALITY[p.settings.salvageFloor].name + "自动分解"
          : "不自动分解任何装备"),
      216,
      555,
      14,
      C.gold,
      "center",
    );
    this.button(
      "lootBack",
      "返回宝库",
      112,
      626,
      208,
      38,
      () => this.open("vault"),
      "secondary",
    );
  }
  salvage() {
    const g = this.game,
      p = g.profile,
      tier = this.salvageTier ?? 1,
      plan = bulkSalvageEquipment(
        this.salvageSource === "vault" ? { ...p, inventory: p.vault } : p,
        tier,
      );
    this.panelBase(
      this.salvageSource === "vault" ? "宝库批量分解" : "批量分解",
      "按品质筛选；穿戴中、已锻造、已镶嵌的装备一律保留",
    );
    QUALITY.slice(0, 5).forEach((q, i) =>
      this.button(
        `salvageTier${i}`,
        `${q.name}及以下`,
        24 + (i % 3) * 131,
        199 + Math.floor(i / 3) * 45,
        123,
        35,
        () => {
          this.salvageTier = i;
        },
        tier === i ? "selected" : "secondary",
      ),
    );
    this.text(`可分解 ${plan.count} 件`, 216, 337, 24, C.gold, "center", "600");
    this.text(
      `回收玄铁 ${plan.ore} · 灵石 ${plan.coins}`,
      216,
      380,
      14,
      C.ink,
      "center",
    );
    this.wrap(
      "批量分解不可撤销。天品装备不会被批量分解，想保留的低品质装备可先穿戴或锻造。",
      40,
      428,
      350,
      12,
      C.muted,
      23,
    );
    this.button(
      "salvageNow",
      `分解 ${plan.count} 件`,
      48,
      550,
      336,
      43,
      () => {
        this.confirm(
          "确认批量分解",
          `分解 ${plan.count} 件${QUALITY[tier].name}及以下闲置装备，回收 ${plan.ore} 玄铁与 ${plan.coins} 灵石；此操作不可撤销。`,
          () => g.bulkSalvage(tier, this.salvageSource),
        );
      },
      "primary",
      !plan.count,
    );
    this.button(
      "salvageBack",
      this.salvageSource === "vault" ? "返回宝库" : "返回行囊",
      113,
      622,
      206,
      36,
      () => this.open(this.salvageSource === "vault" ? "vault" : "bag"),
      "secondary",
    );
  }
  detail() {
    const g = this.game,
      p = g.profile,
      item = p.inventory.find((i) => i.uid === this.itemId);
    if (!item) {
      this.itemId = null;
      return;
    }
    this.buttons = [];
    this.rect(0, 0, W, H, 0, "#041c17d9");
    const color = QUALITY[item.tier].color;
    this.rect(18, 84, 396, 638, 15, "#143a2e", color + "99");
    this.gearIcon(item.slot, 64, 136, 49, color);
    this.text(
      `${item.name} +${item.forge}`,
      104,
      121,
      21,
      color,
      "left",
      "600",
    );
    this.text(
      `${QUALITY[item.tier].name} · ${item.level}阶 · ${SLOT_NAMES[item.slot]} · 武力 ${itemPower(item)}`,
      104,
      153,
      11,
      C.muted,
    );
    this.line({ x: 39, y: 184 }, { x: 393, y: 184 }, C.line);
    if (item.setId || item.refined)
      this.text(
        `${GEAR_SETS[item.setId]?.name || "无套系"}${item.refined ? " · 已精炼" : ""} · 自动整理保留`,
        104,
        175,
        10,
        C.gold,
      );
    const stats = itemStats(item),
      worn = p.inventory.find((i) => i.uid === p.equipped[item.slot]),
      compare = worn ? itemStats(worn) : null;
    this.text("灵器属性", 40, 207, 12, C.gold);
    this.text(
      worn?.uid === item.uid ? "当前佩戴" : "与当前佩戴比较",
      391,
      207,
      10,
      C.muted,
      "right",
    );
    Object.entries(stats)
      .filter(([, value]) => value > 0)
      .forEach(([key, value], i) => {
        const x = 42 + (i % 2) * 190,
          y = 238 + Math.floor(i / 2) * 29,
          delta = value - (compare?.[key] || 0);
        this.text(
          `${STAT_NAMES[key]} ${statText(key, value)}`,
          x,
          y,
          12,
          C.ink,
        );
        if (worn?.uid !== item.uid)
          this.text(
            `${delta >= 0 ? "+" : "−"}${statText(key, Math.abs(delta))}`,
            x + 164,
            y,
            10,
            delta >= 0 ? C.jade : C.red,
            "right",
          );
      });
    this.text("附加词条（已计入属性）", 41, 333, 11, C.gold);
    if (!item.affixes.length)
      this.text("凡器可合成升阶，良品武器开始带法宝特效", 42, 356, 11, C.muted);
    item.affixes.forEach((a, i) =>
      this.text(
        `${STAT_NAMES[a.stat]} +${statText(a.stat, a.value)}`,
        43,
        356 + i * 21,
        12,
        color,
      ),
    );
    const trait = WEAPON_TRAITS[item.trait];
    this.text(
      trait ? `法宝 · ${trait.name}` : "可锻造与镶嵌，打造自己的属性取舍",
      41,
      424,
      12,
      trait ? C.gold : C.muted,
    );
    if (trait) this.wrap(trait.desc, 42, 447, 346, 11, C.muted, 16);
    const gy = 490;
    for (let i = 0; i < socketLimit(item); i++) {
      const key = item.gems[i],
        gem = key && GEM_TYPES[key.split(":")[0]],
        x = 84 + i * 128;
      this.circle(x, gy, 20, "#09271f", gem?.color || "#6b8e74");
      this.gearIcon("gem", x, gy, 23, gem?.color || "#587a63");
      this.text(
        gem ? `${gem.name} ${key.split(":")[1]}阶` : "空孔位",
        x,
        gy + 32,
        10,
        gem?.color || C.muted,
        "center",
      );
    }
    this.button(
      "equipDetail",
      equipped(p, item.uid) ? "正在佩戴" : "佩戴此装备",
      39,
      536,
      170,
      40,
      () => g.equip(item.uid),
      "primary",
      equipped(p, item.uid),
    );
    this.button(
      "forgeDetail",
      "前往锻造",
      224,
      536,
      169,
      40,
      () => {
        this.selectedEquipment = item.uid;
        this.itemId = null;
        this.open("forge");
        this.forgeTab = "forge";
      },
      "secondary",
    );
    this.button(
      "socketDetail",
      "镶嵌灵晶",
      39,
      593,
      170,
      38,
      () => {
        this.selectedEquipment = item.uid;
        this.itemId = null;
        this.open("forge");
        this.forgeTab = "socket";
      },
      "secondary",
    );
    this.button(
      "salvageDetail",
      "分解此装备",
      224,
      593,
      169,
      38,
      () =>
        this.confirm(
          "分解灵器",
          `分解${item.name}，获得玄铁与灵石，全部灵晶返还。`,
          () => {
            g.transact("salvage", item.uid);
            this.itemId = null;
          },
        ),
      "secondary",
      equipped(p, item.uid),
    );
    this.button(
      "closeDetail",
      "收起详情",
      126,
      658,
      180,
      35,
      () => (this.itemId = null),
      "secondary",
    );
  }
  tabs(tabs, current, set, y = 197) {
    tabs.forEach(([id, name], i) => {
      const w = 388 / tabs.length;
      this.button(
        `tab${id}`,
        name,
        22 + i * w,
        y,
        w - 5,
        31,
        () => {
          set(id);
          this.page = 0;
        },
        id === current ? "selected" : "secondary",
      );
    });
  }
  workshopSelection() {
    const p = this.game.profile;
    if (!p.inventory.some((i) => i.uid === this.selectedEquipment))
      this.selectedEquipment = p.equipped.weapon || p.inventory[0]?.uid;
    const chosen = p.inventory.find((i) => i.uid === this.selectedEquipment);
    SLOTS.forEach((slot, i) => {
      const item = p.inventory.find((a) => a.uid === p.equipped[slot]);
      this.gearTile(
        item,
        21 + i * 66,
        244,
        60,
        65,
        () => {
          if (item) this.selectedEquipment = item.uid;
        },
        item?.uid === this.selectedEquipment,
      );
    });
    return chosen;
  }
  forge() {
    const g = this.game,
      p = g.profile;
    this.panelBase(
      "云岚工坊",
      "合成升品质 · 锻造必成功 · 镶嵌可拆回，不靠付费抽取",
    );
    this.tabs(
      [
        ["merge", "装备合成"],
        ["forge", "锻造"],
        ["socket", "镶嵌"],
        ["gems", "灵晶合成"],
      ],
      this.forgeTab,
      (id) => (this.forgeTab = id),
    );
    if (this.forgeTab === "merge") {
      this.mergeScreen();
      return;
    }
    if (this.forgeTab === "gems") {
      this.gemMergeScreen();
      return;
    }
    const item = this.workshopSelection();
    if (!item) {
      this.text("先到秘境拾取一件装备", 216, 380, 14, C.muted, "center");
      return;
    }
    if (this.forgeTab === "socket") {
      this.socketScreen(item);
      return;
    }
    const color = QUALITY[item.tier].color,
      cost = forgeCost(item),
      after = itemStats({ ...item, forge: Math.min(12, item.forge + 1) }),
      before = itemStats(item);
    this.rect(23, 333, 386, 174, 12, "#204b36", color + "66");
    this.gearIcon(item.slot, 78, 402, 61, color);
    this.text(
      `${item.name} +${item.forge}`,
      130,
      359,
      19,
      color,
      "left",
      "600",
    );
    this.text(
      `下阶锻造 +${Math.min(12, item.forge + 1)} · 必定成功`,
      130,
      386,
      11,
      C.gold,
    );
    let y = 415;
    for (const key of ["atk", "hp", "def"])
      if (before[key] > 0) {
        this.text(
          `${STAT_NAMES[key]}  ${Math.round(before[key])} → ${Math.round(after[key])}`,
          132,
          y,
          12,
          C.ink,
        );
        y += 26;
      }
    this.text(
      `灵石 ${cost.coins}   /   当前 ${p.coins}`,
      37,
      541,
      14,
      p.coins >= cost.coins ? C.muted : C.red,
    );
    this.text(
      `玄铁 ${cost.ore}   /   当前 ${p.ore}`,
      37,
      574,
      14,
      p.ore >= cost.ore ? C.muted : C.red,
    );
    this.button(
      "forgeNow",
      item.forge >= 12 ? "已达锻造上限" : "淬火锻造",
      50,
      625,
      332,
      45,
      () => g.transact("forge", item.uid),
      "primary",
      item.forge >= 12,
    );
    this.text(
      "可先在行囊详情选择未佩戴装备进行锻造",
      216,
      704,
      10,
      C.muted,
      "center",
    );
  }
  mergeScreen() {
    const g = this.game,
      p = g.profile,
      groups = mergeCandidates(p).sort(
        (a, b) =>
          +(b.count >= 3) - +(a.count >= 3) ||
          b.items[0].tier - a.items[0].tier,
      );
    if (!groups.some((a) => a.key === this.selectedRecipe))
      this.selectedRecipe = groups[0]?.key;
    const recipe = groups.find((r) => r.key === this.selectedRecipe),
      item = recipe?.items[0];
    this.text(
      "三件同部位、同品质的闲置装备 → 高一品质",
      216,
      255,
      12,
      C.gold,
      "center",
    );
    for (let i = 0; i < 3; i++)
      this.gearTile(recipe?.items[i], 46 + i * 125, 281, 87, 83);
    if (item) {
      this.text("→", 216, 389, 25, C.gold, "center");
      this.text(
        `${QUALITY[item.tier + 1].name} · ${item.name} +${item.forge}`,
        216,
        424,
        20,
        QUALITY[item.tier + 1].color,
        "center",
        "600",
      );
      this.text(
        `消耗 ${35 * (item.tier + 1)} 灵石 · 已有 ${recipe.count} / 3 件`,
        216,
        456,
        12,
        C.muted,
        "center",
      );
    } else
      this.wrap(
        "先拾取更多装备，至少攒下三件同品质同部位的闲置灵器。",
        51,
        400,
        330,
        13,
        C.muted,
      );
    this.button(
      "mergeNow",
      "三器合一",
      77,
      482,
      278,
      39,
      () => {
        if (recipe)
          g.transact(
            "merge",
            recipe.items.slice(0, 3).map((i) => i.uid),
          );
      },
      "primary",
      !recipe || recipe.count < 3,
    );
    this.text(
      "自动选组内武力最高三件，保留首件锻造与灵晶",
      216,
      545,
      10,
      C.muted,
      "center",
    );
    this.text(
      "其他两件灵晶返还；已穿戴装备不参与合成",
      216,
      562,
      10,
      C.muted,
      "center",
    );
    groups.slice(this.page * 3, this.page * 3 + 3).forEach((r, i) => {
      const y = 585 + i * 34,
        a = r.items[0];
      this.button(
        `recipe${r.key}`,
        `${QUALITY[a.tier].name} ${SLOT_NAMES[a.slot]} ×${r.count}${r.count >= 3 ? "  可合成" : ""}`,
        40,
        y,
        352,
        28,
        () => (this.selectedRecipe = r.key),
        this.selectedRecipe === r.key ? "selected" : "secondary",
      );
    });
    this.pager(groups.length, 3, 701, "recipes");
  }
  socketScreen(item) {
    const g = this.game,
      p = g.profile,
      color = QUALITY[item.tier].color;
    this.text(`${item.name} +${item.forge}`, 216, 333, 17, color, "center");
    for (let i = 0; i < socketLimit(item); i++) {
      const key = item.gems[i],
        gem = key && GEM_TYPES[key.split(":")[0]],
        x = 82 + i * 133;
      this.rect(x - 43, 357, 86, 64, 8, "#173d2e", gem?.color || "#789b74");
      this.gearIcon("gem", x, 378, 26, gem?.color || "#678a71");
      this.text(
        gem ? `${gem.name} ${key.split(":")[1]}阶` : "空孔位",
        x,
        407,
        9,
        gem?.color || C.muted,
        "center",
      );
      if (key)
        this.hotspot(`unsocket${i}`, x - 43, 357, 86, 64, () =>
          this.confirm("拆卸灵晶", "消耗 15 灵石，灵晶原样返还。", () =>
            g.transact("unsocket", item.uid, i),
          ),
        );
    }
    const keys = Object.keys(p.gems)
      .filter((key) => p.gems[key] > 0)
      .sort();
    if (!keys.includes(this.selectedGem)) this.selectedGem = keys[0];
    keys.slice(this.page * 6, this.page * 6 + 6).forEach((key, i) => {
      const [type, rank] = key.split(":"),
        gem = GEM_TYPES[type],
        x = 24 + (i % 2) * 197,
        y = 440 + Math.floor(i / 2) * 56;
      this.rect(
        x,
        y,
        188,
        47,
        7,
        key === this.selectedGem ? "#365c45" : "#193b31",
        gem.color + "66",
      );
      this.gearIcon("gem", x + 22, y + 23, 22, gem.color);
      this.text(
        `${gem.name} ${rank}阶 ×${p.gems[key]}`,
        x + 42,
        y + 15,
        11,
        gem.color,
      );
      this.text(
        `${gem.label} +${statText(gem.stat, gem.base * 1.8 ** (+rank - 1))}`,
        x + 42,
        y + 33,
        10,
        C.muted,
      );
      this.hotspot(`gem${key}`, x, y, 188, 47, () => (this.selectedGem = key));
    });
    if (!keys.length)
      this.text("斩妖与历程奖励可获得灵晶", 216, 478, 12, C.muted, "center");
    this.pager(keys.length, 6, 616, "socketGems");
    this.text(
      "点击已镶嵌的灵晶可拆卸 · 品质越高孔位越多",
      216,
      660,
      10,
      C.muted,
      "center",
    );
    this.button(
      "socketNow",
      "镶嵌所选灵晶",
      64,
      681,
      304,
      38,
      () => g.transact("socket", item.uid, this.selectedGem),
      "primary",
      !this.selectedGem,
    );
  }
  gemMergeScreen() {
    const g = this.game,
      p = g.profile,
      keys = Object.keys(p.gems)
        .filter((k) => p.gems[k] > 0)
        .sort();
    this.text(
      "三枚同类同阶灵晶 → 高一阶，最高五阶",
      216,
      253,
      12,
      C.gold,
      "center",
    );
    keys.slice(this.page * 6, this.page * 6 + 6).forEach((key, i) => {
      const [type, rank] = key.split(":"),
        gem = GEM_TYPES[type],
        y = 285 + i * 64;
      this.rect(24, y, 384, 56, 8, "#1c4031", gem.color + "55");
      this.gearIcon("gem", 52, y + 28, 30, gem.color);
      this.text(
        `${gem.name} · ${rank}阶 ×${p.gems[key]}`,
        79,
        y + 18,
        13,
        gem.color,
      );
      this.text(
        `${gem.label} +${statText(gem.stat, gem.base * 1.8 ** (+rank - 1))}`,
        79,
        y + 39,
        10,
        C.muted,
      );
      this.button(
        `gemMerge${key}`,
        +rank >= 5 ? "已满阶" : "合成",
        324,
        y + 13,
        70,
        30,
        () => g.transact("gemMerge", key),
        "secondary",
        +rank >= 5 || p.gems[key] < 3,
      );
    });
    if (!keys.length)
      this.text(
        "灵晶可由妖灵、首领与历程奖励获得",
        216,
        366,
        12,
        C.muted,
        "center",
      );
    this.pager(keys.length, 6);
  }
  cultivation() {
    const g = this.game,
      p = g.profile;
    this.panelBase(
      "问道修行",
      "斩妖积累修为，但不会自动升级；破境与法诀由你决定",
    );
    this.tabs(
      [
        ["realm", "境界"],
        ["skills", "法诀"],
        ["journey", "历程"],
        ["growth", "养成阁"],
        ["progression", "进阶阁"],
      ],
      this.cultivationTab,
      (id) =>
        ["growth", "progression"].includes(id)
          ? this.open(id)
          : (this.cultivationTab = id),
    );
    if (this.cultivationTab === "skills") {
      g.cls.skills.forEach((skill, i) => {
        const lv = p.skillLevels[p.classId][i],
          cost = skillCost(p, i),
          y = 246 + i * 155;
        this.rect(24, y, 384, 143, 10, "#1b4433", "#97b28b55");
        this.gearIcon(skill.icon, 56, y + 33, 34, g.cls.color);
        this.text(
          `${skill.name} · ${lv ? `${lv}重` : "未领悟"}`,
          84,
          y + 25,
          16,
          g.cls.color,
          "left",
          "600",
        );
        this.text(
          `${skill.cost}体力 · ${skill.cd}息冷却`,
          84,
          y + 48,
          10,
          C.muted,
        );
        this.text(skill.desc, 39, y + 77, 12, C.ink);
        this.text(
          `修为 ${cost.cultivation} · 灵石 ${cost.coins}${cost.essence ? ` · 核心 ${cost.essence}` : ""}`,
          39,
          y + 107,
          10,
          C.muted,
        );
        this.text(
          `需${REALMS[cost.realm]} · 每重伤害 +25%`,
          39,
          y + 126,
          10,
          C.muted,
        );
        this.button(
          `train${i}`,
          lv >= 5 ? "已圆满" : lv ? "精修" : "领悟",
          318,
          y + 99,
          76,
          31,
          () => g.transact("train", i),
          "primary",
          lv >= 5,
        );
      });
      return;
    }
    if (this.cultivationTab === "journey") {
      ACHIEVEMENTS.slice(this.page * 6, this.page * 6 + 6).forEach((a, i) => {
        const y = 244 + i * 73,
          claimed = p.claimed.includes(a.id),
          achieved = p.stats[a.stat] >= a.goal;
        this.rect(24, y, 384, 65, 8, "#1b4031", "#a2b88c33");
        this.text(
          a.name,
          39,
          y + 17,
          14,
          claimed ? C.muted : C.gold,
          "left",
          "600",
        );
        this.text(
          `${a.desc} ${Math.min(p.stats[a.stat], a.goal)}/${a.goal}`,
          39,
          y + 38,
          10,
          C.muted,
        );
        this.text(
          `灵石 ${a.coins} · 玄铁 ${a.ore}${a.gem ? " · 灵晶" : ""}`,
          39,
          y + 55,
          9,
          C.muted,
        );
        this.button(
          `claim${a.id}`,
          claimed ? "已领取" : achieved ? "领取" : "未达成",
          324,
          y + 19,
          71,
          30,
          () => g.transact("achievement", a.id),
          "secondary",
          claimed || !achieved,
        );
      });
      this.pager(ACHIEVEMENTS.length, 6);
      return;
    }
    const cost = realmCost(p);
    this.rect(24, 247, 384, 242, 12, "#204b36", "#b3c29466");
    this.text("当 前 境 界", 216, 272, 11, C.muted, "center");
    this.text(REALMS[p.realm], 216, 319, 42, C.gold, "center", "600");
    this.text(
      p.realm < 7
        ? `突破至${REALMS[p.realm + 1]} · 攻击、气血、防御与体力成长`
        : "大道未尽，灵器仍可百炼",
      216,
      361,
      11,
      C.muted,
      "center",
    );
    this.text(
      `修为 ${Math.floor(p.cultivation)} / ${cost.cultivation}`,
      44,
      395,
      12,
      p.cultivation >= cost.cultivation ? C.muted : C.red,
    );
    this.text(
      `灵石 ${cost.coins} · 核心 ${cost.essence}`,
      44,
      420,
      12,
      C.muted,
    );
    this.button(
      "breakthrough",
      p.realm >= 7 ? "已臻渡劫" : "凝神破境",
      258,
      394,
      130,
      40,
      () => g.transact("breakthrough"),
      "primary",
      p.realm >= 7,
    );
    this.text(
      "首关首通保底核心；领主随机掉落，首领额外赠送",
      216,
      464,
      10,
      C.muted,
      "center",
    );
    this.text(
      "宗门转修 · 装备共用，法诀进度分别保留",
      216,
      521,
      12,
      C.gold,
      "center",
    );
    CLASSES.forEach((cls, i) => {
      const x = 24 + i * 131;
      this.rect(
        x,
        548,
        122,
        115,
        9,
        p.classId === cls.id ? "#345c44" : "#193c30",
        cls.color + "77",
      );
      this.atlas("heroes", cls.hero, 4, 256, 320, x + 34, 640, 85);
      this.text(cls.name, x + 85, 578, 15, cls.color, "center", "600");
      this.text(
        p.classId === cls.id ? "当前道途" : "点击转修",
        x + 81,
        622,
        9,
        C.muted,
        "center",
      );
      this.hotspot(`switch${cls.id}`, x, 548, 122, 115, () =>
        g.changeClass(cls.id),
      );
    });
    if (!g.inCamp)
      this.button(
        "campToChange",
        "返回宗门再转修",
        112,
        688,
        208,
        31,
        () => {
          g.returnCamp();
          this.close();
        },
        "secondary",
      );
  }
  map() {
    const g = this.game,
      p = g.profile;
    this.panelBase(
      "六境山海",
      "六片大地图 · 四十八道历练 · 循序解锁，通关可重游刷装备",
    );
    REGIONS.forEach((r, i) => {
      const available = i * 8 <= p.unlocked;
      this.button(
        `region${i}`,
        `${available ? "" : "锁 · "}${r.name}`,
        23 + (i % 3) * 132,
        196 + Math.floor(i / 3) * 40,
        124,
        33,
        () => (this.mapRegion = i),
        i === this.mapRegion ? "selected" : "secondary",
      );
    });
    const region = REGIONS[this.mapRegion];
    this.rect(23, 291, 386, 87, 10, "#294d3d", region.color + "88");
    this.atlas("bosses", this.mapRegion, 3, 320, 320, 365, 378, 91, true, 0.8);
    this.text(region.name, 41, 317, 23, region.color, "left", "600");
    this.text(region.subtitle, 42, 348, 12, C.muted);
    this.button(
      "farmingOpen",
      "挂机",
      160,
      38,
      81,
      31,
      () => this.open("farming"),
      "secondary",
    );
    this.button(
      "storyOpen",
      storyReady(p) ? "主线·可领" : "主线",
      253,
      38,
      81,
      31,
      () => this.open("story"),
      "secondary",
    );
    STAGES.slice(this.mapRegion * 8, this.mapRegion * 8 + 8).forEach(
      (stage, i) => {
        const x = 23 + (i % 2) * 197,
          y = 396 + Math.floor(i / 2) * 74,
          locked = stage.id > p.unlocked,
          done = p.completed.includes(stage.id),
          active = !g.inCamp && g.stageId === stage.id;
        this.rect(
          x,
          y,
          188,
          65,
          9,
          active ? "#345c44" : locked ? "#18382e" : "#234b37",
          locked ? "#57765b55" : done ? "#8fd6a366" : "#dfc59299",
        );
        this.text(
          stage.title,
          x + 12,
          y + 19,
          13,
          locked ? "#79947d" : done ? C.jade : C.gold,
          "left",
          "600",
        );
        this.text(
          locked ? "完成前一道历练后解锁" : `建议武力 ${stage.power}`,
          x + 12,
          y + 41,
          10,
          locked ? "#68866f" : C.muted,
        );
        this.text(
          locked ? "锁" : active ? "当前" : done ? "重游 ›" : "启程 ›",
          x + 174,
          y + 55,
          9,
          locked ? "#68866f" : C.gold,
          "right",
        );
        if (done)
          this.text(
            `入境${repeatEntryFee(stage)} · 普妖${farmingRules(stage).normal}`,
            x + 12,
            y + 55,
            9,
            C.muted,
          );
        this.hotspot(`stage${stage.id}`, x, y, 188, 65, () => {
          if (locked) {
            g.notify("请先完成上一道历练");
            return;
          }
          const enter = () => {
            if (g.enter(stage.id)) this.close();
          };
          if (done) this.confirmEntry(stage, enter);
          else if (!g.inCamp && !g.mission.finished && g.mission.time > 8)
            this.confirm(
              "更换历练",
              "已拾取物品保留，当前目标进度将重置。",
              enter,
            );
          else if (g.stats.power < stage.power * 0.6)
            this.confirm(
              "整备后再挑战",
              `建议武力 ${stage.power}，当前 ${g.stats.power}。可先到工坊锻造、在修行提升法诀；确认则仍然挑战。`,
              enter,
            );
          else enter();
        });
      },
    );
    this.text(
      `已通 ${p.completed.length} / 48 · 当前武力 ${g.stats.power}`,
      216,
      712,
      11,
      C.muted,
      "center",
    );
  }
  settings() {
    const g = this.game,
      p = g.profile;
    this.panelBase(
      "山门补给",
      "进度保存在当前设备；换设备前请导出存档，不含账号或云同步",
    );
    [
      ["music", "场景音乐"],
      ["sound", "战斗音效"],
      ["shake", "命中震屏"],
      ["pickup", "靠近自动拾取"],
    ].forEach(([id, label], i) => {
      const y = 202 + i * 53;
      this.rect(25, y, 382, 44, 8, "#1c4131", "#829e7533");
      this.text(label, 42, y + 22, 14, C.ink);
      this.button(
        `toggle${id}`,
        p.settings[id] ? "已开启" : "已关闭",
        309,
        y + 7,
        84,
        29,
        () => {
          p.settings[id] = !p.settings[id];
          g.emit("settings");
          g.saveNow();
        },
        p.settings[id] ? "selected" : "secondary",
      );
    });
    this.rect(25, 429, 382, 90, 9, "#294b35", "#c8b78255");
    this.gearIcon("potion", 61, 473, 39, "#e6c17c");
    this.text(
      `回春丹 · 当前 ${p.potions} 枚`,
      96,
      453,
      15,
      C.gold,
      "left",
      "600",
    );
    this.text("恢复48%气血与25体力，五息冷却", 96, 478, 10, C.muted);
    this.button(
      "buyPotion",
      "80灵石 / 3枚",
      264,
      485,
      130,
      27,
      () => g.buyPotion(),
      "secondary",
    );
    this.button(
      "exportSave",
      "导出存档",
      25,
      544,
      183,
      37,
      () => {
        g.saveNow();
        g.emit("export");
      },
      "secondary",
    );
    this.button(
      "importSave",
      "导入存档",
      223,
      544,
      184,
      37,
      () => g.emit("import"),
      "secondary",
    );
    this.button(
      "gameHelp",
      "操作与成长说明",
      25,
      603,
      382,
      36,
      () => this.open("help"),
      "secondary",
    );
    this.button(
      "toHome",
      "保存并返回标题",
      25,
      660,
      382,
      38,
      () => {
        this.close();
        g.home();
      },
      "secondary",
    );
  }
  helpScreen() {
    this.panelBase(
      "修行小笺",
      "武力不会随击杀数自动升级，装备与修炼才是你的成长来源",
    );
    const notes = [
      [
        "壹 · 走位与出招",
        this.touch
          ? "左下摇杆移动，右侧点按法诀与闪避。点击前往目标可引路，拨动摇杆即可取消。普攻仅作补刀，法诀才能快速破阵。"
          : "WASD或方向键移动，点击地面也可前往；武器自动补刀，主动法诀负责清群与破阵。",
      ],
      [
        "贰 · 气血与体力",
        "气血归零会暂退，已拾取物品不掉落。体力用于法诀；闪避有两次独立充能，每4.5秒补回一次，不会被法诀耗尽。回春丹恢复气血与体力。",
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
        "按金色箭头找目标，灵灯要驻守、灵舟要护送。每五秒自动存档，菜单暂停时战斗停下；换设备先导出。",
      ],
    ];
    let y = 204;
    for (const [title, body] of notes) {
      this.text(title, 27, y, 14, C.gold, "left", "600");
      y = this.wrap(body, 27, y + 25, 377, 11, C.muted, 18) + 19;
    }
    this.text(
      this.touch
        ? "右侧点按法诀 · 闪避穿过预警 · 回春丹急救"
        : "Q / E / F 法诀 · 空格闪避 · R 回春丹",
      216,
      693,
      11,
      C.jade,
      "center",
    );
    this.text(
      this.touch
        ? "底部打开行囊、秘境、修行与工坊"
        : "I 行囊 · M 秘境 · C 修行 · B 工坊 · P 暂停",
      216,
      716,
      10,
      C.muted,
      "center",
    );
  }
  result() {
    if (this.game.mission?.challenge) {
      drawTrialResult(this);
      return;
    }
    const g = this.game,
      p = g.profile,
      won = g.mode === "victory",
      first = g.mission.firstClear ?? !p.completed.includes(g.stageId);
    this.buttons = [];
    this.rect(0, 0, W, H, 0, "#061f1ade");
    this.rect(23, 154, 386, 499, 15, "#153d2e", "#d8c799aa");
    this.chip(won ? "六 境 历 练" : "道 途 尚 长", 155, 178, 122);
    this.text(
      won ? "此境已清" : "暂歇再战",
      216,
      240,
      34,
      won ? C.gold : C.ink,
      "center",
      "600",
    );
    this.text(
      `${g.region.name} · ${g.stage.name}`,
      216,
      283,
      14,
      C.muted,
      "center",
    );
    if (won) {
      this.text(
        `历时 ${Math.floor(g.mission.time / 60)}分${Math.floor(g.mission.time % 60)}息 · 斩妖 ${g.mission.kills}`,
        216,
        323,
        13,
        C.ink,
        "center",
      );
      this.text(
        `${first ? "首次通关奖励" : "重游奖励"}${g.mission.claimed ? "（已领取）" : ""}`,
        216,
        365,
        13,
        C.gold,
        "center",
      );
      this.text(
        `灵石 +${Math.round(g.stage.coins * (first ? 1 : 0.45))}   玄铁 +${Math.round(g.stage.ore * (first ? 1 : 0.5))}`,
        216,
        397,
        15,
        C.ink,
        "center",
      );
      this.text(
        `修为 +${Math.round(g.stage.xp * (first ? 1 : 0.5))}${first ? " · 保底品质灵器" : ""}`,
        216,
        428,
        12,
        C.muted,
        "center",
      );
      if (first && (g.stage.type === "boss" || g.stageId === 0))
        this.text(
          g.stageId === 0
            ? "首通核心 ×1 · 破境不必等到首领"
            : "另获灵脉核心 ×2 · 赤霞晶 ×1",
          216,
          452,
          11,
          C.gold,
          "center",
        );
      this.button(
        "nextStage",
        g.stageId === 47 ? "领取奖励 · 重游归墟" : "领取奖励 · 前往下一境",
        49,
        471,
        334,
        45,
        () => {
          const target = STAGES[Math.min(47, g.stageId + 1)];
          this.confirmEntry(
            target,
            () => {
              if (g.nextStage()) this.close();
            },
            target.id === g.stageId,
          );
        },
      );
      this.button(
        "keepLooting",
        "留在此境拾取",
        49,
        534,
        161,
        37,
        () => {
          g.claimVictory();
          g.mode = "playing";
          this.close();
        },
        "secondary",
      );
      this.button(
        "campAfterWin",
        "领取并归宗",
        224,
        534,
        159,
        37,
        () => {
          g.returnCamp();
          this.close();
        },
        "secondary",
      );
      this.text(
        "领取奖励时一并收取地面遗留物品",
        216,
        607,
        10,
        C.muted,
        "center",
      );
    } else {
      this.wrap(
        "这次历练暂未完成，已拾取装备、修为和材料全部保留。试试锻造、镶嵌，或用闪避穿过攻击预警。",
        52,
        336,
        330,
        13,
        C.muted,
        23,
      );
      this.button("retryStage", "整装重试", 51, 463, 330, 44, () => {
        this.confirmEntry(g.stage, () => {
          if (g.enter(g.stageId)) this.close();
        });
      });
      this.button(
        "deadBag",
        "检查装备",
        51,
        526,
        157,
        37,
        () => this.open("bag"),
        "secondary",
      );
      this.button(
        "deadCamp",
        "返回宗门",
        223,
        526,
        158,
        37,
        () => {
          g.returnCamp();
          this.close();
        },
        "secondary",
      );
    }
  }
  paused() {
    this.buttons = [];
    this.rect(0, 0, W, H, 0, "#09241dd9");
    this.rect(40, 256, 352, 283, 15, "#153d2e", "#d3c39888");
    this.text("暂歇片刻", 216, 302, 29, C.gold, "center", "600");
    this.text("战斗已暂停，进度已保存", 216, 342, 12, C.muted, "center");
    this.button("resume", "继续历练", 75, 384, 282, 43, () =>
      this.game.pause(),
    );
    this.button(
      "pauseBag",
      "整理行囊",
      75,
      449,
      134,
      34,
      () => this.open("bag"),
      "secondary",
    );
    this.button(
      "pauseHome",
      "返回标题",
      224,
      449,
      133,
      34,
      () => this.game.home(),
      "secondary",
    );
  }
  dialogScreen() {
    const d = this.dialog;
    this.buttons = [];
    this.rect(0, 0, W, H, 0, "#061a16df");
    this.rect(29, 270, 374, 257, 14, "#1c4332", "#d4c39088");
    this.text(d.title, 216, 308, 23, C.gold, "center", "600");
    this.wrap(d.message, 52, 352, 328, 13, C.muted, 23);
    this.button("confirmYes", "确认", 228, 454, 151, 39, () => {
      this.dialog = null;
      this.game.uiPaused = !!this.panel;
      d.action();
    });
    this.button(
      "confirmNo",
      "取消",
      52,
      454,
      151,
      39,
      () => {
        this.dialog = null;
        this.game.uiPaused = !!this.panel || !!this.itemId;
      },
      "secondary",
    );
  }
  notices() {
    const g = this.game;
    g.notices.slice(0, 2).forEach((n, i) => {
      const width = Math.min(394, this.ctx.measureText(n.text).width + 38);
      this.ctx.save();
      this.ctx.globalAlpha = Math.min(1, n.life * 2);
      this.rect(
        216 - width / 2,
        188 + i * 32,
        width,
        27,
        7,
        "#0b2921f2",
        n.color + "66",
      );
      this.text(n.text, 216, 202 + i * 32, 11, n.color, "center");
      this.ctx.restore();
    });
  }
  draw() {
    this.buttons = [];
    const g = this.game;
    this.ctx.clearRect(0, 0, W, H);
    if (g.mode === "home") this.home();
    else {
      this.worldScene();
      this.hud();
      this.nav();
    }
    if (this.panel) {
      this.buttons = [];
      if (this.panel === "help") this.helpScreen();
      else if (
        g.profile &&
        [
          "bag",
          "vault",
          "lootFilter",
          "salvage",
          "map",
          "forge",
          "cultivation",
          "growth",
          "progression",
          "story",
          "farming",
          "settings",
        ].includes(this.panel)
      )
        this[this.panel]();
      if (g.profile) this.nav();
    }
    if (g.paused && !this.panel) this.paused();
    if (["victory", "dead"].includes(g.mode) && !this.panel) this.result();
    if (this.itemId) this.detail();
    if (this.dialog) this.dialogScreen();
    this.notices();
  }
  pointerDown(id, x, y) {
    if (this.hit(x, y)) {
      this.click(x, y);
      return;
    }
    if (!this.game.active || this.panel || this.dialog) return;
    if (x < 138 && y > 565 && y < 738) {
      this.joystick = { id, dx: 0, dy: 0 };
      this.pointerMove(id, x, y);
    } else if (y > 177 && y < 536) {
      const p = this.screenToWorld(x, y);
      this.game.moveTo(p.x, p.y);
      this.worldPointer = id;
    }
  }
  pointerMove(id, x, y) {
    if (this.joystick?.id === id) {
      const dx = (x - 74) / 43,
        dy = (y - 647) / 43,
        n = Math.max(1, Math.hypot(dx, dy));
      this.joystick.dx = dx / n;
      this.joystick.dy = dy / n;
      this.game.setMove(dx / n, dy / n / 0.8);
    }
    this.hover = this.hit(x, y)?.id || "";
  }
  pointerUp(id) {
    if (this.joystick?.id === id) {
      this.joystick = null;
      this.game.setMove(0, 0);
    }
    if (this.worldPointer === id) this.worldPointer = null;
  }
  growth() {
    drawGrowth(this);
  }
  progression() {
    drawProgression(this);
  }
  story() {
    drawStory(this);
  }
  farming() {
    drawFarming(this);
  }
  confirmEntry(stage, action, force = false) {
    if (!force && !this.game.profile.completed.includes(stage.id)) {
      action();
      return;
    }
    const rules = farmingRules(stage);
    this.confirm(
      "重游消耗",
      `入境${repeatEntryFee(stage)}灵石，斩妖另耗：普通${rules.normal}、精英${rules.elite}、首领${rules.boss}。已拾取物品保留，当前目标进度重置；灵石不足会暂停。首通与主线补给只领一次。`,
      action,
    );
  }
  key(code, down) {
    this.touch = false;
    if (!down) {
      this.keys.delete(code);
      this.keyboardMove();
      return;
    }
    if (this.keys.has(code)) return;
    this.keys.add(code);
    const g = this.game;
    if (code === "Escape") {
      if (this.dialog) {
        this.dialog = null;
        g.uiPaused = !!this.panel;
      } else if (this.itemId) this.itemId = null;
      else if (this.panel) this.close();
      else g.pause();
      return;
    }
    if (code === "Enter") {
      if (g.mode === "home" && this.ready() && !this.panel) {
        g.start();
        this.close();
      } else if (g.mode === "victory" && !this.panel) g.nextStage();
      else if (g.paused && !this.panel) g.pause();
      return;
    }
    if (code === "KeyH") {
      this.open("help");
      return;
    }
    if (!g.profile || g.mode === "home") return;
    const shortcuts = {
      KeyI: "bag",
      KeyM: "map",
      KeyC: "cultivation",
      KeyB: "forge",
      KeyG: "growth",
    };
    if (shortcuts[code]) {
      if (this.panel === shortcuts[code]) this.close();
      else this.open(shortcuts[code]);
      return;
    }
    if (this.panel || this.dialog) return;
    if (code === "KeyP") g.pause();
    if (code === "Space") g.dodge();
    if (code === "KeyQ" || code === "Digit1") g.cast(0);
    if (code === "KeyE" || code === "Digit2") g.cast(1);
    if (code === "KeyF" || code === "Digit3") g.cast(2);
    if (code === "KeyR") g.usePotion();
    if (code === "KeyT") g.castArtifact();
    this.keyboardMove();
  }
  keyboardMove() {
    if (!this.game.active || this.panel) return;
    const k = this.keys;
    this.game.setMove(
      +(k.has("KeyD") || k.has("ArrowRight")) -
        +(k.has("KeyA") || k.has("ArrowLeft")),
      +(k.has("KeyS") || k.has("ArrowDown")) -
        +(k.has("KeyW") || k.has("ArrowUp")),
    );
  }
}
