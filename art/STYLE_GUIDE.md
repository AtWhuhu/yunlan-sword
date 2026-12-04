# 云岚剑记 美术资源风格与统一提示词

方向定稿：2026-12-04 五屏概念图（战斗、关卡、巡猎、问剑塔、玉简三选一），
存放于 `art/concepts/`：image-c457757e（战斗）、image-f54a84ae（关卡）、
image-e26b7fd9（巡猎）、image-c09fd7b5（问剑塔）、image-a84b48f6（玉简）。

## 生图方式

- 模型：google / gemini-3.1-flash-image，用 `edit_image` 多参考图输入（已验证支持，
  参考图顺序即提示词中的 image 1 / image 2 …）。
- 参考图固定两类：
  1. **版式参考**：现有同名图集（决定格子数、顺序、每格内容）。
  2. **风格锚点**：`art/anchors/style-anchor.png`（首张通过验收的新图集，之后所有图集都附它）。
- 该模型不能直接输出透明 PNG：一律在纯品红 #FF00FF 底上生成，再用
  `scripts/art_cutout.py` 抠图、按格子切分/对齐、缩放到原图集尺寸。
- 描边图集（`*Outlines.png`）不生图，由脚本从新图集的透明通道生成。

## 统一提示词

每次调用都用「STYLE + 资源段 + RULES」三段，STYLE 与 RULES 逐字不改。

STYLE：
```
Hand-painted Chinese xianxia mobile game art, Q-version chibi proportions, soft watercolor
shading on rice-paper texture with clean dark ink outlines. Palette: celadon jade green
(#5fa58f, #2f6f62), gilded gold (#e0b65a, #b8862f), warm ivory (#f3ead6), ink black accents,
cinnabar red accents (#c8553d). Soft light from top-left, gentle warm rim glow, rich detail,
polished game asset quality, consistent with the style of the reference anchor image.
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
