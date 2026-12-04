# 短局刷关改造实施计划

> 依据：[设计总纲](../DESIGN.md)、[局内短局](GAMEPLAY_GROWTH_PLAN.md)、[局外成长](PROGRESSION_CAPS_DESIGN.md)
> 原则：每阶段单独提交；改动先留工作区审查；每阶段结束 `npm test` 全绿。

## 进度

| 阶段 | 状态 | 说明 |
|---|---|---|
| P1 短局核心 | 代码完成，待审查提交 | 2026-12-04；`npm test` 310 项 309 通过、1 跳过；typecheck 通过；原生构建与探针待 Mac 验证。详见下方「P1 完成记录」 |
| P2 系统精简与存档 v4 | 代码完成，待审查提交 | 2026-12-04；与 P3 并行。见「P2/P3 完成记录」 |
| P3 界面重排 | 服务器侧完成，待 Mac 验证 | 2026-12-04；`npm test` 300 项 299 通过、1 跳过；typecheck 通过；字体重裁、构建、探针重录待 Mac |
| P4 平衡调优 | 未开始 | 承接 P1 遗留第 1、2、4 项 |

## 改造前规模

| 区域 | 规模 |
|---|---|
| `src/` 共享逻辑 | 27 个文件，9861 行；`engine.js` 占 4407 行 |
| `cocos/assets/scripts/` 原生界面与战场 | 约 10900 行；`MenuScreens2.ts` 1370、`MenuLayer.ts` 1296、`BattleHud.ts` 1116、`BattleLayer.ts` 917 |
| `test/` | 31 个测试文件，6518 行 |

---

## P1 短局核心（竞技场 + 时间轴 + 三种关卡）

### 1.1 关卡数据 `src/content.js`

- `MISSION_TYPES` 九种改为 `clear`（清剿）、`hold`（坚守）、`boss`（首领）。
- `ORDERS` 改为固定布局：第 1、2、4、5、7 关清剿，第 3、6 关坚守，第 8 关首领。
- `target` 公式：清剿 `40 + region × 8`，坚守 75 秒，首领 1。
- 每关加 `hazard` 字段，取本境 `REGIONS[].hazard`。
- `MAP_OPENERS` 只保留剧情文案，各境第 1 关改为清剿。
- `MISSION_NAMES`、关卡 `story` 文案同步改写。

### 1.2 场地 `src/maps.js`、`src/world.js`

- `MAPS` 六张大地图（4000×4000～5400×4800）改为六张竞技场布局（约 900×1400），只保留地面纹理、边界和少量障碍装饰。
- `world.js` 删除 `ESCORT_ROUTE`、`POINTS` 中的灵灯、妖巢、裂隙点位；`pathTo` 寻路保留给妖灵追击，删除玩家寻踪用法。
- `makeWorld(stageId, camp)` 的 `camp` 分支删除（宗门不再可走动）。

### 1.3 战斗引擎 `src/engine.js`

| 方法 | 处理 |
|---|---|
| `objective()`、`updateMission()` | 重写为三种类型；新增 `runClock`，90 秒超时判负（坚守关为满时判胜） |
| `updateWaves()`、`spawnPack()` | 改为按时间轴分三段刷怪：0～25 秒普通、25～60 秒精英、60 秒后首领或精英潮 |
| `cacheStatus()`、`escortStatus()`、`keepsCacheProgress()` | 删除 |
| `spawnVanguardWave()`、`vanguardAbility()` | 删除；前锋改普通清剿 |
| `autoHunt()` | 简化为“自动走向最近敌人”，删除跨地图寻路与路标 |
| `pickup()`、`collectNearby()`、`gather()` | 改为局末与无双时自动吸取；行囊满自动分解 |
| `claimVictory()` | 计算星级（通关、60 秒、未倒下）写入 `profile.stars` |
| `restore()`、`checkpoint()`、`restoreDrops()` | 简化：局内不再存中途进度，退出即放弃本局 |
| `hurt()` 中死亡处理 | 失败结算，保留一半掉落 |
| `nextStage()`、`returnCamp()` | 结算后回到历练页 |

新增地脉词缀刷新逻辑，复用现有 `hazard` 系统（石震红圈、毒雾、冰阵、地火、羽刃、潮涡）。

### 1.4 悟道玉简 `src/boons.js`

- `BOON_KILL_STEP` 28→18、`BOON_KILL_GROWTH` 10→8、`BOON_MAX_OFFERS` 5→4、`BOON_OFFER_COOLDOWN` 22→15。
- 精英击杀每只触发一次；单局保底 2 次（25 秒和 60 秒节点补发）。
- 本阶段暂不删 `cm_artifact`（P2 随法宝一起删）。

### 1.5 战场渲染 `cocos/assets/scripts/game/battle/`

- `BattleLayer.ts`：删除灵舟（`spirit-boat-art.js`）、三桥（`three-bridges-art.js`）、灵灯、妖巢、裂隙绘制；地面改为竞技场尺寸；加竞技场云雾边界。
- `fx.js`、`sync.js`：删掉对应同步字段。
- 删除文件：`spirit-boat-art.js`、`three-bridges-art.js`。

### 1.6 战斗界面 `cocos/assets/scripts/game/ui/`

- `model/hud.js`：`objectiveModel` 改为“计时 + 目标进度”；删 `interactModel`、`pickupModel` 的拾取提示；`resultModel` 加星级显示。
- `BattleHud.ts`：顶部加计时条；结算卡片显示 1～3 星、掉落列表、“最划算的一步提升”。
- `model/menus2.js` 的 `mapModel`：关卡格显示星级。

### 1.7 测试

| 文件 | 处理 |
|---|---|
| `test/escort-and-openers.test.js` | 删除 |
| `test/engine.test.js`、`test/combat-thrill.test.js`、`test/playtest-regressions.test.js`、`test/map-music-autohunt-vfx.test.js`、`test/aggro.test.js` | 删掉旧任务模板与大地图用例，改写为三种关卡 |
| `test/boons.test.js` | 改新阈值 |
| `test/victory-reward.test.js` | 加星级 |
| 新增 `test/short-run.test.js` | 时间轴分段、90 秒判负、坚守判胜、星级、失败保留一半 |
| `scripts/playthrough.mjs` | 改按关卡计时模拟，输出每关用时 |

**验收**：`npm test` 通过；模拟中以推荐武力打清剿关在 60～90 秒内完成。

### P1 完成记录（2026-12-04）

**执行**：p1-core（引擎）与 p1-render（渲染）两个子智能体并行，模型 Claude Opus 5.5。47 个文件，+2325 / −3538 行。

**定稿接口**（取代临时约定文档 `REWORK_P1_CONTRACT.md`）：

| 项 | 定稿 |
|---|---|
| 关卡 | `STAGES[i].type` 为 `clear` / `hold` / `boss`；`target` 清剿 `40 + region × 8`、坚守 75、首领 1；`hazard` 按境为 `quake/poison/frost/fire/feather/vortex`，另有中文 `hazardName` |
| 常量 | `RUN_LIMIT = 90`、`HOLD_SECONDS = 75`（`src/content.js`）；`BOSS_ARRIVAL = 60`、`BOSS_INTRO = 2`、`CLEAR_PACE = 60`、`CLEAR_PACK_GAP = 3.5`（`src/engine.js`） |
| 单局状态 `g.mission` | `clock`、`limit`、`phase`（`vanguard` / `elite` / `finale`）、`kills`、`finished`、`failed`、`failReason`（`timeout` / `downed`）、`downed`、`stars`、`starFlags`、`loot`、`bossIntro`、`claimed`（胜利即自动领取） |
| 目标 `g.objective()` | `{ title, detail, ratio, timeLeft, phase, target, focus?, guards? }`；`target` 为数字，指向的敌人在 `focus` |
| 场地 | `layout` 为 900×1400，含 `spawn`、`center`；熔火境 `pools`、`poolRadius`，潮涡境 `tideRadius`；`world.objects` 恒为空 |
| 星级 | `src/stars.js`：`BOSS_STAR_GATE = 16`、`STAR_FAST_SECONDS = 60`、`STAR_HOLD_HP = 0.5`；未满星时 `g.enter(首领关)` 返回 false，已通关的不受限 |
| 存档 | `checkpoint` 只存 `{ worldVersion: 6, stageId, camp: true }`，读档回宗门 |
| 宗门 | `g.inCamp` / `returnCamp()` 保留为休整状态，无对象无敌人（P3 改为历练页后再定去留） |

**与设计文档的偏离**：

| 偏离 | 原因 | 处理 |
|---|---|---|
| 文案“清剿”在代码中写作“清妖”；关卡名为巡山除祟、斩妖清道、破阵扫荡、扫清妖潮、扫荡前锋、百妖围境、坚守灵脉、灵脉决战 | 服务器无源字体，新字无法裁进字库 | P3 在 Mac 上重裁字体后可改回 |
| 失败页按钮写“收益最高的一步”，设计为“最划算的一步提升” | 同上，“划”不在字库 | 同上 |
| 挂机行囊满时自动分解，原为留在地面 | 与局内规则统一 | 已同步写入局外文档 |
| 失败只对未吸取的地面掉落减半，已入账的灵石、修为不扣 | 符合“失败不扣任何东西” | 维持 |

**遗留问题**：

| # | 问题 | 归属 |
|---|---|---|
| 1 | 首领关推荐武力下三职业合计 8 次超时（第 60 秒出场，只剩 30 秒）；提前到 45 秒仍有 6 次，根因是首领血量 | P4 |
| 2 | 清剿用时由刷怪速度决定（平均约 61 秒，21/90 关不足 60 秒），二星拉不开差距 | P4 重标怪物血量 |
| 3 | 三星“未倒下”在胜局恒为真，倒下即判负 | P2 加入复活类破境质变后生效 |
| 4 | 模拟角色只用装备与锻造，第三境起达不到推荐武力（第六境约 2 万 / 3.2 万） | P4 先改 `playthrough.mjs` 的养成策略 |
| 5 | 设置里“靠近自动拾取”开关已无作用 | P3 |
| 6 | 探针按钮 id 变更：`keepLooting`→`stageAgain`，`recover0～3`→`bestStep`、`recoverAlt0～2`，删除 `interact`、`pickup`；`.probe/golden/` 全部失效 | P3 重录 |
| 7 | 待 Mac 目视：竞技场云雾边界、亮色玉石竞技场边线对齐、目标卡计时条、结算卡排版、首领横幅、关卡格星级与门槛进度条、熔火炉口与潮环 | P3 前先看一次 |

`scripts/cocos-probe.mjs` 中残留的 `mission.huntTarget` 已由 lead 改为重置 `kills` 与 `clock`，需在 Mac 跑探针确认。

---

## P2 系统精简与存档 v4

### 2.1 删除的系统

| 文件 | 处理 |
|---|---|
| `src/late-content.js` | 删 `FLIGHTS`、`GEAR_SETS`、经脉、藏录、每日试炼定义；`LATE_SYSTEMS` 只留塔 |
| `src/progression.js` | 删飞剑、藏录、铭套、洗炼、经脉相关函数与字段（`feathers`、`ink`、`setDust`、`washSand`、`tokens`、`flights`、`codex`、`nodes`、`reroll`、`daily`）；保留 `tower` |
| `src/trials.js`、`src/trials-combat.js` | 合并为问剑塔逻辑；每日试炼并入“每日首次挑战奖励翻倍” |
| `src/growth.js` | 删 `ARTIFACTS`、灵晶共鸣 `gemSets`；`MIND_NODES` 改造为破境天赋 |
| `src/engine.js` | 删 `castArtifact()`、`usePotion()`、`buyPotion()`、`beginTrial()` 中的每日试炼分支、飞剑骑乘 |
| `src/boons.js` | 删 `cm_artifact` |

### 2.2 改造的系统

| 文件 | 处理 |
|---|---|
| `src/profile.js` | 破境去掉 `essence`；删 `potions`；`version` 3→4 |
| `src/growth.js` | 灵宠培养改为修为 + 灵石；首通 1-3、2-8、4-8 赠灵宠；新增破境天赋选择与重修 |
| `src/farming.js` | 删 `FARM_BUDGETS`、`monsterUpkeep`、`fundEnemy` 等预扣逻辑；可挂条件改为三星 |
| `src/progression-caps.js` | 删 `ARTIFACT_LEVEL_CAPS`、`FLIGHT_LEVEL_CAPS`；`TOWER_FLOOR_CAPS` 改 `[0,5,10,18,25,30]`；`realmUnlockRequirement` 首领名改正 |
| `src/combat-balance.js` | `REGION_DMG_MULT` 改为 `[1,1.5,2.1,2.9,3.9,4.8]` |
| `src/upgrade-availability.js`、`src/upgrade-effects.js` | 红点只覆盖装备、境界、助战、问剑塔 |
| `src/content.js` `ACHIEVEMENTS` | 并入主线首通奖励 |
| `src/engine.js` | 新增破境质变：结丹本命金丹、元婴分身、化神开局赠玉简、洞虚四选一、合道绝技加成、渡劫无双延时 |

### 2.3 存档迁移 `cleanProfile`

- v3 存档识别后按 [局外成长第七节](PROGRESSION_CAPS_DESIGN.md) 折算：被删系统投入、材料余量、灵脉核心、回春丹换成灵石和修为；铭套转副词条；心法点清空并按境界补发天赋选择；已通关记一星。
- 折算比例单独放常量表 `src/migration-v4.js`，便于调整。

### 2.4 测试

| 文件 | 处理 |
|---|---|
| `test/trials.test.js`、`test/progression.test.js` | 改写为问剑塔 |
| `test/growth.test.js` | 删法宝、共鸣；加破境天赋 |
| `test/farming.test.js` | 删预算用例；加三星限制 |
| `test/progression-caps.test.js`、`test/progression-gear.test.js`、`test/combat-balance.test.js`、`test/rebalance.test.js`、`test/upgrade-availability.test.js`、`test/gear-effects.test.js` | 按新表改 |
| 新增 `test/migration-v4.test.js` | 用一份满系统 v3 存档，断言装备与进度不丢、折算数额正确 |

**验收**：`npm test` 通过；旧存档迁移测试通过。

---

## P3 界面重排

### 3.1 导航与页面

| 位置 | 处理 |
|---|---|
| `model/menus.js` `NAV_TABS` | 改为 4 页签：历练、行囊、修行、助战 |
| `model/menus.js` `homeModel` | 删首页三张系统卡片，首页即历练页 |
| `model/menus.js` `CAMP_BUILDINGS`、`campModel` | 删除（默认方案） |
| `model/menus2.js` `progressionModel`（飞剑、经脉、藏录、铭套、试炼） | 删除，问剑塔并入历练页 |
| `model/menus2.js` `growthModel` | 改为助战页，只剩灵宠 |
| `model/menus2.js` `cultivationModel` | 加破境天赋选择 |
| `model/menus2.js` `mapModel`、`farmingModel` | 合并进历练页 |
| `model/menus.js` `settingsModel` | 删回春丹购买；改为右上角齿轮弹层 |
| `model/menus.js` `helpModel` | 文案按新玩法重写 |
| `model/hud.js` `skillsModel` | 删法宝按钮 |
| `model/hud.js` `dockModel`、`gearDrawerModel`、`moreModel` | 删回春丹；战斗中只留气血体力、计时目标、三法诀、无双、暂停 |
| `MenuLayer.ts`、`MenuScreens2.ts` | 删对应节点树：宗门、进阶阁、宝库筛选等；新增历练页 |
| `model/state.js`、`model/input.js`、`model/layout.js` | 面板 ID 与路由同步 |

### 3.2 资源

- 删除 `assets/wechat/cloudwake-sect-map.jpg`（约 324 KB）；`cloudwake-rooms.jpg` 中飞剑台、心法室等场景图按需裁掉。
- `cloudwake-growth.png` 九枚养成插画中法宝、飞剑图删除或保留备用。
- 新增文案后更新 `assets/yunlan-sans.coverage.json`，运行 `scripts/subset_font.py` 裁剪字体，跑 `test/font.test.js`。
- `scripts/build_wechat_art.py`、`scripts/sync-cocos.mjs` 同步资源清单。

### 3.3 色板

- 合并 `model/menus.js` 的 `P` 与 `UiSkin.ts` 为一份；修正 `jade`（实为紫色）、`violet`、`coral` 等旧命名。
- 具体视觉风格等你提供改版截图与不满意之处后再定，本阶段只做结构和色板统一。

### 3.4 测试与回归

- `test/native-ui.test.js`、`test/native-ui-menus.test.js`、`test/cocos-migration.test.js`、`test/cocos-native-sync.test.js`、`test/cocos-fx.test.js` 按新结构改写。
- **需在 Mac 上执行**：`npm run cocos:build:web`、`npm run cocos:probe`，重录 `.probe/golden/`；`npm run cocos:build:wechat` 与 `node scripts/check-cocos-wechat.mjs` 检查包体。

---

## P2/P3 完成记录（2026-12-04）

**执行**：四个子智能体并行，按临时约定 `REWORK_P2_CONTRACT.md` 分文件归属（已并入本节后删除）。p2-core（SWE-2.1，引擎）、p2-meta（SWE-2，局外数据）、p2-migrate / p2-migrate2（DeepSeek V4.1 Flash，存档迁移；前者上下文耗尽未留文件，后者接手）、p3-ui（SWE-2，界面）。P1 未提交，P1 工作区快照在 `.rework/`。累计工作区相对 HEAD：73 个已跟踪文件，+4951 / −8715 行。

**验证**：`npm test` 300 项 299 通过、1 跳过（原有 QA 覆盖层跳过项）；`npm run cocos:typecheck` 通过；`scripts/playthrough.mjs` 剑修 48 关全胜，清剿 30 关平均 60.5 秒，19 关落在 60～90 秒；p2-core 报告三职业 144 关 140 胜，4 关首领超时（P1 遗留 1）。

**定稿接口**：

| 项 | 定稿 |
|---|---|
| 存档 | `version: 4`；`cleanProfile` 遇 v3 先调 `src/migration-v4.js` 的 `migrateV3`；修为字段 `profile.cultivation` |
| 迁移折算 `MIGRATION_RATES` | 被删系统的灵石投入返 0.4 灵石 + 0.12 修为，玄铁投入按 0.5 折灵石；材料每单位 `{灵石, 修为}`：`essence` {0,80}、`potions` {25,15}、`feathers` {60,40}、`ink` {50,35}、`setDust` {45,30}、`washSand` {45,30}、`tokens` {60,45}、`eggs` {80,40}、`petFood` {18,12}、`petSigils` {55,35}、`artifactDust` {40,30}；铭套效果转副词条，最多 3 条 |
| 破境天赋 | `TALENTS` 9 节点三道途，`chooseTalent` / `resetTalents`；`growth.talents` 长度 = 境界（≤7）；界面名“心性” |
| 破境质变 | `REALM_MUTATIONS` / `realmMutations(realm)`（`src/engine.js`）：`spawn_burst` 筑基爆体（50 伤、半径 120、冷却 1.5 秒）、`golden_core` 结丹灵弹、`avatar_extra` 元婴、`free_boon` 化神赠玉简、`insight_four` 洞虚四选一、`fusion_amp` 合道神通 +30%、`storm_longer` 渡劫无双 +2 秒 |
| 灵宠 | 首通赠宠 `STAGE_PET_GRANTS = {2: ember, 15: moss, 31: mist}`；培养用修为 + 灵石 |
| 首通奖励 | `FIRST_CLEAR_BONUS`（`src/content.js`），取代成就与 `claimAchievement` |
| 问剑塔 | `progression.tower = { best, claimed, dailyBonusDay }`；每层 60 秒三波；结算唯一入口 `claimTowerFloor`；每日首挑最高层翻倍（北京时间日序） |
| 挂机 | 免费，需三星 |
| 导航 | 4 页签：历练、行囊、修行、协战；历练页分区 `ui.adventureTab ∈ {stages, farm, tower}`；设置为顶部弹层 |
| 色板 | `cocos/assets/scripts/game/ui/model/palette.js` 的 `UI_COLORS` |
| 新增按钮 id | `adventureSettings`、`storyOpen`、`towerFloor{n}`、`towerStart`、`talentSlot{n}`、`talent{r}{c}`、`talentReset`、`petPick{n}`、`petAct{n}`、`petsBack`、`closeSettings`、`closeHelp`、`realmBack`、`dock{n}`、`lockB` |
| 删除按钮 id | `homeSys{n}`、`homeSettings`、`homeStory`、`growth*`、`mind*`、`gp{n}`、`gact{n}`、`camp*`、`farmRegion*`、战斗抽屉系（`ui-gear`、`ui-skills`、`ui-more`、`battleDockShield`、`battleGear*`、`battleMore*`、`battleSkills*`） |

**与设计文档的偏离**（多数因字库缺字，Mac 重裁字体后可改回）：

| 偏离 | 原因 |
|---|---|
| “破境天赋”界面名为“心性” | 缺“赋” |
| “助战”页签名为“协战” | 缺“助” |
| “合道绝技”质变名为“合道神通” | 缺“绝” |
| “灵宠入队”提示为“灵宠已入手” | 缺“队” |
| 元婴分身简化为“无双期间法诀 0.22 秒后以 60% 伤害追加一次” | 约定允许的简化 |
| 宗门地图资源出包，文件 `cloudwake-sect-map.jpg` 保留 | 是否删文件待定 |

**线上 main（0.8.4）web-mobile 试玩报告处理**：

| # | 问题 | 处理 |
|---|---|---|
| 1 | 点按空地不移动 | 已修：`input.js` 松手未拖动时换算世界坐标并移动 |
| 2 | 拖动不生效、提示不消失 | 已修一处可疑原因：无动作热区不再吞掉地面触摸。需在微信开发者工具与真机复核 |
| 3 | 前快后堵、找不到残怪 | P1 竞技场与时间轴刷怪应已缓解，待 Mac 实测 |
| 4 | 督战使无头目战感 | P1 已删境门前锋；首领有横幅与预警圈 |
| 5 | 无双充能过快、演出遮挡 | 未改。充能归 P4，演出透明度归 P3 视觉 |
| 6 | 玉简要点两次 | 已改为单击即生效 |
| 7 | 设置、说明无返回 | 已加 `closeSettings`、`closeHelp` |
| 8 | 无自动寻敌开关 | 已加入设置弹层 |
| 9 | iOS 模拟器 Safari 黑屏 | 待 Mac 与真机复核 |

**遗留问题**：

| # | 问题 | 归属 |
|---|---|---|
| 1 | 首领关超时（P1 遗留 1） | P4 |
| 2 | 帮助页桌面提示写“M 历练”，实际 M 键打开行记 | P3 收尾 |
| 3 | 工坊（`forge`）只能从装备详情进入，无导航入口 | 待确认是否符合预期 |
| 4 | `src/recovery.js` 对 `setId` 只做恒为空兼容，可后续清理 | P4 前清理 |
| 5 | `scripts/playthrough.mjs` 含字库外的“荐”（不在字体扫描范围） | 不影响 |
| 6 | 新增探针场景 `menu-adventure*`、`menu-cult-talents`、`menu-pets` 等全部需重录金图 | Mac |

**Mac 待办**：

1. 用 `scripts/subset_font.py` 把赋、助、绝、队等字裁进字库，再改回上表偏离的文案。
2. `npm run cocos:build:web` 后 `npm run cocos:probe`，重录 `.probe/golden/`。
3. 目视：历练页三分区、塔层 6 列格、协战锁定卡、设置弹层，以及 P1 遗留 7 的各项。
4. 微信开发者工具与真机：点按与拖动移动、iOS 黑屏。
5. `npm run cocos:build:wechat` 与 `node scripts/check-cocos-wechat.mjs`，包体 < 8 MiB。

---

## P4 平衡调优

- 用 `scripts/playthrough.mjs` 三职业各跑一遍，重新标定 `STAGE_POWER_TABLE`、`FIRST_REGION_POWER`、掉率、问剑塔层数值。
- 核对体感目标：新境首关 3～4 刀、毕业 2 刀以内、清剿 60～90 秒。
- 微信真机试玩，收集反馈后再调。

---

## 文档同步

- `README.md`：架构说明与版本记录加 0.9.0 条目，删除大地图、灵舟等旧描述。
- `cocos/README.md`：面板清单更新。
- `AGENTS.md`：不变。

---

## 风险与依赖

| 项 | 说明 |
|---|---|
| `engine.js` 改动面大 | P1 会重写约三分之一；按方法拆小步提交，每步跑测试 |
| 原生构建只能在 Mac 上做 | P1、P2 只动 `src/` 与纯 JS 模型层，服务器可验；P3 起需要你在 Mac 上跑构建与探针 |
| 探针 golden 全部失效 | P3 后必须重录，旧截图回归不能作为验收依据 |
| 旧存档 | v4 迁移必须先有测试再改 `cleanProfile` |
| 待确认项 | 助战选灵宠、删宗门地图、首领 16 星、失败留一半；不改按默认执行 |
