import { GEAR_SETS, MERIDIANS } from "./late-content.js";
import { SLOTS, SLOT_NAMES, STAT_NAMES, statText } from "./equipment.js";
import {
  equippedSets,
  progressionCost,
  meridianPoints,
  meridianBudget,
} from "./progression.js";
import { C } from "./ui.js";
const labels = {
  coins: "灵石",
  ore: "玄铁",
  setDust: "纹铸石",
  washSand: "洗炼砂",
  essence: "首领灵核",
  tokens: "络息露",
};
const costText = (cost) =>
  cost
    ? Object.entries(cost)
        .map(([k, n]) => `${labels[k]}${n}`)
        .join(" · ")
    : "条件未满足";
const affixes = (v, list, x, y, color) =>
  list.forEach((a, i) =>
    v.text(
      `${STAT_NAMES[a.stat]} +${statText(a.stat, a.value)}`,
      x,
      y + i * 31,
      13,
      color,
    ),
  );
export function drawGearProgression(v) {
  const g = v.game,
    p = g.profile,
    q = p.progression;
  if (q.reroll) {
    const gear = [...p.inventory, ...p.vault].find(
      (i) => i.uid === q.reroll.uid,
    );
    v.text("洗炼待定 · 只收取过一次材料", 216, 283, 19, C.gold, "center");
    v.text(
      gear?.name || "原灵器已不在行囊或宝库",
      216,
      324,
      14,
      C.ink,
      "center",
    );
    v.text("原附加词条", 43, 381, 14, C.muted);
    v.text("本次候选", 236, 381, 14, C.gold);
    if (gear) affixes(v, gear.affixes, 43, 425, C.muted);
    affixes(v, q.reroll.affixes, 236, 425, C.ink);
    v.wrap(
      "仅替换附加词条，锻造、镶嵌、套系与武器特效保持不变。选择保留原词条不退本次材料。",
      39,
      535,
      350,
      12,
      C.muted,
      24,
    );
    v.button(
      "rerollAccept",
      "采纳新词条",
      25,
      629,
      183,
      40,
      () => g.advance("acceptReroll"),
      "primary",
      !gear,
      v.hasUpgrade("rerollAccept"),
    );
    v.button(
      "rerollReject",
      "保留原词条",
      222,
      629,
      183,
      40,
      () => g.advance("rejectReroll"),
      "secondary",
    );
    return;
  }
  v.lateSlot ||= "weapon";
  v.tabs(
    SLOTS.map((id) => [id, SLOT_NAMES[id]]),
    v.lateSlot,
    (id) => {
      v.lateSlot = id;
      v.lateGear = null;
    },
    246,
    (id) => v.hasUpgrade("sets", id),
  );
  const eligible = p.inventory.filter(
    (i) => i.slot === v.lateSlot && i.tier >= 2,
  );
  if (!eligible.some((i) => i.uid === v.lateGear))
    v.lateGear =
      eligible.find((i) => p.equipped[i.slot] === i.uid)?.uid ||
      eligible[0]?.uid;
  const gear = eligible.find((i) => i.uid === v.lateGear);
  v.button(
    "lateGearChoose",
    gear ? `${gear.name} +${gear.forge} · 切换备选` : "此部位尚无灵品以上灵器",
    24,
    289,
    384,
    33,
    () => {
      v.lateGear =
        eligible[(eligible.indexOf(gear) + 1) % eligible.length]?.uid;
    },
    "secondary",
    !eligible.length,
    v.hasUpgrade("sets", v.lateSlot),
  );
  if (!gear) {
    v.wrap(
      "只有灵品及以上可铭刻或洗炼。可从概率掉装、合成升品或首通保证灵器中获得。",
      40,
      370,
      350,
      14,
      C.muted,
      28,
    );
    return;
  }
  v.setMode ||= "imprint";
  v.tabs(
    [
      ["imprint", "套系铭刻"],
      ["wash", "词条洗炼"],
    ],
    v.setMode,
    (id) => (v.setMode = id),
    341,
    (id) => v.hasUpgrade(id === "imprint" ? id : "rerollGenerate", gear.uid),
  );
  if (v.setMode === "imprint") {
    v.setChoice ||= "night";
    Object.entries(GEAR_SETS).forEach(([id, s], i) =>
      v.button(
        `setPick${id}`,
        s.name,
        24 + i * 130,
        388,
        124,
        33,
        () => (v.setChoice = id),
        id === v.setChoice ? "selected" : "secondary",
        false,
        v.hasUpgrade("imprintChoice", gear.uid, id),
      ),
    );
    const spec = GEAR_SETS[v.setChoice],
      n = equippedSets(p)[v.setChoice];
    spec.lines.forEach((line, i) =>
      v.text(line, 38, 453 + i * 28, 12, n >= (i + 1) * 2 ? C.gold : C.muted),
    );
    v.text(
      `已穿戴 ${spec.name} ${n}/6件 · 此器 ${GEAR_SETS[gear.setId]?.name || "无套系"}`,
      216,
      552,
      12,
      C.ink,
      "center",
    );
    v.text(
      costText(progressionCost(p, "imprint", v.setChoice, gear.uid)),
      216,
      590,
      11,
      C.gold,
      "center",
    );
    v.button(
      "setImprint",
      "铭刻此套系",
      25,
      623,
      382,
      40,
      () =>
        v.confirm(
          "铭刻套系",
          "将替换这件灵器原有套系，保留锻造、镶嵌、品质和词条；消耗页面所列材料。",
          () => g.advance("imprint", v.setChoice, gear.uid),
        ),
      "primary",
      false,
      v.hasUpgrade("imprintChoice", gear.uid, v.setChoice),
      gear.setId === v.setChoice,
    );
  } else {
    v.text("原附加词条", 41, 420, 15, C.gold);
    affixes(v, gear.affixes, 44, 462, C.ink);
    v.text(
      costText(progressionCost(p, "reroll", gear.uid)),
      216,
      581,
      12,
      C.gold,
      "center",
    );
    v.button("rerollGenerate", "消耗材料 · 生成候选", 25, 623, 382, 40, () =>
      g.advance("reroll", gear.uid), "primary", false, v.hasUpgrade("rerollGenerate", gear.uid));
  }
  v.text(
    `纹铸石 ${q.setDust} · 洗炼砂 ${q.washSand} · 精英与日常产出`,
    216,
    693,
    11,
    C.gold,
    "center",
  );
  v.text(
    "套系／已精炼／待定洗炼装备自动整理时保留",
    216,
    718,
    10,
    C.muted,
    "center",
  );
}
export function drawMeridians(v) {
  const g = v.game,
    p = g.profile,
    q = p.progression;
  v.text(
    `可用脉点 ${meridianPoints(p)}/${meridianBudget(p)} · 络息露 ${q.tokens}`,
    216,
    271,
    14,
    C.gold,
    "center",
  );
  ["承锋脉", "纳息脉", "疾流脉"].forEach((name, i) =>
    v.text(name, 87 + i * 129, 310, 15, C.ink, "center"),
  );
  for (const n of MERIDIANS) {
    const rank = q.nodes[n.id] || 0,
      x = 24 + n.col * 130,
      y = 329 + n.row * 100,
      cost = progressionCost(p, "meridian", n.id);
    v.rect(x, y, 124, 92, 8, "#232b44", rank ? "#d5c49077" : "#938fb244");
    v.text(
      `${n.name} ${rank}/${n.max}`,
      x + 62,
      y + 21,
      14,
      rank ? C.gold : C.ink,
      "center",
    );
    v.wrap(n.desc, x + 8, y + 41, 108, 10, C.muted, 15);
    v.button(
      `meridian${n.id}`,
      cost
        ? `灵石${cost.coins}／露${cost.tokens}`
        : rank === n.max
          ? "已贯通"
          : n.requires && (q.nodes[n.requires] || 0) < 2
            ? "前脉需二重"
            : "脉点不足",
      x + 6,
      y + 64,
      112,
      23,
      () => g.advance("meridian", n.id),
      "secondary",
      !cost,
      v.hasUpgrade("meridians", n.id),
    );
  }
  v.button(
    "meridianReset",
    "灵石200 · 重置并退还络息露",
    24,
    653,
    384,
    39,
    () =>
      v.confirm(
        "重修经脉",
        "消耗200灵石，退还所有已用络息露与脉点；随后可改换分支。",
        () => g.advance("resetMeridians"),
      ),
    "secondary",
    !progressionCost(p, "resetMeridians"),
  );
  v.text(
    "每点通一重耗一脉点；历练与境界共同增加上限",
    216,
    721,
    10,
    C.muted,
    "center",
  );
}
