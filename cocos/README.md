# 云岚剑记 · Cocos Creator 迁移工程

**当前是源代码检查点，不是已经构建验收的 Cocos 发行版。** 需要 Cocos Creator 3.8.8（Windows/macOS）完成首次导入、网页构建和微信小游戏构建。原网页／微信 Canvas 版本仍保留，试玩链接尚未切换到本工程。

源码以 [AtWhuhu/yunlan-sword](https://github.com/AtWhuhu/yunlan-sword) 私有仓库为准。用户目前决定暂不构建本版本，不启用 macOS／Windows 构建会话。以下步骤供将来恢复构建时使用。

## 工程内容

- `assets/scenes/Launch.scene` 是启动场景，挂载 `YunlanBootstrap`。
- 启动组件使用 Creator 的资源包、节点、Sprite、Graphics、Label、Mask、触摸事件、AudioSource 和生命周期。不是 WebView，也没有把旧游戏画到纹理再显示；`DrawContext` 仅保留原布局的绘制词汇，由原生节点后端执行。
- `assets/scripts/generated/GameRuntime.ts` 由仓库根目录 `src/` 生成。战斗、掉率、耐久、48道历练、九条养成、挂机经济、旧存档迁移和已批准布局只维护一份。
- 山云、PNG 图标、独立外层描边和品阶辉光沿用原资产。角色待机沿用原局部变形算法，由 128 个可合批的原生 Sprite 四边形执行；不使用简陋3D替身。
- `assets/bundles/{world,characters,sound}` 是由原始素材生成的三个本地资源包；微信配置为普通分包。图片和两款中文字体只使用 PNG/JPG/TTF。资源包内保留字体授权。
- 存档继续使用 `yunlan-rpg-v3`。网页同源存档原位读取；不同域名或浏览器与微信之间需要导出／导入 JSON。微信继续通过剪贴板导入／导出，不需要 AppSecret 或上传密钥。

## 从完整仓库重新生成

在仓库根目录执行：

```sh
npm ci
npm run cocos:sync
npm ci --prefix tools/cocos-dev
npm run cocos:typecheck
npm test
```

已打包的 Creator 源码检查点包含生成资源与共享玩法模块，可以直接用 Creator 打开本目录，不必先运行 npm。请不要直接修改 `generated/` 或 `bundles/`；完整仓库通过 `cocos:sync` 会重新生成它们。

## 官方构建

1. 使用官方 Cocos Creator **3.8.8** 打开本目录，等待资源导入完成。
2. 打开 `assets/scenes/Launch.scene`，确认启动组件没有丢失、控制台没有错误。
3. 在「构建发布」导入 `build-config.web-mobile.json`，构建 Web Mobile。
4. 再导入 `build-config.wechatgame.json`，确认小游戏 AppID 为 `wxac20664382f81d98`、方向为竖屏。
5. 构建后将 **`build/wechatgame/`** 导入微信开发者工具，以创建试玩号的微信登录，点击「预览」扫码。Creator 工程目录本身不是微信开发者工具工程。

完整仓库还提供可重复的命令行入口。在支持的系统上把 `COCOS_CREATOR_PATH` 设置为官方 Creator 可执行文件的绝对路径，然后在仓库根目录执行：

```sh
npm run cocos:build:web
npm run cocos:build:wechat
```

构建脚本接受官方成功退出码36，并检查实际输出。微信包还检查 AppID、主包4 MiB／总包30 MiB和不应上传的资源格式。没有安装编辑器时脚本会明确失败，不会把旧版构建复制成 Cocos 产物。

## 验收边界

目前通过的仅是官方3.8.8类型检查和151项脚本回归（其中5项检查迁移资源完整性、绘制指令、界面输入和存档桥接）。绘制指令测试不代表 Cocos GPU 渲染通过，也不代表手机手玩。

仍须执行：官方编辑器导入、Web／微信双端构建、原生渲染画面与字体对齐、旧档续档、触摸拖动和抽屉收起、三职业九诀、养成与升级演出、音频启停、微信开发者工具编译及真实手机扫码。通过前不替换已运行的旧版试玩。

官方参考：

- [安装与系统条件](https://docs.cocos.com/creator/3.8/manual/en/getting-started/install/)
- [命令行构建](https://docs.cocos.com/creator/3.8/manual/en/editor/publish/publish-in-command-line.html)
- [发布微信小游戏](https://docs.cocos.com/creator/3.8/manual/en/editor/publish/publish-wechatgame.html)
