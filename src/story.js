import { GEM_TYPES } from "./equipment.js";

const chapters = [
  [
    "青崖借火",
    [
      "灯下留痕",
      "纪禾：古庭灵灯的火还在，却照不出山径。先清出一条路，我要看看谁倒转了引灵刻线。",
    ],
    [
      "山径拾卵",
      "簪月：旧匣里竟还有活卵。带它同行吧，山中灵兽认的不是强弱，是肯不肯照料它的人。",
    ],
    [
      "借火封庭",
      "纪禾：守庭者被逆流困住了。斩断护阵，将借来的火还给山灯，我们才能找到下一处裂口。",
    ],
  ],
  [
    "竹溪还息",
    [
      "竹溪失声",
      "纪禾：古庭留下的刻痕通向竹林。这里水在流，却听不见溪声，巡过旧径再告诉我。",
    ],
    [
      "苔印寻途",
      "簪月：苔印指向断桥，器纹砂也被冲到岸边。收好它，沉睡的法宝还记得原来的形状。",
    ],
    [
      "渡溪还息",
      "纪禾：三桥终于连回灵脉。有人把六境的气息引往同一处，霜城也许留有旧录。",
    ],
  ],
  [
    "霜城旧约",
    [
      "霜下回音",
      "纪禾：城里每盏冰灯都重复着同一句话：不许闭闸。先查清城门，别让回音牵着你走。",
    ],
    [
      "残卷回灯",
      "簪月：旧录不是功法，只是守城人的约定。选好自己的心法，别把前人的执念也背在身上。",
    ],
    [
      "止雪问钟",
      "纪禾：钟声停了，雪却开始融化。最后一页写着赤砂矿环，那里铸过六境的锁脉器。",
    ],
  ],
  [
    "赤砂余温",
    [
      "矿脉寻炉",
      "簪月：矿环的炉火从未熄灭。清出进炉的路，我想看看师门留下的锁脉器究竟成了什么。",
    ],
    [
      "器砂归匣",
      "簪月：它原本用来疏通灵脉，却被倒装成抽取灵气的匣。不是器物有错，是刻线被改了。",
    ],
    [
      "熄潮留火",
      "纪禾：矿环不再向外泄火。改线的人去了浮岚天阙，我们把炉火留给这里，不把整座山烧掉。",
    ],
  ],
  [
    "浮岚归信",
    [
      "浮岛断讯",
      "纪禾：五岛的传讯都停在同一天。先找回云桥之间的路，守桥者未必知道自己守着什么。",
    ],
    [
      "听风借桥",
      "簪月：风铃里藏着最后一封信：玄潮已满，归墟将溢。改线的人也许不是为了独占灵气。",
    ],
    [
      "归还晴空",
      "纪禾：天阙曾把洪潮压向归墟，才换来五岛长晴。如今六境都要一起偿还，我们去潮眼。",
    ],
  ],
  [
    "云岚复明",
    [
      "潮眼来书",
      "纪禾：归墟没有来敌，只有堆积多年的逆潮。先稳住环礁，让被困的灵兽有路可退。",
    ],
    [
      "六印并流",
      "簪月：六处刻线已对齐。我们不再造一把更大的锁，而让每一境分担自己该承受的潮水。",
    ],
    [
      "云岚复明",
      "纪禾：潮声终于归于海，山灯也能照见回路了。往后仍会有妖物，有风雨；这一次，不必再靠一境独自守夜。",
    ],
  ],
];
const colors = ["ruby", "jade", "amber", "moon", "ruby", "jade"];
export const STORY_CHAPTERS = chapters.map(([title], region) => ({
  title,
  region,
}));
export const STORY_NODES = chapters.flatMap((chapter, region) =>
  chapter.slice(1).map(([title, text], step) => ({
    id: `story-${region}-${step}`,
    region,
    step,
    title,
    text,
    stage: region * 8 + [0, 2, 7][step],
    reward:
      step === 0
        ? {
            coins: 150 + region * 90,
            ore: 12 + region * 5,
            gems: [`${colors[region]}:${1 + Math.floor(region / 2)}`, 3],
          }
        : step === 1
          ? { coins: 220 + region * 140, eggs: 1, petSigils: 8 + region * 4 }
          : {
              coins: 400 + region * 180,
              essence: 1,
              artifactDust: 18 + region * 8,
            },
  })),
);
export function storyStatus(p, node) {
  if (p.growth.storyClaims.includes(node.id)) return "claimed";
  const index = STORY_NODES.indexOf(node),
    previous = STORY_NODES[index - 1];
  return p.completed.includes(node.stage) &&
    (!previous || p.growth.storyClaims.includes(previous.id))
    ? "ready"
    : "locked";
}
export function storyReady(p) {
  return STORY_NODES.some((node) => storyStatus(p, node) === "ready");
}
export function nextStoryNode(p) {
  return STORY_NODES.find((node) => storyStatus(p, node) === "ready") ||
    STORY_NODES.find((node) => storyStatus(p, node) !== "claimed") ||
    STORY_NODES.at(-1);
}
export function storyRewardText(node) {
  const names = {
    coins: "灵石",
    ore: "玄铁",
    essence: "核心",
    eggs: "灵卵",
    petSigils: "灵契碎片",
    artifactDust: "器纹砂",
  };
  return Object.entries(node.reward)
    .map(([key, value]) =>
      key === "gems"
        ? `${GEM_TYPES[value[0].split(":")[0]].name}×${value[1]}`
        : `${names[key]}${value}`,
    )
    .join(" · ");
}
export function claimStory(p, id) {
  const node = STORY_NODES.find((n) => n.id === id);
  if (!node || storyStatus(p, node) !== "ready")
    return { error: "先完成对应历练与前一段主线；已领奖励不可重复领取" };
  p.growth.storyClaims.push(id);
  for (const [key, value] of Object.entries(node.reward)) {
    if (key === "gems") p.gems[value[0]] = (p.gems[value[0]] || 0) + value[1];
    else if (["coins", "ore", "essence"].includes(key)) p[key] += value;
    else p.growth[key] += value;
  }
  return { done: true, node };
}
