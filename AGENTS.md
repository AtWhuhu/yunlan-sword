# AGENTS.md

## Build & test
- Install deps: `npm install`
- The game is a native Cocos Creator app; `src/` holds only cc-free shared logic.
- Full tests: `npm test` (= `npm run cocos:sync && node --test test/*.test.js`)
- Probe (native screenshot regression + drawcalls + touch e2e): `npm run cocos:probe` after `cocos:build:web`; goldens live in `.probe/golden/`

## Cocos Creator build (macOS)
- Creator 3.8.8: `/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator`
- This machine sets `ELECTRON_RUN_AS_NODE=1`, which breaks Creator (`bad option: --project`). Always unset it:
  `npm run cocos:sync && env -u ELECTRON_RUN_AS_NODE COCOS_CREATOR_PATH=/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator npm run cocos:build:wechat`
- Output to import into WeChat DevTools: `cocos/build/wechatgame/` (not `wechat/`)
