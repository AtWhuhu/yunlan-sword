import { C } from "./ui.js";
import { REALMS } from "./content.js";
import { SLOTS, SLOT_NAMES, QUALITY } from "./equipment.js";
import { range, clamp } from "./world.js";
import { growthLevel } from "./growth.js";

export const BATTLE_CONTROLS = {
  joy: [60, 413, 42],
  dodge: [171, 446, 23],
  potion: [171, 374, 21],
  artifact: [60, 312, 23],
  skills: [
    [274, 440, 27],
    [369, 407, 30],
    [305, 343, 25],
  ],
};

function plate(v, x, y, w, h) {
  const g = v.ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, "#343e58eb");
  g.addColorStop(1, "#1c2943ef");
  v.rect(x, y, w, h, 10, g, "#c3c7e15c");
  v.line(
    { x: x + 13, y: y + 1 },
    { x: x + Math.min(w - 13, 70), y: y + 1 },
    "#e3d9ec66",
  );
}
function number(n) {
  return n >= 100000
    ? `${(n / 10000).toFixed(1)}万`
    : Math.floor(n).toLocaleString("zh-CN");
}

export function drawBattleHud(v) {
  const g = v.game,
    p = g.profile,
    s = g.stats,
    c = v.ctx;
  const shade = c.createLinearGradient(0, 0, 0, 115);
  shade.addColorStop(0, "#141d32fa");
  shade.addColorStop(1, "#25324beb");
  v.rect(0, 0, 432, 107, 0, shade);
  v.line({ x: 0, y: 106 }, { x: 432, y: 106 }, "#c4bdd358");
  v.circle(37, 39, 25, "#3d4663", "#e1cfd780", 2);
  c.save();
  c.beginPath();
  c.arc(37, 39, 22, 0, Math.PI * 2);
  c.clip();
  if (v.assets.cloudwakeHeroes?.width) {
    const i = Math.floor(g.cls.hero / 4);
    c.drawImage(
      v.assets.cloudwakeHeroes,
      i * 512 + 86,
      80,
      340,
      340,
      10,
      12,
      54,
      54,
    );
  } else v.atlas("heroes", g.cls.hero, 4, 256, 320, 37, 62, 54);
  c.restore();
  v.text(
    `${g.cls.name} · ${REALMS[p.realm]}`,
    74,
    23,
    12,
    C.ink,
    "left",
    "600",
  );
  v.text(`武力 ${number(s.power)}`, 74, 44, 17, C.gold, "left", "600");
  v.bar(74, 60, 226, 10, g.player.hp / s.hp, "#eaa59e", "#11192dcc");
  v.text(
    `${Math.ceil(g.player.hp)} / ${s.hp}`,
    187,
    65,
    8,
    "#fff5ef",
    "center",
    "600",
  );
  v.bar(312, 60, 100, 10, g.player.stamina / s.stamina, "#a7bce9", "#11192dcc");
  v.text(
    `体力 ${Math.floor(g.player.stamina)}`,
    362,
    65,
    8,
    "#eff0ff",
    "center",
  );
  [
    ["coins", "灵石", p.coins],
    ["forge", "玄铁", p.ore],
    ["mind", "修为", p.cultivation],
  ].forEach(([icon, label, n], i) => {
    const x = 15 + i * 137;
    v.rect(x, 80, 127, 20, 10, "#151f37a8", "#b7bbd528");
    v.gearIcon(icon, x + 12, 90, 18);
    v.text(`${label} ${number(n)}`, x + 27, 90, 10, i === 0 ? C.gold : C.muted);
  });
  v.button("pause", "Ⅱ", 377, 13, 36, 29, () => g.pause(), "secondary");
  v.button(
    "recall",
    "归宗",
    310,
    13,
    60,
    29,
    () =>
      v.confirm("返回宗门", "保留已拾取的装备与材料，当前历练需重试。", () =>
        g.returnCamp(),
      ),
    "secondary",
  );
  const o = g.objective(),
    boss = g.enemies.find((e) => e.boss);
  plate(v, 14, 117, 282, 67);
  v.text(o.title, 26, 133, 13, C.gold, "left", "600");
  v.wrap(o.detail, 26, 153, 256, 10, C.ink, 14);
  v.bar(26, 176, 256, 3, o.ratio, "#c2b4ef");
  if (!g.inCamp)
    v.hotspot("questinfo", 14, 117, 282, 67, () => {
      if (g.mission.finished) g.mode = "victory";
      else if (g.mission.challenge) {
        v.lateTab = "trials";
        v.open("progression");
      } else v.open("map");
    });
  v.minimap();
  if (g.mission.finished) {
    v.button(
      "reopenVictory",
      "查看历练捷报 ›",
      15,
      195,
      184,
      28,
      () => {
        g.mode = "victory";
      },
      "secondary",
    );
  } else if (!g.inCamp && o.target && !boss) {
    v.button(
      "navigate",
      g.moveTarget ? "正在引路 · 摇杆可取消" : "前往当前目标 ›",
      15,
      195,
      184,
      28,
      () => {
        const point = o.waypoint || o.target;
        g.moveTo(point.x, point.y);
      },
      "secondary",
    );
  }
  if (g.drops.length && !boss)
    v.button(
      "gather",
      `聚拢掉落 · ${g.drops.length}`,
      68,
      230,
      151,
      27,
      () => g.gather(),
      "secondary",
    );
  if (boss) {
    plate(v, 85, 193, 262, 31);
    v.text(
      `${g.region.boss}${boss.phase === 2 ? " · 激荡" : ""}`,
      216,
      203,
      10,
      C.gold,
      "center",
    );
    v.bar(97, 216, 238, 5, boss.hp / boss.maxHP, "#e5a29a");
  } else if (!g.inCamp && !g.mission.finished) {
    v.text(
      g.mission.challenge ? "宗门演武庭 · 限次材料" : g.world.layout.rule,
      75,
      278,
      10,
      "#ebe1f1",
    );
  }
  if (g.combo >= 6) {
    v.text(`${g.combo}`, 229, 199, 20, "#ffe1cd", "left", "700");
    v.text("连斩", 231, 217, 8, C.gold);
  }
  const waypoint = o.waypoint || o.target;
  if (waypoint && range(waypoint, g.player) > 120) {
    const direction =
      g.moveTarget && g.moveRoute?.length ? g.moveRoute[0] : waypoint;
    const target = v.pos(direction.x, direction.y),
      hero = v.pos(g.player.x, g.player.y),
      a = Math.atan2(target.y - hero.y, target.x - hero.x),
      x = clamp(target.x, 39, 393),
      y = clamp(target.y, 275, 467);
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.beginPath();
    c.moveTo(12, 0);
    c.lineTo(-6, -7);
    c.lineTo(-3, 0);
    c.lineTo(-6, 7);
    c.closePath();
    c.fillStyle = C.gold;
    c.fill();
    c.restore();
    v.text(
      `${waypoint !== o.target ? "守卫" : "目标"}约${Math.ceil(range(waypoint, g.player) / 40)}步`,
      x,
      y + 19,
      9,
      C.gold,
      "center",
    );
  }
  drawSideEntries(v);
  v.controls();
  drawBattleEquipment(v);
}

export function drawBattleEquipment(v) {
  const p = v.game.profile,
    open = v.battleGearOpen !== false,
    top = open ? 483 : 634;
  const bg = v.ctx.createLinearGradient(0, top, 0, 744);
  bg.addColorStop(0, "#303952fb");
  bg.addColorStop(1, "#19253cfc");
  v.rect(0, top, 432, 744 - top, 0, bg, "#c4bddc88");
  v.hotspot("battleDockShield", 0, top, 432, 744 - top, () => {});
  v.text(
    open ? "随身灵器  /  最近拾获" : "灵器已收起 · 展开查看装备",
    17,
    top + 17,
    11,
    C.silver || C.muted,
  );
  v.button(
    "battleGearToggle",
    open ? "收起 ▾" : "展开 ▴",
    337,
    top + 5,
    78,
    25,
    () => {
      v.battleGearOpen = !open;
    },
    "secondary",
  );
  if (open) {
    const recent = p.inventory
      .filter((a) => !Object.values(p.equipped).includes(a.uid))
      .slice(-6)
      .reverse();
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < 6; i++) {
        const slot = SLOTS[i],
          item = row
            ? recent[i]
            : p.inventory.find((a) => a.uid === p.equipped[slot]),
          x = 16 + i * 68,
          y = 519 + row * 57,
          q = item ? QUALITY[item.tier].color : "#838ba7";
        v.rect(x, y, 61, 51, 7, item ? q + "28" : "#171f363b", q + "a0");
        v.rect(x + 3, y + 3, 55, 45, 5, null, q + "25");
        if (item) v.gearIcon(item.slot, x + 30.5, y + 22, 38, q);
        else if (!row) v.gearIcon(slot, x + 30.5, y + 22, 32, q);
        else v.text("待拾获", x + 30.5, y + 25, 9, C.muted, "center");
        if (item || !row) {
          v.rect(x + 2, y + 37, 57, 12, 3, "#121d32df");
          v.text(
            row ? `${item.level}阶 · 新` : SLOT_NAMES[slot],
            x + 30.5,
            y + 43,
            8,
            item ? C.ink : C.muted,
            "center",
          );
        }
        if (item?.forge)
          v.text(`+${item.forge}`, x + 56, y + 7, 8, C.gold, "right");
        v.hotspot(
          row ? `battleLoot${item?.uid || i}` : `battleGear${slot}`,
          x,
          y,
          61,
          51,
          () => {
            v.open("bag");
            if (item) v.itemId = item.uid;
          },
        );
      }
  }
  const systems = [
    ["gems", "灵晶", "crystal", 3, "growth"],
    ["pets", "灵宠", "pet", 4, "growth"],
    ["artifacts", "法宝", "orbit", 6, "growth"],
    ["flight", "飞剑", "flight", 10, "progression"],
    ["mind", "心法", "mind", 8, "growth"],
    ["sets", "铭套", "robe", 16, "progression"],
    ["meridians", "经脉", "story", 20, "progression"],
  ];
  const level = growthLevel(p);
  v.line({ x: 16, y: 653 }, { x: 416, y: 653 }, "#c4bddc40");
  systems.forEach(([id, label, icon, need, panel], i) => {
    const x = 39 + i * 59,
      locked = level < need;
    v.circle(x, 683, 22, "#1e2a43", "#d0c2da80", 1.2);
    v.gearIcon(icon, x, 682, 32);
    v.text(label, x, 714, 10, locked ? C.muted : C.ink, "center");
    if (locked) v.text(`${need}级`, x, 730, 8, "#979eb6", "center");
    v.hotspot(`battleSystem${id}`, x - 27, 659, 54, 77, () => {
      if (panel === "growth") v.growthTab = id;
      else v.lateTab = id;
      v.open(panel);
    });
  });
}

function drawSideEntries(v) {
  const entries = [
    ["battleStory", "主线", "story", 29, 247, () => v.open("story")],
    ["battleGrowth", "养成", "pet", 402, 251, () => v.open("growth")],
    ["battleFarm", "挂机", "coins", 402, 312, () => v.open("farming")],
  ];
  for (const [id, label, icon, x, y, action] of entries) {
    v.circle(x, y, 19, "#23304cbd", "#dbc7db8c");
    v.gearIcon(icon, x, y, 29);
    v.text(label, x, y + 27, 9, "#f4eaf4", "center", "600");
    v.hotspot(id, x - 23, y - 21, 46, 55, action);
  }
}
