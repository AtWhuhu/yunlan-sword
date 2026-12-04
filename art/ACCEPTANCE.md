# 0.9.x 界面重做 Mac 验收清单

构建：
```
git pull
npm run cocos:sync && env -u ELECTRON_RUN_AS_NODE COCOS_CREATOR_PATH=/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator npm run cocos:build:web
npm run cocos:probe
```
美术和布局整体换过，`cocos:probe` 与 `.probe/golden/` 的截图对比会大面积报差异，属预期；确认画面后再更新基准图。
draw call 数字请记下来，手绘切图与代码绘制的纯色块不在同一张贴图上，可能比之前多。

服务器侧已验证：`npm test` 303 通过 / 1 跳过 / 0 失败，`cocos:typecheck` 无错误。以下都还没有在真机或 Creator 里看过。

| # | 项目 | 看什么 | 相关文件 |
|---|---|---|---|
| 1 | 战斗场地 | 站在场地中央时上下左右都是石板地，没有淡紫色空白；走到边缘时外面是云海贴图，没有直线边框；云海平铺有无接缝 | sync.js `arenaBoundary`/`tileRange`，BattleLayer.ts `seaSlabs` |
| 1 | 地面 | 新石板地平铺是否有明显重复或接缝；角色和剑气在上面是否够醒目 | assets/wechat/cloudwake-sunrise-stone.jpg |
| 2 | 法诀栏 | 三颗 64px 圆钮坐在玉石底座上；名字在按钮下沿的丝带里，不被底部安全区切掉；左端“自动/手动”小牌不和技能名重叠 | BattleHud.ts `DockW` |
| 2 | 拖动提示 | 战斗中不再出现“按住空地拖动行走” | BattleHud.ts |
| 2 | 技能浮标 | 自动释放不再弹技能名；手动释放弹金色卷轴样式的名字 | engine.js `cast`，fx.js |
| 3 | 关卡页 | 山水地图上 8 个节点是否落在画里的石台上；当前关发光；首领关显示首领头像；点节点后下方卡片切换并显示“启程/重游/未开启/星数不足”；区域页签锁定为灰色、无“锁 ·”文字 | MenuScreens2.ts `STAGE_NODES`，menus2.js `stagesSection` |
| 4 | 问剑塔 | 塔身插画上 5 块楼层牌，已通关盖印、当前层高亮、每 5 层有宝物图标；上/下按钮翻页；未开放时整塔压暗并居中一句提示，不再压在格子上；奖励不再出现 [object Object] | MenuScreens2.ts，menus2.js `towerSection` |
| 5 | 巡猎页 | 顶部猎场插画、区域页签、三个设置牌一行、在线/离线两个大按钮、底部上次战报 | MenuScreens2.ts farm 段 |
| 6 | 结算页 | 牌匾和标题弹入、三颗星逐颗亮起、用时和奖励数字从 0 滚动、掉落格逐个翻出；遮罩变浅能看到战场；底部只剩一行“掉落已自动收入行囊”；结算时下方提示条隐藏；按钮写“返回历练” | BattleHud.ts `ResultScreen` |
| 7 | 字号 | 界面上没有 11px 以下的字（战斗头像、背包格、工坊等） | BattleHud.ts / MenuLayer.ts / MenuScreens2.ts |
| 7 | 资源胶囊 | 只有灵石、玄铁两项时两颗胶囊居中均分 | MenuLayer.ts `PanelShell` |
| 8 | 手绘 UI 切图 | 按钮、面板、卡片、页签、导航条；矮按钮（24–27px）圆角是否被压扁；按钮下的 3px 代码厚度条是否多余 | assets/wechat/ui-kit.png，UiSkin.ts |
| 8 | 图集 | 主角攻击帧切换是否跳动；头像框里剑修发髻是否被裁；妖怪和首领脚下阴影是否对齐 | heroes / actors / bosses / cloudwakeHeroes |
| 8 | 特效 | 剑修斩击、格挡改为青玉色；光环法阵由紫青改为青玉加金；其他特效沿用原图，只看是否与新画风冲突 | fx.js，assets/wechat/vfx/vfx-aura.png |

## 已知没做到的

- 地面是俯视平铺贴图，靠现有 0.46 纵向压缩表现透视，没有另画透视地面。
- vfx 16 张序列帧没有重新生成（64 帧序列用生图模型画不出连贯动画），只改了不合配色的颜色。
- 第一批 14 张图集按饱和度测量不低于设计稿（HSV 饱和度均值 80–114，设计稿 56，含纸色背景），没有重做；风格是否一致仍需你在真机上判断。
- 法诀栏、结算页、关卡页、问剑塔、巡猎页的坐标都是按 432 设计宽度写的，没有在真机上调过。
