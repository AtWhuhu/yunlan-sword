import { STAGES } from "./content.js";
import { equipmentDropChance } from "./combat-balance.js";
import { makeItem, GEM_TYPES } from "./equipment.js";
import { growthLevel, growthUnlocked } from "./growth.js";
import { recordProgressionKill } from "./progression.js";
import { seeded } from "./world.js";

const integer = (value, fallback = 0, min = 0, max = 1e9) =>
  Number.isFinite(value)
    ? Math.max(min, Math.min(max, Math.floor(value)))
    : fallback;
const owns = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
export const FARM_BUDGETS = [300, 1000, 3000, 10000, 30000];
export const FARM_LIMIT = 15 * 60;
export const FARM_SECONDS = [300, FARM_LIMIT];
const newYield = () => ({ cultivation: 0, ore: 0, essence: 0, gems: 0, potions: 0 });
export function newFarming() {
  return {
    sequence: 0,
    config: {
      stageId: 0,
      budget: 300,
      seconds: FARM_LIMIT,
      sellFloor: 1,
      reserve: 100,
    },
    pending: null,
    last: null,
  };
}
function configuration(raw = {}) {
  return {
    stageId: integer(raw.stageId, 0, 0, 47),
    budget: integer(raw.budget, 300, 1, 50000),
    seconds: integer(raw.seconds, FARM_LIMIT, 300, FARM_LIMIT),
    sellFloor: integer(raw.sellFloor, 1, -1, 4),
    reserve: integer(raw.reserve, 100, 100, 9999),
  };
}
export function farmingRules(stage) {
  const normal = 5 + stage.region * 4,
    highestSale = 7 + 2 * (stage.id + 3),
    maximumGold = 3 + stage.region;
  return {
    entry: 30 + stage.region * 20,
    normal,
    elite: Math.max(normal * 5, highestSale + maximumGold + 1),
    boss: Math.max(normal * 10, highestSale * 3 + maximumGold + 1),
  };
}
export function monsterUpkeep(stage, enemy = {}) {
  const rules = farmingRules(stage);
  return enemy.boss ? rules.boss : enemy.elite ? rules.elite : rules.normal;
}
export function repeatEntryFee(stage) {
  // Cache/rift objectives also mint coins and a sellable item. Their guaranteed
  // proceeds are prepaid too, rather than becoming a repeatable cash faucet.
  const objectiveProceeds = ["cache", "rift"].includes(stage.type)
    ? 3 * (45 + stage.id * 3 + 7 + 2 * (stage.id + 3))
    : 0;
  return (
    Math.ceil(stage.coins * 0.45) +
    farmingRules(stage).entry +
    objectiveProceeds
  );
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
      rules = farmingRules(STAGES[run.stageId]),
      budget = config.budget;
    if (budget < rules.entry) return null;
    const spent = integer(run.spent, rules.entry, rules.entry, budget),
      maxHP = integer(run.snapshot?.maxHP, 360, 1, 1e6);
    if (finished) config.seconds = integer(run.seconds, FARM_LIMIT, 300, 10800);
    const rewards = newYield();
    for (const key of Object.keys(rewards)) rewards[key] = integer(run.rewards?.[key]);
    return {
      ...config,
      id: typeof run.id === "string" ? run.id.slice(0, 60) : "recovered",
      kind: run.kind,
      startAt: integer(run.startAt, 0, 0, 9e15),
      seed: integer(run.seed, 1, 0, 0xffffffff),
      spent,
      available: budget - spent,
      earned: integer(run.earned, 0, 0, budget * 30),
      kills: integer(run.kills, 0, 0, Math.floor(budget / rules.normal)),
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
      potionsUsed: integer(run.potionsUsed),
      reserved: {},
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
  if (last)
    data.last = {
      ...last,
      reason:
        typeof raw.last.reason === "string"
          ? raw.last.reason.slice(0, 60)
          : "已结束",
      endedAt: integer(raw.last.endedAt, 0, 0, 9e15),
      refunded: last.budget - last.spent,
      unread: raw.last.unread === true,
    };
  return data;
}
export function farmingQuote(p, stats, options = {}) {
  const config = configuration({ ...p.farming.config, ...options }),
    stage = STAGES[config.stageId],
    rules = farmingRules(stage);
  let error = null;
  if (growthLevel(p) < 3) error = "完成前两道历练后开放云游猎场";
  else if (!p.completed.includes(stage.id) || stage.id > p.unlocked)
    error = "请先亲自通关本境一道历练";
  else if (p.farming.pending) error = "已有巡猎，请先结束或结算";
  else if (stats.power < stage.power * 0.65)
    error = "当前武力不足安全巡猎，请先整装或选择较低猎场";
  else if (config.budget < rules.entry + rules.normal * 8)
    error = "预算至少需要覆盖入场与八只普通妖物";
  else if (p.coins < config.budget + config.reserve)
    error = `灵石不足：预留预算后至少保留${config.reserve}灵石`;
  else if (p.inventory.length >= 120 && p.vault.length >= 600)
    error = "行囊与宝库均满，请先整理";
  return { ...config, stage, rules, error };
}
export function beginFarming(p, stats, options = {}, now = Date.now()) {
  const kind = options.kind || "online",
    quote = farmingQuote(p, stats, options);
  if (!["online", "offline"].includes(kind)) return { error: "未知巡猎方式" };
  if (quote.error) return { error: quote.error };
  const { stage, rules, error, ...config } = quote;
  p.farming.config = config;
  const sequence = ++p.farming.sequence,
    maxHP = Math.max(1, Math.floor(stats.hp));
  const run = {
    ...config,
    id: `${now}:${sequence}`,
    kind,
    startAt: now,
    seed: (now ^ p.seq ^ sequence) >>> 0,
    spent: rules.entry,
    available: config.budget - rules.entry,
    earned: 0,
    kills: 0,
    sold: 0,
    kept: 0,
    rewards: newYield(),
    elapsed: 0,
    potionsUsed: 0,
    reserved: {},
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
        artifact: p.growth.artifact,
      }),
    },
  };
  p.coins -= config.budget;
  p.farming.pending = run;
  return { done: true, run };
}
export function fundEnemy(run, enemy, stage) {
  if (owns(run.reserved, enemy.id)) return true;
  const fee = monsterUpkeep(stage, enemy);
  if (run.available < fee) return false;
  run.available -= fee;
  run.reserved[enemy.id] = fee;
  return true;
}
export function releaseReservations(run, enemies) {
  const live = new Set(
    enemies.filter((e) => e.hp > 0).map((e) => String(e.id)),
  );
  for (const [id, fee] of Object.entries(run.reserved))
    if (!live.has(id)) {
      run.available += fee;
      delete run.reserved[id];
    }
}
export function chargeFundedEnemy(run, enemy) {
  if (!owns(run.reserved, enemy.id)) return false;
  const fee = run.reserved[enemy.id];
  delete run.reserved[enemy.id];
  run.spent += fee;
  run.kills++;
  return true;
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
export function awardKillGrowth(p, enemy, stageId = p.stage || 0) {
  recordProgressionKill(p, enemy, stageId);
  if (growthUnlocked(p, "pets")) {
    if (p.stats.kills % 8 === 0) p.growth.petFood++;
    if (enemy.elite) p.growth.petSigils += 2;
    if (enemy.boss) {
      p.growth.eggs++;
      p.growth.petSigils += 6;
    }
  }
  if (growthUnlocked(p, "artifacts")) {
    if (p.stats.kills % 15 === 0) p.growth.artifactDust++;
    if (enemy.elite || enemy.boss) p.growth.artifactDust += enemy.boss ? 6 : 2;
  }
}
export function finishFarming(p, reason = "主动停止", now = Date.now()) {
  const run = p.farming.pending;
  if (!run) return null;
  const refunded = Math.max(0, run.budget - run.spent);
  p.coins += refunded;
  p.farming.last = {
    ...run,
    reserved: {},
    available: 0,
    refunded,
    reason,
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
// live pathfinding. The same upkeep, drops, material sources and storage limits apply.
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
      enemy = { elite },
      fee = monsterUpkeep(stage, enemy);
    if (run.budget - run.spent < fee) {
      reason = "预算不足，已停止";
      break;
    }
    if (run.snapshot.hp <= run.snapshot.maxHP * 0.25) {
      reason = "气血危险，已撤离";
      break;
    }
    const coins = 1 + Math.floor(random() * 3) + stage.region;
    const item =
      random() < equipmentDropChance(enemy)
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
    run.spent += fee;
    run.kills++;
    run.elapsed = (i + 1) * interval;
    earnFarmCoins(p, coins);
    p.stats.kills++;
    awardFarmKillYield(p, run, enemy);
    if (elite) p.stats.eliteKills++;
    awardKillGrowth(p, enemy, stage.id);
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
    if (random() < (elite ? 0.12 : 0.008)) {
      p.potions++;
      trackFarmYield(run, "potions", 1);
    }
    if (elite && random() < 0.4) {
      p.essence++;
      trackFarmYield(run, "essence", 1);
    }
    const ratio = Math.max(0.35, run.snapshot.power / stage.power);
    const damage = Math.max(
      0.3,
      ((15 + stage.id * 2.8) * (1 + stage.region * 0.2) -
        run.snapshot.def * 0.9) /
        (20 * ratio),
    );
    run.snapshot.hp = Math.max(0, run.snapshot.hp - damage);
    if (run.snapshot.hp < run.snapshot.maxHP * 0.55 && p.potions > 0) {
      p.potions--;
      run.potionsUsed++;
      run.snapshot.hp = Math.min(
        run.snapshot.maxHP,
        run.snapshot.hp + run.snapshot.maxHP * 0.42,
      );
    }
  }
  if (run.kills === total) run.elapsed = elapsed;
  run.available = run.budget - run.spent;
  return finishFarming(p, reason, now);
}
