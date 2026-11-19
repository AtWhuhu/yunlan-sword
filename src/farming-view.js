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
  `${Math.floor(seconds / 60)}分${Math.floor(seconds % 60)}息`;
export function drawFarming(v) {
  const g = v.game,
    p = g.profile,
    run = p.farming.pending,
    config = p.farming.config;
  v.panelBase("云游猎场", "刷材料与装备 · 灵石只部分返还，长期为净消耗");
  if (run) {
    const preview =
      run.kind === "offline" ? offlinePreview(run) : { elapsed: run.elapsed };
    v.rect(24, 200, 384, 340, 12, "#234b37", C.gold + "66");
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
        else g.stopFarming();
        v.open("farming");
      },
    );
    v.text(
      "入场费不退；未消耗预算全退，不会超预算扣款",
      216,
      649,
      11,
      C.muted,
      "center",
    );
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
  v.rect(24, 247, 384, 66, 9, "#234b37", C.gold + "44");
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
    "只卖新拾取且未培养的选定品质装备；穿戴、锻造、镶嵌与天品始终保留。短次掉落有波动，长期仍净消耗。",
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
      `将预留${config.budget}灵石，其中入场${rules.entry}不退，按斩妖类型消耗；未用全退，最多${duration(config.seconds)}。${kind === "offline" ? "离线按出发配置估算，返回即结算，不是录制的实战。" : "自动战斗有风险，危险时会停止。"}当前历练将离开，已拾取物品保留。`,
      () => {
        const result = g.startFarming({ ...config, stageId, kind });
        if (!result.error) {
          if (kind === "online") v.close();
          else v.open("farming");
        }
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
  v.rect(24, 651, 384, 64, 8, "#163b2e", "#97b28b44");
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
