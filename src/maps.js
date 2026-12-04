// 六境战场：每关一片约 1.5～2 屏的场地，妖灵从边缘分波刷出。
const p = (x, y) => ({ x, y });
export const ARENA_WIDTH = 900,
  ARENA_HEIGHT = 1400;
const arena = (name, rule, tip, extra = {}) => ({
  name,
  width: ARENA_WIDTH,
  height: ARENA_HEIGHT,
  spawn: p(0, 260),
  center: p(0, 0),
  rule,
  tip,
  ...extra,
});
export const MAPS = [
  arena("古庭演武场", "石震", "红圈亮起先走开，再用法诀收割。"),
  arena("竹溪围场", "溪水迟滞", "竹溪中移动变慢，避开溪水游斗。"),
  arena("断城冰场", "霜镜疾行", "冰面提高移速，寒潮会在脚下预警。"),
  arena("熔脉炉场", "地火喷涌", "炉口持续灼伤，避开赤焰喷涌。", {
    pools: [p(-250, -330), p(250, 120), p(-230, 470)],
    poolRadius: 110,
  }),
  arena("云阶天台", "风刃", "羽刃成环射出，贴近或拉远避开。"),
  arena("潮眼礁场", "潮汐轮转", "每十二息涨潮，场心浅滩减速。", {
    tideRadius: 380,
  }),
];
export const segmentDistance = (x, y, a, b) => {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const t = Math.max(
    0,
    Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)),
  );
  return Math.hypot(x - a.x - dx * t, y - a.y - dy * t);
};
