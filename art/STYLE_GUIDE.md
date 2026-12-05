# 云岚剑记 美术资源风格与统一提示词

方向定稿：2026-12-04 五屏概念图（战斗、关卡、巡猎、问剑塔、玉简三选一），
存放于 `art/concepts/`：image-c457757e（战斗）、image-f54a84ae（关卡）、
image-e26b7fd9（巡猎）、image-c09fd7b5（问剑塔）、image-a84b48f6（玉简）。

## 生图方式

- 模型：google / gemini-3.1-flash-image，用 `edit_image` 多参考图输入（已验证支持，
  参考图顺序即提示词中的 image 1 / image 2 …）。
- 参考图固定两类，**每次调用都必须附带，不允许用 generate_images 无参考生图**：
  1. **风格参考（定稿）**：`art/concepts/` 里对应屏的设计稿，至少一张，放在 image 1。
     设计稿是唯一的风格标准；图标图集等中间产物不能当锚点。
  2. **版式参考**：要替换的现有图集（决定格子数、顺序、每格内容），放在 image 2。
- 2026-12-04 修正：第一版场景图（云海、地面、关卡底图、问剑塔、巡猎）未附参考图，
  且旧 STYLE 写了 soft watercolor / rice-paper / low contrast，画成了淡水墨插画，已作废重做。
- 该模型不能直接输出透明 PNG：一律在纯品红 #FF00FF 底上生成，再用
  `scripts/art_cutout.py` 抠图、按格子切分/对齐、缩放到原图集尺寸。
- 描边图集（`*Outlines.png`）不生图，由脚本从新图集的透明通道生成。

## 统一提示词

每次调用都用「STYLE + 资源段 + RULES」三段，STYLE 与 RULES 逐字不改。

STYLE：
```
Polished Chinese xianxia mobile game art in EXACTLY the style of reference image 1 (the approved
design screen): Q-version chibi proportions, bold clean dark ink outlines, rich saturated cel
shading with soft gradients and crisp highlights, high contrast and vivid color, glossy gilded
gold trim with bright specular highlights, deep celadon jade green (#1f6b5e, #2f8a74) and
bright jade (#5fc4a2), warm ivory (#f6ecd2), cinnabar red accents (#d0452f). Bright, colorful,
premium game UI quality like a top-grossing mobile RPG. NOT pale, NOT washed-out, NOT a
muted ink-wash or watercolor painting.
```

RULES（图集类）：
```
Sprite sheet: exactly {COLS} columns x {ROWS} rows of equal cells, same order and same subject
in each cell as reference image 1. Every object is isolated, fully inside its own cell with a
clear margin, centered, never crossing cell borders. Background is perfectly flat pure magenta
#FF00FF everywhere, no gradient, no ground shadow, no cast shadow, no frame, no grid lines,
no text, no letters, no numbers, no watermark.
```

## 进度

| 图集 | 生图原稿 | 输出 | 状态 |
|---|---|---|---|
| cloudwakeIcons + Outlines | art/raw/image-39ed3340.jpg | art/out/ | 完成，作为风格锚点 |
| props | art/raw/image-f903d859.jpg（6×3 原稿，按 --order 取 16 格） | art/out/ | 完成 |
| cloudwakeGems + Outlines | art/raw/image-33c5cc00.jpg | art/out/ | 完成 |
| cloudwakeSkills + Outlines | art/raw/image-d18a1f5f.jpg | art/out/ | 完成 |
| cloudwakeGrowth + Outlines | art/raw/image-1b163320.jpg | art/out/ | 完成（第一版偏银蓝，已重出） |

| cloudwakeSpells | art/raw/image-85c38e5a.jpg（黑底，--key black） | art/out/ | 完成 |
| heroes | art/raw/image-c407d7a1.jpg（6×3 原稿，--objects 取 12 帧） | art/out/ | 完成，待真机看动作连贯 |
| actors | art/raw/image-56a68892.jpg（--objects） | art/out/ | 完成 |
| bosses | art/raw/image-5a206fac.jpg（--objects） | art/out/ | 完成 |
| cloudwakeHeroes | art/raw/image-4a19fb62.jpg（--objects，整体上移 44px 对齐头像裁切） | art/out/ | 完成 |

已替换进 assets/（RGBA 原图）与 assets/wechat/（Pillow 量化 PNG8，同尺寸），npm run cocos:sync 会同步到 cocos/assets/bundles/。重新生成：`python3 scripts/art_cutout.py art/raw/<原稿> art/out/<图集>.png …`（参数见上表）。

## 资源清单（按批次）

| 批次 | 图集 | 尺寸 / 格子 | 内容 |
|---|---|---|---|
| 1 | cloudwakeIcons | 1024² · 4×4 @256 | 武器 法衣 冠饰 履靴 灵戒 护符 灵石 灵晶 飞剑 灵宠 心法 锻造 主线 丹药 地图 法阵 |
| 1 | props | 1024×1280 · 4×4 @256×320 | 场景摆件 16 种 |
| 2 | cloudwakeGrowth | 768² · 3×3 @256 | 三武器 三灵宠 三法宝 |
| 2 | cloudwakeGems | 512² · 2×2 | 四色灵晶 |
| 2 | cloudwakeSkills / Spells | 384² 3×3 / 256² 2×2 | 法诀图标 |
| 3 | actors | 1024×960 · 4×3 @256×320 | 12 种妖怪 |
| 3 | heroes / cloudwakeHeroes / bosses | 见原图 | 主角、立绘、首领 |
| 4 | terrain / sunriseStone / 场外云海 | 不透明 JPG | 地面、场外 |
| 5 | UI 切图 | 九宫格 | 面板、按钮、页签、底座、卡框 |
| 6 | vfx* | 512² RGBA | 特效序列（风格微调，最后做） |

## 界面 UI 切图（第 5 批）

| 原稿 | 内容 |
|---|---|
| art/raw/ui-buttons.jpg | 四态方按钮、圆按钮两态、灵晶孔、印章环、资源胶囊、页签轨道、菱形饰、红点 |
| art/raw/ui-panels.jpg | 卷轴面板、玉牌标题、选中页签、卡背、三品质卡面、底部导航条、提示丝带 |

`python3 scripts/build_ui_kit.py` 把两张原稿抠图、缩放成设计像素尺寸，打成 512² 的
`assets/ui-kit.png`（量化版 `assets/wechat/ui-kit.png`），并生成
`cocos/assets/scripts/game/ui/UiKitLayout.ts`（每块的矩形与九宫格边距）。
UiSkin 加载到 uiKit 贴图后，用手绘切图替换同名的代码绘制皮肤；贴图缺失时自动退回代码绘制。
九宫格规则：装饰只放四角，四边是可拉伸的均匀边带，中心平涂。

## 第 7 批（2026-12-06）新界面设计稿配套资源

10 张新设计稿（art/concepts/bag、bag-detail、forge-merge/forge/socket/gems、
cultivation-realm/skills/mind、story）元素的图集原稿：

| 原稿 | 内容 | 产出 |
|---|---|---|
| art/raw/ui-bag.jpg | 行囊底座、三色装备勋章环、武力横幅、四维胶囊、翻页键、卡框、金锁、锦囊 | ui-kit.png（新增键 bagPedestal/equipMedal1-3/bannerRed/chip*/bagCard 等） |
| art/raw/ui-detail.jpg | 展示窗框、品质垂旗、+N 翼徽、等级徽、镶孔满/空、上升箭头、关闭键、卷轴轴头、金箭、金菱、朱印 | showcaseFrame/qualityTag/socketFull/socketEmpty/arrowUp/waxSeal 等 |
| art/raw/ui-stats.jpg | 攻/血/防/暴小图标、玄铁矿石、灵石堆、灵晶六边格、加号键 | iconSword/iconHeart/iconShield/iconSpark/iconOre/hexCell/iconCoins/plusBtn |
| art/raw/ui-realm.jpg | 打坐主角、莲台、灵气、光环（去品红晕后合成） | assets/wechat/realm-hero.png（合成图，光环在后→灵气→莲台→主角） |
| art/raw/ui-mind.jpg | 三道印（锋行/养息/守一）、六天赋节点、锁定节点、心法位明/暗 | pathRed/pathJade/pathGold/node*/nodeLocked/pipOn/pipOff |
| art/raw/ui-story.jpg | 三章圆形小景（山门/竹林/古殿）、朱印、奖励格、水墨曲径 | vignette*/sealDone/rewardCell/inkPath |
| art/raw/ui-scenes2.jpg | 工坊四景不透明插画（熔炉/锻砧/八卦阵/灵晶玉盘），直接裁切 | assets/wechat/scene-forge-cauldron/anvil/bagua/disc.jpg |

- 修行·法诀三张卡面的大徽章直接复用 cloudwakeSkills 图标放大；
  道途转修三张卡用 cloudwakeHeroes 已有立绘裁切，叠加 bagCard/卡框。
- 新键已并入 ui-kit.png（build_ui_kit.py PIECES2），场景图与打坐立绘进了 sync 清单
  （资源计数 41 → 46）。
- 已知取舍：光环/灵气的品红晕经 depink 后仍有淡紫残边（视作灵气质感保留）；
  行囊横幅为合并格裁切，九宫格拉伸区已设宽边距。
