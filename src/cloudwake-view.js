import { W, H, CLASSES, REALMS, STAGES } from "./content.js";
import {
  SLOTS,
  QUALITY,
  SLOT_NAMES,
  itemPower,
  equipped,
  statText,
  levelText,
  quickMergeEquipment,
} from "./equipment.js";
import { growthLevel } from "./growth.js";
import { STORY_CHAPTERS, nextStoryNode, storyStatus } from "./story.js";
import { clamp } from "./world.js";
import { drawHubBackdrop } from "./atmosphere.js";
import { drawItemIcon, drawSpriteOutline, qualityFrame } from "./item-effects.js";

// Shared original art direction, approved for the full interface.
const P = {
  ink: "#f3eff8",
  muted: "#b0b2cb",
  silver: "#c8cbe4",
  coral: "#ee9b88",
  deep: "#171e34",
  line: "#aeb3d23b",
  violet: "#b9a6ed",
};
const ICONS = {
  weapon: 0,
  sword: 0,
  robe: 1,
  crown: 2,
  boots: 3,
  ring: 4,
  charm: 5,
  coins: 6,
  crystal: 7,
  flight: 8,
  pet: 9,
  mind: 10,
  forge: 11,
  story: 12,
  potion: 13,
  map: 14,
  orbit: 15,
  home: 14,
};
const QUALITY_COLORS = QUALITY.map(q=>q.color);

function gradient(v, x, y, h, top, bottom) {
  const g = v.ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  return g;
}
function heading(v, value, x, y, size = 24, color = P.ink, align = "left") {
  const c = v.ctx;
  c.save();
  const family = v.assets.headingFont
    ? JSON.stringify(v.assets.headingFont)
    : '"Cloudwake Serif"';
  c.font = `600 ${size}px ${family}, "Songti SC", "Yunlan Sans", serif`;
  c.fillStyle = color;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.fillText(String(value), x, y);
  c.restore();
}
function diamond(v, x, y, size, color = P.silver) {
  const c = v.ctx;
  c.beginPath();
  c.moveTo(x, y - size);
  c.lineTo(x + size, y);
  c.lineTo(x, y + size);
  c.lineTo(x - size, y);
  c.closePath();
  c.fillStyle = color;
  c.fill();
}
function rule(v, y, x = 24, w = 384) {
  v.line({ x, y }, { x: x + w, y }, P.line);
  diamond(v, x, y, 2.5);
  diamond(v, x + w, y, 2.5);
}
function plate(v, x, y, w, h, accent = false) {
  v.rect(x, y + 3, w, h, 9, "#0b102455");
  v.rect(
    x,
    y,
    w,
    h,
    9,
    gradient(v, x, y, h, accent ? "#45415cfa" : "#30374ff2", "#1d263df5"),
    accent ? "#b9a8c882" : "#abb3d24d",
  );
  v.rect(x + 3, y + 3, w - 6, h - 6, 7, null, "#f5eff70c");
  v.line(
    { x: x + 12, y: y + 1 },
    { x: x + Math.min(w - 12, 58), y: y + 1 },
    "#e2dce97a",
  );
}
function button(
  v,
  id,
  label,
  x,
  y,
  w,
  h,
  action,
  primary = false,
  disabled = false,
) {
  const c = v.ctx;
  c.save();
  if (disabled) c.globalAlpha *= 0.4;
  const a = primary ? "#efb09b" : "#414a66",
    b = primary ? "#bf766e" : "#28344e";
  v.rect(x, y + 3, w, h, 7, "#0c14234d");
  v.rect(
    x,
    y,
    w,
    h,
    7,
    gradient(v, x, y, h, a, b),
    primary ? "#ffe1c4a8" : "#b5bdd15c",
  );
  v.rect(
    x + 3,
    y + 3,
    w - 6,
    h - 6,
    5,
    null,
    primary ? "#fff0d445" : "#fff0ff0d",
  );
  if (primary) {
    diamond(v, x + 14, y + h / 2, 2.5, "#6b454c");
    diamond(v, x + w - 14, y + h / 2, 2.5, "#6b454c");
  }
  v.text(
    label,
    x + w / 2,
    y + h / 2,
    h > 42 ? 17 : 12,
    primary ? "#382a38" : P.ink,
    "center",
    "600",
  );
  c.restore();
  v.hotspot(id, x, y, w, h, action, disabled);
}
function artIcon(v, slot, x, y, size = 40, alpha = 1) {
  const img = v.assets.cloudwakeIcons,
    c = v.ctx,
    index = ICONS[slot] ?? 15;
  if (!img?.width) {
    v.gearIcon(slot, x, y, size, P.silver);
    return;
  }
  c.save();
  c.globalAlpha *= alpha;
  c.drawImage(
    img,
    (index % 4) * 256,
    Math.floor(index / 4) * 256,
    256,
    256,
    x - size / 2,
    y - size / 2,
    size,
    size,
  );
  c.restore();
}
function hero(v, x, y, height, alpha = 1, cls = v.game.cls) {
  if (v.assets.cloudwakeHeroes?.width) {
    if(v.assets.portraitMotion?.draw(v.ctx,v.assets.cloudwakeHeroes,Math.floor(cls.hero/4),x,y,height,v.game.visualTime||0,alpha))return;
    v.atlas(
      "cloudwakeHeroes",
      Math.floor(cls.hero / 4),
      3,
      512,
      1024,
      x,
      y,
      height,
      false,
      alpha,
    );
  } else v.atlas("heroes", cls.hero, 4, 256, 320, x, y, height, false, alpha);
}
function imageCover(v, image, x, y, w, h) {
  if (!image?.width) return;
  const scale = Math.max(w / image.width, h / image.height);
  v.ctx.drawImage(
    image,
    x + (w - image.width * scale) / 2,
    y + (h - image.height * scale) / 2,
    image.width * scale,
    image.height * scale,
  );
}
function homeBackdrop(v) {
  drawHubBackdrop(v);
}
function currency(v, p, x, y) {
  v.rect(x, y, 112, 28, 14, "#1a223ac9", "#c1bfd447");
  artIcon(v, "coins", x + 16, y + 14, 28);
  v.text(
    p.coins.toLocaleString("zh-CN"),
    x + 99,
    y + 14,
    13,
    P.ink,
    "right",
    "600",
  );
}

export function drawCloudwakeHome(v) {
  const g = v.game,
    p = g.profile;
  homeBackdrop(v);
  heading(v, "云岚剑记", 23, 38, 30);
  v.line({ x: 24, y: 64 }, { x: 136, y: 64 }, "#d7c7dd70");
  v.text("山 海 未 尽 · 一 剑 又 一 程", 25, 82, 10, "#e5d8e6");
  if (p) {
    currency(v, p, 258, 25);
    v.text(`${g.cls.name} · ${REALMS[p.realm]}`, 25, 116, 13, P.silver);
    v.text("武力", 25, 146, 10, "#e1d4e1");
    heading(v, g.stats.power.toLocaleString("zh-CN"), 62, 146, 28, "#ffd1ba");
    v.text(`历练 ${growthLevel(p)} 级`, 370, 75, 11, P.silver, "right");
    v.hotspot("homeSettings", 380, 22, 36, 36, () => v.open("settings"));
    v.circle(398, 40, 12, "#20283bc9", "#c8cbe488");
    for (let i = -1; i <= 1; i++) v.circle(398 + i * 5, 40, 1.2, P.silver);
  } else {
    v.text("择 道 入 山", 373, 43, 11, P.silver, "right");
    v.text("原创六境 · 自由修行", 25, 120, 12, "#e4dfe8");
  }

  // Sparse silver marks are ornamental; no timers or unearned reward badges.
  v.line({ x: 36, y: 211 }, { x: 36, y: 299 }, "#ede2ee7a");
  diamond(v, 36, 202, 4, "#f0dbe6");
  [..."听云台"].forEach((ch, i) =>
    heading(v, ch, 36, 231 + i * 22, 17, "#f6ebee", "center"),
  );
  v.text("宗门", 36, 318, 10, "#e5d9e8", "center");
  const clock = g.visualTime || 0;
  v.ellipse(230, 503, 53, 14, "#20233b42");
  v.ellipse(230, 501, 38, 8, "#ecddf01a", "#ebe1ef55");
  hero(v, 231, 508, 310);
  for (let i = 0; i < 8; i++) {
    const t = clock * 0.15 + i * 2.399;
    const a = 0.18 + (Math.sin(clock + i) + 1) * 0.12;
    v.ctx.save();
    v.ctx.globalAlpha = a;
    diamond(
      v,
      224 + Math.sin(t) * (70 + i * 9),
      287 + ((((i * 43 - clock * 8) % 191) + 191) % 191),
      1.5,
      "#f8d0bd",
    );
    v.ctx.restore();
  }
  v.text(g.cls.title, 231, 522, 12, "#f5e3e7", "center", "600");

  if (p) {
    const node = nextStoryNode(p);
    plate(v, 20, 548, 392, 60, true);
    artIcon(v, "story", 51, 577, 43);
    v.text(
      `主线 · ${STORY_CHAPTERS[node.region].title}`,
      81,
      568,
      14,
      P.ink,
      "left",
      "600",
    );
    const stage = STAGES[node.stage];
    v.text(
      storyStatus(p, node) === "ready"
        ? "一段山海已落笔 · 前往领赏"
        : `${node.title} · ${stage.name}`,
      81,
      591,
      10,
      P.muted,
    );
    v.text("›", 393, 577, 27, P.coral, "center");
    v.hotspot("homeStory", 20, 548, 392, 60, () => v.open("story"));
    const systems = [
      ["growth", "养成阁", "灵晶与灵宠", "pet"],
      ["progression", "进阶阁", "飞剑与经脉", "flight"],
      ["farming", "巡猎挂机", "在线 / 离线", "mind"],
    ];
    systems.forEach(([id, label, sub, icon], i) => {
      const x = 20 + i * 133;
      plate(v, x, 621, 126, 53);
      artIcon(v, icon, x + 25, 647, 41);
      v.text(label, x + 48, 639, 12, P.ink, "left", "600");
      v.text(sub, x + 48, 658, 9, P.muted);
      v.hotspot(`home${id}`, x, 621, 126, 53, () => v.open(id));
    });
  } else {
    heading(v, "三道同归，各有锋芒", 216, 551, 17, P.ink, "center");
    CLASSES.forEach((cls, i) => {
      const x = 20 + i * 133,
        selected = cls.id === g.selectedClass;
      plate(v, x, 579, 126, 90, selected);
      if (selected) v.rect(x + 1, 580, 124, 88, 8, "#dba2a80d", "#eeac9a");
      heading(
        v,
        cls.name,
        x + 63,
        605,
        22,
        selected ? P.coral : P.ink,
        "center",
      );
      v.text(cls.desc.split(" · ")[0], x + 63, 637, 10, P.muted, "center");
      v.hotspot(`class${cls.id}`, x, 579, 126, 90, () => {
        g.selectedClass = cls.id;
        g.emit("equip");
      });
    });
  }
  const ready = v.ready();
  button(
    v,
    "start",
    ready ? (p ? "继续历练" : "踏入仙途") : "山海绘卷载入中…",
    20,
    689,
    392,
    43,
    () => {
      if (ready) {
        g.start();
        v.close();
      }
    },
    true,
    !ready,
  );
  if (p) drawCloudwakeNav(v);
  else {
    v.text("本机自动存档 · 无需登录", 216, 754, 10, P.muted, "center");
    v.hotspot("homeHelp", 130, 774, 172, 25, () => v.open("help"));
    v.text("入山小笺   ›", 216, 784, 10, P.silver, "center");
  }
  if (v.assets.error)
    button(
      v,
      "retryAssets",
      "部分画卷未载入 · 点此重试",
      88,
      478,
      256,
      30,
      () => v.assets.retry?.(),
    );
}

export function drawCloudwakeNav(v) {
  const g = v.game,
    navTop = (v.viewportHeight || 800) - (v.contentOffset?.() || 0) - 56;
  v.rect(0, navTop, W, 56, 0, gradient(v, 0, navTop, 56, "#29324bf7", "#151e34"));
  rule(v, navTop, 0, W);
  const tabs = [
    ["home", "归山", "home"],
    ["bag", "行囊", "robe"],
    ["map", "秘境", "story"],
    ["cultivation", "修行", "orbit"],
    ["forge", "工坊", "forge"],
  ];
  tabs.forEach(([id, label, icon], i) => {
    const x = (i * W) / 5,
      selected = id === "home" ? g.mode === "home" && !v.panel : v.panel === id;
    if (selected) {
      v.rect(
        x + 14,
        navTop + 1,
        58,
        54,
        0,
        gradient(v, x, navTop + 1, 54, "#caa3c524", "#caa3c500"),
      );
      v.line({ x: x + 29, y: navTop + 1 }, { x: x + 57, y: navTop + 1 }, P.coral, 2);
    }
    artIcon(v, icon, x + W / 10, navTop + 20, 33, selected ? 1 : 0.65);
    v.text(
      label,
      x + W / 10,
      navTop + 45,
      11.5,
      selected ? P.coral : P.muted,
      "center",
      selected ? "600" : "normal",
    );
    v.hotspot(`nav${id}`, x, navTop + 1, W / 5, 55, () => {
      if (id === "home") {
        v.close();
        g.home();
      } else if (v.panel === id) v.close();
      else v.open(id);
    });
  });
}

function upgradeArrow(v, x, y) {
  const c = v.ctx;
  c.save();
  c.fillStyle = "#111b2fd8";
  c.beginPath();
  c.arc(x, y, 7.5, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#9be3b0";
  c.beginPath();
  c.moveTo(x, y - 5);
  c.lineTo(x + 5, y + 1);
  c.lineTo(x + 2, y + 1);
  c.lineTo(x + 2, y + 5);
  c.lineTo(x - 2, y + 5);
  c.lineTo(x - 2, y + 1);
  c.lineTo(x - 5, y + 1);
  c.closePath();
  c.fill();
  c.restore();
}

function equipmentTile(v, item, slot, x, y, size, id, action, compact = false, upgrade = false) {
  const q = item ? QUALITY_COLORS[item.tier] || P.silver : "#777e9d";
  v.rect(x, y + 2, size, size, 10, "#101a2c88");
  v.rect(
    x,
    y,
    size,
    size,
    10,
    gradient(v, x, y, size, item ? q + "3a" : "#6974921a", "#1b253b"),
    q + (item ? "bc" : "50"),
  );
  v.rect(x + 3, y + 3, size - 6, size - 6, 8, null, q + "25");
  v.line({ x: x + 10, y: y + 1 }, { x: x + size - 10, y: y + 1 }, q + "bb");
  drawItemIcon(v,()=>{
    drawSpriteOutline(v,v.assets.cloudwakeIconOutlines,ICONS[slot]??15,4,4,
      x+size/2,y+size/2-(compact?1:0),size-5,item?.tier??-1);
    artIcon(
    v,
    slot,
    x + size / 2,
    y + size / 2 - (compact ? 1 : 0),
    size - 5,
    item ? 1 : 0.19,
  );},x+size/2,y+size/2,size,q,{tier:item?.tier??-1,outlined:true});
  if (item) {
    qualityFrame(v,x,y,size,size,item.tier);
    if (item.forge) {
      v.rect(x + size - 24, y + 3, 21, 15, 3, "#19233cdb");
      v.text(
        `+${item.forge}`,
        x + size - 6,
        y + 10,
        9,
        "#ffe0bd",
        "right",
        "600",
      );
    }
    if (compact) {
      v.rect(x + 3, y + size - 17, size - 6, 14, 3, "#121c32df");
      v.text(
        `${QUALITY[item.tier].name[0]}·${levelText(item)}`,
        x + 7,
        y + size - 10,
        8,
        P.silver,
      );
      if (equipped(v.game.profile, item.uid))
        v.text("佩", x + size - 7, y + size - 10, 8, P.coral, "right");
    }
  }
  if (item && upgrade) upgradeArrow(v, x + 11, y + 11);
  if (action) v.hotspot(id, x, y, size, size + (compact ? 17 : 0), action);
}

export function drawCloudwakeBag(v) {
  const g = v.game,
    p = g.profile,
    c = v.ctx;
  const bagOff = v.contentOffset?.() || 0;
  v.rect(0, -bagOff, W, v.viewportHeight || H, 0, gradient(v, 0, -bagOff, v.viewportHeight || H, "#30354e", "#171f36"));
  // The hub vista is a quiet material layer, not a second interactive scene.
  c.save();
  c.globalAlpha = 0.13;
  imageCover(v, v.assets.cloudwakeHub, 0, -bagOff, W, 365 + bagOff);
  c.restore();
  button(v, "closePanel", "‹", 20, 22, 34, 34, () => v.close());
  heading(v, "行囊", 67, 37, 26);
  v.text("器 藏 山 海 · 锋 芒 自 成", 69, 67, 9, P.muted);
  currency(v, p, 300, 23);
  rule(v, 84);

  v.ellipse(216, 274, 65, 18, "#10192f55", "#b2b3dc30");
  v.ellipse(216, 274, 50, 12, null, "#d4c3e443");
  v.circle(216, 204, 79, null, "#c8c4dd16");
  v.circle(216, 204, 88, null, "#c8c4dd0b");
  [0, 1, 2, 3].forEach((i) =>
    diamond(
      v,
      216 + Math.cos((i * Math.PI) / 2) * 88,
      204 + Math.sin((i * Math.PI) / 2) * 88,
      2.5,
      "#c1b3d64d",
    ),
  );
  hero(v, 215, 292, 217);
  const left = ["weapon", "crown", "ring"],
    right = ["robe", "boots", "charm"];
  [left, right].forEach((list, col) =>
    list.forEach((slot, row) => {
      const x = col ? 340 : 28,
        y = 99 + row * 71;
      const item = p.inventory.find((a) => a.uid === p.equipped[slot]);
      equipmentTile(v, item, slot, x, y, 62, `gear${item?.uid || slot}`, () => {
        if (item) v.itemId = item.uid;
      });
      v.text(
        SLOT_NAMES[slot],
        col ? x - 10 : x + 72,
        y + 31,
        9,
        P.muted,
        col ? "right" : "left",
      );
    }),
  );
  v.text(`${g.cls.name} · ${REALMS[p.realm]}`, 216, 300, 10, P.muted, "center");
  heading(
    v,
    `武力  ${g.stats.power.toLocaleString("zh-CN")}`,
    216,
    323,
    22,
    "#f4c6b7",
    "center",
  );
  v.line({ x: 43, y: 323 }, { x: 112, y: 323 }, P.line);
  v.line({ x: 320, y: 323 }, { x: 389, y: 323 }, P.line);
  const stats = [
    ["攻击", g.stats.atk],
    ["气血", g.stats.hp],
    ["防御", g.stats.def],
    ["暴击", statText("crit", g.stats.crit)],
  ];
  stats.forEach(([label, value], i) => {
    const x = 67 + i * 100;
    v.text(value, x, 355, 17, P.ink, "center", "600");
    v.text(label, x, 377, 10, P.muted, "center");
    if (i < 3) v.line({ x: x + 50, y: 351 }, { x: x + 50, y: 378 }, P.line);
  });
  rule(v, 394);

  let items = p.inventory
    .filter(
      (i) =>
        v.bagFilter === "all" ||
        (v.bagFilter === "weapon" && i.slot === "weapon") ||
        (v.bagFilter === "armor" &&
          ["robe", "boots", "crown"].includes(i.slot)) ||
        (v.bagFilter === "jewel" && ["ring", "charm"].includes(i.slot)),
    )
    .sort((a, b) => itemPower(b) - itemPower(a));
  if (v.bagFilter === "all") {
    // Interleave slots so a weapon's larger raw power cannot bury every robe
    // and accessory several pages down. Power ordering within each slot stays.
    const groups = SLOTS.map((slot) =>
      items.filter((item) => item.slot === slot),
    );
    items = Array.from(
      { length: Math.max(0, ...groups.map((a) => a.length)) },
      (_, rank) => groups.flatMap((a) => (a[rank] ? [a[rank]] : [])),
    ).flat();
  }
  const perPage = 15,
    pages = Math.max(1, Math.ceil(items.length / perPage));
  v.page = clamp(v.page, 0, pages - 1);
  heading(v, "随身灵器", 25, 415, 16);
  v.text(`${p.inventory.length} / 120`, 118, 415, 10, P.muted);
  button(v, "gearGuide", "装备说明", 182, 402, 96, 26, () => v.open("gearGuide"));
  button(
    v,
    "pagePrev",
    "‹",
    307,
    402,
    25,
    26,
    () => v.page--,
    false,
    v.page === 0,
  );
  v.text(`${v.page + 1} / ${pages}`, 359, 415, 10, P.silver, "center");
  button(
    v,
    "pageNext",
    "›",
    385,
    402,
    25,
    26,
    () => v.page++,
    false,
    v.page === pages - 1,
  );
  [
    ["all", "全部"],
    ["weapon", "武器"],
    ["armor", "衣冠履"],
    ["jewel", "戒与符"],
  ].forEach(([id, label], i) => {
    const x = 22 + i * 98,
      selected = v.bagFilter === id;
    if (selected) v.rect(x, 438, 94, 27, 5, "#b0a5c41a");
    v.text(
      label,
      x + 47,
      450,
      12,
      selected ? P.coral : P.muted,
      "center",
      selected ? "600" : "normal",
    );
    if (selected)
      v.line({ x: x + 29, y: 465 }, { x: x + 65, y: 465 }, P.coral, 2);
    v.hotspot(`filter${id}`, x, 436, 94, 32, () => {
      v.bagFilter = id;
      v.page = 0;
    });
  });
  // Stable empty cells make capacity and item rarity readable without list clutter.
  for (let i = 0; i < perPage; i++) {
    const item = items[v.page * perPage + i],
      x = 24 + (i % 5) * 79,
      y = 478 + Math.floor(i / 5) * 73;
    if (!item) {
      v.rect(x, y, 66, 54, 8, "#1c263c65", "#9aa5c41c");
      diamond(v, x + 33, y + 27, 3, "#939db42b");
      continue;
    }
    equipmentTile(
      v,
      item,
      item.slot,
      x + 5,
      y,
      56,
      `item${item.uid}`,
      () => {
        v.itemId = item.uid;
      },
      true,
      !equipped(p, item.uid) && g.equipmentGain(item) > 0,
    );
    const fullName = item.name.replace(/\s+/g, "");
    const name = fullName.length > 6 ? fullName.slice(0, 5) + "…" : fullName;
    v.text(
      name,
      x + 33,
      y + 65,
      10,
      QUALITY_COLORS[item.tier] || P.silver,
      "center",
    );
  }
  if (!items.length) v.text("此处暂无灵器", 216, 584, 13, P.muted, "center");

  button(
    v,
    "equipBest",
    "一键择优",
    22,
    705,
    111,
    31,
    () => g.equipBest(),
    true,
  );
  button(v, "quickMerge", "安全合成", 140, 705, 86, 31, () => {
    const plan = quickMergeEquipment(p);
    if (!plan.count) {
      g.notify("没有可安全合成的三件套，或灵石不足");
      return;
    }
    v.confirm(
      "批量安全合成",
      `合成 ${plan.count} 次，消耗 ${plan.cost} 灵石。仅使用未穿戴、未锻造、未镶嵌的凡／良／灵品；高品质与已培养装备保留。`,
      () => g.quickMerge(),
    );
  });
  button(v, "salvageAll", "分解闲置", 233, 705, 85, 31, () => {
    v.salvageSource = "bag";
    v.open("salvage");
  });
  button(v, "vault", `宝库 ${p.vault.length}`, 325, 705, 85, 31, () =>
    v.open("vault"),
  );
}
