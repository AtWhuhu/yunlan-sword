// Battle HUD view-models: pure data + actions, ported from battle-view.js,
// render.js (result/paused/dialog/notices) and trials-view.js. No painter /
// canvas vocabulary — widgets consume these plain objects.
import { REALMS } from "../../../../../../src/content.js";
import { SLOTS, SLOT_NAMES, QUALITY } from "../../../../../../src/equipment.js";
import { clamp } from "../../../../../../src/world.js";
import { stageStars, starFlags as computeStarFlags, STAR_FAST_SECONDS } from "../../../../../../src/stars.js";
import { storyReady } from "../../../../../../src/story.js";
import { recoveryOptions } from "../../../../../../src/recovery.js";
import { isUnderpowered, recommendedPower } from "../../../../../../src/combat-balance.js";
import { challengeName } from "../../../../../../src/trials.js";
import * as progApi from "../../../../../../src/progression.js";
import { upgradeActive } from "../../../../../../src/upgrade-effects.js";
import { STAGES } from "../../../../../../src/content.js";
import { boonInfo } from "../../../../../../src/boons.js";
import { BURST_MAX, BURST_DURATION } from "../../../../../../src/burst.js";
import { battleDockY as dockY } from "./layout.js";
import { UI_COLORS } from "./palette.js";

export const C = {
  ink: UI_COLORS.ink, muted: UI_COLORS.muted, plum: UI_COLORS.plum, gold: UI_COLORS.gold,
  panel: UI_COLORS.panel, line: UI_COLORS.line, red: UI_COLORS.red,
};
export { dockY };
export const bossCastY = 236, bossCastHeight = 33;
export const guardNameplateMinY = bossCastY + bossCastHeight + 7;
export const guardNameplateHeight = 21;
export const objectiveToken = /[+-]?\d+(?:,\d{3})*(?:\.\d+)?(?: *\/ *\d+(?:,\d{3})*(?:\.\d+)?)?(?: *(?:[%％波名息步妖处]|灵石))?|./gsu;
const isCjk = (ch) => /[㐀-鿿豈-﫿　-〿＀-￯]/.test(ch);
export const measure = (s, size) => {
  let w = 0;
  for (const ch of String(s)) w += isCjk(ch) ? size : size * 0.55;
  return w;
};
// Legacy wrap: greedy token fill, break allowed anywhere except before
// closing punctuation. Returns array of lines (each a joined string).
export function wrapTokens(tokens, maxWidth, size) {
  const lines = []; let line = "";
  for (const token of tokens) {
    if (line && measure(line + token, size) > maxWidth && !/[，。、；：！？）]/.test(token)) {
      lines.push(line); line = token;
    } else line += token;
  }
  if (line) lines.push(line);
  return lines;
}

export function hudModel(g) {
  const p = g.profile;
  return {
    className: g.cls.name, realm: REALMS[p.realm],
    power: g.stats.power.toLocaleString("zh-CN"),
    hp: g.player.hp, hpMax: g.stats.hp,
    hpText: `${Math.ceil(g.player.hp)}/${g.stats.hp}`,
    stamina: g.player.stamina, staminaMax: g.stats.stamina,
    heroCell: Math.floor(g.cls.hero / 4),
  };
}
// Short-run timeline (contract: g.mission.phase / g.objective().phase).
export const RUN_LIMIT = 90;
export const PHASES = [
  { id: "vanguard", label: "前锋", start: 0 },
  { id: "elite", label: "精英", start: 25 },
  { id: "finale", label: "收尾", start: 60 },
];
export const timerWarnSeconds = 15;
export const clockText = (sec) => {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const finite = (v) => typeof v === "number" && Number.isFinite(v);
// Timer + goal progress + phase. Tolerates an engine that has not yet
// shipped clock/limit/phase: the timer is simply omitted.
export function objectiveModel(g, ui) {
  const o = g.objective() || {};
  const mission = g.mission || {};
  const finished = !!mission.finished;
  const limit = finite(mission.limit) ? mission.limit : RUN_LIMIT;
  const elapsed = finite(mission.clock) ? mission.clock : null;
  const timeLeft = finite(o.timeLeft) ? o.timeLeft : elapsed !== null ? Math.max(0, limit - elapsed) : null;
  const hold = g.stage?.type === "hold";
  const boss = g.enemies.find((e) => e.boss && e.hp > 0);
  const m = {
    title: o.title || "",
    lines: wrapTokens(String(o.detail || "").match(objectiveToken) || [], 238, 13).slice(0, 1),
    ratio: clamp(finite(o.ratio) ? o.ratio : 0, 0, 1),
    progressColor: hold ? "#4f8f6a" : boss ? "#c8573c" : "#c48a2c",
    navLabel: finished ? "捷报" : null,
    navAction: finished ? () => guideBattle(g, ui) : null,
    questAction: () => ui.open("story"),
    timer: null,
    phase: null,
  };
  const farm = mission.farm || g.farmRun || mission.challenge || g.inCamp;
  if (timeLeft !== null && !farm) {
    const used = clamp(limit - timeLeft, 0, limit);
    const phaseId = o.phase || mission.phase || [...PHASES].reverse().find((p) => used >= p.start).id;
    const index = Math.max(0, PHASES.findIndex((p) => p.id === phaseId));
    const warn = !finished && !hold && timeLeft <= timerWarnSeconds;
    m.timer = {
      text: clockText(timeLeft), left: timeLeft, limit,
      ratio: clamp(timeLeft / limit, 0, 1),
      warn, color: warn ? "#d4472b" : hold ? "#4f8f6a" : "#b07a2a",
      marks: PHASES.slice(1).map((p) => 1 - p.start / limit),
    };
    m.phase = {
      id: PHASES[index].id, index,
      label: boss || g.stage?.type === "boss" ? (index === 2 ? "首领" : PHASES[index].label) : PHASES[index].label,
    };
  }
  if (boss) {
    const guarding = o.guards?.length || g.enemies.filter((e) => e.hp > 0 && e.guardFor === boss.id).length;
    const cast = [...g.hazards, ...g.projectiles].reduce((next, a) =>
      a.bossId === boss.id && a.delay > 0 && (!next || a.delay < next.delay) ? a : next, null);
    m.boss = {
      guarding, text: guarding ? `护阵未破 · 先斩护阵使 ${guarding} 名` : g.region.boss,
      ratio: boss.hp / boss.maxHP,
      barColor: guarding ? "#ffe3a0" : "#e5a29a",
      cast: cast
        ? { warning: `首领蓄势 · ${cast.warning}`, ratio: 1 - cast.delay / cast.originalDelay } : null,
    };
  }
  return m;
}
// Enemies spawn at the arena edge and come to the hero; there is no target
// to walk to. Only the finished-run banner routes anywhere.
export function guideBattle(g, ui) {
  if (g.mission.finished) { g.mode = "victory"; return; }
  if (g.inCamp) { ui.close(); return; }
  if (g.mission.farm && !g.farmRun) { ui.open("bag"); return; }
  g.notify(g.mission.challenge ? "守住此处，等待下一波来敌"
    : g.stage.type === "hold" ? "守住此处，直到历练计时结束" : "妖灵正从四方涌来，迎敌即可");
}
// 战斗底部只有三枚法诀按钮 + 无双（独立挂件）+ 暂停（独立按钮）。
// 法宝主动技与回春丹已随 P2 移除；autoSkills 开关并入设置弹层。
export function dockModel(g, ui) {
  const p = g.profile;
  return {
    y: dockY(ui),
    auto: !!p.settings.autoSkills,
    skills: g.cls.skills.slice(0, 3).map((sk, i) => {
      const lv = p.skillLevels[p.classId][i];
      const cd = g.cooldowns[i];
      return {
        id: `dock${i}`, name: sk.name, icon: sk.icon,
        cooldown: cd, frac: cd > 0 ? Math.min(1, cd / sk.cd) : 0,
        cdText: cd > 0 ? cd.toFixed(cd < 10 ? 1 : 0) : "",
        locked: !lv, small: lv ? "" : "未领悟",
        tier: lv ? Math.min(5, lv) : -1, color: g.cls.color,
        tap: () => g.cast(i),
      };
    }),
  };
}
export function quickEquipModel(g, ui) {
  if (!g.active || g.inCamp) return null;
  const offer = g.quickEquipOffer();
  if (!offer) return null;
  const { item, gain } = offer;
  const slotName = SLOT_NAMES[item.slot] || "装备";
  return {
    y: dockY(ui) - 96, color: QUALITY[item.tier].color,
    slot: item.slot, tier: item.tier,
    sub: `${QUALITY[item.tier].name} · 替换${slotName}`,
    name: item.name.length > 12 ? item.name.slice(0, 11) + "…" : item.name,
    label: `装备 +${gain}`, tap: () => g.quickEquip(item.uid),
  };
}
export function noticesModel(g, ui) {
  const battle = g.mode === "playing" && !g.inCamp && !ui.panel && !ui.itemId;
  const stageBanner = g.region && g.stage ? `${g.region.name} · ${g.stage.name}` : "";
  const source = battle
    ? g.notices.slice(-1)
    : g.notices.filter((n) => !stageBanner || n.text !== stageBanner).slice(-2);
  const menuBottom = (ui.viewportHeight || 800) - (ui.topPad || 0) - (ui.bottomPad || 0) - 68;
  const top = battle ? dockY(ui) - 42 : Math.max(720, menuBottom);
  return source.map((n, i) => ({
    text: n.text, color: n.color, alpha: Math.min(1, n.life * 2),
    w: Math.min(394, measure(n.text, 11) + 38), y: battle ? top + i * 32 : top - i * 32,
  }));
}
export function dialogModel(g, ui) {
  const d = ui.dialog; if (!d) return null;
  const lines = [];
  for (const seg of d.message.split("\n")) lines.push(...wrapTokens(seg.split(""), 328, 13));
  return {
    title: d.title, lines,
    onYes: () => {
      ui.dialog = null;
      g.uiPaused = !!(ui.panel || ui.itemId);
      d.action();
    },
    onNo: () => {
      ui.dialog = null;
      g.uiPaused = !!(ui.panel || ui.itemId);
    },
  };
}
export function pausedModel(g, ui) {
  return {
    onResume: () => g.pause(),
    onBag: () => ui.open("bag"),
    onHome: () => g.home(),
  };
}
// Star rows shown on the victory card, in starFlags order.
export function starConditions(stage) {
  return ["通关", stage?.type === "hold" ? "气血过半" : `${STAR_FAST_SECONDS}秒内`, "未倒下"];
}
function runStars(g) {
  const m = g.mission || {};
  let flags = Array.isArray(m.starFlags) && m.starFlags.length === 3 ? m.starFlags.map(Boolean) : null;
  if (!flags) flags = computeStarFlags({
    type: g.stage?.type, clock: m.clock ?? m.time ?? 0,
    hpRatio: g.stats?.hp ? g.player.hp / g.stats.hp : 1, downed: !!m.downed, won: true,
  });
  const stars = Number.isFinite(m.stars) && m.stars > 0 ? Math.min(3, m.stars) : flags.filter(Boolean).length;
  return { flags, stars };
}
const short = (name, n = 7) => (name.length > n ? name.slice(0, n - 1) + "…" : name);
// Run loot summary (contract g.mission.loot). Missing -> null and the card
// falls back to the stage's fixed reward lines.
export function lootModel(loot) {
  if (!loot || typeof loot !== "object") return null;
  const items = Array.isArray(loot.items) ? loot.items : [];
  const parts = [];
  if (loot.coins) parts.push(`灵石 +${loot.coins}`);
  if (loot.ore) parts.push(`玄铁 +${loot.ore}`);
  if (loot.cultivation) parts.push(`修为 +${loot.cultivation}`);
  const salvage = loot.salvaged && (loot.salvaged.coins || loot.salvaged.ore)
    ? `行囊已满 · 自动分解得灵石 ${loot.salvaged.coins || 0} · 玄铁 ${loot.salvaged.ore || 0}` : "";
  return {
    text: parts.join("   ") || "本局未获材料",
    items: items.slice(0, 4).map((i) => ({
      name: short(String(i.name || "灵器")), tier: i.tier ?? 0, slot: i.slot || "weapon",
      color: QUALITY[i.tier]?.color || "#6a523b",
    })),
    more: Math.max(0, items.length - 4),
    count: items.length,
    salvage,
    kept: loot.kept ?? 1,
  };
}
// "Best single step": the recovery option with the largest power gain.
const RECOVERY = [
  ["forge", "淬火", "需材料或可淬火装备", ({ cost }) => `灵石 ${cost.coins} · 玄铁 ${cost.ore}`],
  ["merge", "合成", "需材料或可升阶配方", ({ cost }) => `灵石 ${cost} · 成品自动穿戴`],
  ["breakthrough", "突破", "需修为、灵石与核心",
    ({ cost }) => `灵石 ${cost.coins} · 修为 ${cost.cultivation}${cost.essence ? ` · 核心 ${cost.essence}` : ""}`],
  ["equip", "穿戴", "暂无更优装备", () => "无消耗 · 保留套系"],
];
export function bestStepModel(options, actions) {
  let best = null;
  for (const a of actions) if (!a.disabled && (!best || a.gain > best.gain)) best = a;
  if (!best) return { id: "bestStep", label: "暂无可立即提升的一步", detail: "多刷几局攒材料，或回修行提升法诀",
    disabled: true, tap: () => {} };
  return { id: "bestStep", action: best.action, gain: best.gain,
    label: `收益最高的一步 · ${best.name} · 武力 +${best.gain}`, detail: best.detail,
    disabled: false, tap: best.tap };
}
export function resultModel(g, ui) {
  if (g.mission?.challenge) return { trial: trialResultModel(g, ui) };
  const p = g.profile, won = g.mode === "victory" && !g.mission?.failed;
  const mission = g.mission || {};
  const m = { won, region: `${g.region.name} · ${g.stage.name}` };
  const used = mission.clock ?? mission.time ?? 0;
  const loot = lootModel(mission.loot);
  m.lootSummary = loot;
  if (won) {
    const first = mission.firstClear ?? !p.completed.includes(g.stageId);
    const { flags, stars } = runStars(g);
    const best = stageStars(p, g.stageId);
    Object.assign(m, {
      stars, starFlags: flags, starLabels: starConditions(g.stage),
      bestStars: Math.max(best, stars), newBest: stars > best,
      time: `用时 ${Math.floor(used)}秒 · 斩妖 ${mission.kills}`,
      reward: `${first ? "首次通关奖励" : "重游奖励"}${mission.claimed ? "已入行囊" : ""}`,
      loot: `灵石 +${Math.round(g.stage.coins * (first ? 1 : 0.45))}   玄铁 +${Math.round(g.stage.ore * (first ? 1 : 0.5))}`,
      xp: `修为 +${Math.round(g.stage.xp * (first ? 1 : 0.5))}${first ? " · 保底品质灵器" : ""}`,
      bonus: first && (g.stage.type === "boss" || g.stageId === 0)
        ? (g.stageId === 0 ? "首通核心 ×1 · 破境不必等到首领" : "另获灵脉核心 ×2 · 赤霞晶 ×1") : "",
      nextLabel: g.stageId === 47 ? "重游归墟" : "前往下一关",
      onNext: () => {
        const target = STAGES[Math.min(47, g.stageId + 1)];
        ui.confirmEntry(target, () => { if (g.nextStage()) ui.close(); }, target.id === g.stageId);
      },
      againLabel: stars < 3 ? "再战冲三星" : "再战此关",
      // completeMission already claims; claimVictory() is a no-op guard for older engines.
      onAgain: () => { if (!mission.claimed) g.claimVictory(); if (g.enter(g.stageId)) ui.close(); },
      onCamp: () => { g.returnCamp(); ui.close(); },
    });
  } else {
    const reason = mission.failReason || (g.player.hp <= 0 ? "downed" : mission.failed ? "timeout" : "downed");
    const options = ui.recovery ??= recoveryOptions(p, g.stats.power);
    const actions = RECOVERY.map(([action, name, unavailable, detail], i) => {
      const o = options[action] || { gain: 0 };
      const gain = o.gain || 0;
      const blocked = action === "breakthrough" && p.realm >= REALMS.length - 1;
      return {
        id: `recover${action}`, action, name, gain,
        label: gain > 0 ? `${name} · 武力 +${gain}` : name,
        detail: gain > 0 && !blocked ? detail(o) : blocked ? "已至渡劫" : unavailable,
        disabled: gain <= 0 || blocked, upgrade: gain > 0 && !blocked,
        tap: () => {
          if (action === "forge") g.transact("forge", options.forge.uid);
          else if (action === "merge") g.transact("mergeAndEquip", options.merge.uids);
          else if (action === "breakthrough") g.transact("breakthrough");
          else g.equipBest();
          ui.recovery = null;
        },
      };
    });
    const bestStep = bestStepModel(options, actions);
    Object.assign(m, {
      failReason: reason,
      title: reason === "timeout" ? "时限已到" : "气血耗尽",
      reasonText: reason === "timeout"
        ? `${Math.round(mission.limit ?? RUN_LIMIT)}秒内未完成目标 · 斩妖 ${mission.kills ?? 0}`
        : `坚持 ${Math.floor(used)}秒后倒下 · 斩妖 ${mission.kills ?? 0}`,
      keptText: loot
        ? `已获掉落保留${(loot.kept ?? 0.5) < 1 ? "一半" : "全部"} · ${loot.text}`
        : "已获掉落保留一半 · 不扣任何材料",
      powerNote: `当前武力 ${g.stats.power} · 此关建议 ${recommendedPower(g.stage)}`,
      under: isUnderpowered(g.stats.power, g.stage, p.completed.includes(g.stageId)),
      bestStep,
      actions,
      // The other gainful options, shown as a compact row under the best step.
      alternatives: actions.filter((a) => !a.disabled && a.action !== bestStep.action).slice(0, 3),
      onRetry: () => {
        const enter = () => { if (g.enter(g.stageId)) ui.close(); };
        if (p.completed.includes(g.stageId)) ui.confirmRetry(g.stage, enter); else enter();
      },
      onBag: () => ui.open("bag"),
      onCamp: () => { if (g.returnCamp()) ui.close(); else ui.open("bag"); },
    });
  }
  return m;
}
const TRIAL_LABELS = { cultivation: "修为", ore: "玄铁", coins: "灵石", gems: "灵晶", petFood: "灵饵", petSigils: "灵契碎片", eggs: "灵卵" };
// 问剑塔奖励说明：gems 是 {种类:阶 → 枚数} 对象，gear 为真表示本层送顶阶灵器。
export function towerRewardText(raw) {
  if (!raw) return "";
  const parts = [];
  for (const [k, n] of Object.entries(raw)) {
    if (k === "gear") continue;
    if (k === "gems") {
      const total = Object.values(n || {}).reduce((a, b) => a + b, 0);
      if (total > 0) parts.push(`灵晶 ×${total}`);
    } else if (typeof n === "number" && n > 0) parts.push(`${TRIAL_LABELS[k] || k} +${n}`);
  }
  if (raw.gear) parts.push("顶阶灵器");
  return parts.join(" · ");
}
const towerFloorRewards = progApi.towerFloorRewards || null;
export function trialResultModel(g, ui) {
  const c = g.mission.challenge, won = g.mode === "victory";
  const id = won && c.kind === "tower" && c.id < 30 ? Math.min(30, c.id + 1) : c.id;
  const rw = c.kind === "tower" && towerFloorRewards ? towerFloorRewards(c.id, g.profile) : null;
  return {
    won, name: challengeName(c),
    stat: `三波试炼 · ${Math.floor(g.mission.time)}息 · 斩妖${g.mission.kills}`,
    note: wrapTokens((won
      ? c.rewarded ? `材料已领取：${towerRewardText(rw) || "见塔层清单"}`
        : g.mission.claimed ? "重修不重复发材料，已过层数与先前奖励保留。" : "材料未领取，可返回历练后重新挑战。"
      : "本次未完成，整装后可重试。").split(""), 336, 13),
    againLabel: won && c.kind === "tower" && c.id < 30 ? "前往下一层" : "再战此层",
    onAgain: () => { if (g.beginTrial(c.kind, id).ok) ui.close(); },
    onBook: () => { ui.adventureTab = "tower"; ui.close(); },
    onCamp: () => { if (g.returnCamp()) ui.close(); else ui.open("bag"); },
  };
}
export function upgradeModel(g) {
  const f = g.upgradeFx; if (!f) return null;
  const age = g.visualTime - f.at;
  if (age < 0 || age > f.duration) return null;
  const t = age / f.duration;
  const sparks = [];
  for (let i = 0; i < 8 + f.tier * 3; i++) {
    const a = i * Math.PI * 2 / (8 + f.tier * 3) + age * 0.5;
    const r = t < 0.3 ? 115 * (1 - t / 0.32) : 30 + (t - 0.3) * 125;
    sparks.push({
      x: 216 + Math.cos(a) * r, y: 329 + Math.sin(a) * r * 0.72,
      alpha: t < 0.3 ? 1 : Math.max(0, 1 - (t - 0.3) / 0.65),
    });
  }
  return {
    action: f.action, tier: f.tier ?? 2, age, duration: f.duration, t,
    fade: Math.min(1, age / 0.12, (f.duration - age) / 0.25),
    color: f.color, title: f.title, name: f.name,
    delta: f.delta ? `武力 ${f.delta > 0 ? "+" : ""}${f.delta}` : "灵韵已凝成",
    icon: f.icon, art: f.art, petId: f.petId, gem: f.gem, iconColor: f.icon === "gem" ? f.gem : f.color,
    size: 102 + Math.max(0, 1 - Math.abs(t - 0.36) / 0.14) * 23,
    iconY: 329 - Math.sin(Math.min(1, t / 0.8) * Math.PI) * 10,
    sparks,
  };
}
export { upgradeActive, QUALITY, SLOTS, SLOT_NAMES };
const BOON_ART = {
  sw_split: "cleave", sw_orbit: "orbit", sw_shatter: "cleave", sw_meteor: "meteor",
  sw_echo: "cleave", sw_burst: "orbit", th_chain: "chain", th_storm: "storm",
  th_judge: "judgment", th_echo: "chain", th_shock: "storm", th_charge: "judgment",
  sp_flame: "thrust", sp_spin: "spin", sp_dragon: "dragon", sp_fury: "spin",
  sp_pierce: "thrust", sp_blast: "dragon", cm_crit: "sword", cm_pet: "pet",
  cm_artifact: "crystal", cm_intent: "mind",
};

export const BOON_CARD = { centerY: 424, width: 134, height: 406, firstX: 76, stride: 140 };

export const boonDraftActive = (g, ui) => g.mode === "playing" && !!g.boonOffer && !ui.panel && !ui.dialog && !ui.itemId;

export function boonModel(g, ui) {
  const o = g.boonOffer;
  if (!o) return null;
  const clsColor = g.cls?.color || "#9af0c4";
  return {
    offer: o,
    choices: o.choices.map((c, i) => {
      const b = boonInfo(c.id) || { name: c.id, desc: "", max: 1 };
      const lines = wrapTokens(b.desc.split(""), BOON_CARD.width - 38, 12).slice(0, 4);
      return {
        art: BOON_ART[c.id] || "mind",
        element: b.cls || "gold",
        name: b.name,
        rank: `第${c.rank}重 / 上限${b.max}重`,
        lines,
        fusionReady: !!c.fusionReady,
        color: b.cls ? clsColor : "#b97522",
        tap: () => g.chooseBoon(i),
      };
    }),
  };
}
// Boss name banner: 2 s before the boss arrives (contract mission.bossIntro).
export const BOSS_INTRO_SECONDS = 2;
export function bossIntroModel(g) {
  const b = g.mission?.bossIntro, clock = g.mission?.clock;
  if (!b || g.mode !== "playing" || typeof clock !== "number") return null;
  const age = clock - (b.at ?? clock);
  if (age < 0 || age > BOSS_INTRO_SECONDS + 0.4) return null;
  return { name: b.name || g.region?.boss || "", sub: "首领将至",
    alpha: Math.max(0, Math.min(1, age / 0.25, (BOSS_INTRO_SECONDS + 0.4 - age) / 0.4)) };
}
export function fusionBannerModel(g) {
  const b = g.fusionBanner;
  if (!b || b.life <= 0) return null;
  return { text: `合道 · ${b.name}`, alpha: Math.min(1, b.life / 0.6) };
}
export function unleashModel(g, ui) {
  const b = g.burstState;
  if (
    !b ||
    g.mode !== "playing" ||
    g.paused ||
    g.inCamp ||
    g.farmRun ||
    g.mission?.farm ||
    ui.panel
  )
    return null;
  return {
    ratio: Math.min(1, b.gauge / BURST_MAX),
    ready: b.gauge >= BURST_MAX && b.active <= 0,
    activeRemain: Math.max(0, b.active),
    activeTotal: BURST_DURATION + (g.boonFx?.burstExtra || 0),
    color: g.cls?.color || "#a65b1f",
    tap: () => g.unleash(),
  };
}
