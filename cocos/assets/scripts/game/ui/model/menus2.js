// cc-free view-models for the second batch of native menus (map, story,
// farming, forge, cultivation, growth, progression incl. trials, gearGuide).
// Every function returns plain data; actions call game/uiState methods with
// the same semantics as the legacy click handlers in render.js/*-view.js.
import { REGIONS, STAGES, CLASSES, REALMS, ACHIEVEMENTS } from "../../../../../../src/content.js";
import {
  QUALITY, SLOTS, SLOT_NAMES, STAT_NAMES, GEM_TYPES, GEM_SLOT_HINT,
  itemStats, itemPower, forgeCost, mergeCandidates, socketLimit, gemFits, statText,
} from "../../../../../../src/equipment.js";
import { realmCost, skillCost, SKILL_MATERIALS } from "../../../../../../src/profile.js";
import { SKILL_SEALS, skillSealSlots, acceptsSkillSeal } from "../../../../../../src/skill-seals.js";
import { recommendedPower, isUnderpowered } from "../../../../../../src/combat-balance.js";

import {
  SYSTEMS, PETS, ARTIFACTS, MIND_NODES,
  growthLevel, growthUnlocked, growthCost, gemSets, mindPoints,
} from "../../../../../../src/growth.js";
import {
  LATE_SYSTEMS, FLIGHTS, TITLES, CREATURES, GEAR_SETS, MERIDIANS, DAILY_TRIALS,
} from "../../../../../../src/late-content.js";
import {
  progressionUnlocked, progressionCost, titleCount, titleAvailable,
  codexStars, researchThresholds, equippedSets, meridianPoints, meridianBudget,
} from "../../../../../../src/progression.js";
import {
  FARM_BUDGETS, FARM_SECONDS, farmingQuote, offlinePreview,
} from "../../../../../../src/farming.js";
import {
  STORY_CHAPTERS, STORY_NODES, storyStatus, storyRewardText, storyReady,
} from "../../../../../../src/story.js";
import { trialError, trialRewards } from "../../../../../../src/trials.js";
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
  artifactLevelCap,
  flightLevelCap,
  towerFloorCap,
  TIER_NAMES,
} from "../../../../../../src/progression-caps.js";

const C = {
  gold: "#97501e", jade: "#456e46", ink: "#423224", muted: "#72563d",
  red: "#983d24", dim: "#785b42",
};
export { C };

const dur = (s) => `${Math.floor(s / 60)}分${Math.floor(s % 60)}秒`;
const rewardText = (r) =>
  Object.entries(r).map(([k, n]) => `${{ feathers: "岚羽", ink: "识篆墨", setDust: "纹铸石", washSand: "洗炼砂", tokens: "络息露", cultivation: "修为", ore: "玄铁" }[k] || k}${n}`).join(" · ");
const costText = (c, names) =>
  c ? Object.entries(c).map(([k, n]) => `${names[k] || k}${n}`).join(" · ") : null;

// ------------------------------------------------------------- map / 秘境
export function mapModel(g, ui) {
  const p = g.profile, tab = ui.mapRegion ?? 0;
  return {
    title: "六境山海", sub: "六片大地图 · 四十八道历练 · 循序解锁，通关可重游刷装备",
    regions: REGIONS.map((r, i) => ({
      id: i, label: `${i * 8 <= p.unlocked ? "" : "锁 · "}${r.name}`,
      selected: i === tab, tap: () => (ui.mapRegion = i),
    })),
    region: {
      name: REGIONS[tab].name,
      subtitle: `${REGIONS[tab].subtitle} · 最高${TIER_NAMES[regionGearTierCap(tab)]} · 首领必出顶阶`,
      color: REGIONS[tab].color,
      index: tab,
    },
    farmingTap: () => ui.open("farming"),
    storyLabel: storyReady(p) ? "主线·可领" : "主线",
    storyTap: () => ui.open("story"),
    stages: STAGES.slice(tab * 8, tab * 8 + 8).map((stage, i) => {
      const locked = stage.id > p.unlocked, done = p.completed.includes(stage.id);
      const recommended = recommendedPower(stage);
      const underpowered = !locked && isUnderpowered(g.stats.power, stage, done);
      const active = !g.inCamp && g.stageId === stage.id;
      return {
        i, x: 23 + (i % 2) * 197, y: 396 + Math.floor(i / 2) * 74,
        title: stage.title,
        fill: active ? "#f4d8a1" : locked ? "#f2e9d5" : "#fff8e7",
        edge: locked ? "#b58b5555" : underpowered ? "#b6663899" : done ? "#7e985966" : "#dfc59299",
        titleColor: locked ? C.dim : done ? C.jade : C.gold,
        sub: locked ? "完成前一道历练后解锁" : `建议武力 ${recommended}${underpowered ? " · 武力不足" : ""}`,
        subColor: locked ? C.dim : underpowered ? C.red : C.muted,
        state: locked ? "锁" : active ? "当前" : done ? "重游 ›" : "启程 ›",
        tap: () => {
          if (locked) { g.notify("请先完成上一道历练"); return; }
          if (!g.ensureBattlefield()) return;
          g.uiPaused = true;
          const enter = () => { if (g.enter(stage.id)) ui.close(); };
          const unfinished = !g.inCamp && !g.mission.finished;
          const retry = unfinished && g.stageId === stage.id &&
            (g.mode === "dead" || g.mission.time > 8 || done);
          if (retry) confirmRetry(ui, stage, enter);
          else if (done) confirmEntry(ui, stage, enter);
          else if (unfinished && g.mission.time > 8)
            ui.confirm("更换历练", "已拾取物品保留，当前目标进度将重置。", enter);
          else if (g.stats.power < recommended * 0.6)
            ui.confirm("整备后再挑战",
              `建议武力 ${recommended}，当前 ${g.stats.power}。可先到工坊锻造、在修行提升法诀；确认则仍然挑战。`, enter);
          else enter();
        },
      };
    }),
    foot: `已通 ${p.completed.length} / 48 · 当前武力 ${g.stats.power}`,
  };
}
function confirmRetry(ui, stage, action) {
  const progress = ui.game.keepsCacheProgress(stage.id)
    ? "已开启的古匣和地上掉落保留，未开启的古匣需重新解封。" : "当前目标进度将重置。";
  ui.confirm("重新入境", progress, action);
}
function confirmEntry(ui, stage, action) {
  ui.confirm("再度入境", "已通关的历练重游：装备与宝箱照常掉落。", action);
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

// ------------------------------------------------------------- farming / 挂机
export function farmingModel(g, ui) {
  const p = g.profile;
  const run = p?.farming?.pending, config = p?.farming?.config || { stageId: 0, budget: 300, seconds: 300, sellFloor: 1, reserve: 0 };
  if (!p) return { title: "云游猎场", sub: "", setup: { regions: [], name: "", hint: "", budget: "", seconds: "", quality: "", costs: "", reserve: "", rules: "", error: "", disabled: true, last: { line1: "", line2: "" } } };
  const m = { title: "云游猎场", sub: "巡猎积攒修为与玄铁 · 单次最多15分钟" };
  if (run) {
    const preview = run.kind === "offline" ? offlinePreview(run) : { elapsed: run.elapsed };
    m.run = {
      place: `${REGIONS[STAGES[run.stageId].region].name} · ${run.kind === "offline" ? "离线巡猎" : "在线挂机"}`,
      time: `${dur(preview.elapsed)} / ${dur(run.seconds)}`,
      ratio: preview.elapsed / run.seconds,
      spent: `预留 ${run.budget} · 入场及斩妖已耗 ${run.spent}`,
      earned: `怪物与卖装返还 ${run.earned} · 未用 ${run.budget - run.spent}`,
      stats: `斩妖 ${run.kills} · 售出 ${run.sold} · 留存 ${run.kept}`,
      note: run.kind === "offline"
        ? "按出发配置与真实经过时间估算交战，不是后台播放战斗。返回或出发前会结算一次，预算、危险和容量均会提前限停。"
        : "关闭面板继续自动走位、施法和拾取。可随时停止；离开网页不会自动转成离线收益。",
      stopLabel: run.kind === "offline" ? "结束并结算" : "停止挂机 · 退还未用预算",
      stopTap: () => {
        if (run.kind === "offline") g.settleFarming();
        else if (g.ensureBattlefield()) { if (g.farmRun) g.stopFarming(); ui.open("farming"); }
      },
    };
    return m;
  }
  ui.farmRegion ??= Math.floor(config.stageId / 8);
  const region = ui.farmRegion;
  const fields = p.completed.filter((id) => STAGES[id].region === region).sort((a, b) => a - b);
  const stageId = fields.includes(config.stageId) ? config.stageId : (fields[0] ?? region * 8);
  const quote = farmingQuote(p, g.stats, { stageId }), rules = quote.rules;
  const cycle = (key, values) => {
    config[key] = values[(values.indexOf(config[key]) + 1) % values.length];
    g.saveNow();
  };
  const start = (kind) =>
    ui.confirm("预留巡猎预算",
      `预留${config.budget}灵石，入场扣${rules.entry}，斩妖再扣，未用全退。本次至多${config.seconds / 60}分钟。${kind === "offline" ? "离线按出发时武力估算，返回即结算。" : "气血危险时自动撤离。"}将离开当前历练，已拾取物品保留。`,
      () => {
        const result = g.startFarming({ ...config, stageId, kind });
        if (!result.error && kind === "online") ui.close();
        else ui.open("farming");
        if (result.error) g.notify(result.error);
      });
  m.setup = {
    regions: REGIONS.map((r, i) => ({
      label: r.name.slice(0, 2), selected: i === region,
      tap: () => {
        ui.farmRegion = i;
        config.stageId = p.completed.find((s) => STAGES[s].region === i) ?? i * 8;
        g.saveNow();
      },
    })),
    name: `${REGIONS[region].name}猎场`,
    hint: fields.length ? "已通关场地巡猎，不替你推进历练或主线" : "先亲自通关本境一道历练",
    budget: `预算 ${config.budget} · 切换`, budgetTap: () => cycle("budget", FARM_BUDGETS),
    seconds: `上限 ${dur(config.seconds)}`, secondsTap: () => cycle("seconds", FARM_SECONDS),
    quality: config.sellFloor < 0 ? "自动出售：关闭" : `自动出售：${QUALITY[config.sellFloor].name}及以下`,
    qualityTap: () => cycle("sellFloor", [-1, 0, 1, 2, 3, 4]),
    costs: `入场 ${rules.entry} · 普妖 ${rules.normal} · 精英 ${rules.elite} 灵石`,
    reserve: `整笔预算预留，另保留至少 ${config.reserve} 灵石`,
    rules: "普妖3修为、精英40修为，每斩4只额外得1玄铁。仅出售符合品质的新拾取装备，所得不补入预算。",
    error: quote.error || "",
    onlineTap: () => start("online"), offlineTap: () => start("offline"),
    disabled: !!quote.error,
    last: p.farming?.last ? {
      line1: `上次：${p.farming?.last.reason} · ${dur(p.farming.last.elapsed)} · 斩妖${p.farming?.last.kills}`,
      line2: `消耗${p.farming?.last.spent} · 返还${p.farming?.last.earned} · 净变动${(p.farming?.last.earned||0) - (p.farming?.last.spent||0) >= 0 ? "+" : ""}${(p.farming?.last.earned||0) - (p.farming?.last.spent||0)} · 未用退回${p.farming?.last.refunded}`,
    } : { line1: "", line2: "首通与主线是一次补给，不计作猎场的常驻收入" },
  };
  return m;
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
    tabs: [["realm", "境界"], ["skills", "法诀"], ["journey", "历程"], ["growth", "养成阁"], ["progression", "进阶阁"]].map(([id, name]) => ({
      label: name, selected: tab === id,
      tap: () => { ui.sealPicker = null; ui.page = 0; if (["growth", "progression"].includes(id)) ui.open(id); else ui.cultivationTab = id; },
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
  if (tab === "journey") {
    m.journey = ACHIEVEMENTS.slice(ui.page * 6, ui.page * 6 + 6).map((a, i) => {
      const claimed = p.claimed.includes(a.id), achieved = p.stats[a.stat] >= a.goal;
      return {
        y: 244 + i * 73, name: a.name, color: claimed ? C.muted : C.gold,
        desc: `${a.desc} ${Math.min(p.stats[a.stat], a.goal)}/${a.goal}`,
        reward: `灵石 ${a.coins} · 玄铁 ${a.ore}${a.gem ? " · 灵晶" : ""}`,
        btn: claimed ? "已领取" : achieved ? "领取" : "未达成",
        disabled: claimed || !achieved,
        tap: () => g.transact("achievement", a.id),
      };
    });
    m.page = ui.page; m.pages = Math.max(1, Math.ceil(ACHIEVEMENTS.length / 6));
    m.prevTap = () => (ui.page = Math.max(0, ui.page - 1));
    m.nextTap = () => (ui.page = Math.min(m.pages - 1, ui.page + 1));
    return m;
  }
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
    cost: `灵石 ${cost.coins} · 核心 ${cost.essence}`,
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


// ------------------------------------------------------------- growth / 养成阁
const GROWTH_NAMES = { coins: "灵石", petFood: "灵饵", petSigils: "灵契碎片", artifactDust: "器纹砂", eggs: "灵卵" };
const gCost = (p, action, id) =>
  Object.entries(growthCost(p, action, id) || {}).map(([k, n]) => `${GROWTH_NAMES[k]}${n}`).join(" · ") || "免费";
const RESONANCE = {
  ruby: ["攻击提升5%", "破境后，爆体范围与伤害提升"],
  jade: ["防御提升8%", "闪避获得6%气血护盾"],
  amber: ["气血提升8%", "击杀回血0.8%，间隔0.6秒"],
  moon: ["暴击提升3%", "暴击引出追斩，间隔2.5秒"],
};
export function growthModel(g, ui) {
  const p = g.profile, s = p.growth;
  ui.growthTab ||= "gems";
  const tab = ui.growthTab, up = (a, ...ids) => screenHasUpgrade(ui, a, ...ids);
  const m = {
    title: "云岚养成阁", sub: `历练${growthLevel(p)}级 · 首次通关解锁，不靠杀怪自动升级`,
    tabs: SYSTEMS.map((x) => ({ label: x.name, selected: tab === x.id, tap: () => (ui.growthTab = x.id), dot: up(x.id) })),
  };
  const system = SYSTEMS.find((x) => x.id === tab), unlocked = growthUnlocked(p, tab);
  if (!unlocked && tab !== "gems") {
    m.locked = {
      text: `${system.name} · 历练${system.level}级开放`,
      desc: { pets: "孵化三种灵宠，分别擅长群攻、回护和控场；出战后跟随并自动协战，灵饵升级，碎片升星。", artifacts: "法宝使用独立槽位和独立主动技，培养至3、6、9级时增加射线或波数，不占用武器。", mind: "锋行、养息、守一三条分支，前置节点和有限心法点决定流派；可以重置改换路线。" }[tab],
      mapTap: () => ui.open("map"),
    };
    return m;
  }
  if (tab === "gems") {
    const sets = gemSets(p);
    m.gems = Object.entries(GEM_TYPES).map(([id, spec], i) => {
      const n = sets[id] || 0;
      return {
        y: 248 + i * 84, color: spec.color,
        tier: unlocked && n >= 6 ? 4 : unlocked && n >= 3 ? 2 : 0,
        title: `${spec.name} · 已镶嵌${n}枚`,
        l1: `三枚：${RESONANCE[id][0]}`, c1: unlocked && n >= 3 ? C.gold : C.muted,
        l2: `六枚：${RESONANCE[id][1]}`, c2: unlocked && n >= 6 ? C.gold : C.muted,
      };
    });
    m.gemsNote = unlocked ? "只计算已穿戴装备，同色不同级均计数" : "历练3级开放共鸣；基础镶嵌仍可在工坊使用";
    m.socketTap = () => { ui.forgeTab = "socket"; ui.open("forge"); };
    m.socketDot = up("workshopSocket");
    m.gemMergeTap = () => { ui.forgeTab = "gems"; ui.open("forge"); };
    m.gemMergeDot = up("gemMerge");
    return m;
  }
  if (tab === "pets") {
    ui.petChoice ||= "ember";
    const id = ui.petChoice, spec = PETS[id], owned = s.pets[id];
    const lvCap = petLevelCap(p), stCap = petStarCap(p);
    m.pets = {
      choices: Object.entries(PETS).map(([pid, sp], i) => ({
        label: sp.name, selected: id === pid, dot: up("pets", pid), tap: () => (ui.petChoice = pid),
      })),
      res: `灵卵 ${s.eggs} · 灵饵 ${s.petFood} · 灵契碎片 ${s.petSigils} · 上限${lvCap}级/${stCap}星`,
      scene: 2, name: spec.name, color: spec.color, desc: spec.desc,
      owned: owned ? `${owned.level}级 · ${owned.star}星 · ${s.pet === id ? "正在出战" : "待命"}` : "",
      hatch: !owned ? { label: "选定孵化", dot: up("petHatch", id), cost: gCost(p, "hatch", id), tap: () => g.grow("hatch", id) } : null,
      actions: owned ? [
        { id: "summon", label: s.pet === id ? "收回灵宠" : "出战", kind: "secondary", dot: up("petSummon", id), tap: () => g.grow("summon", id) },
        { id: "level", label: "喂养升级", kind: "primary", disabled: owned.level >= lvCap, dot: up("petLevel", id), tap: () => g.grow("petLevel", id) },
        { id: "star", label: "灵契升星", kind: "primary", disabled: owned.star >= stCap, dot: up("petStar", id), tap: () => g.grow("petStar", id) },
      ] : null,
      costs: owned ? [`升级：${gCost(p, "petLevel", id)}`, `升星：${gCost(p, "petStar", id)}`] : [],
      note: "只可出战一只。首次通关第三道历练获得灵卵；刷怪得灵饵，精英得碎片，首领再得灵卵。",
    };
    return m;
  }
  if (tab === "artifacts") {
    ui.artifactChoice ||= "seal";
    const id = ui.artifactChoice, spec = ARTIFACTS[id], owned = s.artifacts[id];
    const aCap = artifactLevelCap(p);
    m.artifacts = {
      choices: Object.entries(ARTIFACTS).map(([aid, sp]) => ({
        label: sp.name, selected: id === aid, dot: up("artifacts", aid), tap: () => (ui.artifactChoice = aid),
      })),
      res: `器纹砂 ${s.artifactDust} · ${owned ? owned.level + "级" : "未唤醒"} · 上限${aCap}级`,
      scene: 3, item: { seal: 6, mirror: 7, bell: 8 }[id], tier: Math.min(5, 2 + Math.floor((owned?.level || 1) / 3)),
      name: spec.name, color: spec.color, desc: spec.desc,
      awaken: !owned ? { label: "唤醒法宝", dot: up("artifactAwaken", id), tap: () => g.grow("awaken", id) } : null,
      actions: owned ? [
        { id: "equip", label: s.artifact === id ? "卸下法宝" : "装备法宝", kind: "secondary", dot: up("artifactEquip", id), tap: () => g.grow("artifactEquip", id) },
        { id: "level", label: "器纹培养", kind: "primary", disabled: owned.level >= aCap, dot: up("artifactLevel", id), tap: () => g.grow("artifactLevel", id) },
      ] : null,
      cost: gCost(p, owned ? "artifactLevel" : "awaken", id),
      note: "3、6、9级改变攻击数量。装备后从战场左侧法宝按钮施放；独立冷却，不消耗法诀体力。",
    };
    return m;
  }
  const used = Object.values(s.nodes).reduce((a, b) => a + b, 0), total = mindPoints(p);
  m.mind = {
    paths: ["锋行", "养息", "守一"].map((path, col) => ({
      col, name: path,
      nodes: MIND_NODES.filter((n) => n.path === path).map((node, row) => {
        const rank = s.nodes[node.id] || 0;
        return {
          row, id: node.id, name: `${node.name} ${rank}/3`, desc: node.desc,
          kind: rank ? "selected" : "secondary",
          disabled: rank >= 3 || used >= total, dot: up("mind", node.id),
          req: `${node.requires && !s.nodes[node.requires] ? "需前置 · " : ""}灵石${growthCost(p, "mindLearn", node.id).coins}`,
          tap: () => g.grow("mindLearn", node.id),
        };
      }),
    })),
    points: `心法点 ${used} / ${total} · 每点悟道消耗灵石`,
    note: "首次通关与手动破境增加点数，上限15点",
    resetDisabled: !used,
    resetTap: () => ui.confirm("重修心法", `消耗${gCost(p, "mindReset")}，返还全部心法点，不返还悟道时投入的灵石。`, () => g.grow("mindReset")),
  };
  return m;
}

// ------------------------------------------------------------- progression / 进阶阁
const PROG_NAMES = { coins: "灵石", ore: "玄铁", feathers: "岚羽", ink: "识篆墨", setDust: "纹铸石", washSand: "洗炼砂", essence: "首领灵核", tokens: "络息露" };
const pCost = (c) => c ? Object.entries(c).map(([k, n]) => `${PROG_NAMES[k] || k}${n}`).join(" · ") : "条件未足或已满阶";
const bonusText = (b) =>
  Object.entries(b).map(([k, n]) =>
    `${{ atkMul: "攻击", hpMul: "气血", defMul: "防御", crit: "暴击", speed: "移速", stamina: "体力" }[k]}+${["atkMul", "hpMul", "defMul", "crit"].includes(k) ? `${Math.round(n * 100)}%` : n}`).join(" · ");
export function progressionModel(g, ui) {
  const p = g.profile, q = p.progression;
  ui.lateTab ||= "flight";
  const tab = ui.lateTab, up = (a, ...ids) => screenHasUpgrade(ui, a, ...ids);
  const m = {
    title: "云岚进阶阁", sub: `历练${growthLevel(p)}级 · 飞剑、藏录与后续三系分阶段开放`,
    tabs: LATE_SYSTEMS.map((s) => ({ label: s.name, selected: tab === s.id, tap: () => (ui.lateTab = s.id), dot: up(s.id) })),
  };
  const s = LATE_SYSTEMS.find((s) => s.id === tab);
  if (!progressionUnlocked(p, tab)) {
    m.locked = { text: `${s.name} · 历练${s.level}级`, desc: "继续完成首次历练即可开放，不消耗突破境界，也不靠杀怪自动升级。", mapTap: () => ui.open("map") };
    return m;
  }
  if (tab === "trials") { m.trials = trialsModel(g, ui); return m; }
  if (tab === "sets") { m.sets = setsModel(g, ui); return m; }
  if (tab === "meridians") { m.meridians = meridiansModel(g, ui); return m; }
  if (tab === "flight") {
    ui.flightChoice ||= "leaf";
    const id = ui.flightChoice, spec = FLIGHTS[id], lv = q.flights[id] || 0;
    const flCap = flightLevelCap(p);
    const action = lv ? "flightLevel" : "awaken";
    m.flight = {
      choices: Object.entries(FLIGHTS).map(([fid, sp]) => ({
        label: sp.name, selected: id === fid, dot: up("flight", fid), tap: () => (ui.flightChoice = fid),
      })),
      res: `岚羽 ${q.feathers} · 每十二次斩妖／首次历练补给`,
      item: { leaf: 0, ember: 1, stone: 2 }[id], tier: Math.min(5, 1 + Math.floor((lv || 1) / 2)),
      name: `${spec.name} · ${lv ? `${lv}阶` : "尚未唤醒"}`, color: spec.color, desc: spec.desc,
      stats: `装备：攻击+${spec.atk * (lv || 1)} · 气血+${spec.hp * (lv || 1)} · 防御+${spec.def * (lv || 1)}`,
      ride: `御剑：移速+${spec.speed + (lv || 1) * 3} · ${q.flight === id ? "已装备" : "待装备"}`,
      cost: pCost(progressionCost(p, action, id)),
      trainLabel: !lv
        ? "唤醒飞剑"
        : lv >= 10
          ? "已满十阶"
          : lv >= flCap
            ? `已达本境上限 ${flCap}阶`
            : "温养飞剑",
      trainDisabled: lv >= flCap, trainDot: up("flightTrain", id),
      trainTap: () => g.advance(action, id),
      equipLabel: q.flight === id ? "当前飞剑" : "装备此剑",
      equipDisabled: !lv || q.flight === id, equipDot: up("flightEquip", id),
      equipTap: () => g.advance("equipFlight", id),
      rideLabel: q.riding ? "收剑步行" : "御剑而行",
      rideDisabled: !q.flight, rideDot: up("flightRide"),
      rideTap: () => g.advance("ride"),
      note: "低空御剑仍遵守道路碰撞，不穿越山壁或鸿沟",
    };
    return m;
  }
  // collection: titles / codex
  ui.collectionTab ||= "titles";
  m.collection = {
    tabs: [["titles", "称号"], ["codex", "妖物图鉴"]].map(([id, name]) => ({
      label: name, selected: ui.collectionTab === id, tap: () => (ui.collectionTab = id), dot: up(id),
    })),
  };
  if (ui.collectionTab === "titles") {
    m.collection.titles = TITLES.map((t, i) => {
      const ready = titleAvailable(p, t.id), equipped = q.title === t.id;
      return {
        y: 296 + i * 63, name: t.name, color: ready ? C.gold : C.muted,
        bonus: bonusText(t.bonuses),
        desc: `${t.desc} · ${Math.min(t.target, titleCount(p, t))}/${t.target}`,
        btn: equipped ? "收起称号" : ready ? "佩戴" : "未达成",
        kind: equipped ? "selected" : "secondary",
        disabled: !ready, dot: up("titles", t.id),
        tap: () => g.advance("title", equipped ? null : t.id),
      };
    });
    m.collection.note = "仅佩戴的一枚称号提供属性；图鉴研习另行叠加";
  } else {
    ui.codexRegion ??= Math.floor((p.stage || 0) / 8);
    const region = ui.codexRegion;
    m.collection.codex = {
      regionLabel: `${REGIONS[region].name} · 切换地域`,
      regionTap: () => (ui.codexRegion = (region + 1) % 6),
      regionDot: up("codex"),
      rows: [0, 1, 2, 3, "elite", "boss"].map((kind, i) => {
        const key = `${region}:${kind}`, c = q.codex[key] || { kills: 0, stars: 0 };
        const threshold = researchThresholds(key)[c.stars];
        const ready = !!progressionCost(p, "research", key);
        return {
          i, y: 334 + i * 57, kind, region, seen: !!c.kills,
          letter: kind === "boss" ? "王" : kind === "elite" ? "精" : String(i + 1),
          name: CREATURES[i], color: c.kills ? C.gold : C.muted,
          stars: `${"★".repeat(c.stars)}${"☆".repeat(3 - c.stars)} · 斩妖${c.kills}${threshold ? `/${threshold}` : " · 满星"}`,
          cost: c.stars < 3 ? `灵石${60 * (c.stars + 1)}／墨${c.stars + 1}` : "",
          btn: c.stars === 3 ? "满星" : c.kills ? "研习" : "待发现",
          disabled: !ready, dot: up("codex", key),
          tap: () => g.advance("research", key),
        };
      }),
      res: `识篆墨 ${q.ink} · 累计${codexStars(p)}星 · 每星攻+2 血+7 防+1`,
      note: "每二十次斩妖／精英获得墨；旧档不虚构妖物记录",
    };
  }
  return m;
}
function setsModel(g, ui) {
  const p = g.profile, q = p.progression, up = (a, ...ids) => screenHasUpgrade(ui, a, ...ids);
  const affixes = (list) => list.map((a) => `${STAT_NAMES[a.stat]} +${statText(a.stat, a.value)}`);
  if (q.reroll) {
    const gear = [...p.inventory, ...p.vault].find((i) => i.uid === q.reroll.uid);
    return {
      reroll: {
        name: gear?.name || "原灵器已不在行囊或宝库",
        before: gear ? affixes(gear.affixes) : [],
        after: affixes(q.reroll.affixes),
        acceptDisabled: !gear, acceptDot: up("rerollAccept"),
        acceptTap: () => g.advance("acceptReroll"),
        rejectTap: () => g.advance("rejectReroll"),
      },
    };
  }
  ui.lateSlot ||= "weapon";
  const eligible = p.inventory.filter((i) => i.slot === ui.lateSlot && i.tier >= 2);
  if (!eligible.some((i) => i.uid === ui.lateGear))
    ui.lateGear = eligible.find((i) => p.equipped[i.slot] === i.uid)?.uid || eligible[0]?.uid;
  const gear = eligible.find((i) => i.uid === ui.lateGear);
  const m = {
    slotTabs: SLOTS.map((id) => ({
      label: SLOT_NAMES[id], selected: ui.lateSlot === id,
      tap: () => { ui.lateSlot = id; ui.lateGear = null; }, dot: up("sets", id),
    })),
    gearLabel: gear ? `${gear.name} +${gear.forge} · 切换备选` : "此部位尚无灵品以上灵器",
    gearDisabled: !eligible.length, gearDot: up("sets", ui.lateSlot),
    gearTap: () => { ui.lateGear = eligible[(eligible.indexOf(gear) + 1) % eligible.length]?.uid; },
    res: `纹铸石 ${q.setDust} · 洗炼砂 ${q.washSand} · 精英与日常产出`,
    note: "套系／已精炼／待定洗炼装备自动整理时保留",
  };
  if (!gear) { m.empty = "只有灵品及以上可铭刻或洗炼。可从概率掉装、合成升品或首通保证灵器中获得。"; return m; }
  ui.setMode ||= "imprint";
  m.modeTabs = [["imprint", "套系铭刻"], ["wash", "词条洗炼"]].map(([id, name]) => ({
    label: name, selected: ui.setMode === id, tap: () => (ui.setMode = id),
    dot: up(id === "imprint" ? id : "rerollGenerate", gear.uid),
  }));
  if (ui.setMode === "imprint") {
    ui.setChoice ||= "night";
    const spec = GEAR_SETS[ui.setChoice], n = equippedSets(p)[ui.setChoice] || 0;
    m.imprint = {
      picks: Object.entries(GEAR_SETS).map(([id, s], i) => ({
        label: s.name, selected: ui.setChoice === id, dot: up("imprintChoice", gear.uid, id),
        tap: () => (ui.setChoice = id),
      })),
      lines: spec.lines.map((line, i) => ({ text: line, color: n >= (i + 1) * 2 ? C.gold : C.muted })),
      status: `已穿戴 ${spec.name} ${n}/6件 · 此器 ${GEAR_SETS[gear.setId]?.name || "无套系"}`,
      cost: pCost(progressionCost(p, "imprint", ui.setChoice, gear.uid)),
      btnSelected: gear.setId === ui.setChoice, dot: up("imprintChoice", gear.uid, ui.setChoice),
      tap: () => ui.confirm("铭刻套系", "将替换这件灵器原有套系，保留锻造、镶嵌、品质和词条；消耗页面所列材料。", () => g.advance("imprint", ui.setChoice, gear.uid)),
    };
  } else {
    m.wash = {
      affixes: affixes(gear.affixes),
      cost: pCost(progressionCost(p, "reroll", gear.uid)),
      dot: up("rerollGenerate", gear.uid),
      tap: () => g.advance("reroll", gear.uid),
    };
  }
  return m;
}
function meridiansModel(g, ui) {
  const p = g.profile, q = p.progression, up = (a, ...ids) => screenHasUpgrade(ui, a, ...ids);
  return {
    res: `可用脉点 ${meridianPoints(p)}/${meridianBudget(p)} · 络息露 ${q.tokens}`,
    paths: ["承锋脉", "纳息脉", "疾流脉"],
    nodes: MERIDIANS.map((n) => {
      const rank = q.nodes[n.id] || 0, cost = progressionCost(p, "meridian", n.id);
      return {
        id: n.id, col: n.col, row: n.row, rank, max: n.max,
        name: `${n.name} ${rank}/${n.max}`, desc: n.desc,
        color: rank ? C.gold : C.ink,
        edge: rank ? "#d5c49077" : "#938fb244",
        btn: cost ? `灵石${cost.coins}／露${cost.tokens}` : rank === n.max ? "已贯通" : n.requires && (q.nodes[n.requires] || 0) < 2 ? "前脉需二重" : "脉点不足",
        disabled: !cost, dot: up("meridians", n.id),
        tap: () => g.advance("meridian", n.id),
      };
    }),
    resetDisabled: !progressionCost(p, "resetMeridians"),
    resetTap: () => ui.confirm("重修经脉", "消耗200灵石，退还所有已用络息露与脉点；随后可改换分支。", () => g.advance("resetMeridians")),
  };
}
function trialsModel(g, ui) {
  const p = g.profile;
  ui.trialTab ||= "daily";
  const start = (kind, id) => {
    const launch = () => {
      if (g.beginTrial(kind, id).ok) ui.close();
      else g.uiPaused = true;
    };
    const mission = g.mission ?? p.checkpoint?.mission;
    if (mission?.challenge && !mission.finished && g.mode !== "dead" &&
      !(g.mode === "home" && p.checkpoint?.dead))
      ui.confirm("重新入境", "将放弃当前波次，无本次材料奖励；失败与中途退出不扣领取次数。", launch);
    else launch();
  };
  const m = {
    tabs: [["daily", "日常秘境"], ["tower", "引阙塔"]].map(([id, name]) => ({
      label: name, selected: ui.trialTab === id, tap: () => (ui.trialTab = id),
    })),
    foot: "采用宗门演武庭 · 非离线挂机 · 可存档续战",
  };
  if (ui.trialTab === "daily") {
    m.daily = {
      hint: "北京时间每日零时刷新 · 每境每日领取一次",
      rows: Object.entries(DAILY_TRIALS).map(([id, s], i) => {
        const error = trialError(p, "daily", id);
        return {
          i, y: 326 + i * 96, name: s.name, color: s.color,
          desc: id === "flight" ? "疾行妖群，留意远射" : id === "forge" ? "厚甲妖群，末波双精英" : "远射妖群，避开地面灵印",
          reward: rewardText(DAILY_TRIALS[id].rewards),
          btn: error ? (error.includes("时钟") ? "校准日期" : "已领取") : "入境挑战",
          disabled: !!error,
          tap: () => start("daily", id),
        };
      }),
      note: "每境三波，完成另获玄铁20、修为150。击杀计入藏录，但无普通装备、灵石或灵核掉落；只结算限次材料。",
    };
  } else {
    const best = p.progression.tower.best;
    const tCap = towerFloorCap(p);
    ui.towerFloor = Math.min(Math.max(1, ui.towerFloor || best + 1), Math.min(30, best + 1));
    m.tower = {
      head: `已登 ${best}/${tCap} 层（满30层）· 首次逐层领取材料`,
      floors: Array.from({ length: 30 }, (_, i) => ({
        f: i + 1, label: `${i + 1}${i + 1 <= best ? " ✓" : ""}`,
        selected: ui.towerFloor === i + 1, disabled: i + 1 > Math.min(tCap, best + 1),
        tap: () => (ui.towerFloor = i + 1),
      })),
      floor: `第${ui.towerFloor}层 · 三波${ui.towerFloor % 5 === 0 ? "含守境者与护阵" : "含精英"}`,
      reward: ui.towerFloor <= best ? "已领取过此层奖励，重修只练招，不重复发放材料。" : rewardText(trialRewards({ kind: "tower", id: ui.towerFloor })),
      btn: ui.towerFloor <= best ? "重修此层 · 无材料奖励" : "登塔挑战",
      tap: () => start("tower", ui.towerFloor),
    };
  }
  return m;
}

// ------------------------------------------------------------- gearGuide / 装备说明
export function gearGuideModel(g, ui) {
  return {
    title: "装备说明", sub: "先看品质光色，再看等级；换不换装，以「换上后角色武力」为准",
    notes: [
      ["壹 · 光色即品质，最重要", `凡（白）→ 良（绿）→ 灵（青）→ 玄（紫）→ 地（金）→ 天（赤）。基础属性按品质放大：${QUALITY.map((q) => `${q.name[0]} ×${q.mult}`).join("、")}。`],
      ["贰 · 升阶与境界约束", "三件同部位同品质闲置装备可合高一品；各境封顶随六境开荒解锁，终关首领必出该境最顶随机部位灵器。炼气穿凡良、筑基开灵、结丹开玄、元婴开地、化神开天。"],
      ["叁 · 「9级」是装备等级", "秘境越深，掉落等级越高；每级只加少量基础属性。所以绿色 10 级常常打不过青色 3 级，紫色 8 级又强过青色 9 级。"],
      ["肆 · 「+7」是锻造", `锻造必成功，随六境开荒逐境开放上限（+3至+12），+7时基础属性约×2。换装自动继承更高锻造并择优镶上灵晶。灵晶分部位：${GEM_SLOT_HINT}。`],
      ["伍 · 词条看名字前缀", "锋锐攻击、厚土防御、养元气血、流光攻速、月影暴击是主词条；良品起多一条副词条，玄品起两条，都已算进属性。武器从良品起，前缀改为法宝特效：穿云贯穿、回斩补斩、追击放追魂刃，特效不计入武力。"],
      ["陆 · 如何换装", "行囊只列未佩戴的装备，红点：基础属性高过已佩戴的同部位装备；已佩戴装备上的红点：可以锻造或镶嵌。点「一键择优」会把每个部位换成武力最高的一件；已穿的套装部位只换同套系装备。"],
    ],
    backTap: () => ui.open("bag"),
  };
}
