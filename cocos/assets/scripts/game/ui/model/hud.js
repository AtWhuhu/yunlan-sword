// Battle HUD view-models: pure data + actions, ported from battle-view.js,
// render.js (result/paused/dialog/notices) and trials-view.js. No painter /
// canvas vocabulary — widgets consume these plain objects.
import { REALMS, W } from "../../../../../../src/content.js";
import { SLOTS, SLOT_NAMES, QUALITY } from "../../../../../../src/equipment.js";
import { range, clamp } from "../../../../../../src/world.js";
import { storyReady } from "../../../../../../src/story.js";
import { recoveryOptions } from "../../../../../../src/recovery.js";
import { isUnderpowered, recommendedPower } from "../../../../../../src/combat-balance.js";
import { trialError, trialRewards, challengeName } from "../../../../../../src/trials.js";
import { upgradeActive } from "../../../../../../src/upgrade-effects.js";
import { STAGES } from "../../../../../../src/content.js";
import { project } from "../../../../../../src/space.js";
import { boonInfo } from "../../../../../../src/boons.js";
import { BURST_MAX, BURST_DURATION } from "../../../../../../src/burst.js";
import { battleDockY as dockY } from "./layout.js";

export const C = {
  ink: "#423224", muted: "#72563d", jade: "#69507b", gold: "#97501e",
  panel: "#faf0dbf2", line: "#b58b553b", red: "#c84b27",
};
export { dockY };
export const gearY = (v) => dockY(v) - 292;
export const moreY = (v) => dockY(v) - 362;
export const skillsY = (v) => dockY(v) - 159;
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
export function objectiveModel(g, ui) {
  const o = g.objective();
  const m = {
    title: o.title,
    lines: wrapTokens(o.detail.match(objectiveToken) || [], 238, 13),
    navLabel: g.mission.finished ? "捷报" : g.inCamp ? "引路" : null,
    navAction: (g.mission.finished || g.inCamp) ? () => guideBattle(g, ui) : null,
    questAction: () => ui.open(g.inCamp ? "map" : "story"),
  };
  const boss = g.enemies.find((e) => e.boss && e.hp > 0);
  const escort = o.escort && !g.mission.finished ? o.escort : null;
  if (boss) {
    const guarding = o.guards?.length || g.enemies.filter((e) => e.hp > 0 && e.guardFor === boss.id).length;
    const cast = [...g.hazards, ...g.projectiles].reduce((next, a) =>
      a.bossId === boss.id && a.delay > 0 && (!next || a.delay < next.delay) ? a : next, null);
    m.boss = {
      guarding, text: guarding ? `护阵未破 · 先斩护阵使 ${guarding} 名` : g.region.boss,
      ratio: boss.hp / boss.maxHP,
      barColor: guarding ? "#ffe3a0" : "#e5a29a",
      cast: cast && !ui.battleMoreOpen && !ui.battleGearOpen
        ? { warning: `首领蓄势 · ${cast.warning}`, ratio: 1 - cast.delay / cast.originalDelay } : null,
    };
  } else if (escort) {
    const es = escort;
    const tone = es.stopped ? "#ffad8a" : es.attackers.length ? "#ff8e80" : "#9cecca";
    m.escort = {
      text: `全程 ${es.pct}% · 余${es.remainingSteps}步`,
      tag: es.stopped ? "离舟停航" : es.attackers.length ? `受攻×${es.attackers.length}` : "护航前行",
      tone, ratio: es.ratio,
      segments: Math.max(1, (g.world.layout.route || []).length),
    };
  }
  // Waypoint arrow + step/guard labels.
  const waypoint = o.waypoint || o.target;
  const guard = waypoint?.guardFor && waypoint.guardFor === boss?.id;
  const h = ui.viewportHeight || 800;
  if (waypoint && range(waypoint, g.player) > 120 && (!boss || guard)) {
    const target = project(waypoint.x, waypoint.y, 0, g.camera);
    const hero = project(g.player.x, g.player.y, 0, g.camera);
    const a = Math.atan2(target.y - hero.y, target.x - hero.x);
    const x = clamp(target.x, guard ? 34 : 28, guard ? 398 : 404);
    const y = clamp(target.y, guard ? guardNameplateMinY + guardNameplateHeight + 12 : 210, h - 205);
    const warn = o.escort && (o.escort.stopped || o.escort.attackers.length);
    const steps = Math.ceil(range(waypoint, g.player) / 40);
    const boatOnScreen = o.escort && target.x >= -8 && target.x <= W + 8 && target.y >= 0 && target.y <= h;
    m.waypoint = {
      x, y, angle: a, guard,
      color: o.escort?.stopped ? "#ffad8a" : o.escort?.attackers.length ? "#ff8e80" : C.gold,
      label: boatOnScreen ? "" : warn ? `${o.escort.stopped ? "灵舟停" : "灵舟受攻"} · ${steps}步` : `${guard ? "护阵使 · " : ""}${steps}步`,
    };
  }
  return m;
}
export function guideBattle(g, ui) {
  if (g.mission.finished) { g.mode = "victory"; return; }
  if (g.inCamp && storyReady(g.profile)) { ui.open("story"); return; }
  const o = g.objective(), target = o.waypoint || o.target;
  if (g.inCamp && target && range(target, g.player) < 145) { ui.open("map"); return; }
  if (target) { g.moveTo(target.x, target.y); return; }
  if (g.mission.farm && !g.farmRun) { ui.open("bag"); return; }
  g.notify(g.mission.challenge ? "守住此处，等待下一波来敌"
    : g.stage.type === "survive" ? "守住此处，直到历练计时结束" : "暂未发现目标，留意下一批来敌");
}
export function dockModel(g, ui) {
  const p = g.profile;
  return {
    y: dockY(ui), gearActive: ui.battleGearOpen, moreActive: ui.battleMoreOpen,
    autoSkills: p.settings.autoSkills,
    potions: p.potions, potionEnabled: !(!g.active || g.potionCooldown > 0),
    gearUpgrade: ui.hasUpgrade("bag"), moreUpgrade: ui.hasUpgrade("more"),
    onGear: () => ui.toggleDrawer("gear"),
    onSkills: () => ui.toggleDrawer("skills"),
    onMore: () => ui.toggleDrawer("more"),
    onPotion: () => g.usePotion(),
  };
}
export function gearDrawerModel(g, ui) {
  const p = g.profile, y = gearY(ui);
  const recent = p.inventory.filter((a) => !Object.values(p.equipped).includes(a.uid)).slice(-6).reverse();
  return {
    y,
    slots: SLOTS.map((slot, i) => {
      const item = p.inventory.find((a) => a.uid === p.equipped[slot]);
      return { slot, name: SLOT_NAMES[slot], item,
        x: 30 + i * 62, y: y + 74,
        upgrade: item && ui.hasUpgrade("gearItem", item.uid),
        tap: () => { ui.open("bag"); if (item) ui.itemId = item.uid; } };
    }),
    recent: recent.map((item, i) => ({
      item, x: 30 + i * 62, y: y + 160,
      upgrade: item && ui.hasUpgrade("bagItem", item.uid),
      tap: () => { ui.open("bag"); if (item) ui.itemId = item.uid; },
    })).concat(Array.from({ length: Math.max(0, 6 - recent.length) },
      (_, i) => ({ item: null, x: 30 + (recent.length + i) * 62, y: y + 160, tap: () => {} }))),
    equipBestUpgrade: ui.hasUpgrade("equipBest"), bagUpgrade: ui.hasUpgrade("bag"),
    onEquipBest: () => g.equipBest(), onBag: () => ui.open("bag"),
    onClose: () => ui.closeBattleDrawer(),
  };
}
export function skillsModel(g, ui) {
  const p = g.profile, y = skillsY(ui);
  return {
    y, auto: p.settings.autoSkills,
    onAuto: () => { p.settings.autoSkills = true; g.saveNow(); },
    onManual: () => { p.settings.autoSkills = false; g.saveNow(); },
    onClose: () => { ui.battleSkillsOpen = false; },
    skills: g.cls.skills.slice(0, 3).map((sk, i) => {
      const lv = p.skillLevels[g.profile.classId][i];
      const cd = g.cooldowns[i];
      return { id: `skill${i}`, name: sk.name, icon: sk.icon,
        x: 58 + i * 96, y: y + 85, r: 23,
        cooldown: cd, frac: cd > 0 ? Math.min(1, cd / sk.cd) : 0,
        cdText: cd > 0 ? cd.toFixed(cd < 10 ? 1 : 0) : "",
        locked: !lv, small: lv ? "" : "未领悟",
        tier: lv ? Math.min(5, lv) : -1, color: g.cls.color,
        tap: () => g.cast(i) };
    }).concat([{
      id: "artifact", name: "法宝", icon: "charm",
      x: 352, y: y + 85, r: 23,
      cooldown: g.artifactCooldown, frac: g.artifactCooldown > 0 ? Math.min(1, g.artifactCooldown / 24) : 0,
      cdText: g.artifactCooldown > 0 ? g.artifactCooldown.toFixed(g.artifactCooldown < 10 ? 1 : 0) : "",
      locked: !p.growth.artifact, small: p.growth.artifact ? "" : "未装备",
      tier: 2, color: g.cls.color, tap: () => g.castArtifact(),
    }]),
  };
}
export const MORE_ENTRIES = [
  ["bag", "行囊", "robe"], ["cultivation", "修行", "mind"], ["forge", "工坊", "forge"],
  ["growth", "养成阁", "pet"], ["progression", "进阶阁", "flight"], ["story", "主线", "story"],
  ["farming", "挂机", "coins"], ["map", "秘境", "map"], ["settings", "设置", "charm"],
];
export function moreModel(g, ui) {
  const p = g.profile, y = moreY(ui);
  return {
    y, coins: p.coins, ore: p.ore, cultivation: p.cultivation,
    entries: MORE_ENTRIES.map(([id, name, icon], i) => ({
      id, name, icon, x: 29 + i % 3 * 128, y: y + 81 + Math.floor(i / 3) * 64,
      upgrade: ui.hasUpgrade(id === "forge" ? "workshop" : id),
      tap: () => ui.open(id),
    })),
    onClose: () => ui.closeBattleDrawer(),
    onRecall: () => ui.confirm("返回宗门", "已拾取物品保留，当前历练需要重试。",
      () => { if (!g.returnCamp()) ui.open("bag"); else ui.close(); }),
  };
}
export function quickEquipModel(g, ui) {
  if (!g.active || g.inCamp || ui.battleGearOpen || ui.battleMoreOpen || ui.battleSkillsOpen) return null;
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
export function interactModel(g, ui) {
  if (!g.inCamp || ui.battleGearOpen || ui.battleMoreOpen || ui.battleSkillsOpen) return null;
  const near = g.world.objects.find((o) => range(o, g.player) < 145);
  if (!near) return null;
  const panel = near.type === "forge" ? "forge" : near.type === "spring" ? "cultivation" : "map";
  return {
    label: near.type === "forge" ? "打开工坊" : near.type === "spring" ? "灵泉修行" : "选择历练",
    y: (ui.viewportHeight || 800) - 167,
    upgrade: ui.hasUpgrade(near.type === "forge" ? "workshop" : near.type === "spring" ? "cultivation" : "map"),
    tap: () => ui.open(panel),
  };
}
export function pickupModel(g, ui) {
  if (g.profile.settings.pickup || ui.battleGearOpen || ui.battleMoreOpen) return null;
  if (!g.drops.some((d) => range(d, g.player) < 100)) return null;
  return { y: (ui.viewportHeight || 800) - 180, tap: () => g.collectNearby() };
}
export function movementHintModel(g, ui) {
  return g.active && !g.profile.movementHintSeen && !ui.battleGearOpen && !ui.battleMoreOpen && !ui.battleSkillsOpen
    ? { y: (ui.viewportHeight || 800) - 202 } : null;
}
export function noticesModel(g, ui) {
  const battle = g.mode === "playing" && !ui.panel && !ui.itemId;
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
      g.uiPaused = !!(ui.panel || ui.itemId || ui.battleMoreOpen || ui.battleGearOpen);
      d.action();
    },
    onNo: () => {
      ui.dialog = null;
      g.uiPaused = !!(ui.panel || ui.itemId || ui.battleMoreOpen || ui.battleGearOpen);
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
export function resultModel(g, ui) {
  if (g.mission?.challenge) return { trial: trialResultModel(g, ui) };
  const p = g.profile, won = g.mode === "victory";
  const m = { won, region: `${g.region.name} · ${g.stage.name}` };
  if (won) {
    const first = g.mission.firstClear ?? !p.completed.includes(g.stageId);
    Object.assign(m, {
      time: `历时 ${Math.floor(g.mission.time / 60)}分${Math.floor(g.mission.time % 60)}息 · 斩妖 ${g.mission.kills}`,
      reward: `${first ? "首次通关奖励" : "重游奖励"}${g.mission.claimed ? "（已领取）" : ""}`,
      loot: `灵石 +${Math.round(g.stage.coins * (first ? 1 : 0.45))}   玄铁 +${Math.round(g.stage.ore * (first ? 1 : 0.5))}`,
      xp: `修为 +${Math.round(g.stage.xp * (first ? 1 : 0.5))}${first ? " · 保底品质灵器" : ""}`,
      bonus: first && (g.stage.type === "boss" || g.stageId === 0)
        ? (g.stageId === 0 ? "首通核心 ×1 · 破境不必等到首领" : "另获灵脉核心 ×2 · 赤霞晶 ×1") : "",
      nextLabel: g.stageId === 47 ? "领取奖励 · 重游归墟" : "领取奖励 · 前往下一境",
      onNext: () => {
        const target = STAGES[Math.min(47, g.stageId + 1)];
        ui.confirmEntry(target, () => { if (g.nextStage()) ui.close(); }, target.id === g.stageId);
      },
      onLoot: () => { g.claimVictory(); g.mode = "playing"; ui.close(); },
      onCamp: () => { g.returnCamp(); ui.close(); },
    });
  } else {
    const keepsCaches = g.keepsCacheProgress(g.stageId);
    const options = ui.recovery ??= recoveryOptions(p, g.stats.power);
    Object.assign(m, {
      keepsCaches,
      powerNote: `当前武力 ${g.stats.power} · 此境建议 ${recommendedPower(g.stage)}`,
      under: isUnderpowered(g.stats.power, g.stage, p.completed.includes(g.stageId)),
      actions: [
        ["forge", "淬火", "需材料或可淬火装备", ({ cost }) => `灵石 ${cost.coins} · 玄铁 ${cost.ore}`, () => g.transact("forge", options.forge.uid)],
        ["merge", "合成", "需材料或可升阶配方", ({ cost }) => `灵石 ${cost} · 成品自动穿戴`, () => g.transact("mergeAndEquip", options.merge.uids)],
        ["breakthrough", "突破", p.realm >= REALMS.length - 1 ? "已至渡劫" : "需修为、灵石与核心",
          ({ cost }) => `灵石 ${cost.coins} · 修为 ${cost.cultivation} · 核心 ${cost.essence}`, () => g.transact("breakthrough")],
        ["equip", "穿戴", "暂无更优装备", () => "无消耗 · 保留套系", () => g.equipBest()],
      ].map(([action, label, unavailable, detail, apply], i) => ({
        id: `recover${action}`, x: 51 + (i % 2) * 170, y: 366 + Math.floor(i / 2) * 55,
        label: options[action].gain > 0 ? `${label} · 武力 +${options[action].gain}` : label,
        detail: options[action].gain > 0 ? detail(options[action]) : unavailable,
        disabled: options[action].gain <= 0, upgrade: options[action].gain > 0,
        tap: () => { apply(); ui.recovery = null; },
      })),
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
const TRIAL_LABELS = { feathers: "岚羽", ink: "识篆墨", setDust: "纹铸石", washSand: "洗炼砂", tokens: "络息露", cultivation: "修为", ore: "玄铁" };
export function trialResultModel(g, ui) {
  const c = g.mission.challenge, won = g.mode === "victory";
  const id = won && c.kind === "tower" && c.id < 30 ? Math.min(30, c.id + 1) : c.id;
  return {
    won, name: challengeName(c),
    stat: `三波试炼 · ${Math.floor(g.mission.time)}息 · 斩妖${g.mission.kills}`,
    note: wrapTokens((won
      ? c.rewarded ? `材料已领取：${Object.entries(trialRewards(c)).map(([k, n]) => `${TRIAL_LABELS[k]}${n}`).join(" · ")}`
        : g.mission.claimed ? "重修不重复发材料，已过层数与先前奖励保留。" : "日期变更，本次材料未领取，可归宗后重新挑战。"
      : "本次未完成，不扣日常领取次数。已用回春丹不退，整装后可重试。").split(""), 336, 13),
    againLabel: won && c.kind === "tower" && c.id < 30 ? "前往下一层" : "再战此层",
    againDisabled: won && c.kind === "daily",
    onAgain: () => { if (g.beginTrial(c.kind, id).ok) ui.close(); },
    onBook: () => { ui.lateTab = "trials"; ui.trialTab = c.kind === "tower" ? "tower" : "daily"; ui.open("progression"); },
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
    ui.panel ||
    ui.battleGearOpen ||
    ui.battleMoreOpen ||
    ui.battleSkillsOpen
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
