import { LATE_SYSTEMS, FLIGHTS, TITLES, CREATURES } from "./late-content.js";
import { growthLevel } from "./growth.js";
import { REGIONS } from "./content.js";
import {
  progressionUnlocked,
  progressionCost,
  titleCount,
  titleAvailable,
  codexStars,
  researchThresholds,
} from "./progression.js";
import { drawFlight } from "./flight-art.js";
import { C } from "./ui.js";
import { drawGearProgression, drawMeridians } from "./progression-gear-view.js";
import { drawTrials } from "./trials-view.js";
import { drawSystemScene, drawGrowthItem } from "./system-art.js";
import { enemyActorIndex } from "./scene.js";
const names = { coins: "灵石", ore: "玄铁", feathers: "岚羽", ink: "识篆墨" };
const costText = (p, action, id) => {
  const c = progressionCost(p, action, id);
  return c
    ? Object.entries(c)
        .map(([k, n]) => `${names[k]}${n}`)
        .join(" · ")
    : "条件未足或已满阶";
};
const bonusText = (b) =>
  Object.entries(b)
    .map(
      ([k, n]) =>
        `${{ atkMul: "攻击", hpMul: "气血", defMul: "防御", crit: "暴击", speed: "移速", stamina: "体力" }[k]}+${["atkMul", "hpMul", "defMul", "crit"].includes(k) ? `${Math.round(n * 100)}%` : n}`,
    )
    .join(" · ");
export function drawProgression(v) {
  const g = v.game,
    p = g.profile,
    q = p.progression;
  v.lateTab ||= "flight";
  v.panelBase(
    "云岚进阶阁",
    `历练${growthLevel(p)}级 · 飞剑、藏录与后续三系分阶段开放`,
  );
  v.tabs(
    LATE_SYSTEMS.map((s) => [s.id, s.name]),
    v.lateTab,
    (id) => (v.lateTab = id),
    197,
    (id) => v.hasUpgrade(id),
  );
  const s = LATE_SYSTEMS.find((s) => s.id === v.lateTab);
  if (!progressionUnlocked(p, s.id)) {
    v.text(`${s.name} · 历练${s.level}级`, 216, 316, 23, C.gold, "center");
    v.wrap(
      "继续完成首次历练即可开放，不消耗突破境界，也不靠杀怪自动升级。",
      42,
      370,
      348,
      14,
      C.muted,
      27,
    );
    v.button("lateContinue", "继续历练", 94, 528, 244, 42, () => v.open("map"));
    return;
  }
  if (s.id === "trials") {
    drawTrials(v);
    return;
  }
  if (s.id === "sets") {
    drawGearProgression(v);
    return;
  }
  if (s.id === "meridians") {
    drawMeridians(v);
    return;
  }
  if (s.id === "flight") {
    v.flightChoice ||= "leaf";
    Object.entries(FLIGHTS).forEach(([id, spec], i) =>
      v.button(
        `flightPick${id}`,
        spec.name,
        24 + i * 130,
        246,
        124,
        33,
        () => (v.flightChoice = id),
        id === v.flightChoice ? "selected" : "secondary",
        false,
        v.hasUpgrade("flight", id),
      ),
    );
    const id = v.flightChoice,
      spec = FLIGHTS[id],
      lv = q.flights[id] || 0;
    drawSystemScene(v, 0, 23, 291, 386, 184, 0.08);
    v.rect(86, 300, 260, 24, 12, "#18243bd9", "#d2c8e355");
    v.text(
      `岚羽 ${q.feathers} · 每十二次斩妖／首次历练补给`,
      216,
      312,
      10,
      C.gold,
      "center",
    );
    v.ellipse(216, 453, 60, 10, "#141d3655", "#e8d6ed66");
    drawGrowthItem(v, {leaf:0,ember:1,stone:2}[id], 216, 395, 143,Math.min(5,1+Math.floor((lv||1)/2)));
    v.text(
      `${spec.name} · ${lv ? `${lv}阶` : "尚未唤醒"}`,
      216,
      493,
      22,
      spec.color,
      "center",
    );
    v.text(spec.desc, 216, 517, 12, C.muted, "center");
    v.rect(26, 535, 380, 51, 9, "#222d48e6", "#c4bddc5c");
    v.text(
      `装备：攻击+${spec.atk * (lv || 1)} · 气血+${spec.hp * (lv || 1)} · 防御+${spec.def * (lv || 1)}`,
      216,
      550,
      12,
      C.ink,
      "center",
    );
    v.text(
      `御剑：移速+${spec.speed + (lv || 1) * 3} · ${q.flight === id ? "已装备" : "待装备"}`,
      216,
      574,
      12,
      C.gold,
      "center",
    );
    const action = lv ? "flightLevel" : "awaken";
    v.text(costText(p, action, id), 216, 609, 11, C.muted, "center");
    v.button(
      "flightTrain",
      lv ? (lv === 10 ? "已满十阶" : "温养飞剑") : "唤醒飞剑",
      28,
      632,
      180,
      40,
      () => g.advance(action, id),
      "primary",
      lv === 10,
      v.hasUpgrade("flightTrain", id),
    );
    v.button(
      "flightEquip",
      q.flight === id ? "当前飞剑" : "装备此剑",
      222,
      632,
      180,
      40,
      () => g.advance("equipFlight", id),
      "secondary",
      !lv || q.flight === id,
      v.hasUpgrade("flightEquip", id),
    );
    v.button(
      "flightRide",
      q.riding ? "收剑步行" : "御剑而行",
      28,
      685,
      374,
      40,
      () => g.advance("ride"),
      "secondary",
      !q.flight,
      v.hasUpgrade("flightRide"),
    );
    v.text(
      "低空御剑仍遵守道路碰撞，不穿越山壁或鸿沟",
      216,
      733,
      9,
      C.muted,
      "center",
    );
    return;
  }
  v.collectionTab ||= "titles";
  v.tabs(
    [
      ["titles", "称号"],
      ["codex", "妖物图鉴"],
    ],
    v.collectionTab,
    (id) => (v.collectionTab = id),
    246,
    (id) => v.hasUpgrade(id),
  );
  if (v.collectionTab === "titles") {
    TITLES.forEach((t, i) => {
      const y = 296 + i * 63,
        ready = titleAvailable(p, t.id),
        equipped = q.title === t.id;
      v.rect(24, y, 384, 58, 8, "#232b44", "#938fb244");
      v.text(t.name, 36, y + 19, 14, ready ? C.gold : C.muted);
      v.text(bonusText(t.bonuses), 179, y + 19, 10, C.ink);
      v.text(
        `${t.desc} · ${Math.min(t.target, titleCount(p, t))}/${t.target}`,
        36,
        y + 43,
        10,
        C.muted,
      );
      v.button(
        `title${t.id}`,
        equipped ? "收起称号" : ready ? "佩戴" : "未达成",
        310,
        y + 24,
        86,
        27,
        () => g.advance("title", equipped ? null : t.id),
        equipped ? "selected" : "secondary",
        !ready,
        v.hasUpgrade("titles", t.id),
      );
    });
    v.text(
      "仅佩戴的一枚称号提供属性；图鉴研习另行叠加",
      216,
      709,
      11,
      C.muted,
      "center",
    );
  } else {
    v.codexRegion ??= Math.floor((p.stage || 0) / 8);
    const region = v.codexRegion;
    v.button(
      "codexRegion",
      `${REGIONS[region].name} · 切换地域`,
      24,
      292,
      384,
      31,
      () => (v.codexRegion = (region + 1) % 6),
      "secondary",
      false,
      v.hasUpgrade("codex"),
    );
    [0, 1, 2, 3, "elite", "boss"].forEach((kind, i) => {
      const key = `${region}:${kind}`,
        c = q.codex[key] || { kills: 0, stars: 0 },
        y = 334 + i * 57,
        threshold = researchThresholds(key)[c.stars],
        ready = !!progressionCost(p, "research", key);
      v.rect(24, y, 384, 52, 8, "#232b44", "#938fb244");
      v.circle(47, y + 26, 17, c.kills ? "#343e5d" : "#242c42", c.kills ? "#c8b9e688" : "#676f8e55");
      const hasArt = kind === "boss" ? !!v.assets.bosses?.width : !!v.assets.actors?.width;
      if (hasArt) {
        const ctx = v.ctx;
        ctx.save();
        ctx.beginPath();
        ctx.arc(47, y + 26, 15.5, 0, Math.PI * 2);
        ctx.clip();
        if (kind === "boss") {
          v.atlas("bosses", region, 3, 320, 320, 47, y + 41, 34, false, c.kills ? 1 : 0.28);
        } else {
          const actorIdx = enemyActorIndex(region, kind === "elite" ? 0 : kind, kind === "elite");
          v.atlas("actors", actorIdx, 4, 256, 320, 47, y + 41, 34, false, c.kills ? 1 : 0.28);
        }
        ctx.restore();
        if (!c.kills) v.text("?", 47, y + 26, 13, C.muted, "center", "600");
      } else {
        v.text(
          kind === "boss" ? "王" : kind === "elite" ? "精" : String(i + 1),
          47,
          y + 29,
          12,
          C.ink,
          "center",
        );
      }
      v.text(CREATURES[i], 72, y + 18, 13, c.kills ? C.gold : C.muted);
      v.text(
        `${"★".repeat(c.stars)}${"☆".repeat(3 - c.stars)} · 斩妖${c.kills}${threshold ? `/${threshold}` : " · 满星"}`,
        72,
        y + 39,
        10,
        C.ink,
      );
      v.text(
        c.stars < 3 ? `灵石${60 * (c.stars + 1)}／墨${c.stars + 1}` : "",
        230,
        y + 20,
        9,
        C.muted,
      );
      v.button(
        `research${key}`,
        c.stars === 3 ? "满星" : c.kills ? "研习" : "待发现",
        315,
        y + 25,
        81,
        24,
        () => g.advance("research", key),
        "secondary",
        !ready,
        v.hasUpgrade("codex", key),
      );
    });
    v.text(
      `识篆墨 ${q.ink} · 累计${codexStars(p)}星 · 每星攻+2 血+7 防+1`,
      216,
      701,
      11,
      C.gold,
      "center",
    );
    v.text(
      "每二十次斩妖／精英获得墨；旧档不虚构妖物记录",
      216,
      725,
      10,
      C.muted,
      "center",
    );
  }
}
