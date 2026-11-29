import { DAILY_TRIALS } from "./late-content.js";
import { trialError, trialRewards, challengeName } from "./trials.js";
import { C } from "./ui.js";
const labels = {
  feathers: "岚羽",
  ink: "识篆墨",
  setDust: "纹铸石",
  washSand: "洗炼砂",
  tokens: "络息露",
  cultivation: "修为",
  ore: "玄铁",
};
const rewardText = (r) =>
  Object.entries(r)
    .map(([k, n]) => `${labels[k]}${n}`)
    .join(" · ");
const start = (v, kind, id) => {
  const launch = () => {
    if (v.game.beginTrial(kind, id).ok) v.close();
    else v.game.uiPaused = true;
  };
  const mission = v.game.mission ?? v.game.profile.checkpoint?.mission;
  if (
    mission?.challenge &&
    !mission.finished &&
    v.game.mode !== "dead" &&
    !(v.game.mode === "home" && v.game.profile.checkpoint?.dead)
  )
    v.confirm(
      "重新入境",
      "将放弃当前波次，无本次材料奖励；失败与中途退出不扣领取次数。",
      launch,
    );
  else launch();
};
export function drawTrials(v) {
  const p = v.game.profile;
  v.trialTab ||= "daily";
  v.tabs(
    [
      ["daily", "日常秘境"],
      ["tower", "引阙塔"],
    ],
    v.trialTab,
    (id) => (v.trialTab = id),
    246,
  );
  if (v.trialTab === "daily") {
    v.text(
      "北京时间每日零时刷新 · 每境每日领取一次",
      216,
      302,
      12,
      C.gold,
      "center",
    );
    Object.entries(DAILY_TRIALS).forEach(([id, s], i) => {
      const y = 326 + i * 96,
        error = trialError(p, "daily", id);
      v.rect(24, y, 384, 88, 9, "#212943", s.color + "66");
      v.text(s.name, 38, y + 24, 17, s.color);
      v.text(
        id === "flight"
          ? "疾行妖群，留意远射"
          : id === "forge"
            ? "厚甲妖群，末波双精英"
            : "远射妖群，避开地面灵印",
        39,
        y + 47,
        11,
        C.muted,
      );
      v.text(rewardText(DAILY_TRIALS[id].rewards), 39, y + 70, 11, C.gold);
      v.button(
        `daily${id}`,
        error ? (error.includes("时钟") ? "校准日期" : "已领取") : "入境挑战",
        304,
        y + 26,
        91,
        35,
        () => start(v, "daily", id),
        "secondary",
        !!error,
      );
    });
    v.wrap(
      "每境三波，完成另获玄铁20、修为150。击杀计入藏录，但无普通装备、灵石或灵核掉落；只结算限次材料。",
      31,
      645,
      370,
      12,
      C.muted,
      22,
    );
  } else {
    const best = p.progression.tower.best;
    v.towerFloor = Math.min(
      Math.max(1, v.towerFloor || best + 1),
      Math.min(30, best + 1),
    );
    v.text(
      `已登 ${best}/30 层 · 首次逐层领取材料`,
      216,
      300,
      14,
      C.gold,
      "center",
    );
    for (let f = 1; f <= 30; f++)
      v.button(
        `towerFloor${f}`,
        `${f}${f <= best ? " ✓" : ""}`,
        24 + ((f - 1) % 6) * 65,
        333 + Math.floor((f - 1) / 6) * 45,
        59,
        35,
        () => (v.towerFloor = f),
        v.towerFloor === f ? "selected" : "secondary",
        f > best + 1,
      );
    v.text(
      `第${v.towerFloor}层 · 三波${v.towerFloor % 5 === 0 ? "含守境者与护阵" : "含精英"}`,
      216,
      588,
      17,
      C.ink,
      "center",
    );
    v.wrap(
      v.towerFloor <= best
        ? "已领取过此层奖励，重修只练招，不重复发放材料。"
        : rewardText(trialRewards({ kind: "tower", id: v.towerFloor })),
      32,
      625,
      367,
      12,
      C.gold,
      23,
    );
    v.button(
      "towerStart",
      v.towerFloor <= best ? "重修此层 · 无材料奖励" : "登塔挑战",
      24,
      675,
      384,
      39,
      () => start(v, "tower", v.towerFloor),
    );
  }
  v.text(
    "采用宗门演武庭 · 非离线挂机 · 可存档续战",
    216,
    724,
    10,
    C.muted,
    "center",
  );
}
export function drawTrialResult(v) {
  const g = v.game,
    c = g.mission.challenge,
    won = g.mode === "victory";
  v.buttons = [];
  v.rect(0, -(v.contentOffset?.() || 0), 432, v.viewportHeight || 800, 0, "#0d131fde");
  v.rect(23, 154, 386, 499, 15, "#1e253d", "#d8c799aa");
  v.text(won ? "试炼已清" : "暂歇再试", 216, 229, 32, C.gold, "center");
  v.text(challengeName(c), 216, 280, 17, C.ink, "center");
  v.text(
    `三波试炼 · ${Math.floor(g.mission.time)}息 · 斩妖${g.mission.kills}`,
    216,
    322,
    13,
    C.muted,
    "center",
  );
  v.wrap(
    won
      ? c.rewarded
        ? `材料已领取：${rewardText(trialRewards(c))}`
        : g.mission.claimed
          ? "重修不重复发材料，已过层数与先前奖励保留。"
          : "日期变更，本次材料未领取，可归宗后重新挑战。"
      : "本次未完成，不扣日常领取次数。已用回春丹不退，整装后可重试。",
    48,
    370,
    336,
    13,
    C.gold,
    26,
  );
  v.button(
    "trialAgain",
    won && c.kind === "tower" && c.id < 30 ? "前往下一层" : "再战此层",
    49,
    492,
    334,
    41,
    () => {
      const id = won && c.kind === "tower" ? Math.min(30, c.id + 1) : c.id;
      if (g.beginTrial(c.kind, id).ok) v.close();
    },
    "primary",
    won && c.kind === "daily",
  );
  v.button(
    "trialBook",
    "返回试炼录",
    49,
    552,
    161,
    38,
    () => {
      v.lateTab = "trials";
      v.trialTab = c.kind === "tower" ? "tower" : "daily";
      v.open("progression");
    },
    "secondary",
  );
  v.button(
    "trialCamp",
    "返回宗门",
    224,
    552,
    159,
    38,
    () => {
      if (g.returnCamp()) v.close();
      else v.open("bag");
    },
    "secondary",
  );
}
