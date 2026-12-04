// 存档 v4 巡猎：免费、零预算。可挂条件为关卡满三星，在线/离线共用同一套
// 收益与收纳规则；FARM_BUDGETS、monsterUpkeep、fundEnemy 等预扣均已移除。
import { STAGES } from "./content.js";
import { farmingDropChance } from "./combat-balance.js";
import { makeItem, GEM_TYPES } from "./equipment.js";
import { stageStars } from "./stars.js";
import { seeded } from "./world.js";

const integer = (value, fallback = 0, min = 0, max = 1e9) =>
  Number.isFinite(value)
    ? Math.max(min, Math.min(max, Math.floor(value)))
    : fallback;
const owns = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
export const FARM_LIMIT = 15 * 60;
export const FARM_SECONDS = [300, FARM_LIMIT];
const newYield = () => ({ cultivation: 0, ore: 0, gems: 0 });
export function newFarming() {
  return {
    sequence: 0,
    config: {
      stageId: 0,
      seconds: FARM_LIMIT,
      sellFloor: 1,
    },
    pending: null,
    last: null,
  };
}
function configuration(raw = {}) {
  return {
    stageId: integer(raw.stageId, 0, 0, 47),
    seconds: integer(raw.seconds, FARM_LIMIT, 300, FARM_LIMIT),
    sellFloor: integer(raw.sellFloor, 1, -1, 4),
  };
}
// 可挂条件：该关满三星、无未完成巡猎、武力不低于建议的 65%、收纳未全满。
export function farmingQuote(p, stats, options = {}) {
  const config = configuration({ ...p.farming.config, ...options }),
    stage = STAGES[config.stageId];
  let error = null;
  if (!stage || !p.completed.includes(stage.id))
    error = "请先亲自通关这道历练";
  else if (stageStars(p, stage.id) < 3)
    error = "满三星后可挂机巡猎";
  else if (p.farming.pending) error = "已有巡猎，请先结束或结算";
  else if (stats.power < stage.power * 0.65)
    error = "当前武力不足安全巡猎，请先整装或选择较低猎场";
  else if (p.inventory.length >= 120 && p.vault.length >= 600)
    error = "行囊与宝库均满，请先整理";
  return { ...config, stage, error };
}
export function beginFarming(p, stats, options = {}, now = Date.now()) {
  const kind = options.kind || "online",
    quote = farmingQuote(p, stats, options);
  if (!["online", "offline"].includes(kind)) return { error: "未知巡猎方式" };
  if (quote.error) return { error: quote.error };
  const { stage, error, ...config } = quote;
  p.farming.config = config;
  const sequence = ++p.farming.sequence,
    maxHP = Math.max(1, Math.floor(stats.hp));
  const run = {
    ...config,
    id: `${now}:${sequence}`,
    kind,
    startAt: now,
    seed: (now ^ p.seq ^ sequence) >>> 0,
    earned: 0,
    kills: 0,
    sold: 0,
    kept: 0,
    rewards: newYield(),
    elapsed: 0,
    eliteAt: 24,
    snapshot: {
      power: stats.power,
      maxHP,
      hp: maxHP,
      def: stats.def,
      loadout: JSON.stringify({
        classId: p.classId,
        equipped: p.equipped,
        pet: p.growth.pet,
      }),
    },
  };
  p.farming.pending = run;
  return { done: true, run };
}
export function saleValue(item) {
  return 7 + Math.max(1, Math.floor(item.level)) * 2;
}
export function canAutoSell(p, item, floor) {
  return (
    floor >= 0 &&
    item.tier <= floor &&
    item.tier < 5 &&
    item.forge === 0 &&
    !item.setId &&
    !item.refined &&
    Array.isArray(item.gems) &&
    item.gems.length === 0 &&
    !Object.values(p.equipped).includes(item.uid)
  );
}
export function earnFarmCoins(p, amount) {
  p.coins += amount;
  if (p.farming.pending) p.farming.pending.earned += amount;
}
export function trackFarmYield(run, kind, amount) {
  if (run && owns(run.rewards, kind)) run.rewards[kind] += amount;
}
export function awardFarmKillYield(p, run, enemy) {
  const cultivation = enemy.elite ? 40 : 3;
  p.cultivation += cultivation;
  trackFarmYield(run, "cultivation", cultivation);
  if (run.kills % 4 === 0) {
    p.ore++;
    trackFarmYield(run, "ore", 1);
  }
}
export function receiveFarmItem(p, run, item) {
  if (canAutoSell(p, item, run.sellFloor)) {
    earnFarmCoins(p, saleValue(item));
    run.sold++;
  } else if (p.inventory.length < 120) {
    p.inventory.push(item);
    run.kept++;
  } else if (p.vault.length < 600) {
    p.vault.push(item);
    run.kept++;
  } else return false;
  p.stats.loot++;
  return true;
}
export function finishFarming(p, reason = "主动停止", now = Date.now()) {
  const run = p.farming.pending;
  if (!run) return null;
  p.farming.last = {
    ...run,
    reason:
      typeof reason === "string" ? reason.slice(0, 60) : "已结束",
    endedAt: now,
    unread: true,
  };
  p.farming.pending = null;
  return p.farming.last;
}
export function offlinePreview(run, now = Date.now()) {
  const stage = STAGES[run.stageId],
    ratio = Math.max(0.35, Math.min(3, run.snapshot.power / stage.power));
  return {
    elapsed: Math.max(0, Math.min(run.seconds, (now - run.startAt) / 1000)),
    interval: Math.max(3, 7 / ratio),
  };
}
// Offline encounters are a disclosed conservative estimate, not a replay of
// live pathfinding. The same drops and storage limits apply.
export function settleOffline(p, now = Date.now()) {
  const run = p.farming.pending;
  if (!run || run.kind !== "offline") return null;
  const stage = STAGES[run.stageId],
    random = seeded(run.seed),
    { elapsed, interval } = offlinePreview(run, now);
  const total = Math.min(3600, Math.floor(elapsed / interval));
  let reason = elapsed >= run.seconds ? "达到时限" : "提前结算";
  for (let i = 0; i < total; i++) {
    const elite = (i + 1) % 24 === 0,
      enemy = { elite };
    if (run.snapshot.hp <= run.snapshot.maxHP * 0.25) {
      reason = "气血危险，已撤离";
      break;
    }
    const coins = 1 + Math.floor(random() * 3) + stage.region;
    const item =
      random() < farmingDropChance(enemy)
        ? makeItem(p, random, stage.id, { boss: elite })
        : null;
    if (
      item &&
      !canAutoSell(p, item, run.sellFloor) &&
      p.inventory.length >= 120 &&
      p.vault.length >= 600
    ) {
      reason = "行囊与宝库已满";
      break;
    }
    run.kills++;
    run.elapsed = (i + 1) * interval;
    earnFarmCoins(p, coins);
    p.stats.kills++;
    awardFarmKillYield(p, run, enemy);
    if (elite) p.stats.eliteKills++;
    if (item) receiveFarmItem(p, run, item);
    if (elite || random() < 0.17) {
      const amount = elite ? 3 : 1;
      p.ore += amount;
      trackFarmYield(run, "ore", amount);
    }
    if (random() < 0.025) {
      const keys = Object.keys(GEM_TYPES),
        key = `${keys[Math.floor(random() * keys.length)]}:1`;
      p.gems[key] = (p.gems[key] || 0) + 1;
      trackFarmYield(run, "gems", 1);
    }
    const ratio = Math.max(0.35, run.snapshot.power / stage.power);
    const damage = Math.max(
      0.3,
      ((15 + stage.id * 2.8) * (1 + stage.region * 0.2) -
        run.snapshot.def * 0.9) /
        (20 * ratio),
    );
    run.snapshot.hp = Math.max(0, run.snapshot.hp - damage);
  }
  if (run.kills === total) run.elapsed = elapsed;
  return finishFarming(p, reason, now);
}
export function cleanFarming(raw, p) {
  const data = newFarming();
  if (!raw || typeof raw !== "object") return data;
  data.sequence = integer(raw.sequence);
  data.config = configuration(raw.config || {});
  const sanitize = (run, finished = false) => {
    if (
      !run ||
      !["online", "offline"].includes(run.kind) ||
      !Number.isInteger(run.stageId) ||
      run.stageId > p.unlocked ||
      !p.completed.includes(run.stageId) ||
      !STAGES[run.stageId]
    )
      return null;
    const config = configuration(run),
      maxHP = integer(run.snapshot?.maxHP, 360, 1, 1e6);
    if (finished) config.seconds = integer(run.seconds, FARM_LIMIT, 300, 10800);
    const rewards = newYield();
    for (const key of Object.keys(rewards))
      rewards[key] = integer(run.rewards?.[key]);
    return {
      ...config,
      id: typeof run.id === "string" ? run.id.slice(0, 60) : "recovered",
      kind: run.kind,
      startAt: integer(run.startAt, 0, 0, 9e15),
      seed: integer(run.seed, 1, 0, 0xffffffff),
      earned: integer(run.earned),
      kills: integer(run.kills),
      sold: integer(run.sold),
      kept: integer(run.kept),
      rewards,
      elapsed: Math.max(
        0,
        Math.min(
          config.seconds,
          Number.isFinite(run.elapsed) ? run.elapsed : 0,
        ),
      ),
      eliteAt: integer(run.eliteAt, 24, 24, 1e7),
      snapshot: {
        power: integer(run.snapshot?.power, 1, 1, 1e6),
        maxHP,
        hp: integer(run.snapshot?.hp, maxHP, 0, maxHP),
        def: integer(run.snapshot?.def, 0, 0, 1e5),
        loadout:
          typeof run.snapshot?.loadout === "string"
            ? run.snapshot.loadout.slice(0, 300)
            : "",
      },
    };
  };
  data.pending = sanitize(raw.pending);
  const last = sanitize(raw.last, true);
  if (last) {
    last.reason =
      typeof raw.last.reason === "string"
        ? raw.last.reason.slice(0, 60)
        : "已结束";
    last.endedAt = integer(raw.last.endedAt, 0, 0, 9e15);
    last.unread = raw.last.unread === true;
    data.last = last;
  }
  return data;
}
