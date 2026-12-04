export const W = 432,
  H = 800;
export const REALMS = [
  "炼气",
  "筑基",
  "结丹",
  "元婴",
  "化神",
  "洞虚",
  "合道",
  "渡劫",
];
export const CLASSES = [
  {
    id: "sword",
    name: "剑修",
    title: "游剑逐风",
    desc: "贯穿剑气 · 剑阵连斩",
    color: "#9af0c4",
    hero: 0,
    atk: 1,
    hp: 1,
    speed: 184,
    skills: [
      {
        id: "cleave",
        name: "分岚斩",
        desc: "向前斩出三路贯穿剑气",
        cost: 20,
        cd: 5,
        factor: 2.4,
        icon: "cleave",
      },
      {
        id: "orbit",
        name: "回星剑阵",
        desc: "六柄飞剑环身七息，持续斩妖",
        cost: 30,
        cd: 13,
        factor: 1.1,
        icon: "orbit",
      },
      {
        id: "meteor",
        name: "天隙落剑",
        desc: "三柄巨剑降临，连续震荡地面",
        cost: 42,
        cd: 22,
        factor: 5,
        icon: "meteor",
      },
    ],
  },
  {
    id: "thunder",
    name: "雷修",
    title: "引霄御雷",
    desc: "连锁雷光 · 雷域控场",
    color: "#d1b0ff",
    hero: 4,
    atk: 1.07,
    hp: 0.9,
    speed: 184,
    skills: [
      {
        id: "chain",
        name: "惊雷引",
        desc: "雷光跃击八个目标，震慑群妖",
        cost: 22,
        cd: 5.5,
        factor: 2.8,
        icon: "chain",
      },
      {
        id: "storm",
        name: "紫霄雷域",
        desc: "布下六息雷域，持续伤害并减速",
        cost: 30,
        cd: 13,
        factor: 0.85,
        icon: "storm",
      },
      {
        id: "judgment",
        name: "九霄天劫",
        desc: "锁定妖群，落下九道天雷",
        cost: 44,
        cd: 23,
        factor: 3,
        icon: "judgment",
      },
    ],
  },
  {
    id: "spear",
    name: "枪修",
    title: "破阵惊龙",
    desc: "长枪横扫 · 突进破阵",
    color: "#ffd19b",
    hero: 8,
    atk: 1.03,
    hp: 1.12,
    speed: 192,
    skills: [
      {
        id: "thrust",
        name: "穿云势",
        desc: "持枪突进，贯穿前方敌人",
        cost: 18,
        cd: 4.8,
        factor: 3.1,
        icon: "thrust",
      },
      {
        id: "spin",
        name: "镇岳回旋",
        desc: "横扫周围妖群，获得短时护体",
        cost: 29,
        cd: 11.5,
        factor: 3.8,
        icon: "spin",
      },
      {
        id: "dragon",
        name: "游龙破阵",
        desc: "三道龙形枪芒穿阵而过",
        cost: 43,
        cd: 22,
        factor: 5.6,
        icon: "dragon",
      },
    ],
  },
];
export const REGIONS = [
  {
    name: "青崖古庭",
    subtitle: "山门旧事",
    terrain: 0,
    color: "#90c7a7",
    tree: 1,
    boss: "镇庭墨将",
    music: "mountain",
    story: "古庭灵脉蒙尘，先从山门外清出一条归路。",
    hazard: "石震",
    bossTip: "墨将抬手时会留下震地红圈，移出圆圈再反击。",
  },
  {
    name: "碧篁幽林",
    subtitle: "木灵异变",
    terrain: 1,
    color: "#91d48b",
    tree: 0,
    boss: "千根木魁",
    music: "forest",
    story: "幽林深处根须暴长，一路斩妖直捣木魁老巢。",
    hazard: "毒藤",
    bossTip: "木魁会放出根须毒域，持续移动，别站在绿雾里。",
  },
  {
    name: "霜华废墟",
    subtitle: "雪下残誓",
    terrain: 2,
    color: "#b3deed",
    tree: 0,
    boss: "霜尾灵狐",
    music: "frost",
    story: "霜封古城雪气沉沉，杀穿妖群直寻灵狐的踪迹。",
    hazard: "寒潮",
    bossTip: "灵狐的冰锥呈扇形散开，从扇隙穿过。",
  },
  {
    name: "赤砂地脉",
    subtitle: "炉火不熄",
    terrain: 3,
    color: "#e9b078",
    tree: 1,
    boss: "烬甲犀王",
    music: "volcano",
    story: "地火从断裂矿脉涌出，扫荡熔林夺回锻造赤砂。",
    hazard: "熔火",
    bossTip: "犀王冲阵范围广，先升阶装备和护体心法。",
  },
  {
    name: "浮岚天阙",
    subtitle: "云阶问心",
    terrain: 4,
    color: "#eee3af",
    tree: 1,
    boss: "金翎天卫",
    music: "sky",
    story: "天阙试炼重启，杀穿云桥前锋直面金翎天卫。",
    hazard: "风刃",
    bossTip: "金翎连射环形羽刃，积攒材料提升法衣与续航。",
  },
  {
    name: "玄潮归墟",
    subtitle: "海底来信",
    terrain: 5,
    color: "#8ecbdb",
    tree: 0,
    boss: "沧渊潮龙",
    music: "abyss",
    story: "六境灵脉交汇于此，斩断潮龙牵引的最后一缕浊气。",
    hazard: "潮涡",
    bossTip: "潮涡会牵引脚步，离开中心后再蓄力施法。",
  },
];
export const MISSION_TYPES = ["clear", "hold", "boss"];
// 每境地脉词缀 id（与战斗 hazard 系统对应）与提示。
export const REGION_HAZARDS = [
  { id: "quake", name: "石震", hint: "红圈震裂时移出圆圈" },
  { id: "poison", name: "毒藤", hint: "别在绿雾中停留" },
  { id: "frost", name: "寒潮", hint: "冰锥扇射时从扇隙穿过" },
  { id: "fire", name: "熔火", hint: "避开地火炉口" },
  { id: "feather", name: "风刃", hint: "贴近或拉远避开环形羽刃" },
  { id: "vortex", name: "潮涡", hint: "离开潮涡中心再施法" },
];
export const MAP_OPENERS = {
  1: {
    stageName: "幽林毒卫",
    ruleName: "毒藤",
    ruleHint: "避开毒雾",
    hazard: "poison",
    color: "#8ce09b",
    story: "毒藤灵卫守在竹溪入口，毒雾随战而起；九十息内清出过桥之路。",
  },
  2: {
    stageName: "霜城冰卫",
    ruleName: "寒潮",
    ruleHint: "避开冰阵",
    hazard: "frost",
    color: "#9ee2f5",
    story: "霜刃灵卫在断城回廊出击，冰阵连落；九十息内打开入城之路。",
  },
  3: {
    stageName: "矿环熔卫",
    ruleName: "熔火",
    ruleHint: "避开地火",
    hazard: "fire",
    color: "#ffb074",
    story: "熔火甲卫镇守矿环入口，地火随战喷涌；九十息内压住炉口地火。",
  },
  4: {
    stageName: "云桥风卫",
    ruleName: "风刃",
    ruleHint: "避开羽刃",
    hazard: "feather",
    color: "#f2e59f",
    story: "风翎云卫在首座云桥伏击，羽刃横扫；九十息内夺回云阶通路。",
  },
  5: {
    stageName: "归墟潮卫",
    ruleName: "潮涡",
    ruleHint: "避开逆潮",
    hazard: "vortex",
    color: "#84d4ec",
    story: "渊潮灵卫随逆潮现身环礁，潮涡牵引脚步；九十息内稳住潮眼外围。",
  },
};
// 每境固定布局：第 1、2、4、5、7 关清妖，第 3、6 关坚守，第 8 关首领。
const LAYOUT = ["clear", "clear", "hold", "clear", "clear", "hold", "clear", "boss"];
const STAGE_NAMES = ["巡山除祟", "斩妖清道", "百妖围境", "破阵扫荡", "扫清妖潮", "坚守灵脉", "扫荡前锋", "灵脉决战"];
export const RUN_LIMIT = 90;
export const HOLD_SECONDS = 75;
export const clearTarget = (region) => 40 + region * 8;
// 各境每关建议武力曲线表（与六境阶段封顶及拉满战力对齐）
const STAGE_POWER_TABLE = [
  [300, 350, 550, 750, 780, 780, 950, 1450],
  [1650, 1850, 2050, 2250, 2500, 2750, 3050, 3350],
  [3600, 4050, 4500, 5000, 5500, 6050, 6600, 7200],
  [7800, 8600, 9400, 10200, 11050, 11950, 12850, 13800],
  [14800, 16200, 17600, 19100, 20600, 22100, 23650, 25200],
  [26800, 27600, 28400, 29150, 29900, 30600, 31300, 32000],
];
export const STAGES = REGIONS.flatMap((r, region) =>
  LAYOUT.map((type, index) => {
    const id = region * 8 + index;
    const opener = index === 0 ? MAP_OPENERS[region] || null : null;
    const name = opener ? opener.stageName : STAGE_NAMES[index];
    const hazard = REGION_HAZARDS[region];
    const target = type === "clear" ? clearTarget(region) : type === "hold" ? HOLD_SECONDS : 1;
    return {
      id,
      region,
      index,
      type,
      name,
      title: `${region + 1}-${index + 1} ${name}`,
      opener,
      hazard: hazard.id,
      hazardName: hazard.name,
      power: STAGE_POWER_TABLE[region][index],
      target,
      coins: 110 + id * 18,
      ore: 5 + Math.floor(id / 4),
      xp: 75 + id * 11,
      story: opener
        ? opener.story
        : index === 0
          ? `${r.story}九十息内斩妖${target}只。`
          : type === "clear"
            ? `九十息内斩妖${target}只，${hazard.hint}。`
            : type === "hold"
              ? `妖潮四面合围，坚守${target}息；${hazard.hint}。`
              : `九十息内击败${r.boss}，夺回灵脉核心。${r.bossTip}`,
    };
  }),
);
// 成就体系已并入主线首通奖励（存档 v4 移除 ACHIEVEMENTS/claimed）。
// 旧成就奖励分散到各关首次通关：键为 0 起 stageId，在通关结算时发放。
export const FIRST_CLEAR_BONUS = Object.freeze({
  // 首关：青锋初磨/拾得仙缘/三器归一/灵晶入器/剑落百妖
  0: { coins: 590, ore: 42, gems: { "ruby:1": 1, "jade:1": 1 } },
  // 1-8 首领：古庭归宁
  7: { coins: 250, ore: 15, gems: { "amber:2": 1 } },
  // 2-8 首领：炉火纯青
  15: { coins: 450, ore: 25, gems: { "jade:2": 1 } },
  // 3-8 首领：百炼灵器（并附千斩不回的半程份额）
  23: { coins: 1025, ore: 55, gems: { "moon:2": 1, "ruby:2": 1 } },
  // 4-8 首领：满载而归
  31: { coins: 550, ore: 30 },
  // 5-8 首领：三境问道
  39: { coins: 1000, ore: 50, gems: { "ruby:3": 1 } },
  // 6-8 首领：一剑横山海
  47: { coins: 2400, ore: 100, gems: { "moon:4": 1 } },
});
export const TIPS = [
  "触摸空地前往，按住拖动持续走位",
  "掉落光柱会在局末或无双时自动吸取",
  "武力来自装备、锻造、灵晶与修行",
  "修为不会自动升级，打开修行手动突破",
  "法诀默认自动释放，攒材料升阶才是修行之本",
  "三件同部位同品质装备可合成升阶",
];
