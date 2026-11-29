import test from "node:test";
import assert from "node:assert/strict";
import { Game, STAGES } from "../src/engine.js";
import { View } from "../src/render.js";
import { AudioMixer } from "../src/audio.js";
import { makeItem } from "../src/equipment.js";
import { seeded } from "../src/world.js";
import { recoveryOptions } from "../src/recovery.js";
import { isUnderpowered, recommendedPower } from "../src/combat-balance.js";
import { C } from "../src/ui.js";
import { GROUND } from "../src/space.js";
export function mockCanvas() {
  const texts = [],
    gradient = { addColorStop() {} },
    ctx = new Proxy(
      {
        globalAlpha: 1,
        measureText: (s) => ({ width: String(s).length * 7 }),
        fillText: (s) => texts.push(String(s)),
      },
      {
        get: (obj, key) =>
          key in obj
            ? obj[key]
            : String(key).startsWith("create")
              ? () => gradient
              : () => {},
        set: (obj, key, value) => ((obj[key] = value), true),
      },
    );
  return { canvas: { getContext: () => ctx }, texts };
}
function setup() {
  const g = new Game(null, seeded(12)),
    mock = mockCanvas(),
    assets = Object.fromEntries(
      ["arena", "actors", "heroes", "props", "bosses", "terrain"].map((key) => [
        key,
        { width: 1024, height: 1024 },
      ]),
    ),
    v = new View(mock.canvas, g, assets);
  return { g, v, ...mock };
}
test("a realm upgrade dots the home entry, realm tab and action, then clears after spending", () => {
  const { g, v } = setup();
  g.start();
  g.home();
  Object.assign(g.profile, { cultivation: 280, coins: 200, essence: 1 });
  const dots = [];
  v.upgradeDot = (x, y) => dots.push([x, y]);
  const badge = (id) => {
    const { x, y, w } = v.buttons.find((button) => button.id === id);
    return dots.some(([dx, dy]) => dx === x + w - 8 && dy === y + 7);
  };
  v.draw();
  assert.equal(badge("navcultivation"), true);
  const nav = v.buttons.find((button) => button.id === "navcultivation");
  v.click(nav.x + 5, nav.y + 5);
  dots.length = 0;
  v.draw();
  assert.equal(badge("tabrealm"), true);
  assert.equal(badge("breakthrough"), true);
  v.click(260, 402);
  dots.length = 0;
  v.draw();
  assert.equal(g.profile.realm, 1);
  assert.equal(badge("tabrealm"), false);
  assert.equal(badge("breakthrough"), false);
});
test("the death page previews and applies all four upgrades without reviving the hero", () => {
  for (const action of ["forge", "merge", "breakthrough", "equip"]) {
    const { g, v, texts } = setup();
    g.start();
    Object.assign(g.profile, { coins: 1000, ore: 50, cultivation: 500, essence: 2 });
    for (let i = 0; i < 3; i++)
      g.profile.inventory.push(makeItem(g.profile, seeded(2+i), 0, { tier: 0, slot: "ring" }));
    g.mode = "dead";
    g.player.hp = 0;
    const snapshot = JSON.stringify(g.profile), before = g.stats.power;
    const option = recoveryOptions(g.profile)[action];
    assert.equal(JSON.stringify(g.profile), snapshot);
    assert.ok(option.gain > 0, action);
    v.draw();
    const button = v.buttons.find(b => b.id === `recover${action}`);
    assert.equal(button.disabled, false);
    assert.ok(texts.some(t => t.endsWith(`武力 +${option.gain}`)));
    v.click(button.x+5,button.y+5);
    assert.equal(g.stats.power - before, option.gain, action);
    assert.equal(g.mode, "dead");
    assert.equal(g.player.hp, 0);
    assert.equal(g.profile.checkpoint.dead, true);
    if (action === "merge") assert.equal(g.profile.inventory.find(i=>i.uid===g.profile.equipped.ring).tier, 1);
  }
});
test("locked map cards stay locked and unlocked stages below their recommendation are marked", () => {
  const { g, v, texts } = setup();
  g.start();
  g.stats.power = 349;
  assert.equal(isUnderpowered(349, STAGES[1]), true);
  assert.equal(isUnderpowered(350, STAGES[1]), false);
  v.open("map");
  v.draw();
  assert.equal(texts.some(t => t.includes("武力不足")), false);
  g.profile.unlocked = 1;
  v.draw();
  assert.ok(texts.includes("建议武力 350 · 武力不足"));
  assert.ok(texts.includes("完成前一道历练后解锁"));
});
test("typical early progression leaves only the first boss marked on the map", () => {
  const { g, v, texts } = setup();
  g.start();
  const arrivalPower = [373, 460, 650, 899, 899, 914, 1188, 1188];
  for (const [index, power] of arrivalPower.slice(0, -1).entries())
    assert.equal(isUnderpowered(power, STAGES[index]), false, STAGES[index].title);
  Object.assign(g.profile, { unlocked: 7, completed: [0, 1, 2, 3, 4, 5, 6] });
  g.stats.power = arrivalPower[7];
  v.open("map");
  v.draw();
  assert.deepEqual(texts.filter(t => t.includes("武力不足")), ["建议武力 1500 · 武力不足"]);
  const bossGap = recommendedPower(STAGES[7]) / g.stats.power - 1;
  assert.ok(bossGap >= .25 && bossGap <= .30);
  assert.equal(isUnderpowered(800, STAGES[6], true), false);
  assert.equal(isUnderpowered(500, STAGES[6], true), true);
});
test("boss warning has a separate portrait HUD row and the remaining guard takes priority", () => {
  const { g, v, texts } = setup();
  g.start();
  g.profile.unlocked = 7;
  g.enter(7);
  v.viewportHeight = 935;
  const boss = g.spawn({ boss: true, x: g.player.x + 200, y: g.player.y });
  const guard = g.spawn({ elite: true, guardFor: boss.id, x: g.player.x + 175, y: g.player.y - 100 });
  g.bossAbility(boss);
  const warning = [];
  const original = v.text.bind(v);
  v.text = (name, x, y, ...args) => {
    if (name.startsWith("首领蓄势")) warning.push(y);
    original(name,x,y,...args);
  };
  v.draw();
  assert.ok(texts.includes("护阵未破 · 先斩护阵使 1 名"));
  assert.ok(warning.every(y => y > 228 && y < 285) && warning.length === 1);
  assert.equal(g.objective().waypoint, guard);
  guard.hp = 0;
  assert.equal(g.objective().waypoint, boss);
});
test("home requires all art and can recover a failed load without starting", () => {
  const { g, v } = setup();
  delete v.assets.heroes;
  v.assets.error = true;
  let retries = 0;
  v.assets.retry = () => retries++;
  v.draw();
  const start = v.buttons.find((b) => b.id === "start");
  assert.equal(start.disabled, true);
  v.click(200, 655);
  assert.equal(g.mode, "home");
  const retry = v.buttons.find((b) => b.id === "retryAssets");
  v.click(retry.x + 5, retry.y + 5);
  assert.equal(retries, 1);
});
test("the skill panel highlights only requirements that are in short supply", () => {
  const { g, v } = setup();
  g.start();
  Object.assign(g.profile, { realm: 1, cultivation: 0, coins: 999, essence: 0 });
  v.open("cultivation");
  v.cultivationTab = "skills";
  const materials = new Map();
  const text = v.text.bind(v);
  v.text = (label, x, y, size, color, ...args) => {
    if (y === 663) materials.set(label, color);
    text(label, x, y, size, color, ...args);
  };
  v.draw();
  assert.equal(materials.get("修为 0/480"), C.red);
  assert.equal(materials.get("灵石 999/60"), C.muted);
  assert.equal(materials.get("灵脉核心 0/1"), C.red);
});
test("the map distinguishes retrying the current stage from switching, including after death", () => {
  const { g, v } = setup();
  g.start();
  g.profile.unlocked = 2;
  g.enter(2);
  g.mission.time = 9;
  v.open("map");
  const click = (id) => {
    v.draw();
    const { x, y } = v.buttons.find((b) => b.id === id);
    v.click(x + 5, y + 5);
  };
  click("stage0");
  assert.equal(v.dialog.title, "更换历练");
  click("confirmNo");
  click("stage2");
  assert.equal(v.dialog.title, "重试本关");
  assert.match(v.dialog.message, /当前目标进度将重置/);
  click("confirmNo");
  g.player.invincible = 0;
  g.hurt(1e9);
  click("stage2");
  assert.equal(v.dialog.title, "重试本关");
  assert.match(v.dialog.message, /已开启的古匣和地上掉落保留/);
  click("confirmNo");
  g.profile.completed = [0, 1, 2];
  click("stage2");
  assert.match(v.dialog.message, /入境\d+灵石/);
});
test("each inventory, crafting, skill and map panel renders usable on-canvas controls", () => {
  const { g, v } = setup();
  g.start();
  g.profile.gems = { "ruby:1": 3, "jade:2": 2 };
  for (let i = 0; i < 3; i++)
    g.profile.inventory.push(
      makeItem(g.profile, seeded(i), 0, { tier: 0, slot: "ring" }),
    );
  for (const panel of [
    "bag",
    "vault",
    "lootFilter",
    "salvage",
    "map",
    "forge",
    "cultivation",
    "settings",
    "help",
  ]) {
    v.open(panel);
    const state = g.mission.time;
    g.update(0.05);
    assert.equal(g.mission.time, state);
    v.draw();
    assert.ok(
      v.buttons.some((b) => b.id === "closePanel"),
      `${panel} renders its close control`,
    );
    assert.ok(
      !v.buttons.some((b) => b.id === "skill0"),
      "hidden battle buttons are not active under a panel",
    );
    for (const b of v.buttons)
      assert.ok(
        b.x >= 0 && b.y >= 0 && b.x + b.w <= 432.01 && b.y + b.h <= 800.01,
        `${panel} ${b.id} is in bounds`,
      );
    v.close();
  }
  v.open("forge");
  for (const tab of ["merge", "forge", "socket", "gems"]) {
    v.forgeTab = tab;
    assert.doesNotThrow(() => v.draw());
  }
  v.open("cultivation");
  for (const tab of ["realm", "skills", "journey"]) {
    v.cultivationTab = tab;
    assert.doesNotThrow(() => v.draw());
  }
  v.open("bag");
  v.itemId = g.profile.inventory[0].uid;
  v.draw();
  assert.ok(v.buttons.some((b) => b.id === "forgeDetail"));
  assert.ok(!v.buttons.some((b) => b.id === "equipBest"));
  v.itemId = null;
  v.draw();
  assert.ok(v.buttons.some((b) => b.id === "gearGuide"));
  v.open("gearGuide");
  assert.doesNotThrow(() => v.draw());
  assert.ok(v.buttons.some((b) => b.id === "guideBack"));
  v.viewportHeight = 800;
  v.draw();
  const back = v.buttons.find((b) => b.id === "guideBack");
  assert.ok(back.y + back.h <= 800 - v.contentOffset() - 56);
  assert.ok(v.guideTextBottom <= back.y);
});
test("the battle equip and socket confirmation show deltas and apply only on tap", () => {
  const { g, v, texts } = setup();
  g.start();
  v.viewportHeight = 934;
  const p = g.profile;
  const weapon = makeItem(p, seeded(8), 0, { slot: "weapon", tier: 2, level: 2 });
  g.drop(0, 0, "item", { item: weapon });
  g.pickup(g.drops.at(-1));
  const gain = g.quickEquipOffer().gain;
  const tap = (id) => {
    const button = v.buttons.find((b) => b.id === id);
    assert.ok(button && !button.disabled);
    v.click(button.x + button.w / 2, button.y + button.h / 2);
    v.draw();
  };
  v.draw();
  assert.ok(texts.includes(`装备 +${gain}`));
  assert.notEqual(p.equipped.weapon, weapon.uid);
  tap("quickEquip");
  assert.equal(p.equipped.weapon, weapon.uid);
  assert.ok(!v.buttons.some((b) => b.id === "quickEquip"));
  p.gems["ruby:1"] = 1;
  v.open("forge");
  v.forgeTab = "socket";
  v.draw();
  const { before, after } = g.previewSocket(weapon.uid, "ruby:1");
  tap("socketNow");
  assert.match(v.dialog.message, new RegExp(`角色武力 ${before} → ${after}（\\+${after - before}）`));
  assert.deepEqual(weapon.gems, []);
  tap("confirmNo");
  assert.equal(p.gems["ruby:1"], 1);
  tap("socketNow");
  tap("confirmYes");
  assert.deepEqual(weapon.gems, ["ruby:1"]);
  assert.equal(g.stats.power, after);
});
test("multitouch movement stays held while another finger casts or releases a skill", () => {
  const { g, v } = setup();
  g.start();
  v.battleSkillsOpen=true;
  v.draw();
  v.pointerDown(1, 60, 413);
  v.pointerMove(1, 100, 413);
  const dx = g.move.x;
  assert.ok(dx > 0.5);
  const skill=v.buttons.find(b=>b.id==="skill0");
  v.pointerDown(2, skill.x+skill.w/2, skill.y+skill.h/2);
  assert.ok(g.cooldowns[0] > 0);
  v.pointerUp(2);
  assert.equal(g.move.x, dx);
  v.pointerUp(1);
  assert.equal(g.move.x, 0);
  v.pointerDown(1, 60, 413);
  v.pointerMove(1, 100, 413);
  v.open("bag");
  assert.equal(g.move.x, 0);
  assert.equal(v.joystick, null);
  assert.equal(g.uiPaused, true);
});
test("battle drag reaches full speed on a short pull and steers back before crossing the start point", () => {
  const { g, v } = setup();
  g.start();
  v.touch = true;
  v.draw();
  v.pointerDown(1, 60, 413);
  v.pointerMove(1, 62, 413);
  assert.equal(g.move.x, 0, "tap jitter does not start movement");
  v.pointerMove(1, 64, 417);
  assert.ok(Math.abs(Math.hypot(g.move.x, g.move.y) - 1) < 1e-9);
  assert.ok(Math.abs(g.move.x * GROUND.sx - g.move.y * GROUND.sy) < 1e-9);
  const before = g.player.x;
  g.update(1 / 60);
  assert.ok(g.player.x > before + 1, "the next game frame responds to a small diagonal pull");
  v.pointerMove(1, 100, 413);
  v.pointerMove(1, 92, 413);
  assert.ok(g.move.x < -0.9, "small reversal steers left without crossing the initial touch");
  g.update(1 / 60);
  assert.ok(g.player.x < before);
  v.pointerCancel(1);
  assert.deepEqual(g.move, { x: 0, y: 0 });
  assert.equal(g.moveTarget, null);
});
test("confirmation shields the underlying screen and cancel restores its pause state", () => {
  const { g, v } = setup();
  g.start();
  v.open("bag");
  let accepted = 0;
  v.confirm("确认", "测试事务", () => accepted++);
  v.draw();
  assert.deepEqual(
    v.buttons.map((b) => b.id),
    ["confirmYes", "confirmNo"],
  );
  v.click(100, 474);
  assert.equal(accepted, 0);
  assert.equal(g.uiPaused, true);
  v.close();
  assert.equal(g.uiPaused, false);
});
test("the left-edge objective marker does not overlap a map hotspot or interrupt movement", () => {
  const { g, v } = setup();
  g.start();
  g.profile.unlocked = 2;
  g.enter(2);
  v.touch = true;
  v.draw();
  v.pointerDown(17, 39, 325);
  v.pointerUp(17);
  assert.equal(v.panel, null);
  assert.equal(g.uiPaused, false);
  assert.ok(g.moveTarget, "battlefield tap remains a movement command");
});
test("music follows scene and mute settings, uses real loops, and stops in background", () => {
  const sounds = [],
    settings = { music: true, sound: true },
    create = () => {
      const a = {
        played: 0,
        paused: 0,
        play() {
          this.played++;
        },
        pause() {
          this.paused++;
        },
      };
      sounds.push(a);
      return a;
    };
  const mixer = new AudioMixer(create, () => settings);
  mixer.unlock();
  assert.equal(sounds[0].loop, true);
  assert.ok(sounds[0].src.endsWith("music-camp.mp3"));
  mixer.scene("forest");
  assert.ok(sounds[0].src.endsWith("music-forest.mp3"));
  mixer.event({ type: "skill" });
  assert.equal(sounds.length, 2);
  settings.music = false;
  mixer.sync();
  assert.ok(sounds[0].paused > 0);
  settings.sound = false;
  mixer.event({ type: "hurt" });
  assert.equal(sounds.length, 2);
  mixer.suspend();
  const plays = sounds[0].played;
  mixer.scene("boss");
  assert.equal(sounds[0].played, plays);
  settings.music = true;
  mixer.resume();
  assert.ok(sounds[0].src.endsWith("music-boss.mp3"));
});
