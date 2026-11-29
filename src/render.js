import { Scene } from "./scene.js";
import { drawUpgrade, upgradeActive } from "./upgrade-effects.js";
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
  bulkSalvageEquipment,
  WEAPON_TRAITS,
  AFFIX_STYLE_NAMES,
  levelText,
  GEM_TYPES,
  GEM_SLOT_HINT,
  gemFits,
  STAT_NAMES,
  statText,
  itemStats,
  itemPower,
  socketLimit,
  forgeCost,
  equipped,
  mergeCandidates,
} from "./equipment.js";
import { realmCost, skillCost, SKILL_MATERIALS } from "./profile.js";
import { SKILL_SEALS, acceptsSkillSeal, skillSealSlots } from "./skill-seals.js";
import { recoveryOptions } from "./recovery.js";
import { upgradeAvailability } from "./upgrade-availability.js";
import { isUnderpowered, recommendedPower } from "./combat-balance.js";
import { clamp } from "./world.js";
import { GROUND } from "./space.js";
import { drawGrowth } from "./growth-view.js";
import { GEAR_SETS } from "./late-content.js";
import { drawTrialResult } from "./trials-view.js";
import { drawProgression } from "./progression-view.js";
import { drawStory } from "./story-view.js";
import { nextStoryNode, storyReady } from "./story.js";
import { drawFarming, drawFarmingResult } from "./farming-view.js";
import { farmingRules, repeatEntryFee } from "./farming.js";
import { drawHubBackdrop } from "./atmosphere.js";
import { drawSystemScene, systemRoom } from "./system-art.js";
import { battleDockY, battleGearY, closeBattleDrawer } from "./battle-view.js";
import {
  drawCloudwakeHome,
  drawCloudwakeBag,
  drawCloudwakeNav,
} from "./cloudwake-view.js";
const DRAG_START_RADIUS = 4, DRAG_STEER_RADIUS = 6;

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
    this.sealPicker = null;
    this.selectedEquipment = null;
    this.selectedGem = null;
    this.selectedRecipe = null;
    this.mapRegion = game.profile ? Math.floor(game.profile.unlocked / 8) : 0;
    this.keys = new Set();
    this.battleGearOpen = false;
    this.battleSkillsOpen = false;
    this.battleMoreOpen = false;
    this.viewportHeight = H;
  }
  ready() {
    return ["arena", "actors", "heroes", "props", "bosses", "terrain"].every(
      (key) =>
        this.assets[key]?.width > 0 && this.assets[key].complete !== false,
    );
  }
  hasUpgrade(action, ...ids) {
    const { profile, visualTime } = this.game;
    if (!this.upgrades || this.upgrades.profile !== profile || visualTime >= this.upgrades.until) {
      this.upgrades = {
        ...upgradeAvailability(profile, (item) => this.game.equipmentGain(item)),
        profile,
        until: visualTime + 0.5,
      };
    }
    return this.upgrades.has(action, ...ids);
  }
  click(x, y) {
    const clicked = super.click(x, y);
    if (clicked) this.upgrades = null;
    return clicked;
  }
  open(panel) {
    closeBattleDrawer(this);
    this.battleSkillsOpen = false;
    this.panel = panel;
    this.page = 0;
    this.itemId = null;
    this.sealPicker = null;
    this.game.uiPaused = true;
    this.releaseInputs();
    if (panel === "map")
      this.mapRegion = Math.floor((this.game.profile?.unlocked || 0) / 8);
    if (panel === "story" && this.game.profile)
      this.storyChapter = nextStoryNode(this.game.profile).region;
  }
  close() {
    if (this.panel === "farmingResult" && this.game.profile?.farming.last)
      this.game.profile.farming.last.unread = false;
    this.battleGearOpen = false;
    this.battleMoreOpen = false;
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
    this.worldTouch = null;
    this.drawerTouch = null;
    this.keys.clear();
    this.game.setMove(0, 0);
    this.game.moveTarget = null;
  }
  backdrop() {
    drawHubBackdrop(this);
  }
  home() {
    return drawCloudwakeHome(this);
  }
  nav() {
    return drawCloudwakeNav(this);
  }
  panelBase(title, subtitle) {
    const c = this.ctx;
    this.backdrop();
    const off = this.contentOffset();
    c.fillStyle = "#171f36b8";
    c.fillRect(0, -off, W, this.viewportHeight);
    drawSystemScene(this, systemRoom(this), 0, -off, W, 185 + off, 0.45, false);
    const veil=c.createLinearGradient(0,-off,0,185);
    veil.addColorStop(0,"#11182a38");veil.addColorStop(1,"#151e36f2");
    c.fillStyle=veil;c.fillRect(0,-off,W,185+off);
    this.text("云 岚 仙 籍  /  山 海 行 记", 22, 28, 10, C.muted);
    this.heading(title, 22, 65, 28);
    this.line({ x: 24, y: 82 }, { x: 138, y: 82 }, "#e0d6ed66");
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
    const color = item ? QUALITY[item.tier].color : "#787c95";
    this.rect(
      x,
      y,
      w,
      h,
      7,
      selected ? "#3e4364" : "#20283b",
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
    return drawCloudwakeBag(this);
  }
  gearGuide() {
    this.panelBase("装备说明", "先看品质光色，再看等级；换不换装，以「换上后角色武力」为准");
    const notes = [
      [
        "壹 · 光色即品质，最重要",
        `凡（白）→ 良（绿）→ 灵（青）→ 玄（紫）→ 地（金）→ 天（赤）。基础属性按品质放大：${QUALITY.map((q) => `${q.name[0]} ×${q.mult}`).join("、")}。`,
      ],
      [
        "贰 · 升阶靠合成",
        "三件同部位、同品质的闲置装备合成一件高一品的装备：取三件中最高的等级，保留主件的锻造与灵晶，副料灵晶返还。",
      ],
      [
        "叁 · 「9级」是装备等级",
        "秘境越深，掉落等级越高；每级只加少量基础属性。所以绿色 10 级常常打不过青色 3 级，紫色 8 级又强过青色 9 级。",
      ],
      [
        "肆 · 「+7」是锻造",
        `锻造必成功，越往后加得越多：+7 时基础属性约 ×2，最高 +12。换装时锻造与灵晶自动继承：新装备取两件中较高的锻造，灵晶择优镶上，放不下的返还行囊。灵晶分部位：${GEM_SLOT_HINT}。`,
      ],
      [
        "伍 · 词条看名字前缀",
        "锋锐攻击、厚土防御、养元气血、流光攻速、月影暴击是主词条；良品起多一条副词条，玄品起两条，都已算进属性。武器从良品起，前缀改为法宝特效：穿云贯穿、回斩补斩、追击放追魂刃，特效不计入武力。",
      ],
      [
        "陆 · 如何换装",
        "行囊只列未佩戴的装备，红点：基础属性高过已佩戴的同部位装备；已佩戴装备上的红点：可以锻造或镶嵌。点「一键择优」会把每个部位换成武力最高的一件；已穿的套装部位只换同套系装备。",
      ],
    ];
    let y = 200;
    for (const [title, body] of notes) {
      this.text(title, 27, y, 14, C.gold, "left", "600");
      y = this.wrap(body, 27, y + 23, 377, 11, C.muted, 16) + 13;
    }
    const navTop = this.viewportHeight - this.contentOffset() - 56;
    this.button("guideBack", "返回行囊", 113, Math.min(Math.max(y + 4, 690), navTop - 44), 206, 36, () => this.open("bag"), "secondary");
    this.guideTextBottom = y;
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
      this.rect(24, y, 384, 48, 8, "#242b40", color + "55");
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
    this.rect(0, -this.contentOffset(), W, this.viewportHeight, 0, "#0b101cd9");
    const color = QUALITY[item.tier].color;
    this.rect(18, 84, 396, 638, 15, "#1d253a", color + "99");
    this.ellipse(113,276,63,16,color+"18",color+"88",1.5);
    this.gearIcon(item.slot,113,229,112,color,{tier:item.tier,detail:true});
    this.text(
      `${item.name} +${item.forge}`,
      40,
      113,
      21,
      color,
      "left",
      "600",
    );
    this.text(
      `${QUALITY[item.tier].name} · ${levelText(item)} · ${SLOT_NAMES[item.slot]} · 灵器武力 ${itemPower(item)}`,
      40,
      142,
      11,
      C.muted,
    );
    const gain = g.equipmentGain(item);
    this.text(
      equipped(p, item.uid)
        ? "正在佩戴"
        : `换上后角色武力 ${gain >= 0 ? "+" : "−"}${Math.abs(gain)}`,
      40,
      163,
      12,
      equipped(p, item.uid) ? C.muted : gain > 0 ? "#9be3b0" : C.red,
      "left",
      "600",
    );
    this.line({ x: 39, y: 313 }, { x: 393, y: 313 }, C.line);
    if (item.setId || item.refined)
      this.text(
        `${GEAR_SETS[item.setId]?.name || "无套系"}${item.refined ? " · 已精炼" : ""} · 自动整理保留`,
        40,
        303,
        10,
        C.gold,
      );
    const stats = itemStats(item),
      worn = p.inventory.find((i) => i.uid === p.equipped[item.slot]),
      compare = worn ? itemStats(worn) : null;
    this.text("灵器属性", 202, 176, 12, C.gold);
    this.text(
      worn?.uid === item.uid ? "当前佩戴" : "与当前佩戴比较",
      391,
      176,
      10,
      C.muted,
      "right",
    );
    Object.entries(stats)
      .filter(([, value]) => value > 0)
      .forEach(([key, value], i) => {
        const x = 202,
          y = 201 + i * 18,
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
    this.text("词条（已计入上方属性）", 41, 333, 11, C.gold);
    if (!item.affixes.length)
      this.text("凡器可合成升阶，良品起多一条副词条", 42, 356, 11, C.muted);
    item.affixes.forEach((a, i) =>
      this.text(
        `${i ? "副词条" : `主词条 · ${AFFIX_STYLE_NAMES[a.stat] || STAT_NAMES[a.stat]}`}  ${STAT_NAMES[a.stat]} +${statText(a.stat, a.value)}`,
        43,
        356 + i * 21,
        12,
        color,
      ),
    );
    const trait = WEAPON_TRAITS[item.trait];
    this.text(
      trait ? `法宝特效 · ${trait.name}（不计入武力）` : "可锻造与镶嵌，打造自己的属性取舍",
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
      this.circle(x, gy, 20, "#111727", gem?.color || "#6e718e");
      this.gearIcon("gem", x, gy, 23, gem?.color || "#5c5f7a",{tier:key?Math.min(5,+key.split(":")[1]-1):-1,detail:!!key});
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
      this.hasUpgrade("equip", item.uid),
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
      false,
      this.hasUpgrade("forge", item.uid),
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
      false,
      this.hasUpgrade("socket", item.uid),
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
  tabs(tabs, current, set, y = 197, hasUpgrade = () => false) {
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
        false,
        hasUpgrade(id),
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
      if (item && this.hasUpgrade(this.forgeTab, item.uid))
        this.upgradeDot(29 + i * 66, 252);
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
      197,
      (id) => ({
        merge: this.hasUpgrade("merge"),
        forge: this.hasUpgrade("workshopForge") || this.hasUpgrade("forge", this.selectedEquipment),
        socket: this.hasUpgrade("workshopSocket") || this.hasUpgrade("socket", this.selectedEquipment),
        gems: this.hasUpgrade("gemMerge"),
      })[id],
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
    drawSystemScene(this, 1, 23, 329, 386, 202, 0.03);
    if(!upgradeActive(g)) {
    this.rect(163, 344, 234, 165, 10, "#18223cde", color + "66");
    this.ellipse(89, 489, 48, 12, "#1a203d66", "#e6c9d375");
    this.gearIcon(item.slot, 86, 433, 93, color);
    this.text(
      `${item.name} +${item.forge}`,
      175,
      359,
      16,
      color,
      "left",
      "600",
    );
    this.text(
      `下阶锻造 +${Math.min(12, item.forge + 1)} · 必定成功`,
      175,
      386,
      11,
      C.gold,
    );
    let y = 415;
    for (const key of ["atk", "hp", "def"])
      if (before[key] > 0) {
        this.text(
          `${STAT_NAMES[key]}  ${Math.round(before[key])} → ${Math.round(after[key])}`,
          176,
          y,
          12,
          C.ink,
        );
        y += 26;
      }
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
      this.hasUpgrade("forge", item.uid),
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
      this.hasUpgrade("merge", recipe?.key),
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
        false,
        this.hasUpgrade("merge", r.key),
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
      this.rect(x - 43, 357, 86, 64, 8, "#1f263d", gem?.color || "#77759b");
      this.gearIcon("gem", x, 378, 26, gem?.color || "#6b6e8a",{tier:key?Math.min(5,+key.split(":")[1]-1):-1,detail:!!key});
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
      .filter((key) => p.gems[key] > 0 && gemFits(item, key))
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
        key === this.selectedGem ? "#3b405c" : "#21293b",
        gem.color + "66",
      );
      this.gearIcon("gem", x + 22, y + 23, 22, gem.color,{tier:Math.min(5,+rank-1)});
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
      this.hotspot(`gem${key}`, x, y, 188, 47, () => (this.selectedGem = key),
        false, this.hasUpgrade("socketGem", item.uid, key));
    });
    if (!keys.length)
      this.text("斩妖与历程奖励可获得灵晶", 216, 478, 12, C.muted, "center");
    this.pager(keys.length, 6, 616, "socketGems");
    this.text(GEM_SLOT_HINT, 216, 648, 10, C.gold, "center");
    this.text(
      "孔位满时，更高阶灵晶直接替换最低阶的一枚 · 点灵晶可拆卸",
      216,
      666,
      10,
      C.muted,
      "center",
    );
    this.button(
      "socketNow",
      "镶嵌所选灵晶",
      64,
      681,
      148,
      38,
      () => {
        const key = this.selectedGem,
          preview = g.previewSocket(item.uid, key);
        if (preview.error) {
          g.notify(preview.error, "#ffc4a2");
          return;
        }
        const [type, rank] = key.split(":"),
          { before, after, itemBefore, itemAfter, replaced } = preview,
          out = replaced && replaced.split(":");
        this.confirm(
          replaced ? "确认替换" : "确认镶嵌",
          `将${GEM_TYPES[type].name} ${rank}阶镶入${item.name}${out ? `，替换下的${GEM_TYPES[out[0]].name} ${out[1]}阶返还行囊` : ""}。\n角色武力 ${before} → ${after}（+${after - before}）\n灵器武力 ${itemBefore} → ${itemAfter}（+${itemAfter - itemBefore}）`,
          () => g.transact("socket", item.uid, key),
        );
      },
      "primary",
      !this.selectedGem,
      this.hasUpgrade("socketGem", item.uid, this.selectedGem),
    );
    this.button("socketBest", "一键镶嵌最优", 220, 681, 148, 38, () => g.socketBest(),
      "secondary", false, this.hasUpgrade("socketBest"));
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
      this.rect(24, y, 384, 56, 8, "#232a40", gem.color + "55");
      this.gearIcon("gem", 52, y + 28, 30, gem.color,{tier:Math.min(5,+rank-1),detail:true});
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
        this.hasUpgrade("gemMerge", key),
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
      (id) => {
        this.sealPicker = null;
        return ["growth", "progression"].includes(id)
          ? this.open(id)
          : (this.cultivationTab = id);
      },
      197,
      (id) => this.hasUpgrade(id === "realm" ? "breakthrough" : id),
    );
    if (this.cultivationTab === "skills") {
      if (this.sealPicker) return this.drawSkillSeals();
      g.cls.skills.forEach((skill, i) => {
        const lv = p.skillLevels[p.classId][i],
          cost = skillCost(p, i),
          y = 246 + i * 155;
        this.rect(24, y, 384, 143, 10, "#232b44", "#938fb255");
        const tier=Math.min(5,Math.max(0,lv));
        this.gearIcon(skill.icon, 56, y + 33, 34, g.cls.color,{tier,detail:true});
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
        const sealSlots = skillSealSlots(lv);
        this.button(
          `sealSkill${i}`, `法诀印 ${p.skillSeals[p.classId][i].filter(Boolean).length}/${sealSlots}`,
          284, y + 51, 110, 33, () => { this.sealPicker = {index:i, slot:0}; },
          "secondary", !sealSlots,
          this.hasUpgrade("sealSkill", i),
        );
        Object.entries(SKILL_MATERIALS).forEach(([key, name], column) => {
          if (!cost[key]) return;
          this.text(
            `${name} ${p[key]}/${cost[key]}`,
            39 + column * 88,
            y + 107,
            10,
            p[key] < cost[key] ? C.red : C.muted,
          );
        });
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
          this.hasUpgrade("train", i),
        );
      });
      return;
    }
    if (this.cultivationTab === "journey") {
      ACHIEVEMENTS.slice(this.page * 6, this.page * 6 + 6).forEach((a, i) => {
        const y = 244 + i * 73,
          claimed = p.claimed.includes(a.id),
          achieved = p.stats[a.stat] >= a.goal;
        this.rect(24, y, 384, 65, 8, "#232940", "#9a94b833");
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
    this.rect(24, 247, 384, 242, 12, "#282e4b", "#b3c29466");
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
      this.hasUpgrade("breakthrough"),
    );
    this.text(
      p.realm ? "爆体：击杀妖灵引发连锁溅伤" : "首次破境领悟爆体；首关首通赠送核心",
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
        p.classId === cls.id ? "#3a3e5c" : "#21283c",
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
          if (g.returnCamp()) this.close();
          else g.uiPaused = true;
        },
        "secondary",
      );
  }
  drawSkillSeals() {
    const g = this.game, p = g.profile, {index, slot} = this.sealPicker;
    const skill = g.cls.skills[index];
    const slots = p.skillSeals[p.classId][index];
    const capacity = skillSealSlots(p.skillLevels[p.classId][index]);
    this.text(`${skill.name} · 法诀印`, 29, 241, 17, C.gold);
    this.button("sealBack", "返回法诀", 293, 222, 111, 36, () => { this.sealPicker = null; }, "secondary");
    for (let i = 0; i < capacity; i++)
      this.button(
        `sealSlot${i}`, SKILL_SEALS[slots[i]]?.name || `空印位 ${i+1}`,
        29 + i * 125, 269, 115, 39, () => { this.sealPicker.slot = i; },
        slot === i ? "selected" : "secondary",
        false, this.hasUpgrade("sealSlot", index, i),
      );
    this.text(`法诀一、三、五重开启印位 · 玄铁 ${p.ore} · 灵石 ${p.coins}`, 29, 328, 11, C.muted);
    Object.entries(SKILL_SEALS).forEach(([id, seal], row) => {
      const y = 348 + row * 59;
      const installed = slots.includes(id), compatible = acceptsSkillSeal(skill.id, id);
      this.rect(26, y, 380, 53, 8, "#232b44", "#938fb255");
      this.text(seal.name, 38, y + 16, 14, compatible ? C.ink : C.muted);
      this.text(`${seal.detail} · 玄铁 ${seal.ore} / 灵石 ${seal.coins}`, 38, y + 37, 10, C.muted);
      this.button(
        `fitSeal${id}`, !compatible ? "不适配" : installed ? "已镶入" : slots[slot] ? "替换" : "镶入",
        316, y + 7, 79, 39,
        () => g.transact("skillSeal", index, slot, id),
        "secondary", !compatible || installed || p.ore < seal.ore || p.coins < seal.coins,
        this.hasUpgrade("seal", index, slot, id),
      );
    });
    this.button("removeSkillSeal", "卸下当前印", 276, 652, 126, 37,
      () => g.transact("skillSeal", index, slot, null), "secondary", !slots[slot]);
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
    this.rect(23, 291, 386, 87, 10, "#30364d", region.color + "88");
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
          recommended = recommendedPower(stage),
          underpowered = !locked && isUnderpowered(g.stats.power, stage, done),
          active = !g.inCamp && g.stageId === stage.id;
        this.rect(
          x,
          y,
          188,
          65,
          9,
          active ? "#3a3e5c" : locked ? "#202638" : "#2a304b",
          locked ? "#585a7655" : underpowered ? "#e4a18a99" : done ? "#969cd666" : "#dfc59299",
        );
        this.text(
          stage.title,
          x + 12,
          y + 19,
          13,
          locked ? "#7a7c94" : done ? C.jade : C.gold,
          "left",
          "600",
        );
        this.text(
          locked ? "完成前一道历练后解锁" : `建议武力 ${recommended}${underpowered ? " · 武力不足" : ""}`,
          x + 12,
          y + 41,
          10,
          locked ? "#6a6d86" : underpowered ? "#f4b59f" : C.muted,
        );
        this.text(
          locked ? "锁" : active ? "当前" : done ? "重游 ›" : "启程 ›",
          x + 174,
          y + 55,
          9,
          locked ? "#6a6d86" : C.gold,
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
          if (!g.ensureBattlefield()) return;
          g.uiPaused = true;
          const enter = () => {
            if (g.enter(stage.id)) this.close();
          };
          const unfinished = !g.inCamp && !g.mission.finished;
          const retry =
            unfinished &&
            g.stageId === stage.id &&
            (g.mode === "dead" || g.mission.time > 8 || done);
          if (retry) this.confirmRetry(stage, enter);
          else if (done) this.confirmEntry(stage, enter);
          else if (unfinished && g.mission.time > 8)
            this.confirm(
              "更换历练",
              "已拾取物品保留，当前目标进度将重置。",
              enter,
            );
          else if (g.stats.power < recommended * 0.6)
            this.confirm(
              "整备后再挑战",
              `建议武力 ${recommended}，当前 ${g.stats.power}。可先到工坊锻造、在修行提升法诀；确认则仍然挑战。`,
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
      this.rect(25, y, 382, 44, 8, "#232a41", "#7d7a9e33");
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
    this.rect(25, 429, 382, 90, 9, "#2d314b", "#c8b78255");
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
        "壹 · 探索与历练",
        this.touch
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
        ? "触摸移动 · 法诀自动 · 积材料升阶"
        : "Q / E / F 手动法诀 · R 回春丹",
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
    this.rect(0, -this.contentOffset(), W, this.viewportHeight, 0, "#0d131fde");
    this.rect(23, 154, 386, 499, 15, "#1e253d", "#d8c799aa");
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
      this.text("装备、修为与材料保留 · 武力为预计提升", 216, 316, 12, C.muted, "center");
      const keepsCaches = g.keepsCacheProgress(g.stageId);
      if (keepsCaches)
        this.text("重试保留已开启的古匣和地上掉落", 216, 332, 12, C.muted, "center");
      this.text(
        `当前武力 ${g.stats.power} · 此境建议 ${recommendedPower(g.stage)}`,
        216, keepsCaches ? 350 : 342, 12, isUnderpowered(g.stats.power, g.stage, p.completed.includes(g.stageId)) ? "#f4b59f" : C.gold, "center",
      );
      const options = this.recovery ??= recoveryOptions(p, g.stats.power);
      const actions = [
        ["forge", "淬火", "需材料或可淬火装备",
          ({ cost }) => `灵石 ${cost.coins} · 玄铁 ${cost.ore}`, () => g.transact("forge", options.forge.uid)],
        ["merge", "合成", "需材料或可升阶配方",
          ({ cost }) => `灵石 ${cost} · 成品自动穿戴`, () => g.transact("mergeAndEquip", options.merge.uids)],
        ["breakthrough", "突破",
          p.realm >= REALMS.length - 1 ? "已至渡劫" : "需修为、灵石与核心",
          ({ cost }) => `灵石 ${cost.coins} · 修为 ${cost.cultivation} · 核心 ${cost.essence}`,
          () => g.transact("breakthrough")],
        ["equip", "穿戴", "暂无更优装备", () => "无消耗 · 保留套系", () => g.equipBest()],
      ];
      actions.forEach(([action, label, unavailable, detail, apply], i) => {
        const x = 51 + (i % 2) * 170, y = 366 + Math.floor(i / 2) * 55,
          { gain } = options[action];
        this.button(
          `recover${action}`, gain > 0 ? `${label} · 武力 +${gain}` : label,
          x, y, 160, 33, () => { apply(); this.recovery = null; }, "secondary", gain <= 0, gain > 0,
        );
        this.text(gain > 0 ? detail(options[action]) : unavailable,
          x + 80, y + 43, 10, C.muted, "center");
      });
      this.button("retryStage", "整装重试", 51, 487, 330, 44, () => {
        const enter = () => {
          if (g.enter(g.stageId)) this.close();
        };
        if (g.profile.completed.includes(g.stageId)) this.confirmRetry(g.stage, enter);
        else enter();
      });
      this.button(
        "deadBag",
        "检查装备",
        51,
        550,
        157,
        37,
        () => this.open("bag"),
        "secondary",
      );
      this.button(
        "deadCamp",
        "返回宗门",
        223,
        550,
        158,
        37,
        () => {
          if (g.returnCamp()) this.close();
          else this.open("bag");
        },
        "secondary",
      );
    }
  }
  paused() {
    this.buttons = [];
    this.rect(0, -this.contentOffset(), W, this.viewportHeight, 0, "#101624d9");
    this.rect(40, 256, 352, 283, 15, "#1e253d", "#d3c39888");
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
    this.rect(0, -this.contentOffset(), W, this.viewportHeight, 0, "#0c101adf");
    this.rect(29, 270, 374, 257, 14, "#242a43", "#d4c39088");
    this.text(d.title, 216, 308, 23, C.gold, "center", "600");
    let y = 352;
    for (const line of d.message.split("\n"))
      y = this.wrap(line, 52, y, 328, 13, C.muted, 23);
    this.button("confirmYes", "确认", 228, 454, 151, 39, () => {
      this.dialog = null;
      this.game.uiPaused = !!(this.panel || this.battleMoreOpen || this.battleGearOpen);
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
        this.game.uiPaused = !!(this.panel || this.itemId || this.battleMoreOpen || this.battleGearOpen);
      },
      "secondary",
    );
  }
  notices() {
    const g = this.game;
    const battle=g.mode==="playing"&&!this.panel&&!this.itemId,
      top=battle?battleDockY(this)-42:188;
    g.notices.slice(battle?-1:0,battle?undefined:2).forEach((n, i) => {
      const width = Math.min(394, this.ctx.measureText(n.text).width + 38);
      this.ctx.save();
      this.ctx.globalAlpha = Math.min(1, n.life * 2);
      this.rect(
        216 - width / 2,
        top + i * 32,
        width,
        27,
        7,
        "#131929f2",
        n.color + "66",
      );
      this.text(n.text, 216, top + 14 + i * 32, 11, n.color, "center");
      this.ctx.restore();
    });
  }
  draw() {
    this.buttons = [];
    const g = this.game;
    if (!this.dialog && g.mode !== "home" && g.profile?.farming.last?.unread && this.panel !== "farmingResult") {
      this.open("farmingResult");
    }
    if (g.mode !== "dead" || this.panel) this.recovery = null;
    this.ctx.clearRect(0, 0, W, this.viewportHeight);
    this.ctx.fillStyle = "#171e34";
    this.ctx.fillRect(0,0,W,this.viewportHeight);
    this.ctx.save();
    this.ctx.translate(0,this.contentOffset());
    if (this.panel === "farmingResult" && g.profile?.farming.last) {
      drawFarmingResult(this);
      this.ctx.restore();
      return;
    }
    if (!this.panel && g.mode === "home") this.home();
    else if (!this.panel) {
      this.worldScene();
      this.hud();
      if (g.mode !== "playing") this.nav();
    }
    if (this.panel) {
      this.buttons = [];
      if (this.panel === "help") this.helpScreen();
      else if (
        g.profile &&
        [
          "bag",
          "gearGuide",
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
    if (this.itemId && !upgradeActive(g)) this.detail();
    if (this.dialog) this.dialogScreen();
    drawUpgrade(this);
    if(!upgradeActive(g))this.notices();
    this.ctx.restore();
  }
  contentOffset() {
    return this.game.mode === "playing" && !this.panel ? 0 : this.topPad||0;
  }
  pointerDown(id, x, y) {
    y -= this.contentOffset();
    const hit=this.hit(x,y);
    if ((this.battleGearOpen || this.battleMoreOpen) && !this.panel && !this.dialog && !this.itemId) {
      const top=this.battleGearOpen?battleGearY(this):battleDockY(this)-362;
      if(y<top && !hit){closeBattleDrawer(this);return;}
      if(hit?.id==="battleDockShield"||hit?.id==="battleMoreShield")this.drawerTouch={id,y};
    }
    if (hit) {
      this.click(x, y);
      return;
    }
    if (!this.game.active || this.panel || this.dialog) return;
    if(this.worldTouch || y<160 || y>=battleDockY(this))return;
    this.worldTouch={id,x,y,dragged:false};
  }
  pointerMove(id, x, y) {
    y -= this.contentOffset();
    if(this.drawerTouch?.id===id && y-this.drawerTouch.y>36) {
      this.drawerTouch=null;closeBattleDrawer(this);return;
    }
    if (this.worldTouch?.id === id && this.game.active) {
      const t=this.worldTouch,dx=x-t.x,dy=y-t.y;
      const distance=Math.hypot(dx,dy);
      if(!t.dragged&&distance>DRAG_START_RADIUS){
        t.dragged=true;
        if(!this.game.profile.movementHintSeen){
          this.game.profile.movementHintSeen=true;
          this.game.saveNow();
        }
      }
      if (t.dragged) {
        if (distance > DRAG_STEER_RADIUS) {
          t.x = x - dx * DRAG_STEER_RADIUS / distance;
          t.y = y - dy * DRAG_STEER_RADIUS / distance;
        }
        const worldX = dx / GROUND.sx, worldY = dy / GROUND.sy;
        const length = Math.hypot(worldX, worldY) || 1;
        this.game.setMove(worldX / length, worldY / length);
      }
    }
    this.hover = this.hit(x, y)?.id || "";
  }
  pointerUp(id) {
    if(this.drawerTouch?.id===id)this.drawerTouch=null;
    if (this.worldTouch?.id === id) {
      const t=this.worldTouch;this.worldTouch=null;
      this.game.setMove(0,0);
      if(!t.dragged && this.game.active){const p=this.screenToWorld(t.x,t.y);this.game.moveTo(p.x,p.y);}
    }
    if (this.worldPointer === id) this.worldPointer = null;
  }
  pointerCancel(id) {
    if(this.worldTouch?.id===id){this.worldTouch=null;this.game.setMove(0,0);this.game.moveTarget=null;}
    if(this.drawerTouch?.id===id)this.drawerTouch=null;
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
  repeatEntryCosts(stage) {
    const rules = farmingRules(stage);
    return `入境${repeatEntryFee(stage)}灵石，斩妖另耗：普通${rules.normal}、精英${rules.elite}、首领${rules.boss}。`;
  }
  confirmRetry(stage, action) {
    const progress = this.game.keepsCacheProgress(stage.id)
      ? "已开启的古匣和地上掉落保留，未开启的古匣需重新解封。"
      : "当前目标进度将重置。";
    const cost = this.game.profile.completed.includes(stage.id)
      ? this.repeatEntryCosts(stage) + "灵石不足会暂停。"
      : "";
    this.confirm("重试本关", `已拾取物品保留。${progress}${cost}`, action);
  }
  confirmEntry(stage, action, force = false) {
    if (!force && !this.game.profile.completed.includes(stage.id)) {
      action();
      return;
    }
    this.confirm(
      "重游消耗",
      `${this.repeatEntryCosts(stage)}已拾取物品保留，当前目标进度重置；灵石不足会暂停。首通与主线补给只领一次。`,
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
        g.uiPaused = !!(this.panel || this.battleGearOpen || this.battleMoreOpen);
      } else if (this.itemId) this.itemId = null;
      else if (this.panel) this.close();
      else if (this.battleGearOpen||this.battleMoreOpen) closeBattleDrawer(this);
      else if (this.battleSkillsOpen) this.battleSkillsOpen=false;
      else g.pause();
      return;
    }
    if (this.panel === "farmingResult") return;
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
