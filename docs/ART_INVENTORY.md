# 美术资源清单（重设计用）

运行时只读 `assets/wechat/`（由 `scripts/sync-cocos.mjs` 同步进 Cocos）。`assets/` 根目录同名文件是更高码率的旧源图。
`*-outlines.png` 是描边/品阶层，由 `scripts/build_item_layers.py` 从主图生成，主图重画后重跑脚本即可，不用单独设计。

## 一、场景道具 `cloudwake-props.png`（4×4，格 256×320）

| # | 内容 | 代码用途 |
|---|---|---|
| 0 | 云松 | 地图散布（古庭/幽林/天阙） |
| 1 | 竹丛 | 地图散布（幽林） |
| 2 | 山岩 | 地图散布（多数地区） |
| 3 | 狐狸石像 | 古庭散布；`elite` 妖灵领地 |
| 4 | 莲台灵灯（红晶） | `spring` 灵泉、`altar` 待净化灵灯 |
| 5 | 宝箱 | `cache` 历练古匣 |
| 6 | 月牙传送门 | `portal` 六境传送阵、`rift` 浊气裂隙、`bossGate` 灵脉禁域、`vanguard` 境门初战 |
| 7 | 香炉鼎 | `forge` 云岚工坊 |
| 8 | 紫叶灵树 | 古庭/废墟/天阙散布 |
| 9 | 雪岩 / 潮礁石 | 废墟、归墟散布 |
| 10 | 红珊瑚 | 地脉、归墟散布 |
| 11 | 蓝水晶簇 | 地脉/天阙/归墟散布 |
| 12 | 挂灯亭 | 幽林散布 |
| 13 | 钟亭 | 代码未引用 |
| 14 | 石拱门 | 废墟、天阙散布 |
| 15 | 悬挂香炉 | 代码未引用 |

现有问题：8 号树冠被右边界裁掉；9 号格左侧混入了 8 号的紫叶，顶部有杂点。

## 二、装备/系统图标 `cloudwake-icons.png`（4×4，格 256×256）

| # | 内容 | 映射 key |
|---|---|---|
| 0 | 长剑 | weapon / sword / cleave / thrust，也用作剑修环绕飞剑 |
| 1 | 法衣 | robe |
| 2 | 额环 | crown |
| 3 | 靴 | boots |
| 4 | 戒指 | ring |
| 5 | 吊坠 | charm（掉落物默认图标） |
| 6 | 三颗晶石 | coins |
| 7 | 晶簇 | crystal（也用于法宝类强化卡） |
| 8 | 飘带短剑 | flight |
| 9 | 小鹿 | pet |
| 10 | 书卷 | mind |
| 11 | 铜锅 | forge |
| 12 | 卷轴 | story |
| 13 | 药瓶 | potion |
| 14 | 云山 | map |
| 15 | 环绕灵球 | home / orbit / storm / spin |

现有问题：6 号 key 是 coins 但画的是晶石，和 7 号难区分；8 号与 0 号都是剑，辨识度低；15 号被四个 key 共用。

## 三、成长道具 `cloudwake-growth.png`（3×3）

| # | 内容 |
|---|---|
| 0–2 | 飞行器：逐叶梭(leaf)、棠焰匣(ember)、磐苔板(stone) |
| 3–5 | 灵宠：焰羽雀(ember)、苔角狸(moss)、巡雾獾(mist) |
| 6–8 | 代码中未找到按序号引用；按顺序推测为法宝 悬阳印、澄波镜、逐岚铃，需看图确认 |

## 四、灵晶 `cloudwake-gems.png`（2×2）

0 赤曜晶 ruby（攻击）、1 苍璧晶 jade、2 暖阳晶 amber、3 月流晶 moon。图标按 `GEM_TYPES` 颜色匹配，改色时要同步 `src/equipment.js`。

## 五、技能图标 `cloudwake-skills.png`（3×3，格 128）

0 cleave 分岚斩、1 orbit 回星剑阵、2 meteor 天隙落剑、3 chain/thunder 惊雷引、4 storm 紫霄雷域、5 judgment 九霄天劫、6 thrust 穿云势、7 spin 镇岳回旋、8 dragon 游龙破阵。

## 六、法术印 `cloudwake-spells.png`（2×2）

施法时地面印记（`fx.js` spellStamp），按 index 0–3 使用。

## 七、角色与怪物

| 文件 | 规格 | 内容 |
|---|---|---|
| `cloudwake-heroes.png` | 3 格 512×1024 | 剑修 / 雷修 / 枪修立绘（菜单、HUD 头像裁切 340×340） |
| `cloudwake-combat-heroes.png` | 4×3，格 256×320 | 战斗小人，每职业 4 姿势：待机、攻击、背向、出招 |
| `cloudwake-actors.png` | 4×3，格 256×320 | 12 种小怪：0 晶熊崽、1 野猪、2 枪鬼、3 云球、4 狼、5 灵狐、6 晶石魔像、7 灵铃、8 甲虫、9 灯笼鬼火、10 棘灵/珊瑚灵、11 影蝠 |
| `bosses.png` | 3×2，格 320 | 0 镇庭墨将、1 千根木魁、2 霜尾灵狐、3 烬甲犀王、4 金翎天卫、5 沧渊潮龙 |

## 八、场景与界面背景（JPG）

| 文件 | 用途 |
|---|---|
| `cloudwake-ground.jpg` | 战斗地面 2×2 地砖（512） |
| `cloudwake-sunrise-stone.jpg` | 营地石板地砖（512，镜像平铺） |
| `cloudwake-sunrise-camp.jpg` | 主城/营地背景 |
| `cloudwake-sunrise-forge.jpg` | 独立工坊页背景 |
| `cloudwake-sect-map.jpg` | 宗门地图背景 |
| `cloudwake-hub.jpg` | 同步进 Cocos，未找到直接引用 |
| `cloudwake-rooms.jpg` | 面板头图 2×2：0 地图/飞行、1 工坊/灵晶/套装、2 灵宠/剧情/图鉴、3 其他 |

## 九、特效 `vfx/*.png`（16 张，512×512，8×8 帧序列）

aura 光环、crit 暴击、cross 十字、fireburst 火爆、impact 受击、levelup 升级、lightning 雷电、lootbeam 掉落光柱、parry 格挡、skystrike 天击、slash 斩击、sparks 火花、spin 回旋、starpop 星爆、sunburst 日爆、thrust 突刺。

## 十、应用图标

`assets/icon.svg`、`icon-192.png`、`icon-512.png`。
