import { REGIONS, STAGES } from "./content.js";
import { QUALITY } from "./equipment.js";
import {
  FARM_BUDGETS,
  FARM_SECONDS,
  farmingQuote,
  offlinePreview,
} from "./farming.js";
import { C } from "./ui.js";

const duration = (seconds) =>
  `${Math.floor(seconds / 60)}分${Math.floor(seconds % 60)}秒`;
const signed = (value) => `${value >= 0 ? "+" : ""}${value}`;

export function drawFarmingResult(v) {
  const run = v.game.profile.farming.last,
    rewards = run.rewards,
    net = run.earned - run.spent,
    place = REGIONS[STAGES[run.stageId].region].name;
  v.panelBase("巡猎结算", `${place} · ${run.kind === "offline" ? "离线巡猎" : "在线挂机"} · ${run.reason}`);
  v.rect(24, 201, 384, 204, 12, "#2a304b", C.gold + "66");
  v.text(`用时 ${duration(run.elapsed)} · 斩妖 ${run.kills}`, 40, 230, 17, C.gold);
  v.text(`修为 +${rewards.cultivation}`, 40, 263, 15, C.jade);
  v.text(`玄铁 +${rewards.ore}  ·  灵脉核心 +${rewards.essence}`, 40, 298, 14, C.ink);
  v.text(`灵晶 +${rewards.gems}  ·  回春丹 +${rewards.potions}（用 ${run.potionsUsed}）`, 40, 331, 14, C.ink);
  v.text(`装备留存 ${run.kept} 件  ·  售出 ${run.sold} 件`, 40, 364, 14, C.ink);
  v.rect(24, 425, 384, 177, 12, "#2a304b", C.gold + "66");
  v.text(`灵石净变动 ${signed(net)}`, 40, 452, 17, C.gold);
  v.text(`预留 ${run.budget}  ·  消耗 ${run.spent}  ·  未用退回 ${run.refunded}`, 40, 486, 14, C.ink);
  v.text(`斩妖与售装所得 +${run.earned}`, 40, 516, 13, C.jade);
  v.wrap(
    "入场和斩妖扣预算，未用全退。每次最多15分钟；预算不足、气血危险或行囊与宝库均满会提前结束。",
    40, 544, 350, 12, C.muted, 19,
  );
  v.button("farmResultClose", "收起结算", 47, 632, 338, 45, () => v.close());
}

export function drawFarming(v) {
  const g = v.game,
    p = g.profile,
    run = p.farming.pending,
    config = p.farming.config;
  v.panelBase("云游猎场", "巡猎积攒修为与玄铁 · 单次最多15分钟");
  if (run) {
    const preview =
      run.kind === "offline" ? offlinePreview(run) : { elapsed: run.elapsed };
    v.rect(24, 200, 384, 340, 12, "#2a304b", C.gold + "66");
    v.text(
      `${REGIONS[STAGES[run.stageId].region].name} · ${run.kind === "offline" ? "离线巡猎" : "在线挂机"}`,
      216,
      233,
      19,
      C.gold,
      "center",
    );
    v.text(
      `${duration(preview.elapsed)} / ${duration(run.seconds)}`,
      216,
      272,
      16,
      C.ink,
      "center",
    );
    v.bar(47, 293, 338, 8, preview.elapsed / run.seconds, C.jade);
    v.text(
      `预留 ${run.budget} · 入场及斩妖已耗 ${run.spent}`,
      47,
      333,
      14,
      C.ink,
    );
    v.text(
      `怪物与卖装返还 ${run.earned} · 未用 ${run.budget - run.spent}`,
      47,
      368,
      13,
      C.jade,
    );
    v.text(
      `斩妖 ${run.kills} · 售出 ${run.sold} · 留存 ${run.kept}`,
      47,
      403,
      13,
      C.muted,
    );
    v.wrap(
      run.kind === "offline"
        ? "按出发配置与真实经过时间估算交战，不是后台播放战斗。返回或出发前会结算一次，预算、危险和容量均会提前限停。"
        : "关闭面板继续自动走位、施法和拾取。可随时停止；离开网页不会自动转成离线收益。",
      47,
      443,
      338,
      12,
      C.muted,
      21,
    );
    v.button(
      "farmStop",
      run.kind === "offline" ? "结束并结算" : "停止挂机 · 退还未用预算",
      47,
      571,
      338,
      45,
      () => {
        if (run.kind === "offline") g.settleFarming();
        else if (g.ensureBattlefield()) {
          if (g.farmRun) g.stopFarming();
          v.open("farming");
        }
      },
    );
    v.text("最多15分钟 · 入场费不退 · 未用预算全退", 216, 649, 11, C.muted, "center");
    return;
  }
  v.farmRegion ??= Math.floor(config.stageId / 8);
  const fields = p.completed
    .filter((id) => STAGES[id].region === v.farmRegion)
    .sort((a, b) => a - b);
  const stageId = fields.includes(config.stageId)
    ? config.stageId
    : (fields[0] ?? v.farmRegion * 8);
  const quote = farmingQuote(p, g.stats, { stageId }),
    rules = quote.rules;
  v.tabs(
    REGIONS.map((r, i) => [i, r.name.slice(0, 2)]),
    v.farmRegion,
    (id) => {
      v.farmRegion = id;
      config.stageId =
        p.completed.find((s) => STAGES[s].region === id) ?? id * 8;
      g.saveNow();
    },
  );
  v.rect(24, 247, 384, 66, 9, "#2a304b", C.gold + "44");
  v.text(`${REGIONS[v.farmRegion].name}猎场`, 40, 273, 17, C.gold);
  v.text(
    fields.length
      ? "已通关场地巡猎，不替你推进历练或主线"
      : "先亲自通关本境一道历练",
    40,
    298,
    11,
    C.muted,
  );
  const cycle = (key, values) => {
    config[key] = values[(values.indexOf(config[key]) + 1) % values.length];
    g.saveNow();
  };
  v.button(
    "farmBudget",
    `预算 ${config.budget} · 切换`,
    24,
    328,
    187,
    40,
    () => cycle("budget", FARM_BUDGETS),
    "secondary",
  );
  v.button(
    "farmDuration",
    `上限 ${duration(config.seconds)}`,
    221,
    328,
    187,
    40,
    () => cycle("seconds", FARM_SECONDS),
    "secondary",
  );
  v.button(
    "farmQuality",
    config.sellFloor < 0
      ? "自动出售：关闭"
      : "自动出售：" + QUALITY[config.sellFloor].name + "及以下",
    24,
    380,
    384,
    40,
    () => cycle("sellFloor", [-1, 0, 1, 2, 3, 4]),
    "secondary",
  );
  v.text(
    `入场 ${rules.entry} · 普妖 ${rules.normal} · 精英 ${rules.elite} 灵石`,
    28,
    450,
    13,
    C.gold,
  );
  v.text(`整笔预算预留，另保留至少 ${config.reserve} 灵石`, 28, 478, 12, C.ink);
  v.wrap(
    "普妖3修为、精英40修为，每斩4只额外得1玄铁。仅出售符合品质的新拾取装备，所得不补入预算。",
    28,
    505,
    376,
    11,
    C.muted,
    18,
  );
  if (quote.error) v.wrap(quote.error, 28, 550, 376, 11, "#ffb69d", 17);
  const start = (kind) =>
    v.confirm(
      "预留巡猎预算",
      `预留${config.budget}灵石，入场扣${rules.entry}，斩妖再扣，未用全退。本次至多${config.seconds / 60}分钟。${kind === "offline" ? "离线按出发时武力估算，返回即结算。" : "气血危险时自动撤离。"}将离开当前历练，已拾取物品保留。`,
      () => {
        const result = g.startFarming({ ...config, stageId, kind });
        if (!result.error && kind === "online") v.close();
        else v.open("farming");
        if (result.error) g.notify(result.error);
      },
    );
  v.button(
    "farmOnline",
    "在线挂机",
    24,
    586,
    187,
    43,
    () => start("online"),
    "primary",
    !!quote.error,
  );
  v.button(
    "farmOffline",
    "离线出发",
    221,
    586,
    187,
    43,
    () => start("offline"),
    "secondary",
    !!quote.error,
  );
  const last = p.farming.last;
  v.rect(24, 651, 384, 64, 8, "#1e263b", "#938fb244");
  if (last) {
    const net = last.earned - last.spent;
    v.text(
      `上次：${last.reason} · ${duration(last.elapsed)} · 斩妖${last.kills}`,
      36,
      675,
      10,
      C.muted,
    );
    v.text(
      `消耗${last.spent} · 返还${last.earned} · 净变动${net >= 0 ? "+" : ""}${net} · 未用退回${last.refunded}`,
      36,
      700,
      10,
      C.gold,
    );
  } else
    v.text(
      "首通与主线是一次补给，不计作猎场的常驻收入",
      216,
      691,
      11,
      C.muted,
      "center",
    );
}
