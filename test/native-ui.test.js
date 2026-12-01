// Native battle UI coverage — data models (model/hud.js), state machine
// (model/state.js) and pointer routing (model/input.js). No painter/canvas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { UiState, createMirror } from "../cocos/assets/scripts/game/ui/model/state.js";
import { pointerDown, pointerMove, pointerUp, pointerCancel } from "../cocos/assets/scripts/game/ui/model/input.js";
import { BAG_COLUMNS, BAG_PAGE_SIZE, bagModel, navModel } from "../cocos/assets/scripts/game/ui/model/menus.js";
import {
  hudModel, objectiveModel, dockModel, gearDrawerModel, skillsModel, moreModel,
  quickEquipModel, noticesModel, dialogModel, resultModel, wrapTokens,
  pausedModel, interactModel, movementHintModel,
  objectiveToken, dockY, gearY,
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
test("dock toggles gear/more/skills exclusively; gear+more pause, skills does not", () => {
  const { g, ui } = setup();
  ui.toggleDrawer("gear");
  assert.equal(ui.battleGearOpen, true); assert.equal(g.uiPaused, true);
  ui.toggleDrawer("more");
  assert.equal(ui.battleGearOpen, false); assert.equal(ui.battleMoreOpen, true);
  ui.toggleDrawer("skills");
  assert.equal(ui.battleMoreOpen, false); assert.equal(ui.battleSkillsOpen, true);
  assert.equal(g.uiPaused, false);
});
test("drawer swipe-down closes (input model, shield hotspot)", () => {
  const { g, ui } = setup();
  ui.toggleDrawer("gear");
  ui.registerHotspot({ id: "battleDockShield", x: 13, y: gearY(ui), w: 406, h: 282 });
  pointerDown(ui, 2, 100, gearY(ui) + 40);
  assert.equal(ui.drawerTouch?.id, 2);
  pointerMove(ui, 2, 100, gearY(ui) + 77);
  assert.equal(ui.battleGearOpen, false);
  assert.equal(g.uiPaused, false);
});
test("tap above open drawer closes it without hitting a hotspot", () => {
  const { ui } = setup();
  ui.toggleDrawer("more");
  pointerDown(ui, 3, 216, 100);
  assert.equal(ui.battleMoreOpen, false);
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
  ui.toggleDrawer("more");
  g.boonOffer = { choices: [] };
  pointerDown(ui, 1, 50, 50);
  assert.equal(actions, 0);
  assert.equal(ui.battleMoreOpen, true);
  assert.equal(ui.hit(150, 150).id, "boon0");
});
test("more drawer model: 9 entries + 保存并归宗 confirm returns to camp", () => {
  const { g, ui } = setup();
  ui.toggleDrawer("more");
  const m = moreModel(g, ui);
  assert.equal(m.entries.length, 9);
  m.onRecall();
  assert.equal(ui.dialog?.title, "返回宗门");
  dialogModel(g, ui).onYes();
  assert.equal(g.inCamp, true);
});
test("blocked returnCamp opens bag (recall + dead camp share the rule)", () => {
  const { g, ui } = setup();
  g.returnCamp = () => false;
  ui.toggleDrawer("more");
  moreModel(g, ui).onRecall();
  dialogModel(g, ui).onYes();
  assert.equal(ui.panel, "bag");
  ui.panel = null;
  g.mode = "dead"; g.mission.finished = false;
  resultModel(g, ui).onCamp();
  assert.equal(ui.panel, "bag");
});
test("dock model: potion action, gear/skills/more toggles, upgrade flags", () => {
  const { g, ui } = setup();
  let used = 0; const real = g.usePotion.bind(g); g.usePotion = () => { used++; real(); };
  const m = dockModel(g, ui);
  assert.equal(m.y, dockY(ui));
  m.onPotion();
  assert.equal(used, 1);
  m.onGear(); assert.equal(ui.battleGearOpen, true);
  m.onSkills(); assert.equal(ui.battleSkillsOpen, true);
});
test("normal battles and static camp have no auto-navigation, and camp blocks world drag & interact prompt", () => {
  const { g, ui } = setup();
  const battle = objectiveModel(g, ui);
  assert.equal(battle.navAction, null);
  assert.equal(battle.navLabel, null);
  g.returnCamp();
  const campObj = objectiveModel(g, ui);
  assert.equal(campObj.navAction, null);
  assert.equal(campObj.navLabel, null);
  assert.equal(interactModel(g, ui), null);
  assert.equal(movementHintModel(g, ui), null);
  pointerDown(ui, 31, 216, 400);
  pointerMove(ui, 31, 260, 440);
  assert.deepEqual(g.move, { x: 0, y: 0 });
  pointerUp(ui, 31);
});
test("hudModel exposes bars/power/avatar; skillsModel has cooldown fractions", () => {
  const { g, ui } = setup();
  const m = hudModel(g);
  assert.equal(m.hpMax, g.stats.hp);
  assert.match(m.power, /\d/);
  const sm = skillsModel(g, ui);
  assert.equal(sm.skills.length, 4);
  assert.equal(sm.skills[3].id, "artifact");
  g.cooldowns[0] = 3;
  assert.ok(skillsModel(g, ui).skills[0].frac > 0);
});
test("gear drawer model: 6 slots + 6 recent tiles with tap→bag/itemId", () => {
  const { g, ui } = setup();
  const m = gearDrawerModel(g, ui);
  assert.equal(m.slots.length, 6); assert.equal(m.recent.length, 6);
  m.slots[0].tap();
  assert.equal(ui.panel, "bag");
});
test("objective wrap keeps number tokens intact", () => {
  const tokens = "斩妖 12/20 并抵达灵灯".match(objectiveToken);
  const lines = wrapTokens(tokens, 60, 13);
  assert.ok(lines.length > 1);
  assert.ok(lines.some((l) => l.includes("12/20")) || lines.every((l) => !/\d/.test(l)));
});
test("notices model uses battle placement above the dock", () => {
  const { g, ui } = setup();
  g.notify("测试通告");
  const [n] = noticesModel(g, ui);
  assert.ok(n.y < dockY(ui) && n.y > dockY(ui) - 60 && n.w > 0);
});
test("victory result model exposes next/loot/camp; dead exposes recovery actions", () => {
  const { g, ui } = setup();
  g.mode = "victory"; g.mission.finished = true; g.mission.claimed = false;
  const w = resultModel(g, ui);
  assert.ok(w.won && w.onNext && w.onLoot && w.onCamp);
  g.mode = "dead"; g.mission.finished = false;
  const d = resultModel(g, ui);
  assert.equal(d.actions.length, 4);
  assert.ok(d.onRetry && d.onCamp && d.onBag);
});
test("world taps do not move the hero; a drag starts and ends movement", () => {
  const { g, ui } = setup();
  let moved = null; g.moveTo = (x, y) => { moved = [x, y]; };
  pointerDown(ui, 9, 216, 400); pointerUp(ui, 9);
  assert.equal(moved, null);
  pointerDown(ui, 10, 216, 500); pointerMove(ui, 10, 216, 560);
  assert.notDeepEqual([g.move.x, g.move.y], [0, 0]);
  pointerUp(ui, 10);
  assert.deepEqual(g.move, { x: 0, y: 0 });
  assert.equal(g.profile.movementHintSeen, true);
  g.moveTo = () => { throw new Error("no moveTo"); };
  pointerDown(ui, 11, 216, 100); pointerUp(ui, 11);
  pointerDown(ui, 12, 216, dockY(ui) + 10); pointerUp(ui, 12);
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
test("upgrade dots: hasUpgrade drives gear/more badge state", () => {
  const { g, ui } = setup();
  ui.hasUpgrade = (a) => a === "bag";
  const dm = dockModel(g, ui);
  assert.equal(dm.gearUpgrade, true);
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
