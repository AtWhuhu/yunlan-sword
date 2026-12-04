// Native battle UI coverage — data models (model/hud.js), state machine
// (model/state.js) and pointer routing (model/input.js). No painter/canvas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { UiState, createMirror } from "../cocos/assets/scripts/game/ui/model/state.js";
import { pointerDown, pointerMove, pointerUp, pointerCancel } from "../cocos/assets/scripts/game/ui/model/input.js";
import { BAG_COLUMNS, BAG_PAGE_SIZE, bagModel, navModel } from "../cocos/assets/scripts/game/ui/model/menus.js";
import {
  hudModel, objectiveModel, dockModel,
  quickEquipModel, noticesModel, dialogModel, resultModel, wrapTokens,
  pausedModel,
  objectiveToken, dockY, clockText, PHASES, starConditions, lootModel,
} from "../cocos/assets/scripts/game/ui/model/hud.js";

function setup() {
  const g = new Game(null);
  g.start();
  const ui = new UiState(g, { viewportHeight: 800 });
  return { g, ui };
}
test("portrait inventory uses four columns and both docks respect the bottom inset", () => {
  const { g, ui } = setup();
  const item = g.profile.inventory[0];
  g.profile.inventory.push(...Array.from({ length: 13 }, (_, i) => ({ ...item, uid: `warm-gold-${i}` })));
  ui.open("bag");
  const bag = bagModel(g, ui);
  assert.equal(BAG_COLUMNS, 4);
  assert.equal(bag.items.length, BAG_PAGE_SIZE);
  assert.equal(new Set(bag.items.map(({ x }) => x)).size, 4);
  assert.equal(new Set(bag.items.map(({ y }) => y)).size, 3);
  assert.equal(bag.nextDisabled, false);
  let taps = 0;
  ui.registerHotspot({ id: "item0", x: 26, y: 478, w: 62, h: 62, action: () => { taps++; } });
  pointerDown(ui, 1, 50, 500);
  pointerMove(ui, 1, 50, 448);
  pointerUp(ui, 1);
  assert.equal(ui.page, 1);
  assert.equal(taps, 0);
  pointerDown(ui, 2, 50, 500);
  pointerUp(ui, 2);
  assert.equal(taps, 1);
  const menuTop = navModel(g, ui).top, battleTop = dockY(ui);
  ui.bottomPad = 24;
  assert.equal(navModel(g, ui).top, menuTop - 24);
  assert.equal(dockY(ui), battleTop - 24);
  for (const height of [935, 1008]) {
    ui.viewportHeight = height;
    ui.topPad = 48;
    const nav = navModel(g, ui);
    assert.equal(nav.top + nav.height + ui.contentOffset(), height);
  }
});
test("dock model: three skill chips only, cooldown fractions, auto flag", () => {
  const { g, ui } = setup();
  const m = dockModel(g, ui);
  assert.equal(m.y, dockY(ui));
  assert.equal(m.auto, !!g.profile.settings.autoSkills);
  assert.equal(m.skills.length, 3);
  assert.equal(m.potions, undefined, "回春丹/抽屉入口全部退役");
  g.cooldowns[1] = 2.5;
  const s = dockModel(g, ui).skills[1];
  assert.ok(s.frac > 0 && s.frac <= 1 && s.cdText !== "");
  assert.equal(typeof s.tap, "function");
});
test("action-less hotspot taps fall through to world movement (dead-zone fix)", () => {
  const { g, ui } = setup();
  let moved = null; g.moveTo = (x, y) => { moved = [x, y]; };
  // Action hotspots consume the tap: no worldTouch, no moveTo.
  ui.registerHotspot({ id: "realBtn", x: 100, y: 200, w: 100, h: 60, action: () => {} });
  pointerDown(ui, 6, 140, 220); pointerUp(ui, 6);
  assert.equal(moved, null);
  // Inert badge (no action) must not eat the touch: falls through → moveTo.
  ui.registerHotspot({ id: "deadBadge", x: 100, y: 200, w: 100, h: 60 });
  assert.equal(ui.hit(140, 220).id, "deadBadge");
  pointerDown(ui, 7, 140, 220);
  assert.ok(ui.worldTouch, "dead-zone touch starts world steering");
  pointerUp(ui, 7);
  assert.ok(moved, "tap on an inert badge still moves the hero");
});
test("draft gestures tilt without selecting or steering, while a released tap selects once", () => {
  const { g, ui } = setup();
  g.enter(0);
  g.boonOffer = { choices: [] };
  let picks = 0;
  ui.registerHotspot({ id: "boon1", x: 150, y: 240, w: 132, h: 350, action: () => picks++ });
  pointerDown(ui, 1, 170, 280);
  pointerMove(ui, 1, 244, 375);
  assert.equal(ui.boonTouch.x, 244);
  assert.equal(ui.boonTouch.y, 375);
  assert.equal(ui.worldTouch, null);
  pointerUp(ui, 1);
  assert.equal(picks, 0);
  pointerDown(ui, 2, 218, 400);
  pointerCancel(ui, 2);
  pointerUp(ui, 2);
  assert.equal(picks, 0);
  pointerDown(ui, 3, 220, 410);
  assert.equal(picks, 0);
  pointerUp(ui, 3);
  pointerUp(ui, 3);
  assert.equal(picks, 1);
  pointerDown(ui, 4, 222, 412);
  g.boonOffer = { choices: [] };
  pointerUp(ui, 4);
  assert.equal(picks, 1);
});
test("modal routing blocks background hotspots and keeps an item detail paused", () => {
  const { g, ui } = setup();
  let actions = 0;
  ui.registerHotspot({ id: "navBag", x: 0, y: 0, w: 100, h: 100, action: () => actions++ });
  ui.registerHotspot({ id: "confirmYes", x: 100, y: 100, w: 100, h: 100 });
  ui.registerHotspot({ id: "boon0", x: 100, y: 100, w: 100, h: 100 });
  ui.itemId = g.profile.equipped.weapon;
  ui.confirm("Confirm", "Message", () => {});
  pointerDown(ui, 1, 50, 50);
  assert.equal(actions, 0);
  assert.equal(ui.hit(150, 150).id, "confirmYes");
  dialogModel(g, ui).onYes();
  assert.equal(g.uiPaused, true);
  assert.equal(ui.hit(50, 50), undefined);
  ui.close();
  g.boonOffer = { choices: [] };
  pointerDown(ui, 1, 50, 50);
  assert.equal(actions, 0);
  assert.equal(ui.hit(150, 150).id, "boon0");
});
test("blocked returnCamp opens bag (dead camp rule)", () => {
  const { g, ui } = setup();
  g.returnCamp = () => false;
  g.mode = "dead"; g.mission.finished = false;
  resultModel(g, ui).onCamp();
  assert.equal(ui.panel, "bag");
});
test("normal battles and static camp have no auto-navigation, and camp blocks world drag", () => {
  const { g, ui } = setup();
  const battle = objectiveModel(g, ui);
  assert.equal(battle.navAction, null);
  assert.equal(battle.navLabel, null);
  g.returnCamp();
  const campObj = objectiveModel(g, ui);
  assert.equal(campObj.navAction, null);
  assert.equal(campObj.navLabel, null);
  pointerDown(ui, 31, 216, 400);
  pointerMove(ui, 31, 260, 440);
  assert.deepEqual(g.move, { x: 0, y: 0 });
  pointerUp(ui, 31);
});
test("hudModel exposes bars/power/avatar", () => {
  const { g, ui } = setup();
  const m = hudModel(g);
  assert.equal(m.hpMax, g.stats.hp);
  assert.match(m.power, /\d/);
});
test("objective wrap keeps number tokens intact", () => {
  const tokens = "斩妖 12/48 · 守住阵眼".match(objectiveToken);
  const lines = wrapTokens(tokens, 60, 13);
  assert.ok(lines.length > 1);
  assert.ok(lines.some((l) => l.includes("12/48")) || lines.every((l) => !/\d/.test(l)));
});
test("notices model uses battle placement above the dock", () => {
  const { g, ui } = setup();
  g.notify("测试通告");
  const [n] = noticesModel(g, ui);
  assert.ok(n.y < dockY(ui) && n.y > dockY(ui) - 60 && n.w > 0);
});
test("victory result model exposes stars, next/again/camp; dead exposes best step + recovery actions", () => {
  const { g, ui } = setup();
  g.enter(0);
  g.mode = "victory"; g.mission.finished = true; g.mission.claimed = false;
  Object.assign(g.mission, { stars: 2, starFlags: [true, false, true], clock: 71 });
  const w = resultModel(g, ui);
  assert.ok(w.won && w.onNext && w.onAgain && w.onCamp);
  assert.equal(w.stars, 2);
  assert.deepEqual(w.starFlags, [true, false, true]);
  assert.deepEqual(w.starLabels, starConditions(g.stage));
  assert.match(w.time, /71秒/);
  assert.equal(w.againLabel, "再战冲三星");
  g.mode = "dead"; g.mission.finished = false; g.mission.failed = true;
  const d = resultModel(g, ui);
  assert.equal(d.actions.length, 4);
  assert.ok(d.onRetry && d.onCamp && d.onBag);
  assert.ok(d.bestStep && typeof d.bestStep.tap === "function");
  const gainful = d.actions.filter((a) => !a.disabled);
  if (gainful.length) {
    const top = Math.max(...gainful.map((a) => a.gain));
    assert.equal(d.bestStep.gain, top);
    assert.match(d.bestStep.label, /收益最高的一步/);
    assert.ok(d.alternatives.every((a) => a.action !== d.bestStep.action && !a.disabled));
  } else assert.equal(d.bestStep.disabled, true);
});

test("objective model shows run timer, phase marks and goal progress; tolerates missing fields", () => {
  const { g, ui } = setup();
  g.enter(0);
  const real = g.objective.bind(g);
  g.objective = () => ({ ...real(), title: "清剿妖灵", detail: "斩妖 12/48", ratio: 0.25, timeLeft: 64.2, phase: "elite" });
  g.mission.finished = false;
  let m = objectiveModel(g, ui);
  assert.equal(m.title, "清剿妖灵");
  assert.equal(m.ratio, 0.25);
  assert.equal(m.timer.text, "1:05");
  assert.ok(Math.abs(m.timer.ratio - 64.2 / 90) < 1e-9);
  assert.equal(m.timer.warn, false);
  assert.deepEqual(m.timer.marks.map((x) => +x.toFixed(4)), [+(1 - 25 / 90).toFixed(4), +(1 - 60 / 90).toFixed(4)]);
  assert.equal(m.phase.id, "elite");
  assert.equal(m.phase.label, "精英");
  assert.equal(m.waypoint, undefined);
  assert.equal(m.escort, undefined);
  g.objective = () => ({ title: "清剿妖灵", detail: "斩妖 40/48", ratio: 0.9, timeLeft: 9 });
  const phase = g.mission.phase; delete g.mission.phase;
  m = objectiveModel(g, ui);
  assert.equal(m.timer.warn, true);
  assert.equal(m.phase.id, "finale", "phase falls back to the elapsed clock");
  g.mission.phase = phase;
  // Older engine: no timeLeft / clock → no timer, no crash.
  g.objective = () => ({ title: "历练", detail: "斩妖 1/8", ratio: 0.1 });
  const clock = g.mission.clock; delete g.mission.clock;
  m = objectiveModel(g, ui);
  assert.equal(m.timer, null);
  assert.equal(m.phase, null);
  g.mission.clock = clock;
  assert.equal(clockText(0), "0:00");
  assert.equal(clockText(90), "1:30");
  assert.deepEqual(PHASES.map((p) => p.start), [0, 25, 60]);
});

test("result model: star fallback, timeout vs downed failure, run loot summary", () => {
  const { g, ui } = setup();
  g.enter(0);
  g.mode = "victory"; g.mission.finished = true;
  delete g.mission.stars; delete g.mission.starFlags;
  Object.assign(g.mission, { clock: 42, downed: false });
  let w = resultModel(g, ui);
  assert.deepEqual(w.starFlags, [true, true, true], "computed from clock/downed when engine flags are missing");
  assert.equal(w.stars, 3);
  assert.equal(w.againLabel, "再战此关");
  g.mission.loot = { coins: 120, ore: 6, cultivation: 0, kept: 1,
    items: [{ name: "青锋剑", tier: 3, slot: "weapon" }, { name: "云纹长袍", tier: 1, slot: "robe" }],
    salvaged: { coins: 30, ore: 2 } };
  w = resultModel(g, ui);
  assert.equal(w.lootSummary.items.length, 2);
  assert.match(w.lootSummary.text, /灵石 \+120/);
  assert.match(w.lootSummary.salvage, /自动分解/);
  g.mode = "dead"; g.mission.finished = false; g.mission.failed = true;
  g.mission.failReason = "timeout"; g.mission.loot = { coins: 60, ore: 3, items: [], kept: 0.5 };
  let d = resultModel(g, ui);
  assert.equal(d.won, false);
  assert.equal(d.title, "时限已到");
  assert.match(d.keptText, /保留一半/);
  g.mission.failReason = "downed";
  d = resultModel(g, ui);
  assert.equal(d.title, "气血耗尽");
  delete g.mission.loot;
  assert.match(resultModel(g, ui).keptText, /保留一半/);
  assert.equal(lootModel(null), null);
  assert.equal(lootModel({ items: [1, 2, 3, 4, 5].map((i) => ({ name: "剑" + i, tier: 0 })) }).more, 1);
});
test("a tap on empty ground calls moveTo; a drag steers and ends movement", () => {
  const { g, ui } = setup();
  let moved = null; g.moveTo = (x, y) => { moved = [x, y]; };
  pointerDown(ui, 9, 216, 400); pointerUp(ui, 9);
  assert.ok(moved, "undragged tap sets a move target");
  const [, my] = moved;
  pointerDown(ui, 10, 216, 500); pointerMove(ui, 10, 216, 560);
  assert.notDeepEqual([g.move.x, g.move.y], [0, 0]);
  pointerUp(ui, 10);
  assert.deepEqual(g.move, { x: 0, y: 0 });
  assert.equal(g.profile.movementHintSeen, true);
  moved = null;
  pointerDown(ui, 11, 216, 100); pointerUp(ui, 11);
  assert.ok(moved && moved[1] !== my, "second tap retargets moveTo");
});
test("a tap unprojects with the camera and vertical offset the battle layer drew with", () => {
  const { g, ui } = setup();
  let moved = null; g.moveTo = (x, y) => { moved = [x, y]; };
  // Tall phone: viewport 960 -> offsetY = 480 - GROUND.y; view camera above the hero.
  g.renderView = { x: 30, y: -200, offsetY: 480 - 342 };
  pointerDown(ui, 41, 216, 480 + 46); pointerUp(ui, 41);
  assert.ok(moved);
  assert.ok(Math.abs(moved[0] - 30) < 1e-6, "screen centre x maps to the view camera x");
  assert.ok(Math.abs(moved[1] - (-200 + 46 / 0.46)) < 1e-6, "46px below centre is 100 world units below the view camera");
});
test("drag can start anywhere outside a HUD hotspot, including noninteractive top and dock gaps", () => {
  const { g, ui } = setup();
  for (const [id, y] of [[21, 100], [22, dockY(ui) + 10]]) {
    pointerDown(ui, id, 216, y); pointerMove(ui, id, 246, y + 20);
    assert.ok(g.move.x > 0 && g.move.y > 0);
    pointerUp(ui, id);
    assert.deepEqual(g.move, { x: 0, y: 0 });
  }
});
test("quickEquip model surfaces offer and equips on tap", () => {
  const { g, ui } = setup();
  g.quickEquipOffer = () => ({ item: { uid: "u9", name: "测试灵剑", tier: 3 }, gain: 7 });
  let equipped = null; g.quickEquip = (uid) => { equipped = uid; };
  const m = quickEquipModel(g, ui);
  assert.ok(m && m.label.includes("+7"));
  m.tap();
  assert.equal(equipped, "u9");
});
test("pause overlay actions; confirm cancel restores unpaused state", () => {
  const { g, ui } = setup();
  g.pause(); assert.equal(g.paused, true);
  pausedModel(g, ui).onResume();
  assert.equal(g.paused, false);
  ui.confirm("测试", "消息", () => {});
  dialogModel(g, ui).onNo();
  assert.equal(ui.dialog, null); assert.equal(g.uiPaused, false);
});
test("open/close mirror keeps TEMP legacy panels in sync", () => {
  const { ui } = setup();
  const legacy = { panel: null, itemId: null, dialog: null };
  const mirror = createMirror();
  ui.open("bag"); mirror(ui, legacy);
  assert.equal(legacy.panel, "bag");
  legacy.panel = null; mirror(ui, legacy);
  assert.equal(ui.panel, null);
});
test("nav model: four tabs and hasUpgrade dots ride the renamed keys", () => {
  const { g, ui } = setup();
  ui.hasUpgrade = (a) => a === "bag";
  const nav = navModel(g, ui);
  assert.deepEqual(nav.tabs.map((t) => t.id), ["adventure", "bag", "cultivation", "pets"]);
  assert.equal(nav.tabs[1].upgrade, true, "行囊 tab carries the bagItem dot");
});

test("boonModel renders the draft cards, fusion badge and tap actions", async () => {
  const { BOON_CARD, boonModel, fusionBannerModel } = await import(
    "../cocos/assets/scripts/game/ui/model/hud.js");
  const { g, ui } = setup();
  assert.equal(boonModel(g, ui), null);
  g.enter(1);
  g.runBoons.ranks.sw_split = 1;
  g.boonOffer = {
    choices: [
      { id: "sw_orbit", rank: 1, fusionReady: true },
      { id: "sw_shatter", rank: 1, fusionReady: false },
      { id: "cm_crit", rank: 2, fusionReady: false },
    ],
  };
  const m = boonModel(g, ui);
  assert.equal(m.choices.length, 3);
  const { width, height, stride, firstX, centerY } = BOON_CARD;
  assert.ok(height >= 290 * 1.39);
  assert.ok(width < stride && firstX - width / 2 > 0);
  assert.ok(firstX + 2 * stride + width / 2 < 432);
  for (const viewport of [935, 1019]) {
    const center = centerY + (viewport - 800) / 2;
    assert.ok(center - height / 2 > 0 && center + height / 2 < viewport);
  }
  assert.equal(m.choices[0].fusionReady, true);
  assert.equal(m.choices[1].fusionReady, false);
  assert.match(m.choices[0].rank, /第1重/);
  assert.match(m.choices[2].rank, /第2重.*上限3/);
  assert.equal(m.choices[2].color, "#b97522");
  assert.equal(m.choices[0].color, g.cls.color);
  assert.deepEqual(m.choices.map(c => c.art), ["orbit", "cleave", "sword"]);
  assert.deepEqual(m.choices.map(c => c.element), ["sword", "sword", "gold"]);
  assert.ok(m.choices.every((c) => c.lines.length >= 1));
  m.choices[1].tap();
  assert.equal(g.boonOffer, null);
  assert.equal(g.runBoons.ranks.sw_shatter, 1);
  assert.equal(fusionBannerModel(g), null);
  g.fusionBanner = { name: "万剑归宗", life: 1.5 };
  assert.equal(fusionBannerModel(g).text, "合道 · 万剑归宗");
});

test("unleashModel exposes gauge ratio, ready/active state and hides off-battle", async () => {
  const { unleashModel } = await import(
    "../cocos/assets/scripts/game/ui/model/hud.js");
  const { g, ui } = setup();
  g.profile.unlocked = 1;
  g.enter(1);
  let m = unleashModel(g, ui);
  assert.ok(m, "burst button model present in mission");
  assert.equal(m.ratio, 0);
  assert.equal(m.ready, false);
  assert.equal(m.activeRemain, 0);
  g.burstState.gauge = 55;
  assert.equal(unleashModel(g, ui).ratio, 0.55);
  g.burstState.gauge = 100;
  m = unleashModel(g, ui);
  assert.equal(m.ready, true);
  m.tap();
  assert.ok(g.burstState.active > 0, "tap unleashes");
  m = unleashModel(g, ui);
  assert.equal(m.ready, false);
  assert.ok(m.activeRemain > 0);
  assert.ok(m.activeTotal >= 8);
  g.burstState.active = 0;
  g.enter(0, { camp: true });
  assert.equal(unleashModel(g, ui), null, "hidden in camp");
  const farm = setup();
  farm.g.profile.unlocked = 1;
  farm.g.enter(1, { farming: true });
  assert.equal(unleashModel(farm.g, farm.ui), null, "hidden while farming");
});

test("victory/dead overlays ignore topPad offset and cultivation class portraits use 0..2", async () => {
  const { resultModel } = await import("../cocos/assets/scripts/game/ui/model/hud.js");
  const { cultivationModel } = await import("../cocos/assets/scripts/game/ui/model/menus2.js");
  const { g, ui } = setup();
  ui.topPad = 64;
  g.enter(0);
  g.mission.finished = true;
  g.mode = "victory";
  assert.equal(ui.contentOffset(), 0, "victory overlay sits at y=0 without topPad shift");
  const rm = resultModel(g, ui);
  ui.registerHotspot({ id: "nextStage", x: 49, y: 471, w: 334, h: 45, action: rm.onNext });
  pointerDown(ui, "t1", 216, 493.5);
  assert.equal(g.stageId, 1, "tapping nextStage with topPad>0 advances to stage 1");
  assert.equal(g.mode, "playing");
  g.mode = "dead";
  assert.equal(ui.contentOffset(), 0, "dead overlay sits at y=0 without topPad shift");
  ui.open("cultivation");
  assert.equal(ui.contentOffset(), 64, "menu panels keep topPad offset");
  const cm = cultivationModel(g, ui);
  assert.deepEqual(cm.realm.classes.map((c) => c.hero), [0, 1, 2], "three classes map to 1x3 hero atlas");
  g.notices = [
    { text: `${g.region.name} · ${g.stage.name}`, color: "#97501e", life: 2 },
    { text: "已完成 · 武力 +8", color: "#456e46", life: 2 },
  ];
  const mn = noticesModel(g, ui);
  assert.equal(mn.length, 1, "stage entry banner is hidden while a menu panel is open");
  assert.equal(mn[0].text, "已完成 · 武力 +8");
  assert.ok(mn[0].y >= 720, "menu toast floats cleanly above nav bar instead of covering tab bar");
});

test("boss intro banner shows for ~2 s from mission.bossIntro", async () => {
  const { bossIntroModel } = await import("../cocos/assets/scripts/game/ui/model/hud.js");
  const { g } = setup();
  g.enter(0);
  g.mode = "playing";
  assert.equal(bossIntroModel(g), null);
  g.mission.bossIntro = { name: "镇庭墨将", at: 58 };
  g.mission.clock = 58.8;
  const m = bossIntroModel(g);
  assert.equal(m.name, "镇庭墨将");
  assert.ok(m.alpha > 0 && m.alpha <= 1);
  g.mission.clock = 61;
  assert.equal(bossIntroModel(g), null);
});
