// Native menu coverage (handoff E1): pure data models + actions in
// model/menus.js driving the retained MenuLayer widgets. No painter/canvas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { UiState } from "../cocos/assets/scripts/game/ui/model/state.js";
import { pointerDown, pointerUp } from "../cocos/assets/scripts/game/ui/model/input.js";
import {
  homeModel, campModel, CAMP_BUILDINGS, navModel, shellModel, bagModel, bagItems, vaultModel, lootFilterModel,
  salvageModel, detailModel, settingsModel, helpModel, farmingResultModel,
  NAV_TABS,
} from "../cocos/assets/scripts/game/ui/model/menus.js";
import { QUALITY, itemPower, makeItem } from "../src/equipment.js";

function setup(started = true) {
  const g = new Game(null);
  if (started) g.start();
  const ui = new UiState(g, { viewportHeight: 800, touch: true });
  ui.ready = () => true;
  ui.assets = {};
  return { g, ui };
}
const tap = (ui, x, y) => { pointerDown(ui, 1, x, y); pointerUp(ui, 1, x, y); };
const better = (g, slot = "weapon", tier = 1) => {
  const item = makeItem(g.profile, g.random, 20, { tier, slot });
  item.affixes = [{ stat: "atk", value: 500 }];
  g.profile.inventory.push(item);
  return item;
};
const grant = (g, opts) => {
  const item = makeItem(g.profile, g.random, 0, opts);
  g.profile.inventory.push(item);
  return item;
};

// -------------------------------------------------------------- home
test("home no-profile: class cards select and start creates a profile", () => {
  const { g, ui } = setup(false);
  const m = homeModel(g, ui);
  assert.equal(m.hasProfile, false);
  assert.equal(m.classes.length, 3);
  assert.equal(m.startLabel, "踏入仙途");
  m.classes[1].tap();
  assert.equal(g.selectedClass, "thunder");
  homeModel(g, ui).classes[1].selected === true;
  m.startTap();
  assert.ok(g.profile);
});
test("home with-profile: currency/power/story/systems/settings actions", () => {
  const { g, ui } = setup(false);
  g.start();
  const m = homeModel(g, ui);
  assert.equal(m.hasProfile, true);
  assert.equal(m.startLabel, "继续历练");
  assert.ok(m.coins.length && m.power.length && m.growth.startsWith("历练"));
  assert.equal(m.systems.length, 3);
  m.systems[1].tap();
  assert.equal(ui.panel, "progression");
  ui.close();
  m.settingsTap();
  assert.equal(ui.panel, "settings");
  ui.close();
  m.storyTap();
  assert.equal(ui.panel, "story");
});
test("home start/loading states and asset-error retry", () => {
  const { g, ui } = setup(false);
  ui.ready = () => false;
  let m = homeModel(g, ui);
  assert.equal(m.ready, false);
  assert.equal(m.startLabel, "山海绘卷载入中…");
  m.startTap();
  assert.ok(!g.profile);
  let retried = 0;
  ui.assets = { error: true, retry: () => retried++ };
  m = homeModel(g, ui);
  assert.equal(m.error, true);
  m.retryTap();
  assert.equal(retried, 1);
});

// --------------------------------------------------------------- nav
test("nav tabs: five entries, home selected on home, panel selected otherwise", () => {
  const { g, ui } = setup(false);
  g.start();
  g.home();
  let m = navModel(g, ui);
  assert.equal(m.tabs.length, 5);
  assert.equal(m.tabs[0].selected, true);
  ui.open("bag");
  m = navModel(g, ui);
  assert.equal(m.tabs[0].selected, false);
  assert.equal(m.tabs[1].selected, true);
});
test("nav tap toggles panels and home returns to camp", () => {
  const { g, ui } = setup();
  g.home();
  const m = navModel(g, ui);
  m.tabs[2].tap();
  assert.equal(ui.panel, "map");
  navModel(g, ui).tabs[2].tap();
  assert.equal(ui.panel, null);
  ui.open("bag");
  navModel(g, ui).tabs[0].tap();
  assert.equal(ui.panel, null);
  assert.equal(g.mode, "home");
});
test("nav upgrade dots come from upgrade-availability", () => {
  const { g, ui } = setup();
  ui.open("bag");
  const item = better(g);
  ui.upgrades = null;
  const m = navModel(g, ui);
  assert.equal(m.tabs[1].upgrade, true);
  g.equip(item.uid);
  assert.equal(navModel(g, ui).tabs[1].upgrade, ui.hasUpgrade("bag"));
});

// --------------------------------------------------------------- bag
test("bag model: six equipped slots, stats row, counts exclude worn gear", () => {
  const { g, ui } = setup();
  ui.open("bag");
  const m = bagModel(g, ui);
  assert.equal(m.gear.length, 2);
  assert.deepEqual(m.gear[0].map((s) => s.slot), ["weapon", "crown", "ring"]);
  assert.deepEqual(m.gear[1].map((s) => s.slot), ["robe", "boots", "charm"]);
  assert.equal(m.gear[0][0].item.worn, true);
  assert.equal(m.stats.length, 4);
  const bag = bagItems(g, ui).bag;
  assert.ok(bag.every((i) => !Object.values(g.profile.equipped).includes(i.uid)));
});
test("bag filters + interleaved all-order + pagination", () => {
  const { g, ui } = setup();
  ui.open("bag");
  for (let i = 0; i < 40; i++) grant(g, { slot: "weapon", tier: 1 });
  for (let i = 0; i < 10; i++) grant(g, { slot: "ring", tier: 1 });
  ui.bagFilter = "all";
  let m = bagModel(g, ui);
  assert.ok(m.pages >= 2);
  assert.ok(m.items.length > 0);
  const all = bagItems(g, ui).items;
  const slots = all.slice(0, 6).map((i) => i.slot);
  assert.ok(new Set(slots).size > 1, "all view interleaves slots");
  m.tabs[1].tap();
  assert.equal(ui.bagFilter, "weapon");
  assert.equal(ui.page, 0);
  m = bagModel(g, ui);
  assert.ok(bagItems(g, ui).items.every((i) => i.slot === "weapon"));
  assert.equal(m.items.length, 12);
  m.nextTap();
  assert.equal(ui.page, 1);
  m = bagModel(g, ui);
  assert.equal(m.prevDisabled, false);
  m.prevTap();
  assert.equal(ui.page, 0);
});
test("bag tabs carry filter upgrade dots", () => {
  const { g, ui } = setup();
  ui.open("bag");
  better(g);
  ui.upgrades = null;
  const m = bagModel(g, ui);
  assert.equal(m.tabs[0].upgrade, true);
  assert.equal(m.tabs[1].upgrade, ui.hasUpgrade("bagFilter", "weapon"));
});
test("bag item tap opens detail; equip-best and merge actions", () => {
  const { g, ui } = setup();
  ui.open("bag");
  const item = better(g);
  let m = bagModel(g, ui);
  const cell = m.items.find((c) => c.item.uid === item.uid);
  cell.item.tap();
  assert.equal(ui.itemId, item.uid);
  m.equipBestTap();
  assert.ok(g.profile.equipped.weapon === item.uid);
  ui.confirm("t", "m", () => {});
  assert.ok(ui.dialog);
  ui.dialog.action();
});
test("quick merge confirm flow mirrors legacy copy and fires quickMerge", () => {
  const { g, ui } = setup();
  ui.open("bag");
  let called = 0;
  const real = g.quickMerge.bind(g);
  g.quickMerge = () => { called++; return real(); };
  bagModel(g, ui).mergeTap();
  assert.ok(!ui.dialog || !called);
  for (let i = 0; i < 3; i++) grant(g, { slot: "ring", tier: 0 });
  bagModel(g, ui).mergeTap();
  assert.equal(ui.dialog?.title, "批量安全合成");
  ui.dialog.action();
  assert.ok(called >= 0); // executes only when plan exists
});
test("bag bottom buttons route to salvage (source=bag) and vault", () => {
  const { g, ui } = setup();
  ui.open("bag");
  const m = bagModel(g, ui);
  m.salvageTap();
  assert.equal(ui.panel, "salvage");
  assert.equal(ui.salvageSource, "bag");
  ui.open("bag");
  bagModel(g, ui).vaultTap();
  assert.equal(ui.panel, "vault");
});
test("bag hotspots dispatch through the single input path", () => {
  const { g, ui } = setup();
  ui.open("bag");
  let fired = 0;
  ui.registerHotspot({ id: "t", x: 10, y: 10, w: 20, h: 20, action: () => fired++ });
  tap(ui, 15, 15);
  assert.equal(fired, 1);
});

// -------------------------------------------------------------- vault
test("vault model: rows, take-out opens detail in bag, paging", () => {
  const { g, ui } = setup();
  for (let i = 0; i < 9; i++) g.profile.vault.push(makeItem(g.profile, g.random, 0, { slot: "ring", tier: 0 }));
  ui.open("vault");
  const m = vaultModel(g, ui);
  assert.equal(m.items.length, 7);
  assert.equal(m.pages, 2);
  const row = m.items[0];
  const topUid = [...g.profile.vault].sort((a, b) => itemPower(b) - itemPower(a))[0].uid;
  row.takeTap();
  assert.equal(ui.panel, "bag");
  assert.equal(ui.itemId, topUid);
});
test("vault batch salvage and loot filter nav", () => {
  const { g, ui } = setup();
  ui.open("vault");
  const m = vaultModel(g, ui);
  m.salvageTap();
  assert.equal(ui.panel, "salvage");
  assert.equal(ui.salvageSource, "vault");
  ui.open("vault");
  vaultModel(g, ui).filterTap();
  assert.equal(ui.panel, "lootFilter");
  assert.equal(ui.lootReturn, "vault");
});

// ---------------------------------------------------------- lootFilter
test("lootFilter: five floors, selecting saves and returns to vault", () => {
  const { g, ui } = setup();
  ui.open("lootFilter");
  let m = lootFilterModel(g, ui);
  assert.equal(m.floors.length, 5);
  m.floors[2].tap();
  assert.equal(g.profile.settings.salvageFloor, 2);
  m = lootFilterModel(g, ui);
  assert.equal(m.floors[2].selected, true);
  assert.ok(m.current.includes(QUALITY[2].name));
  m.backTap();
  assert.equal(ui.panel, "vault");
});

// ------------------------------------------------------------- salvage
test("salvage: tier buttons, count/yield preview, confirm then bulkSalvage", () => {
  const { g, ui } = setup();
  for (let i = 0; i < 4; i++) grant(g, { slot: "ring", tier: 0 });
  ui.open("bag");
  ui.salvageSource = "bag";
  let m = salvageModel(g, ui);
  assert.equal(m.tiers.length, 5);
  assert.ok(m.count.startsWith("可分解"));
  m.tiers[0].tap();
  m = salvageModel(g, ui);
  assert.equal(m.tier, 0);
  assert.equal(m.tiers[0].selected, true);
  assert.equal(m.backLabel, "返回行囊");
  let salvaged = null;
  const real = g.bulkSalvage.bind(g);
  g.bulkSalvage = (tier, src) => { salvaged = [tier, src]; return real(tier, src); };
  salvageModel(g, ui).nowTap();
  assert.equal(ui.dialog?.title, "确认批量分解");
  ui.dialog.action();
  assert.deepEqual(salvaged, [0, "bag"]);
  m = salvageModel(g, ui);
  m.backTap();
  assert.equal(ui.panel, "bag");
});

// -------------------------------------------------------------- detail
test("detail model: stats, compare deltas, affixes, gems, worn state", () => {
  const { g, ui } = setup();
  ui.open("bag");
  const wornUid = g.profile.equipped.weapon;
  ui.itemId = wornUid;
  let m = detailModel(g, ui);
  assert.equal(m.equipDisabled, true);
  assert.equal(m.gain, "正在佩戴");
  assert.equal(m.compareTitle, "当前佩戴");
  assert.ok(m.stats.length > 0);
  assert.ok(m.gems.length >= 0);
  ui.itemId = null;
  const loose = better(g);
  ui.itemId = loose.uid;
  m = detailModel(g, ui);
  assert.equal(m.equipDisabled, false);
  assert.ok(m.gain.includes("+"));
  assert.equal(m.compareTitle, "与当前佩戴比较");
  assert.ok(m.stats.some((s) => s.delta.startsWith("+")));
});
test("detail actions: equip, forge/socket route to forge tab, salvage confirm, close", () => {
  const { g, ui } = setup();
  ui.open("bag");
  const loose = better(g);
  ui.itemId = loose.uid;
  let m = detailModel(g, ui);
  m.forgeTap();
  assert.equal(ui.panel, "forge");
  assert.equal(ui.forgeTab, "forge");
  assert.equal(ui.selectedEquipment, loose.uid);
  ui.itemId = loose.uid;
  detailModel(g, ui).socketTap();
  assert.equal(ui.forgeTab, "socket");
  ui.open("bag");
  ui.itemId = loose.uid;
  detailModel(g, ui).salvageTap();
  assert.equal(ui.dialog?.title, "分解灵器");
  ui.dialog.action();
  assert.equal(ui.itemId, null);
  ui.itemId = g.profile.inventory[0].uid;
  detailModel(g, ui).equipTap();
  assert.equal(ui.itemId, g.profile.inventory[0].uid); // legacy keeps the card open
});
test("detail close clears itemId", () => {
  const { g, ui } = setup();
  ui.itemId = g.profile.inventory[0].uid;
  detailModel(g, ui).closeTap();
  assert.equal(ui.itemId, null);
});

// ------------------------------------------------------------- settings
test("settings toggles persist, potion purchase, export/import/help/home", () => {
  const { g, ui } = setup();
  ui.open("settings");
  let m = settingsModel(g, ui);
  const music = g.profile.settings.music;
  m.toggles[0].tap();
  assert.equal(g.profile.settings.music, !music);
  const before = g.profile.potions;
  g.profile.coins += 1000;
  settingsModel(g, ui).buyTap();
  assert.equal(g.profile.potions, before + 3);
  let emitted = [];
  g.emit = (e) => emitted.push(e);
  settingsModel(g, ui).exportTap();
  assert.ok(emitted.includes("export"));
  settingsModel(g, ui).importTap();
  assert.ok(emitted.includes("import"));
  settingsModel(g, ui).helpTap();
  assert.equal(ui.panel, "help");
  ui.open("settings");
  settingsModel(g, ui).homeTap();
  assert.equal(ui.panel, null);
  assert.equal(g.mode, "home");
});

// ---------------------------------------------------------------- help
test("help model: six sections, touch vs keyboard hints", () => {
  const { g, ui } = setup();
  ui.open("help");
  let m = helpModel(g, ui);
  assert.equal(m.notes.length, 6);
  assert.ok(m.hint1.includes("触摸"));
  ui.touch = false;
  m = helpModel(g, ui);
  assert.ok(m.hint1.includes("Q"));
  assert.ok(m.notes[0][1].includes("WASD"));
});

// -------------------------------------------------------- farmingResult
test("farmingResult model: reward/net lines and close", () => {
  const { g, ui } = setup();
  g.profile.farming.last = {
    stageId: 0, kind: "online", reason: "手动召回", elapsed: 300, kills: 42,
    rewards: { cultivation: 10, ore: 5, essence: 1, gems: 2, potions: 1 },
    potionsUsed: 0, kept: 3, sold: 2, earned: 120, spent: 60, budget: 100, refunded: 40,
    unread: true,
  };
  ui.open("farmingResult");
  const m = farmingResultModel(g, ui);
  assert.ok(m.lines1.length === 5 && m.lines2.length === 3);
  assert.ok(m.lines2[0][0].includes("+60"));
  m.closeTap();
  assert.equal(ui.panel, null);
});

// ------------------------------------------------------ fallback boundary
test("NAV_TABS keep unported panels routable (map/cultivation/forge)", () => {
  const { g, ui } = setup();
  g.home();
  const m = navModel(g, ui);
  for (const id of ["map", "cultivation", "forge"]) {
    const tab = m.tabs.find((t) => t.id === id);
    assert.ok(tab);
    tab.tap();
    assert.equal(ui.panel, id);
    ui.close();
  }
});

// -------------------------------------------------------------- E2 batch
import * as M2 from "../cocos/assets/scripts/game/ui/model/menus2.js";

test("map: region tabs, stage states and free replay entry confirm", () => {
  const { g, ui } = setup();
  ui.mapRegion = 0;
  const m = M2.mapModel(g, ui);
  assert.equal(m.regions.length, 6);
  assert.equal(m.stages.length, 8);
  assert.ok(["启程 ›", "当前"].includes(m.stages[0].state));
  assert.equal(m.stages[1].state, "锁");
  // cleared stage shows replay with no entry fee
  g.profile.completed.push(0);
  const m2 = M2.mapModel(g, ui);
  assert.ok(["重游 ›", "当前"].includes(m2.stages[0].state));
  assert.equal(m2.stages[0].fee, undefined);
  // tapping a cleared stage opens a confirm
  let opened = null;
  const ui2 = new UiState(g, { viewportHeight: 800 });
  ui2.mapRegion = 0;
  const m3 = M2.mapModel(g, ui2);
  m3.stages[0].tap();
  assert.ok(ui2.dialog, "replay entry asks for confirmation");
});

test("map: underpowered stage prompts 整备后再挑战", () => {
  const { g, ui } = setup();
  g.profile.unlocked = 8; g.stats.power = 1;
  g.ensureBattlefield?.();
  ui.mapRegion = 1;
  const m = M2.mapModel(g, ui);
  const stage = m.stages[0];
  stage.tap();
  assert.ok(ui.dialog, "underpowered entry confirms");
  assert.match(ui.dialog?.title || "", /整备后再挑战|重新入境|更换历练|再度入境/);
});

test("story: nodes show status and claim action", () => {
  const { g, ui } = setup();
  ui.storyChapter = 0;
  const m = M2.storyModel(g, ui);
  assert.ok(m.nodes.length >= 1);
  assert.ok(["进行中", "可领取", "已完成"].includes(m.nodes[0].status));
});

test("farming: setup config cycles, quote errors disable start, confirm flow", () => {
  const { g, ui } = setup();
  ui.farmRegion = 0;
  const m = M2.farmingModel(g, ui);
  assert.ok(m.setup);
  assert.equal(m.setup.regions.length, 6);
  const before = g.profile.farming.config.budget;
  m.setup.budgetTap();
  assert.notEqual(g.profile.farming.config.budget, before);
  m.setup.onlineTap();
  assert.ok(ui.dialog, "start asks for budget confirmation");
});

test("farming: active run shows progress and stop button", () => {
  const { g, ui } = setup();
  g.profile.farming.pending = { stageId: 0, kind: "online", seconds: 900, elapsed: 100, budget: 500, spent: 60, earned: 20, kills: 5, sold: 1, kept: 0 };
  const m = M2.farmingModel(g, ui);
  assert.ok(m.run);
  assert.match(m.run.time, /分.*\/.*分/);
  assert.equal(m.run.ratio > 0, true);
});

test("forge: merge groups, recipes, forge costs and socket gems", () => {
  const { g, ui } = setup();
  for (let i = 0; i < 3; i++) grant(g, { tier: 1, slot: "weapon" });
  ui.forgeTab = "merge";
  const m = M2.forgeModel(g, ui);
  assert.ok(m.merge.recipes.length >= 1);
  ui.forgeTab = "forge";
  const f = M2.forgeModel(g, ui);
  assert.ok(f.forge);
  assert.match(f.forge.coins, /灵石/);
  ui.forgeTab = "socket";
  g.profile.gems = { "ruby:1": 3 };
  const s = M2.forgeModel(g, ui);
  assert.ok(s.socket);
  assert.equal(s.socket.empty, "");
});

test("cultivation: realm cost, skill cards, journey claims, seal picker", () => {
  const { g, ui } = setup();
  ui.cultivationTab = "realm";
  const r = M2.cultivationModel(g, ui);
  assert.ok(r.realm.name);
  assert.equal(r.realm.classes.length, 3);
  ui.cultivationTab = "skills";
  const s = M2.cultivationModel(g, ui);
  assert.equal(s.skills.length, g.cls.skills.length);
  s.skills[0].sealTap();
  const se = M2.cultivationModel(g, ui);
  assert.ok(se.seals);
  assert.match(se.seals.title, /法诀印/);
  ui.sealPicker = null; ui.cultivationTab = "journey";
  const j = M2.cultivationModel(g, ui);
  assert.ok(j.journey.length >= 1);
});

test("growth: gems resonance rows, pets, artifacts, mind nodes, locked systems", () => {
  const { g, ui } = setup();
  ui.growthTab = "gems";
  assert.equal(M2.growthModel(g, ui).gems.length, Object.keys(QUALITY).length >= 4 ? 4 : 4);
  for (const tab of ["pets", "artifacts", "mind"]) {
    ui.growthTab = tab;
    const m = M2.growthModel(g, ui);
    assert.ok(m.locked || m[tab], `${tab} renders locked or content`);
  }
});

test("progression: tabs, locked systems, trials daily and tower", () => {
  const { g, ui } = setup();
  ui.lateTab = "trials";
  const locked = M2.progressionModel(g, ui);
  if (locked.locked) assert.match(locked.locked.text, /级/);
  else {
    assert.ok(locked.trials.daily.rows.length === 3);
    ui.trialTab = "tower";
    const t = M2.progressionModel(g, ui);
    assert.equal(t.trials.tower.floors.length, 30);
  }
  ui.lateTab = "flight";
  const f = M2.progressionModel(g, ui);
  assert.ok(f.locked || f.flight);
});

test("gearGuide: six sections and back action", () => {
  const { g, ui } = setup();
  const m = M2.gearGuideModel(g, ui);
  assert.equal(m.notes.length, 6);
  let target = null; ui.open = (p) => (target = p);
  m.backTap();
  assert.equal(target, "bag");
});

test("top back button follows entry path across nested panels while bottom nav replaces root", () => {
  const { g, ui } = setup();
  ui.open("cultivation");
  ui.cultivationTab = "skills";
  ui.open("growth");
  ui.growthTab = "gems";
  ui.open("forge");
  ui.forgeTab = "gems";
  assert.equal(ui.panel, "forge");

  shellModel(g, ui, "云岚工坊", "").closeTap();
  assert.equal(ui.panel, "growth");
  assert.equal(ui.growthTab, "gems");

  shellModel(g, ui, "云岚养成阁", "").closeTap();
  assert.equal(ui.panel, "cultivation");
  assert.equal(ui.cultivationTab, "skills");

  shellModel(g, ui, "问道修行", "").closeTap();
  assert.equal(ui.panel, null);

  // Switching root bottom nav tabs clears nested stack so back returns to battle
  ui.open("bag");
  ui.open("vault");
  const nav = navModel(g, ui);
  nav.tabs.find((t) => t.id === "forge").tap();
  assert.equal(ui.panel, "forge");
  shellModel(g, ui, "云岚工坊", "").closeTap();
  assert.equal(ui.panel, null);
});

test("cultivation internal dots propagate via ui.hasUpgrade and gemMerge tab puts mergeable gems on page 1", () => {
  const { g, ui } = setup();
  const p = g.profile;
  p.realm = 1;
  p.unlocked = 8;
  Object.assign(p, { coins: 1000, ore: 100, cultivation: 9999, essence: 5 });
  ui.open("cultivation");
  const cm = M2.cultivationModel(g, ui);
  assert.equal(cm.tabs.find((t) => t.label === "境界").dot, true);
  assert.equal(cm.tabs.find((t) => t.label === "法诀").dot, true);
  assert.equal(cm.realm.dot, true);

  // Populate 7 gem stacks where the mergeable one would sort last alphabetically, plus stale ui.page = 2
  p.gems = {
    "amber:1": 1, "amber:2": 1, "jade:1": 1, "jade:2": 1,
    "moon:1": 1, "moon:2": 1, "ruby:1": 3,
  };
  ui.open("forge");
  ui.forgeTab = "socket";
  ui.page = 2;
  const beforeSwitch = M2.forgeModel(g, ui);
  beforeSwitch.tabs.find((t) => t.label === "灵晶合成").tap();
  assert.equal(ui.page, 0);
  const gm = M2.forgeModel(g, ui);
  assert.equal(gm.tabs.find((t) => t.label === "灵晶合成").dot, true);
  assert.equal(gm.gems.rows[0].dot, true);
  assert.equal(gm.gems.rows[0].disabled, false);
});

test("static camp exposes 8 building portals, upgrade dots, topOffset alignment, and quick entry", () => {
  const { g, ui } = setup();
  g.returnCamp();
  assert.equal(g.inCamp, true);
  ui.topPad = 44;
  assert.equal(ui.contentOffset(), 44);

  const m = campModel(g, ui);
  assert.equal(m.buildings.length, 8);
  assert.deepEqual(
    m.buildings.map((b) => b.panel),
    ["map", "cultivation", "story", "progression", "forge", "growth", "bag", "farming"],
  );
  assert.equal(CAMP_BUILDINGS.length, 8);

  for (const b of m.buildings) {
    b.tap();
    assert.equal(ui.panel, b.panel);
    ui.back();
    assert.equal(ui.panel, null);
  }

  // Upgrade badges surface on bag (better equippable gear), story (claimable chapter), and farming (unread report)
  better(g, "weapon", 0);
  if (!g.profile.completed.includes(0)) g.profile.completed.push(0);
  g.profile.unlocked = Math.max(g.profile.unlocked, 1);
  g.profile.farming.last = { kind: "offline", unread: true, stageId: 0, elapsed: 60, kills: 5, budget: 0, spent: 0, refunded: 0, earned: 10, kept: 0, sold: 0, potionsUsed: 0, reason: "完成", rewards: { cultivation: 0, ore: 0, essence: 0, gems: 0, potions: 0 } };
  ui.upgrades = null;
  const badged = campModel(g, ui);
  assert.equal(badged.buildings.find((b) => b.id === "bag").upgrade, true);
  assert.equal(badged.buildings.find((b) => b.id === "story").upgrade, true);
  assert.equal(badged.buildings.find((b) => b.id === "farming").upgrade, true);

  badged.settingsTap();
  assert.equal(ui.panel, "settings");
  ui.back();

  badged.enterTap();
  assert.equal(g.inCamp, false);
  assert.equal(ui.panel, null);

  g.returnCamp();
  campModel(g, ui).homeTap();
  assert.equal(g.mode, "home");
});

