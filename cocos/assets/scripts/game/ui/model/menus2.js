// cc-free view-models for the second batch of native menus (adventure, story,
// forge, cultivation incl. 破境悟道, pets, gearGuide). Every function returns
// plain data; actions call game/uiState methods with the same semantics as
// the legacy click handlers in render.js/*-view.js.
import { REGIONS, STAGES, CLASSES, REALMS } from "../../../../../../src/content.js";
import {
  QUALITY, SLOTS, SLOT_NAMES, STAT_NAMES, GEM_TYPES, GEM_SLOT_HINT,
  itemStats, itemPower, forgeCost, mergeCandidates, socketLimit, gemFits, statText,
} from "../../../../../../src/equipment.js";
import { realmCost, skillCost, SKILL_MATERIALS } from "../../../../../../src/profile.js";
import { SKILL_SEALS, skillSealSlots, acceptsSkillSeal } from "../../../../../../src/skill-seals.js";
import { recommendedPower, isUnderpowered } from "../../../../../../src/combat-balance.js";
import { stageStars, regionStars, bossUnlocked, BOSS_STAR_GATE } from "../../../../../../src/stars.js";

// 养成/进阶接口全部走命名空间导入：P2 内核尚未落地时，
// UI 用 typeof 守卫给出占位与提示而不是报错。
import * as growthApi from "../../../../../../src/growth.js";
import * as lateApi from "../../../../../../src/late-content.js";
import * as farmApi from "../../../../../../src/farming.js";
import {
  STORY_CHAPTERS, STORY_NODES, storyStatus, storyRewardText, storyReady,
} from "../../../../../../src/story.js";
import * as progApi from "../../../../../../src/progression.js";
import { W } from "../../../../../../src/content.js";
import {
  regionGearTierCap,
  mergeTierCap,
  forgeCap,
  gemRankCap,
  realmCap,
  realmUnlockRequirement,
  equipTierCap,
  petLevelCap,
  petStarCap,
  towerFloorCap,
  TIER_NAMES,
} from "../../../../../../src/progression-caps.js";
import { UI_COLORS } from "./palette.js";
import { towerRewardText } from "./hud.js";

const C = {
  gold: UI_COLORS.gold, bamboo: UI_COLORS.bamboo, ink: UI_COLORS.ink,
  muted: UI_COLORS.muted, red: UI_COLORS.redDeep, dim: UI_COLORS.dim,
};
export { C };
// legacy red used #983d24 everywhere below — keep it under C.red.
const PETS = growthApi.PETS || [];
const growthLevel = growthApi.growthLevel || (() => 0);
const growthCost = growthApi.growthCost || (() => null);

const dur = (s) => `${Math.floor(s / 60)}分${Math.floor(s % 60)}秒`;
const costText = (c, names) =>
  c ? Object.entries(c).map(([k, n]) => `${names[k] || k}${n}`).join(" · ") : null;

// ----------------------------------------------------------- adventure / 历练
// 首页即历练页：关卡、巡猎、问剑塔三线合一；ui.adventureTab 切换分区，
// 不再占用独立面板 id。
export const ADVENTURE_TABS = [
  ["stages", "关卡"],
  ["farm", "巡猎"],
  ["tower", "问剑塔"],
];
export function adventureModel(g, ui) {
  const p = g.profile;
  ui.adventureTab ||= "stages";
  if (!ADVENTURE_TABS.some(([id]) => id === ui.adventureTab)) ui.adventureTab = "stages";
  const up = (a, ...ids) => screenHasUpgrade(ui, a, ...ids);
  const m = {
    title: "历练山海", sub: "每关一局九十秒 · 四十八道历练 · 星数开启首领关",
    tabs: ADVENTURE_TABS.map(([id, name]) => ({
      id, label: name, selected: ui.adventureTab === id,
      tap: () => { ui.adventureTab = id; ui.page = 0; },
      dot: id === "tower" ? up("tower") : id === "farm" ? !!(p?.farming?.last?.unread) : false,
    })),
    settingsTap: () => ui.open("settings"),
    storyLabel: p && storyReady(p) ? "主线·可领" : "主线",
    storyDot: !!(p && storyReady(p)),
    storyTap: () => ui.open("story"),
  };
  if (!p) return m;
  if (ui.adventureTab === "farm") { m.farm = farmSection(g, ui); return m; }
  if (ui.adventureTab === "tower") { m.tower = towerSection(g, ui); return m; }
  Object.assign(m, stagesSection(g, ui));
  return m;
}
function stagesSection(g, ui) {
  const p = g.profile, tab = ui.mapRegion ?? 0;
  const out = {
    regionStars: regionStars(p, tab), regionStarMax: 24, bossGate: BOSS_STAR_GATE,
    regions: REGIONS.map((r, i) => ({
      id: i, label: r.name, short: r.name.slice(0, 2), locked: i * 8 > p.unlocked,
      selected: i === tab, tap: () => { ui.mapRegion = i; ui.mapStage = null; },
    })),
    region: {
      name: REGIONS[tab].name,
      subtitle: `${REGIONS[tab].subtitle} · 最高${TIER_NAMES[regionGearTierCap(tab)]} · 首领必出顶阶`,
      color: REGIONS[tab].color,
      index: tab,
    },
    farmingTap: () => { ui.adventureTab = "farm"; },
    storyLabel: storyReady(p) ? "主线·可领" : "主线",
    storyTap: () => ui.open("story"),
    stages: STAGES.slice(tab * 8, tab * 8 + 8).map((stage, i) => {
      const stars = stageStars(p, stage.id);
      const gateStars = regionStars(p, stage.region ?? tab);
      // Boss stage additionally needs BOSS_STAR_GATE stars in its region.
      const starGated = stage.type === "boss" && !bossUnlocked(p, stage.region ?? tab);
      const orderLocked = stage.id > p.unlocked;
      const locked = orderLocked || starGated, done = p.completed.includes(stage.id);
      const recommended = recommendedPower(stage);
      const underpowered = !locked && isUnderpowered(g.stats.power, stage, done);
      const active = !g.inCamp && g.stageId === stage.id;
      return {
        i, code: `${tab + 1}-${i + 1}`, locked, orderLocked, done, active,
        title: stage.title,
        fill: active ? "#f4d8a1" : locked ? "#f2e9d5" : "#fff8e7",
        edge: locked ? "#b58b5555" : underpowered ? "#b6663899" : done ? "#7e985966" : "#dfc59299",
        titleColor: locked ? C.dim : done ? C.bamboo : C.gold,
        sub: orderLocked ? "完成前一道历练后解锁"
          : starGated ? `本境星数 ${gateStars}/${BOSS_STAR_GATE} 开启首领`
          : `建议武力 ${recommended}${underpowered ? " · 武力不足" : ""}`,
        stars, starText: "★".repeat(stars) + "☆".repeat(3 - stars),
        starColor: stars >= 3 ? "#d89a1f" : stars ? "#b88a3a" : "#c2b59e",
        boss: stage.type === "boss", starGated,
        gate: starGated && !orderLocked ? { have: gateStars, need: BOSS_STAR_GATE, ratio: Math.min(1, gateStars / BOSS_STAR_GATE) } : null,
        subColor: locked ? C.dim : underpowered ? C.red : C.muted,
        state: locked ? "锁" : active ? "当前" : done ? "重游 ›" : "启程 ›",
        action: orderLocked ? "未开启" : starGated ? "星数不足" : done ? "重游" : "启程",
        select: () => { ui.mapStage = i; },
        tap: () => {
          if (orderLocked) { g.notify("请先完成上一道历练"); return; }
          if (starGated) { g.notify(`本境累计 ${BOSS_STAR_GATE} 星开启首领关，当前 ${gateStars} 星`); return; }
          if (!g.ensureBattlefield()) return;
          g.uiPaused = true;
          const enter = () => { if (g.enter(stage.id)) ui.close(); };
          const unfinished = !g.inCamp && !g.mission.finished;
          const retry = unfinished && g.stageId === stage.id &&
            (g.mode === "dead" || g.mission.time > 8 || done);
          if (retry) confirmRetry(ui, stage, enter);
          else if (done) confirmEntry(ui, stage, enter);
          else if (unfinished && g.mission.time > 8)
            ui.confirm("更换历练", "放弃当前这一局，计时与目标进度重置。", enter);
          else if (g.stats.power < recommended * 0.6)
            ui.confirm("整备后再挑战",
              `建议武力 ${recommended}，当前 ${g.stats.power}。可先到工坊锻造、在修行提升法诀；确认则仍然挑战。`, enter);
          else enter();
        },
      };
    }),
    foot: `本境 ★${regionStars(p, tab)}/24 · 已通 ${p.completed.length} / 48 · 当前武力 ${g.stats.power}`,
  };
  // Path map focus: the tapped node, else the first open uncleared stage, else
  // the furthest open one. The info card under the map acts on this stage.
  const st = out.stages;
  const open = st.filter((x) => !x.locked);
  const pick = Number.isInteger(ui.mapStage) && st[ui.mapStage] ? ui.mapStage
    : (open.find((x) => !x.done) || open[open.length - 1] || st[0]).i;
  st.forEach((x) => { x.current = x.i === pick; });
  out.focus = st[pick];
  return out;
}
function confirmRetry(ui, stage, action) {
  ui.confirm("重新入境", "本局从头开始，计时与目标进度重置。", action);
}
function confirmEntry(ui, stage, action) {
  ui.confirm("再度入境", "已通关的历练重游：装备照常掉落，星级取最高。", action);
}

// ------------------------------------------------------------- story / 主线
export function storyModel(g, ui) {
  const p = g.profile, ch = ui.storyChapter ?? 0;
  const chapter = STORY_CHAPTERS[ch];
  return {
    title: "云岚行记", sub: "一条六境短主线 · 自选查看，不用对白打断刷怪",
    regions: REGIONS.map((r, i) => ({
      label: r.name.slice(0, 2), selected: i === ch, tap: () => (ui.storyChapter = i),
    })),
    chapterTitle: chapter?.title || "",
    nodes: STORY_NODES.filter((n) => n.region === ch).map((node) => {
      const status = storyStatus(p, node), stage = STAGES[node.stage];
      return {
        y: 270 + node.step * 143, title: node.title,
        edge: status === "ready" ? C.gold : "#938fb244",
        status: status === "claimed" ? "已完成" : status === "ready" ? "可领取" : "进行中",
        statusColor: status === "ready" ? C.gold : C.muted,
        text: node.text, stage: `通关${Math.floor(node.stage / 8) + 1}-${(node.stage % 8) + 1} · ${stage.name}`,
        reward: storyRewardText(node),
        btn: status === "claimed" ? "已领取" : "领取",
        kind: status === "ready" ? "primary" : "secondary",
        disabled: status !== "ready",
        tap: () => g.claimStory(node.id),
      };
    }),
  };
}

// ------------------------------------------------------------- farm / 巡猎
// 挂机在历练页内作为分区呈现；若内核取消预算制，这里对 quote/rules
// 与 run 预算字段全部容错。
const FARM_SECONDS = farmApi.FARM_SECONDS || [300, 600, 900];
const FARM_BUDGETS = farmApi.FARM_BUDGETS || [300, 600, 900];
function farmSection(g, ui) {
  const p = g.profile;
  const run = p?.farming?.pending, config = p?.farming?.config || { stageId: 0, budget: 0, seconds: 300, sellFloor: 1, reserve: 0 };
  if (!p) return { setup: { regions: [], name: "", hint: "", budget: "", seconds: "", quality: "", costs: "", reserve: "", rules: "", error: "存档尚未建立", disabled: true, last: { line1: "", line2: "" } } };
  const m = { heading: "云游猎场", sub: "巡猎积攒修为与玄铁 · 单次最多15分钟" };
  if (run) {
    const preview = run.kind === "offline"
      ? (typeof farmApi.offlinePreview === "function" ? farmApi.offlinePreview(run) : { elapsed: run.elapsed })
      : { elapsed: run.elapsed };
    m.run = {
      place: `${REGIONS[STAGES[run.stageId].region].name} · ${run.kind === "offline" ? "离线巡猎" : "在线挂机"}`,
      time: `${dur(preview.elapsed)} / ${dur(run.seconds)}`,
      ratio: run.seconds ? preview.elapsed / run.seconds : 0,
      spent: run.budget != null ? `预留 ${run.budget} · 入场及斩妖已耗 ${run.spent || 0}` : "",
      earned: `怪物与卖装所得 ${run.earned || 0}${run.budget != null ? ` · 未用 ${run.budget - (run.spent || 0)}` : ""}`,
      stats: `斩妖 ${run.kills || 0} · 售出 ${run.sold || 0} · 留存 ${run.kept || 0}`,
      note: run.kind === "offline"
        ? "按出发配置与真实经过时间估算交战，不是后台播放战斗。返回或出发前会结算一次，危险和容量均会提前限停。"
        : "关闭面板继续自动走位、施法和拾取。可随时停止；离开网页不会自动转成离线收益。",
      stopLabel: run.kind === "offline" ? "结束并结算" : "停止挂机",
      stopTap: () => {
        if (run.kind === "offline") g.settleFarming?.();
        else if (g.ensureBattlefield?.()) { g.farmRun && g.stopFarming?.(); }
      },
    };
    return m;
  }
  ui.farmRegion ??= Math.floor(config.stageId / 8);
  const region = ui.farmRegion;
  const fields = p.completed.filter((id) => STAGES[id].region === region).sort((a, b) => a - b);
  const stageId = fields.includes(config.stageId) ? config.stageId : (fields[0] ?? region * 8);
  const quote = typeof farmApi.farmingQuote === "function"
    ? farmApi.farmingQuote(p, g.stats, { stageId })
    : { rules: null, error: "巡猎未开放" };
  const rules = quote.rules || {};
  const cycle = (key, values) => {
    config[key] = values[(values.indexOf(config[key]) + 1) % values.length];
    g.saveNow();
  };
  const start = (kind) =>
    ui.confirm("开始巡猎",
      `${rules.entry != null ? `入场扣${rules.entry}灵石，` : "免费入场，"}本次至多${config.seconds / 60}分钟。${kind === "offline" ? "离线按出发时武力估算，返回即结算。" : "气血危险时自动撤离。"}将离开当前历练，已拾取物品保留。`,
      () => {
        const result = g.startFarming?.({ ...config, stageId, kind }) || { error: "巡猎未开放" };
        if (result.error) g.notify(result.error);
      });
  m.setup = {
    regions: REGIONS.map((r, i) => ({
      label: r.name.slice(0, 2), selected: i === region,
      locked: !p.completed.some((s) => STAGES[s].region === i),
      tap: () => {
        ui.farmRegion = i;
        config.stageId = p.completed.find((s) => STAGES[s].region === i) ?? i * 8;
        g.saveNow();
      },
    })),
    name: `${REGIONS[region].name}猎场`,
    hint: fields.length ? "已通关场地巡猎，不替你推进历练或主线" : "先亲自通关本境一道历练",
    budget: rules.entry != null ? `预算 ${config.budget} · 切换` : "免费巡猎",
    budgetTap: rules.entry != null ? () => cycle("budget", FARM_BUDGETS) : null,
    seconds: `时长 ${Math.round(config.seconds / 60)}分钟`, secondsTap: () => cycle("seconds", FARM_SECONDS),
    quality: config.sellFloor < 0 ? "不自动出售" : `出售${QUALITY[config.sellFloor].name}及以下`,
    qualityTap: () => cycle("sellFloor", [-1, 0, 1, 2, 3, 4]),
    costs: rules.entry != null
      ? `入场 ${rules.entry} · 普妖 ${rules.normal} · 精英 ${rules.elite} 灵石`
      : "免费入场 · 斩妖即时入账",
    reserve: rules.entry != null ? `整笔预算预留，另保留至少 ${config.reserve} 灵石` : "",
    rules: "普妖3修为、精英40修为，每斩4只额外得1玄铁。仅出售符合品质的新拾取装备。",
    yields: [
      { icon: "mind", text: "修为 普妖3 · 精英40" },
      { icon: "crystal", text: "玄铁 每斩4只+1" },
      { icon: "coins", text: "灵石 斩妖即得" },
    ],
    error: quote.error || "",
    onlineTap: () => start("online"), offlineTap: () => start("offline"),
    disabled: !!quote.error,
    last: p.farming?.last ? {
      line1: `上次：${p.farming?.last.reason} · ${dur(p.farming.last.elapsed)} · 斩妖${p.farming?.last.kills}`,
      line2: `所得${p.farming?.last.earned || 0} 灵石`,
    } : { line1: "", line2: "首通与主线是一次补给，不计作猎场的常驻收入" },
  };
  return m;
}

// ------------------------------------------------------------- tower / 问剑塔
// 契约（p2 已交付）：progression.tower={best,claimed,dailyBonusDay}；
// towerUnlocked(p) = 通关 1-8；封顶 TOWER_FLOOR_CAPS；towerFloorRewards(floor,p)
// 给每层首通奖励；g.beginTrial("tower", floor) → {ok} 或 {error}。
const towerFloorRewards = progApi.towerFloorRewards || null;
const towerUnlocked = progApi.towerUnlocked || ((p) => !!p?.completed?.includes(7));
export const TOWER_SPAN = 5;
function towerSection(g, ui) {
  const p = g.profile;
  const tw = p?.progression?.tower || { best: 0, claimed: [] };
  const best = tw.best ?? 0;
  const unlocked = !!p && towerUnlocked(p);
  const tCap = typeof towerFloorCap === "function" ? towerFloorCap(p) : 30;
  ui.towerFloor = Math.min(Math.max(1, ui.towerFloor || best + 1), Math.min(30, Math.max(best + 1, 1)));
  const start = () => {
    const launch = () => {
      const r = g.beginTrial?.("tower", ui.towerFloor);
      if (r?.ok) ui.close();
      else g.uiPaused = true;
    };
    const mission = g.mission ?? p.checkpoint?.mission;
    if (mission?.challenge && !mission.finished && g.mode !== "dead" &&
      !(g.mode === "home" && p.checkpoint?.dead))
      ui.confirm("重新入境", "将放弃当前波次，无本次奖励。", launch);
    else launch();
  };
  const raw = towerFloorRewards ? towerFloorRewards(ui.towerFloor, p) : null;
  const rewards = towerRewardText(raw);
  // Tower body shows TOWER_SPAN floors; the window follows the selected floor
  // until the player scrolls it with up/down.
  const span = TOWER_SPAN, maxStart = 30 - span + 1;
  if (!Number.isInteger(ui.towerWindow)) ui.towerWindow = ui.towerFloor - Math.floor(span / 2);
  ui.towerWindow = Math.min(maxStart, Math.max(1, ui.towerWindow));
  const open = Math.min(tCap, best + 1);
  const floorState = (f) => f <= best ? "cleared" : f === ui.towerFloor ? "current" : f <= open ? "open" : "locked";
  const window = Array.from({ length: span }, (_, k) => {
    const f = ui.towerWindow + span - 1 - k;
    return {
      f, label: `第${f}层`, state: floorState(f), selected: f === ui.towerFloor,
      treasure: f % 5 === 0, disabled: f > open,
      tap: () => { if (f <= open) ui.towerFloor = f; },
    };
  });
  return {
    head: unlocked ? `已登 ${best}/${Math.min(tCap, 30)} 层 · 首次逐层领取奖励` : "问剑塔 · 三十层",
    window,
    canUp: ui.towerWindow < maxStart, canDown: ui.towerWindow > 1,
    up: () => { ui.towerWindow = Math.min(maxStart, ui.towerWindow + span - 1); },
    down: () => { ui.towerWindow = Math.max(1, ui.towerWindow - span + 1); },
    floors: Array.from({ length: 30 }, (_, i) => ({
      f: i + 1, label: `${i + 1}${i + 1 <= best ? " ✓" : ""}`,
      selected: ui.towerFloor === i + 1, disabled: i + 1 > Math.min(tCap, best + 1),
      tap: () => { ui.towerFloor = i + 1; ui.towerWindow = null; },
    })),
    floor: `第${ui.towerFloor}层 · 三波${ui.towerFloor % 5 === 0 ? "含守境者与护阵" : "含精英"}`,
    reward: ui.towerFloor <= best
      ? "已领取过此层奖励，重修只练招，不重复发放材料。"
      : rewards || "首通逐层发放修为与玄铁",
    btn: ui.towerFloor <= best ? "重修此层 · 无材料奖励" : "登塔挑战",
    btnDisabled: typeof g.beginTrial !== "function",
    rewardIcons: ui.towerFloor <= best || !raw ? [] : [
      { icon: "crystal", text: `+${raw.ore}` },
      { icon: "mind", text: `+${raw.cultivation}` },
      { icon: "gem", color: GEM_TYPES[Object.keys(raw.gems || {})[0]?.split(":")[0] || "ruby"]?.color,
        text: `×${Object.values(raw.gems || {}).reduce((a, b) => a + b, 0)}` },
      ...(raw.gear ? [{ icon: "weapon", text: "顶阶" }] : []),
    ],
    heroCell: (CLASSES.find((c) => c.id === p?.classId) || CLASSES[0]).hero,
    doubleToday: unlocked && ui.towerFloor === best + 1 && typeof progApi.towerDay === "function" &&
      (tw.dailyBonusDay ?? null) !== progApi.towerDay(),
    locked: !unlocked,
    lockText: "通关 1-8 首领后开启问剑塔",
    tap: start,
    foot: "问剑塔不败算通关 · 逐层推进 · 可存档续战",
  };
}

// ------------------------------------------------------------- forge / 工坊
export function forgeModel(g, ui) {
  const p = g.profile, tab = ui.forgeTab || "merge";
  const up = (a, ...ids) => screenHasUpgrade(ui, a, ...ids);
  const m = {
    title: "云岚工坊", sub: "合成升品质 · 锻造必成功 · 镶嵌可拆回，不靠付费抽取",
    tabs: [["merge", "装备合成"], ["forge", "锻造"], ["socket", "镶嵌"], ["gems", "灵晶合成"]].map(([id, name]) => ({
      label: name, selected: tab === id, tap: () => { ui.forgeTab = id; ui.page = 0; },
      dot: { merge: up("merge"), forge: up("workshopForge") || up("forge", ui.selectedEquipment), socket: up("workshopSocket") || up("socket", ui.selectedEquipment), gems: up("gemMerge") }[id],
    })),
  };
  const items = mergeCandidates(p);
  const workshopItems = p.inventory.filter((i) => ["merge", "forge", "socket"].includes(tab) ? true : false);
  m.selected = ui.selectedEquipment;
  m.itemChoices = workshopItems.slice(0, 60).map((i) => i.uid);
  if (tab === "merge") {
    const groups = items.sort((a, b) =>
      +up("merge", b.key) - +up("merge", a.key) || +(b.count >= 3) - +(a.count >= 3) || b.items[0].tier - a.items[0].tier);
    if (!groups.some((a) => a.key === ui.selectedRecipe)) ui.selectedRecipe = groups[0]?.key;
    const recipe = groups.find((r) => r.key === ui.selectedRecipe), item = recipe?.items[0];
    const mCap = mergeTierCap(p);
    const mergeBlocked = !!item && item.tier + 1 > mCap;
    const pages = Math.max(1, Math.ceil(groups.length / 3));
    ui.page = Math.max(0, Math.min(pages - 1, ui.page || 0));
    m.merge = {
      hint: `三件同部位同品质闲置装备 → 高一品质（本境上限 ${TIER_NAMES[mCap]}）`,
      tiles: [0, 1, 2].map((i) => recipe?.items[i] ? tileOf(recipe.items[i]) : null),
      result: item ? `${QUALITY[item.tier + 1].name} · ${item.name} +${item.forge}` : "",
      resultColor: item ? QUALITY[item.tier + 1].color : C.muted,
      cost: item
        ? mergeBlocked
          ? `已达当前最高合成品阶 ${TIER_NAMES[mCap]}，需开荒秘境并破境解锁`
          : `消耗 ${35 * (item.tier + 1)} 灵石 · 已有 ${recipe.count} / 3 件`
        : "",
      empty: item ? "" : "先拾取更多装备，至少攒下三件同品质同部位的闲置灵器。",
      mergeDisabled: !recipe || recipe.count < 3 || mergeBlocked,
      mergeTap: () => { if (recipe) g.transact("merge", recipe.items.slice(0, 3).map((i) => i.uid)); },
      mergeDot: up("merge", recipe?.key),
      recipes: groups.slice(ui.page * 3, ui.page * 3 + 3).map((r) => {
        const a = r.items[0];
        return {
          label: `${QUALITY[a.tier].name} ${SLOT_NAMES[a.slot]} ×${r.count}${r.count >= 3 ? "  可合成" : ""}`,
          selected: ui.selectedRecipe === r.key, dot: up("merge", r.key),
          tap: () => (ui.selectedRecipe = r.key),
        };
      }),
      page: ui.page, pages,
      prevTap: () => (ui.page = Math.max(0, ui.page - 1)),
      nextTap: () => (ui.page = Math.min(pages - 1, ui.page + 1)),
    };
    return m;
  }
  if (tab === "gems") {
    const gCap = gemRankCap(p);
    const keys = Object.keys(p.gems)
      .filter((k) => p.gems[k] > 0)
      .sort((a, b) => +up("gemMerge", b) - +up("gemMerge", a) || p.gems[b] - p.gems[a] || a.localeCompare(b));
    const pages = Math.max(1, Math.ceil(keys.length / 6));
    ui.page = Math.max(0, Math.min(pages - 1, ui.page || 0));
    m.gems = {
      hint: `三枚同类同阶灵晶 → 高一阶（当前境上限 ${gCap} 阶）`,
      rows: keys.slice(ui.page * 6, ui.page * 6 + 6).map((key) => {
        const [type, rank] = key.split(":"), gem = GEM_TYPES[type];
        const capped = +rank >= gCap;
        return {
          color: gem.color, rank: +rank,
          title: `${gem.name} · ${rank}阶 ×${p.gems[key]}`,
          sub: `${gem.label} +${statText(gem.stat, gem.base * 1.8 ** (+rank - 1))}`,
          btn: +rank >= 5 ? "已满阶" : capped ? "达本境上限" : "合成",
          disabled: capped || p.gems[key] < 3, dot: up("gemMerge", key),
          tap: () => g.transact("gemMerge", key),
        };
      }),
      empty: keys.length ? "" : "灵晶可由妖灵、首领与历程奖励获得",
      page: ui.page, pages,
      prevTap: () => (ui.page = Math.max(0, ui.page - 1)),
      nextTap: () => (ui.page = Math.min(pages - 1, ui.page + 1)),
    };
    return m;
  }
  // forge / socket: equipment picker (worn + inventory)
  const candidates = [...Object.entries(p.equipped).map(([slot, uid]) => p.vault.find((i) => i.uid === uid) || [...p.inventory, ...p.vault].find((i) => i.uid === uid)),
    ...p.inventory].filter(Boolean);
  const pick = candidates.find((i) => i.uid === ui.selectedEquipment) || candidates[0];
  if (pick) ui.selectedEquipment = pick.uid;
  m.item = pick ? tileOf(pick) : null;
  m.itemName = pick ? `${pick.name} +${pick.forge}` : "";
  m.itemColor = pick ? QUALITY[pick.tier].color : C.muted;
  m.itemUid = pick?.uid;
  m.cycleTap = () => {
    const i = candidates.indexOf(pick);
    ui.selectedEquipment = candidates[(i + 1) % candidates.length]?.uid;
  };
  if (!pick) { m.noItem = "先到秘境拾取一件装备"; return m; }
  if (tab === "forge") {
    const fCap = forgeCap(p);
    const cost = forgeCost(pick),
      after = itemStats({ ...pick, forge: Math.min(12, pick.forge + 1) }),
      before = itemStats(pick);
    m.forge = {
      scene: 1,
      name: `${pick.name} +${pick.forge}`, color: QUALITY[pick.tier].color,
      sub: `下阶锻造 +${Math.min(12, pick.forge + 1)} · 当前境上限 +${fCap}（满阶 +12）`,
      stats: ["atk", "hp", "def"].filter((k) => before[k] > 0)
        .map((k) => `${STAT_NAMES[k]}  ${Math.round(before[k])} → ${Math.round(after[k])}`),
      coins: `灵石 ${cost.coins}   /   当前 ${p.coins}`, coinsOk: p.coins >= cost.coins,
      ore: `玄铁 ${cost.ore}   /   当前 ${p.ore}`, oreOk: p.ore >= cost.ore,
      btn: pick.forge >= 12 ? "已达锻造上限" : pick.forge >= fCap ? `已达本境上限 +${fCap}` : "淬火锻造",
      disabled: pick.forge >= fCap, dot: up("forge", pick.uid),
      tap: () => g.transact("forge", pick.uid),
      note: "可先在行囊详情选择未佩戴装备进行锻造",
    };
    return m;
  }
  // socket
  const item = pick;
  const keys = Object.keys(p.gems)
    .filter((k) => p.gems[k] > 0 && gemFits(item, k))
    .sort((a, b) => +up("socketGem", item.uid, b) - +up("socketGem", item.uid, a) || a.localeCompare(b));
  if (!keys.includes(ui.selectedGem)) ui.selectedGem = keys[0];
  const pages = Math.max(1, Math.ceil(keys.length / 6));
  ui.page = Math.max(0, Math.min(pages - 1, ui.page || 0));
  m.socket = {
    name: `${item.name} +${item.forge}`, color: QUALITY[item.tier].color,
    slots: Array.from({ length: socketLimit(item) }, (_, i) => {
      const key = item.gems[i], gem = key && GEM_TYPES[key.split(":")[0]];
      return {
        color: gem?.color || "#77759b", rank: key ? +key.split(":")[1] : 0,
        label: gem ? `${gem.name} ${key.split(":")[1]}阶` : "空孔位",
        tap: key ? () => ui.confirm("拆卸灵晶", "消耗 15 灵石，灵晶原样返还。", () => g.transact("unsocket", item.uid, i)) : null,
      };
    }),
    gems: keys.slice(ui.page * 6, ui.page * 6 + 6).map((key, i) => {
      const [type, rank] = key.split(":"), gem = GEM_TYPES[type];
      return {
        i, x: 24 + (i % 2) * 197, y: 444 + Math.floor(i / 2) * 52,
        selected: key === ui.selectedGem, color: gem.color, rank: +rank,
        title: `${gem.name} ${rank}阶 ×${p.gems[key]}`,
        sub: `${gem.label} +${statText(gem.stat, gem.base * 1.8 ** (+rank - 1))}`,
        dot: up("socketGem", item.uid, key),
        tap: () => (ui.selectedGem = key),
      };
    }),
    empty: keys.length ? "" : "斩妖与历程奖励可获得灵晶",
    page: ui.page, pages,
    prevTap: () => (ui.page = Math.max(0, ui.page - 1)),
    nextTap: () => (ui.page = Math.min(pages - 1, ui.page + 1)),
    hint: GEM_SLOT_HINT,
    note: "孔位满时，更高阶灵晶直接替换最低阶的一枚 · 点灵晶可拆卸",
    socketDisabled: !ui.selectedGem, socketDot: up("socketGem", item.uid, ui.selectedGem),
    socketTap: () => {
      const key = ui.selectedGem, preview = g.previewSocket(item.uid, key);
      if (preview.error) { g.notify(preview.error, "#ffc4a2"); return; }
      const [type, rank] = key.split(":"),
        { before, after, itemBefore, itemAfter, replaced } = preview,
        out = replaced && replaced.split(":");
      ui.confirm(replaced ? "确认替换" : "确认镶嵌",
        `将${GEM_TYPES[type].name} ${rank}阶镶入${item.name}${out ? `，替换下的${GEM_TYPES[out[0]].name} ${out[1]}阶返还行囊` : ""}。\n角色武力 ${before} → ${after}（+${after - before}）\n灵器武力 ${itemBefore} → ${itemAfter}（+${itemAfter - itemBefore}）`,
        () => g.transact("socket", item.uid, key));
    },
    bestTap: () => g.socketBest(), bestDot: up("socketBest"),
  };
  return m;
}
function tileOf(i) {
  return { uid: i.uid, slot: i.slot, name: i.name, forge: i.forge, tier: i.tier, color: QUALITY[i.tier].color };
}
function screenHasUpgrade(ui, action, ...ids) {
  return ui.hasUpgrade?.(action, ...ids) ?? ui.screen?.hasUpgrade?.(action, ...ids) ?? false;
}

// ------------------------------------------------------------- cultivation / 修行
export function cultivationModel(g, ui) {
  const p = g.profile, tab = ui.cultivationTab || "realm";
  const up = (a, ...ids) => screenHasUpgrade(ui, a, ...ids);
  const m = {
    title: "问道修行", sub: "斩妖积累修为，但不会自动升级；破境与法诀由你决定",
    tabs: [["realm", "境界"], ["skills", "法诀"], ["talents", "心性"]].map(([id, name]) => ({
      label: name, selected: tab === id,
      tap: () => { ui.sealPicker = null; ui.page = 0; ui.talentSlot = 0; ui.cultivationTab = id; },
      dot: up(id === "realm" ? "breakthrough" : id),
    })),
  };
  if (ui.sealPicker && tab === "skills") {
    const { index, slot } = ui.sealPicker, skill = g.cls.skills[index];
    const slots = p.skillSeals[p.classId][index], capacity = skillSealSlots(p.skillLevels[p.classId][index]);
    m.seals = {
      title: `${skill.name} · 法诀印`,
      backTap: () => (ui.sealPicker = null),
      slots: Array.from({ length: capacity }, (_, i) => ({
        label: SKILL_SEALS[slots[i]]?.name || `空印位 ${i + 1}`,
        selected: slot === i, dot: up("sealSlot", index, i),
        tap: () => (ui.sealPicker.slot = i),
      })),
      res: `法诀一、三、五重开启印位 · 玄铁 ${p.ore} · 灵石 ${p.coins}`,
      seals: Object.entries(SKILL_SEALS).map(([id, seal]) => {
        const installed = slots.includes(id), compatible = acceptsSkillSeal(skill.id, id);
        return {
          name: seal.name, color: compatible ? C.ink : C.muted,
          sub: `${seal.detail} · 玄铁 ${seal.ore} / 灵石 ${seal.coins}`,
          btn: !compatible ? "不适配" : installed ? "已镶入" : slots[slot] ? "替换" : "镶入",
          disabled: !compatible || installed || p.ore < seal.ore || p.coins < seal.coins,
          dot: up("seal", index, slot, id),
          tap: () => g.transact("skillSeal", index, slot, id),
        };
      }),
      removeDisabled: !slots[slot],
      removeTap: () => g.transact("skillSeal", index, slot, null),
    };
    return m;
  }
  if (tab === "skills") {
    m.skills = g.cls.skills.map((skill, i) => {
      const lv = p.skillLevels[p.classId][i], cost = skillCost(p, i);
      const sealSlots = skillSealSlots(lv);
      return {
        y: 246 + i * 155, icon: skill.icon, color: g.cls.color,
        tier: Math.min(5, Math.max(0, lv)),
        name: `${skill.name} · ${lv ? `${lv}重` : "未领悟"}`,
        cost: `${skill.cost}体力 · ${skill.cd}息冷却`, desc: skill.desc,
        sealLabel: `法诀印 ${p.skillSeals[p.classId][i].filter(Boolean).length}/${sealSlots}`,
        sealDisabled: !sealSlots, sealDot: up("sealSkill", i),
        sealTap: () => (ui.sealPicker = { index: i, slot: 0 }),
        mats: Object.entries(SKILL_MATERIALS).filter(([key]) => cost[key]).map(([key, name], col) => ({
          text: `${name} ${p[key]}/${cost[key]}`, short: p[key] < cost[key], col,
        })),
        need: `需${REALMS[cost.realm]} · 每重伤害 +25%`,
        btn: lv >= 5 ? "已圆满" : lv ? "精修" : "领悟",
        disabled: lv >= 5, dot: up("train", i),
        tap: () => g.transact("train", i),
      };
    });
    return m;
  }
  if (tab === "talents") { m.talents = talentsModel(g, ui); return m; }
  const cost = realmCostOf(p);
  const rCap = realmCap(p);
  const capped = p.realm < 7 && p.realm >= rCap;
  m.realm = {
    name: REALMS[p.realm],
    next: p.realm >= 7
      ? "大道未尽，灵器仍可百炼"
      : capped
        ? `当前境已臻圆满 · ${realmUnlockRequirement(p.realm + 1)}`
        : `突破至${REALMS[p.realm + 1]} · 攻击、气血、防御与体力成长`,
    cult: `修为 ${Math.floor(p.cultivation)} / ${cost.cultivation}`,
    cultOk: p.cultivation >= cost.cultivation,
    cost: cost.essence ? `灵石 ${cost.coins} · 核心 ${cost.essence}` : `灵石 ${cost.coins}`,
    btn: p.realm >= 7 ? "已臻渡劫" : capped ? "需推进秘境" : "凝神破境",
    disabled: p.realm >= 7 || capped, dot: up("breakthrough"),
    tap: () => g.transact("breakthrough"),
    note: `${p.realm ? "爆体：击杀妖灵引发连锁溅伤" : "首次破境领悟爆体；首关首通赠送核心"} · 当前可佩戴至${TIER_NAMES[equipTierCap(p)]}灵器`,
    classes: CLASSES.map((cls, i) => ({
      x: 24 + i * 131, id: cls.id, hero: i, name: cls.name, color: cls.color,
      current: p.classId === cls.id,
      hint: p.classId === cls.id ? "当前道途" : "点击转修",
      tap: () => g.changeClass(cls.id),
    })),
    campTap: g.inCamp ? null : () => { if (g.returnCamp()) ui.close(); else g.uiPaused = true; },
  };
  return m;
}
function realmCostOf(p) {
  try { return realmCost(p); } catch { return { cultivation: 0, coins: 0, essence: 0 }; }
}

// ------------------------------------------------------------- talents / 心性
// 契约（p2 已交付）：growthApi.TALENTS [{id,path,name,desc,tier,requires}]，
// 锋行/养息/守一三条道途各三阶；growth.talents.length = min(7, realm)，
// 第 i 位对应第 i 次破境，只能选 tier<=i 且同道途前置已挑的心性；
// growthApi.chooseTalent(p,index,id)/resetTalents(p) → {ok, reason?}，
// 重修扣灵石（cost 随次数上浮）。内核无包装，这里直接跑契约接口再刷新。
export function talentsModel(g, ui) {
  const p = g.profile;
  const list = growthApi.TALENTS || [];
  const chosen = p?.growth?.talents || [];
  const pickError = growthApi.talentPickError || null;
  const pathName = (id) => list.find((t) => t.id === id);
  const m = {
    title: "破境心性",
    note: "每次破境开一位；三条道途各取一阶，须同道途逐阶来选",
    slots: [],
    noSlots: !chosen.length ? "破境之后开启心性位" : "",
    resets: p?.growth?.talentResets ?? 0,
    resetDisabled: !chosen.some(Boolean) || typeof growthApi.resetTalents !== "function",
    resetTap: () => ui.confirm("重修心性", "清空全部已选心性，可重新逐位取舍；重修需付灵石。", () => {
      const r = growthApi.resetTalents?.(p);
      if (r?.ok === false && r.reason) g.notify(r.reason);
      else if (r?.ok) { g.refreshStats?.(); g.saveNow?.(); g.notify?.("已重修心性"); }
    }),
    empty: !list.length,
    emptyText: "心性之法尚未开放 · 内核更新后开启",
  };
  for (let i = 0; i < chosen.length; i++) {
    const picked = chosen[i];
    const pickedSpec = picked ? pathName(picked) : null;
    m.slots.push({
      index: i, picked,
      pickedLabel: pickedSpec ? `${pickedSpec.path} · ${pickedSpec.name} · ${pickedSpec.desc}` : "尚未参悟",
      selected: (ui.talentSlot ?? 0) === i,
      tap: () => (ui.talentSlot = i),
    });
  }
  const i = Math.min(chosen.length - 1, Math.max(0, ui.talentSlot ?? 0));
  if (chosen.length && i >= 0) {
    const picked = chosen[i];
    m.picker = {
      index: i,
      hint: picked ? "已参悟，重修后可重选" : "挑一条道途的心性参悟",
      choices: list.filter((t) => (t.tier ?? 0) <= i).map((t) => {
        const error = pickError && p?.growth ? pickError(p.growth, i, t.id) : null;
        return {
          id: t.id, path: t.path, name: t.name, desc: t.desc,
          selected: picked === t.id,
          disabled: !!error,
          tap: () => {
            if (picked === t.id) return;
            const r = growthApi.chooseTalent?.(p, i, t.id);
            if (r?.ok === false && r.reason) g.notify(r.reason);
            else if (r?.ok) { g.refreshStats?.(); g.saveNow?.(); }
          },
        };
      }),
    };
  }
  return m;
}


// ------------------------------------------------------------- pets / 协战
// 协战页只留灵宠一系（法宝、心法已移除）；对契约字段与新旧内核均容错。
const GROWTH_NAMES = { coins: "灵石", cultivation: "修为", petFood: "灵饵", petSigils: "灵契碎片", eggs: "灵卵" };
const gCost = (p, action, id) => {
  const c = growthCost(p, action, id);
  if (!c) return "灵石";
  return Object.entries(c).map(([k, n]) => `${GROWTH_NAMES[k] || k}${n}`).join(" · ") || "免费";
};
export function petsModel(g, ui) {
  const p = g.profile, s = p?.growth || {};
  const up = (a, ...ids) => screenHasUpgrade(ui, a, ...ids);
  const m = { title: "协战灵宠", sub: `历练${growthLevel(p)}级 · 通关赠宠 · 灵饵升级灵契升星` };
  const list = PETS;
  const unlocked = growthApi.growthUnlocked
    ? !!growthApi.growthUnlocked(p, "pets")
    : growthLevel(p) >= 4 || Object.keys(s.pets || {}).length > 0;
  if (!Object.keys(list).length || !unlocked || !s.pets) {
    m.locked = {
      text: "灵宠协战 · 历练4级开放",
      desc: "孵化灵宠后随主出战，擅长群攻、回护或控场；通关 1-3、2-8、4-8 赠灵卵。",
      closeTap: () => ui.close(),
    };
    return m;
  }
  const first = Object.keys(list)[0] || "ember";
  ui.petChoice ||= first;
  if (!list[ui.petChoice]) ui.petChoice = first;
  const id = ui.petChoice, spec = list[id], owned = s.pets[id];
  const lvCap = typeof petLevelCap === "function" ? petLevelCap(p) : 20;
  const stCap = typeof petStarCap === "function" ? petStarCap(p) : 5;
  m.pets = {
    choices: Object.entries(list).map(([pid, sp]) => ({
      label: sp.name, selected: id === pid, dot: up("pets", pid), tap: () => (ui.petChoice = pid),
    })),
    res: `灵卵 ${s.eggs || 0} · 灵饵 ${s.petFood || 0} · 灵契碎片 ${s.petSigils || 0} · 上限${lvCap}级/${stCap}星`,
    scene: 2, name: spec.name, color: spec.color, desc: spec.desc,
    owned: owned ? `${owned.level}级 · ${owned.star}星 · ${s.pet === id ? "正在出战" : "待命"}` : "",
    hatch: !owned ? { label: "选定孵化", dot: up("petHatch", id), cost: gCost(p, "hatch", id), tap: () => g.grow?.("hatch", id) } : null,
    actions: owned ? [
      { id: "summon", label: s.pet === id ? "收回灵宠" : "出战", kind: "secondary", dot: up("petSummon", id), tap: () => g.grow?.("summon", id) },
      { id: "level", label: "喂养升级", kind: "primary", disabled: owned.level >= lvCap, dot: up("petLevel", id), tap: () => g.grow?.("petLevel", id) },
      { id: "star", label: "灵契升星", kind: "primary", disabled: owned.star >= stCap, dot: up("petStar", id), tap: () => g.grow?.("petStar", id) },
    ] : null,
    costs: owned ? [`升级：${gCost(p, "petLevel", id)}`, `升星：${gCost(p, "petStar", id)}`] : [],
    note: "只可出战一只。通关 1-3、2-8、4-8 赠灵卵；刷怪得灵饵，精英得碎片。",
  };
  return m;
}

// ---------------------------------------------------------------- deleted
// progressionModel（进阶阁：飞剑/经脉/藏录/试炼分区）与 setsModel、
// meridiansModel、trialsModel 均已移除——问剑塔并入历练页 towerSection，
// 日常秘境与旧养成材料全数移除。

// ------------------------------------------------------------- gearGuide / 装备说明
export function gearGuideModel(g, ui) {
  return {
    title: "装备说明", sub: "先看品质光色，再看等级；换不换装，以「换上后角色武力」为准",
    notes: [
      ["壹 · 光色即品质，最重要", `凡（白）→ 良（绿）→ 灵（青）→ 玄（紫）→ 地（金）→ 天（赤）。基础属性按品质放大：${QUALITY.map((q) => `${q.name[0]} ×${q.mult}`).join("、")}。`],
      ["贰 · 升阶与境界约束", "三件同部位同品质闲置装备可合高一品；各境封顶随六境开荒解锁，终关首领必出该境最顶随机部位灵器。炼气穿凡良、筑基开灵、结丹开玄、元婴开地、化神开天。"],
      ["叁 · 「9级」是装备等级", "秘境越深，掉落等级越高；每级只加少量基础属性。所以绿色 10 级常常打不过青色 3 级，紫色 8 级又强过青色 9 级。"],
      ["肆 · 「+7」是锻造", `锻造必成功，随六境开荒逐境开放上限（+3至+12），+7时基础属性约×2。换装自动继承更高锻造并择优镶上灵晶。灵晶分部位：${GEM_SLOT_HINT}。`],
      ["伍 · 词条看名字前缀", "锋锐攻击、厚土防御、养元气血、流光攻速、月影暴击是主词条；良品起多一条副词条，玄品起两条，都已算进属性。武器从良品起，前缀改为兵刃特效：穿云贯穿、回斩补斩、追击放追魂刃，特效不计入武力。"],
      ["陆 · 如何换装", "行囊只列未佩戴的装备，红点：基础属性高过已佩戴的同部位装备；已佩戴装备上的红点：可以锻造或镶嵌。点「一键择优」会把每个部位换成武力最高的一件。"],
    ],
    backTap: () => ui.open("bag"),
  };
}
