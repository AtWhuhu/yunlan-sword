import {
  STORY_CHAPTERS,
  STORY_NODES,
  storyStatus,
  storyRewardText,
} from "./story.js";
import { REGIONS, STAGES } from "./content.js";
import { C } from "./ui.js";

export function drawStory(v) {
  const g = v.game,
    p = g.profile;
  v.storyChapter ??= Math.min(5, Math.floor(p.growth.storyClaims.length / 3));
  const chapter = STORY_CHAPTERS[v.storyChapter];
  v.panelBase("云岚行记", "一条六境短主线 · 自选查看，不用对白打断刷怪");
  v.tabs(
    REGIONS.map((r, i) => [i, r.name.slice(0, 2)]),
    v.storyChapter,
    (id) => (v.storyChapter = id),
  );
  v.text(chapter.title, 216, 251, 17, C.gold, "center");
  for (const node of STORY_NODES.filter((n) => n.region === v.storyChapter)) {
    const y = 270 + node.step * 143,
      status = storyStatus(p, node),
      stage = STAGES[node.stage];
    v.rect(24, y, 384, 134, 9, "#232b44", "#938fb244");
    v.text(node.title, 38, y + 22, 15, C.ink);
    v.text(
      status === "claimed"
        ? "已完成"
        : status === "ready"
          ? "可领取"
          : "进行中",
      394,
      y + 22,
      11,
      status === "ready" ? C.gold : C.muted,
      "right",
    );
    v.wrap(node.text, 38, y + 42, 356, 12, C.muted, 16);
    v.text(
      `通关${Math.floor(node.stage / 8) + 1}-${(node.stage % 8) + 1} · ${stage.name}`,
      38,
      y + 94,
      10,
      C.jade,
    );
    v.text(storyRewardText(node), 38, y + 116, 9, C.gold);
    v.button(
      node.id,
      status === "claimed" ? "已领取" : "领取",
      316,
      y + 97,
      80,
      29,
      () => g.claimStory(node.id),
      "secondary",
      status !== "ready",
    );
  }
}
