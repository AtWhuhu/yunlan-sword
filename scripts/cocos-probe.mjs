import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const site = resolve(root, 'cocos/build/web-mobile');
const outDir = resolve(root, '.probe');
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const mime = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.bin': 'application/octet-stream', '.wasm': 'application/wasm', '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg', '.map': 'application/json', '.txt': 'text/plain', '.gif': 'image/gif',
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Minimal PNG decode/encode (8-bit RGB/RGBA, non-interlaced) for parity diffs.
import { inflateSync, deflateSync } from 'node:zlib';
function crc32(buf) {
  let c, table = crc32.t;
  if (!table) {
    table = crc32.t = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
  }
  c = -1;
  for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function pngDecode(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw Error('not png');
  let pos = 8, idat = [], w = 0, h = 0, bpp = 0;
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), type = buf.toString('ascii', pos + 4, pos + 8);
    if (type === 'IHDR') {
      w = buf.readUInt32BE(pos + 8); h = buf.readUInt32BE(pos + 12);
      const depth = buf[pos + 16], ct = buf[pos + 17];
      bpp = ct === 6 ? 4 : 3;
      if (depth !== 8 || (ct !== 2 && ct !== 6) || buf[pos + 18] !== 0 || buf[pos + 19] !== 0)
        throw Error('unsupported png ' + JSON.stringify({ depth, ct }));
    } else if (type === 'IDAT') idat.push(buf.subarray(pos + 8, pos + 8 + len));
    pos += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat)), stride = w * bpp;
  const out = Buffer.alloc(h * stride);
  const pa = (x, a, b, c) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[dst + x - bpp] : 0, b = y ? out[dst + x - stride] : 0, c = x >= bpp && y ? out[dst + x - stride - bpp] : 0;
      const v = raw[src + x];
      out[dst + x] = f === 0 ? v : f === 1 ? v + a : f === 2 ? v + b : f === 3 ? v + ((a + b) >> 1) : v + pa(a, b, c);
    }
  }
  return { w, h, bpp, data: out };
}
function pngEncode(w, h, rgba) {
  const stride = w * 4, raw = Buffer.alloc(h * (stride + 1));
  for (let y = 0; y < h; y++) { raw[y * (stride + 1)] = 0; rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride); }
  const chunk = (type, data) => {
    const c = Buffer.alloc(12 + data.length);
    c.writeUInt32BE(data.length, 0); c.write(type, 4); data.copy(c, 8);
    c.writeUInt32BE(crc32(c.subarray(4, 8 + data.length)), 8 + data.length);
    return c;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
function pngDiff(a, b, region) {
  const n = Math.min(a.data.length, b.data.length), step = a.bpp;
  let sum = 0, over = 0, count = 0;
  const diff = Buffer.alloc(a.w * a.h * 4);
  const inRegion = region
    ? (i) => { const p = i / step, x = p % a.w, y = p / a.w | 0;
        return x >= region.x && x < region.x + region.w && y >= region.y && y < region.y + region.h; }
    : () => true;
  for (let i = 0; i < n; i += step) {
    const d = Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2]));
    if (inRegion(i)) { sum += d; count++; if (d > 24) over++; }
    const o = (i / step) * 4, m = Math.min(255, d * 4);
    diff[o] = m; diff[o + 1] = m * 0.35; diff[o + 2] = m * 0.35; diff[o + 3] = 255;
  }
  return { meanAbs: sum / count, pctOver24: over / count * 100, diffPng: pngEncode(a.w, a.h, diff) };
}
async function freePort() {
  const probe = createServer();
  await new Promise(r => probe.listen(0, r));
  const port = probe.address().port;
  await new Promise(r => probe.close(r));
  return port;
}
const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = join(site, path === '/' ? 'index.html' : path);
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': mime[extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404); res.end('not found');
  }
});
const httpPort = await freePort();
const cdpPort = await freePort();
await new Promise(r => server.listen(httpPort, r));
const profileDir = join(outDir, '.chrome-profile');
await mkdir(outDir, { recursive: true });
const browser = spawn(chrome, [
  '--headless=new', `--remote-debugging-port=${cdpPort}`,
  `--user-data-dir=${profileDir}`,
  '--window-size=390,844', '--force-device-scale-factor=2',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--no-first-run', '--no-default-browser-check', '--mute-audio',
  'about:blank',
], { stdio: 'ignore' });
process.on('exit', () => { try { browser.kill('SIGKILL'); } catch {} server.close(); });
let ws;
let msgId = 0;
const pending = new Map();
function send(method, params = {}) {
  return new Promise((resolveP, reject) => {
    const id = ++msgId;
    pending.set(id, { resolveP, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression, { awaitPromise = false } = {}) {
  const { result, exceptionDetails } = await send('Runtime.evaluate', {
    expression, awaitPromise, returnByValue: true,
  });
  if (exceptionDetails) throw Error('evaluate failed: ' + JSON.stringify(exceptionDetails.exception?.description || exceptionDetails.text));
  return result?.value;
}
async function waitFor(expression, timeout = 120000, label = expression) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await evaluate(`!!(${expression})`).catch(() => false)) return;
    await sleep(500);
  }
  throw Error('timeout waiting for ' + label);
}
const scenarios = [
  { name: 'home', run: '' },
  { name: 'battle', run: `
      const g=__YUNLAN_COCOS__.debug.game;
      if(!g.profile){g.start();}
      if(g.mode!=='playing')g.enter(0);`,
    acts: [1000, `__YUNLAN_COCOS__.debug.game.cast(0)`, 800,
      `__YUNLAN_COCOS__.debug.game.cast(1)`, 800,
      `__YUNLAN_COCOS__.debug.game.cast(2)`, 1200] },
  { name: 'battle-world-only', run: `
      const d=__YUNLAN_COCOS__.debug;
      d.ui.active=false;` },
  { name: 'battle-ui-restore', run: `__YUNLAN_COCOS__.debug.ui.active=true;`, skipPng: true },
  { name: 'battle-boss', run: `
      const g=__YUNLAN_COCOS__.debug.game;
      if(!g.profile)g.start();
      g.profile.unlocked=8;
      g.enter(7);`,
    acts: [1500, `__YUNLAN_COCOS__.debug.game.cast(0)`, 1000] },
  { name: 'escort', run: `
      const g=__YUNLAN_COCOS__.debug.game,v=__YUNLAN_COCOS__.debug.screen;
      if(!g.profile)g.start();
      v.close();g.profile.unlocked=8;g.enter(4);`,
    acts: [2500] },
  { name: 'camp', run: `
      const g=__YUNLAN_COCOS__.debug.game,v=__YUNLAN_COCOS__.debug.screen;
      v.close();g.returnCamp();`,
    acts: [1200] },
  // Parity probes: identical frozen state rendered by legacy world and by the
  // native BattleLayer; both PNGs plus a per-pixel diff image are saved.
  { name: 'parity-battle', parity: true, run: `
      const g=__YUNLAN_COCOS__.debug.game;
      if(!g.profile)g.start();
      if(g.mode!=='playing')g.enter(0);`,
    acts: [1000, `__YUNLAN_COCOS__.debug.game.cast(0)`, 800, 600] },
  { name: 'parity-boss', parity: true, run: `
      const g=__YUNLAN_COCOS__.debug.game;
      g.profile.unlocked=8;g.enter(7);`,
    acts: [1500] },
  { name: 'parity-escort', parity: true, run: `
      const g=__YUNLAN_COCOS__.debug.game;
      g.profile.unlocked=8;g.enter(4);`,
    acts: [2000] },
  { name: 'parity-camp', parity: true, run: `
      const g=__YUNLAN_COCOS__.debug.game;
      g.returnCamp();`,
    acts: [1200] },
  // Frozen-frame VFX parity: 3 classes x 3 skills x 2 timepoints + boss cast.
  { name: 'vfx-sword-0', vfx: { cls: 'sword', skill: 0, times: [0.15, 0.45] } },
  { name: 'vfx-sword-1', vfx: { cls: 'sword', skill: 1, times: [0.15, 0.45] } },
  { name: 'vfx-sword-2', vfx: { cls: 'sword', skill: 2, times: [0.15, 0.45] } },
  { name: 'vfx-thunder-0', vfx: { cls: 'thunder', skill: 0, times: [0.15, 0.45] } },
  { name: 'vfx-thunder-1', vfx: { cls: 'thunder', skill: 1, times: [0.15, 0.45] } },
  { name: 'vfx-thunder-2', vfx: { cls: 'thunder', skill: 2, times: [0.15, 0.45] } },
  // UI parity: frozen battle world stays native; legacy View draws ONLY the
  // UI layer (nativeWorld still true) vs the retained native UiLayer.
  { name: 'ui-hud', ui: true, run: `const g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();if(g.mode!=='playing')g.enter(0);`, acts: [800] },
  { name: 'ui-boss', ui: true, run: `const g=__YUNLAN_COCOS__.debug.game;g.profile.unlocked=8;g.enter(7);`, acts: [1800] },
  { name: 'ui-escort', ui: true, run: `const g=__YUNLAN_COCOS__.debug.game;g.profile.unlocked=8;g.enter(4);`, acts: [1500] },
  { name: 'ui-gear', ui: true, run: `__YUNLAN_COCOS__.debug.uiVm.toggleDrawer('gear')`, acts: [300] },
  { name: 'ui-skills', ui: true, run: `__YUNLAN_COCOS__.debug.uiVm.toggleDrawer('skills')`, acts: [300] },
  { name: 'ui-more', ui: true, run: `__YUNLAN_COCOS__.debug.uiVm.toggleDrawer('more')`, acts: [300] },
  { name: 'ui-confirm', ui: true, run: `__YUNLAN_COCOS__.debug.uiVm.confirm('返回宗门','已拾取物品保留，当前历练需要重试。',()=>{})`, acts: [300] },
  { name: 'ui-paused', ui: true, run: `const g=__YUNLAN_COCOS__.debug.game;if(!g.paused)g.pause();`, acts: [300] },
  { name: 'ui-victory', ui: true, run: `const g=__YUNLAN_COCOS__.debug.game;if(!g.__realUpdate)g.__realUpdate=g.update;g.update=()=>{};g.paused=false;g.mission.finished=true;g.mode='victory'`, acts: [300] },
  { name: 'ui-dead', ui: true, run: `const g=__YUNLAN_COCOS__.debug.game;if(!g.__realUpdate)g.__realUpdate=g.update;g.update=()=>{};g.mission.finished=false;g.mode='dead'`, acts: [300] },
  { name: 'ui-notices', ui: true, run: `const g=__YUNLAN_COCOS__.debug.game;g.mode='playing';g.paused=false;g.notify('灵泉涤荡 · 气血回盈');`, acts: [400] },
  { name: 'ui-quickoffer', ui: true, run: `const g=__YUNLAN_COCOS__.debug.game;g.quickEquipOffer=()=>({item:{uid:'u9',name:'测试灵剑·破云',tier:3,slot:'weapon'},gain:7})`, acts: [300] },
  { name: 'ui-boon', ui: true, run: `const g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();if(g.mode!=='playing')g.enter(1);g.paused=false;g.runBoons=g.runBoons||{ranks:{sw_split:1},kills:0,offers:0,queue:0,fusion:null};g.boonOffer={choices:[{id:'sw_orbit',rank:1,fusionReady:true},{id:'sw_shatter',rank:1,fusionReady:false},{id:'cm_crit',rank:1,fusionReady:false}]};
      return {offer:g.boonOffer.choices.map(c=>c.id)};`, acts: [400] },
  { name: 'battle-fusion-aura', run: `const g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();if(g.mode!=='playing')g.enter(0);g.runBoons=g.runBoons||{ranks:{},kills:0,offers:0,queue:0,fusion:null};g.boonOffer=null;g.runBoons.queue=0;g.runBoons.offers=8;g.runBoons.fusion={id:'wanjian',name:'万剑归宗'};g.fusionBanner={name:'万剑归宗',life:2.2};`, acts: [500] },
  { name: 'ui-unleash-ready', ui: true, run: `const g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();if(g.mode!=='playing')g.enter(1);g.paused=false;g.profile.settings.autoHunt=false;__YUNLAN_COCOS__.debug.uiVm.dialog=null;if(!g.burstState)g.burstState={gauge:0,active:0,hitClock:0,parryClock:0};g.burstState.gauge=100;g.burstState.active=0;if(!g.__realUpdate)g.__realUpdate=g.update;g.update=()=>{};`, acts: [400] },
  { name: 'ui-unleash-charging', ui: true, run: `const g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();if(g.mode!=='playing')g.enter(1);g.paused=false;g.profile.settings.autoHunt=false;__YUNLAN_COCOS__.debug.uiVm.dialog=null;if(!g.burstState)g.burstState={gauge:0,active:0,hitClock:0,parryClock:0};g.burstState.gauge=50;g.burstState.active=0;if(!g.__realUpdate)g.__realUpdate=g.update;g.update=()=>{};const walk=n=>n.name==='unleashFill'?n:n.children.map(walk).find(Boolean);const s=walk(__YUNLAN_COCOS__.debug.ui)?.getComponent('cc.Sprite');return {type:s?.type,fillType:s?.fillType,fillRange:s?.fillRange,color:s?[s.color.r,s.color.g,s.color.b,s.color.a]:null,gauge:g.burstState.gauge};`, acts: [400] },
  { name: 'battle-unleash', run: `const g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();if(g.mode!=='playing')g.enter(0);__YUNLAN_COCOS__.debug.uiVm.dialog=null;if(!g.burstState)g.burstState={gauge:0,active:0,hitClock:0,parryClock:0};g.burstState.gauge=100;if(g.mission){g.mission.kills=0;g.mission.huntTarget=9999;}g.unleash();if(g.burstState)g.burstState.active*=0.5;`, acts: [350] },
  // Menu parity (E1): native menus vs legacy View for each ported screen.
  { name: 'menu-home-noprofile', ui: true, run: `const d=__YUNLAN_COCOS__.debug,u=d.uiVm,g=d.game;u.panel=null;u.itemId=null;u.dialog=null;g.profile=null;g.mode='home';` },
  { name: 'menu-home', ui: true, run: `const d=__YUNLAN_COCOS__.debug,u=d.uiVm,g=d.game;u.panel=null;u.itemId=null;u.dialog=null;if(!g.profile)g.start();g.home();` },
  { name: 'menu-bag', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm;u.itemId=null;u.dialog=null;u.open('bag');u.page=0;u.bagFilter='all';` },
  { name: 'menu-bag-page2', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm;u.itemId=null;u.open('bag');u.page=1;` },
  { name: 'menu-bag-filter', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm;u.itemId=null;u.open('bag');u.page=0;u.bagFilter='armor';` },
  { name: 'menu-vault', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm;u.itemId=null;u.open('vault');u.page=0;` },
  { name: 'menu-salvage', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm;u.itemId=null;u.salvageSource='bag';u.open('salvage');` },
  { name: 'menu-lootFilter', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm;u.itemId=null;u.open('lootFilter');` },
  { name: 'menu-detail-loose', ui: true, run: `const d=__YUNLAN_COCOS__.debug,u=d.uiVm,g=d.game;u.open('bag');const it=g.profile.inventory.find(i=>!Object.values(g.profile.equipped).includes(i.uid));u.itemId=it?it.uid:null;u.dialog=null;` },
  { name: 'menu-detail-worn', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;u.dialog=null;u.itemId=g.profile.equipped.weapon;` },
  { name: 'menu-confirm', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm;u.itemId=null;u.confirm('批量安全合成','合成 3 次，消耗 300 灵石。仅使用未穿戴、未锻造、未镶嵌的凡／良／灵品。',()=>{});` },
  { name: 'menu-settings', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm;u.itemId=null;u.dialog=null;u.open('settings');` },
  { name: 'menu-help', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm;u.itemId=null;u.open('help');` },
  { name: 'menu-farmingResult', ui: true, run: `const d=__YUNLAN_COCOS__.debug,u=d.uiVm,g=d.game;if(!g.profile)g.start();u.itemId=null;if(!g.profile.farming)g.profile.farming={pending:null,config:{},last:null};g.profile.farming.last={stageId:0,kind:'online',reason:'手动召回',elapsed:812,kills:123,rewards:{cultivation:88,ore:21,essence:3,gems:2,potions:1},potionsUsed:1,kept:4,sold:9,earned:345,spent:120,budget:200,refunded:80,unread:false};u.open('farmingResult');` },
  { name: 'menu-map', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.dialog=null;u.mapRegion=0;u.open('map');` },
  { name: 'menu-map-locked', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.mapRegion=5;u.open('map');` },
  { name: 'menu-story', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.storyChapter=0;u.open('story');` },
  { name: 'no-legacy-pipeline', run: `(()=>{const d=__YUNLAN_COCOS__.debug;return {noRenderer:!d.renderer,noView:typeof d.screen.draw!=='function',uiIsModel:d.screen===d.uiVm}})()` , skipPng: true },
  { name: 'menu-farming', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.farmRegion=0;u.open('farming');` },
  { name: 'menu-farming-run', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;if(!g.profile.farming)g.profile.farming={pending:null,config:{stageId:0,budget:300,seconds:300,sellFloor:1,reserve:0},last:null};g.profile.farming.pending={stageId:0,kind:'online',seconds:900,elapsed:222,budget:1000,spent:130,earned:58,kills:41,sold:3,kept:2};u.open('farming');` },
  { name: 'menu-forge-merge', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.forgeTab='merge';u.page=0;u.open('forge');` },
  { name: 'menu-forge-forge', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.forgeTab='forge';u.open('forge');` },
  { name: 'menu-forge-socket', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.forgeTab='socket';u.open('forge');` },
  { name: 'menu-forge-gems', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.forgeTab='gems';g.profile.gems={'ruby:1':4,'jade:2':2,'amber:1':2};u.open('forge');` },
  { name: 'menu-cult-realm', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.sealPicker=null;u.cultivationTab='realm';u.open('cultivation');` },
  { name: 'menu-cult-skills', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.sealPicker=null;u.cultivationTab='skills';u.open('cultivation');` },
  { name: 'menu-cult-journey', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.sealPicker=null;u.cultivationTab='journey';u.page=0;u.open('cultivation');` },
  { name: 'menu-cult-seals', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm;u.itemId=null;u.cultivationTab='skills';u.sealPicker={index:0,slot:0};u.open('cultivation');` },
  { name: 'menu-growth-gems', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.growthTab='gems';u.open('growth');` },
  { name: 'menu-growth-pets', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.growthTab='pets';u.petChoice='ember';u.open('growth');` },
  { name: 'menu-growth-artifacts', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.growthTab='artifacts';u.artifactChoice='seal';u.open('growth');` },
  { name: 'menu-growth-mind', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.growthTab='mind';u.open('growth');` },
  { name: 'menu-prog-flight', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.lateTab='flight';u.flightChoice='leaf';u.open('progression');` },
  { name: 'menu-prog-titles', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.lateTab='collection';u.collectionTab='titles';u.open('progression');` },
  { name: 'menu-prog-codex', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.lateTab='collection';u.collectionTab='codex';u.codexRegion=0;u.open('progression');` },
  { name: 'menu-prog-sets', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.lateTab='sets';u.lateSlot='weapon';u.setMode='imprint';u.open('progression');` },
  { name: 'menu-prog-meridians', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.lateTab='meridians';u.open('progression');` },
  { name: 'menu-prog-daily', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.lateTab='trials';u.trialTab='daily';u.open('progression');` },
  { name: 'menu-prog-tower', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.lateTab='trials';u.trialTab='tower';u.open('progression');` },
  { name: 'menu-gearGuide', ui: true, run: `const u=__YUNLAN_COCOS__.debug.uiVm,g=__YUNLAN_COCOS__.debug.game;if(!g.profile)g.start();u.itemId=null;u.open('gearGuide');` },
  { name: 'menu-diag', run: `
    const d=__YUNLAN_COCOS__.debug,u=d.uiVm,g=d.game;
    if(!g.profile)g.start();
    u.itemId=null;u.dialog=null;u.open('bag');u.page=0;u.bagFilter='all';
    setTimeout(async ()=>{
      const stats=d.stats,menu=d.menuLayer.node;
      const counts={};
      const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const sample=async()=>{await frame();return stats().drawCalls};
      counts.full=await sample();
      const walk=(n,fn)=>{fn(n);n.children.forEach(c=>walk(c,fn))};
      const layers={};
      walk(menu,n=>{if(['spr','ico','btn','lab','hit'].includes(n.name)){(layers[n.name]=layers[n.name]||[]).push(n)}});
      for(const k of Object.keys(layers)){
        layers[k].forEach(n=>n.active=false);
        counts['off-'+k]=await sample();
        layers[k].forEach(n=>n.active=true);
      }
      counts.seq=d.sceneStats().seq;
      counts.perRoot=d.sceneStats().perRoot;
      menu.active=false;counts['off-all']=await sample();menu.active=true;
      globalThis.MENUDIAG=counts;
    },600);`, skipPng: true },
  { name: 'lab-diag', run: `
    const d=__YUNLAN_COCOS__.debug,u=d.uiVm,g=d.game;
    if(!g.profile)g.start();u.itemId=null;u.dialog=null;u.open('bag');u.page=0;
    setTimeout(async()=>{
      const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const out={};
      const walk=(n,fn)=>{if(!n.activeInHierarchy)return;fn(n);n.children.forEach(c=>walk(c,fn))};
      const labs=[];walk(d.menuLayer.node,n=>{const l=n.getComponent('cc.Label');if(l)labs.push(n)});
      out.before=d.stats().drawCalls;
      labs.forEach(n=>n.active=false);await frame();await frame();
      out.labelsOff=d.stats().drawCalls;
      labs.forEach(n=>n.active=true);await frame();await frame();
      out.labelsOn=d.stats().drawCalls;
      // Now hide all sprites instead.
      const sprs=[];walk(d.menuLayer.node,n=>{const s=n.getComponent('cc.Sprite');if(s&&!n.getComponent('cc.Label'))sprs.push(n)});
      sprs.forEach(n=>n.active=false);await frame();await frame();
      out.spritesOff=d.stats().drawCalls;
      sprs.forEach(n=>n.active=true);await frame();
      // Bisect: hide first half of sprite leaves, then second half.
      const half=Math.floor(sprs.length/2);
      sprs.slice(0,half).forEach(n=>n.active=false);await frame();await frame();
      out.firstHalfOff=d.stats().drawCalls;
      sprs.slice(0,half).forEach(n=>n.active=true);
      sprs.slice(half).forEach(n=>n.active=false);await frame();await frame();
      out.secondHalfOff=d.stats().drawCalls;
      sprs.slice(half).forEach(n=>n.active=true);await frame();
      // And per sublayer group: hide each 'spr' group node one at a time.
      out.groups={};
      const groups=[];walk(d.menuLayer.node,n=>{if(n.name==='spr')groups.push(n)});
      for(const gn of groups){gn.active=false;await frame();await frame();out.groups[gn.parent.name]=(out.groups[gn.parent.name]||0)*0+d.stats().drawCalls;gn.active=true}
      out.seq=d.sceneStats().seq;
      globalThis.LABDIAG=out;
    },800);`, skipPng: true },
  { name: 'batcher-diag', run: `
    const d=__YUNLAN_COCOS__.debug,u=d.uiVm,g=d.game;
    if(!g.profile)g.start();u.itemId=null;u.dialog=null;u.open('bag');u.page=0;
    setTimeout(async()=>{
      const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const b=cc.director.root.batcher2D||cc.director.root._batcher;
      const out={};
      await frame();await frame();
      const batches=b._batches||b.batches;
      out.batchCount=batches&&(batches.length||(batches.array&&batches.array.length));
      const arr=batches&&batches.array?Array.from(batches.array):[];
      out.groups={};
      for(const bt of arr){
        const key=[bt.texture&&bt.texture._uuid?bt.texture._uuid.slice(0,6):(bt.textureHash||'x'),bt.useLocalData?'local':'global'].join('/');
        out.groups[key]=(out.groups[key]||0)+1;
      }
      out.numDrawCalls=d.stats().drawCalls;
      // Simulate commitIA merge rule in DFS order: flush on texture/material/stencil change.
      out.runs=[];out.merged=0;let prev=null;
      const dfs=(n)=>{if(!n.activeInHierarchy)return;
        const comps=['cc.Sprite','cc.Label','cc.Graphics'];
        for(const cn of comps){const c=n.getComponent(cn);if(c&&c.enabledInHierarchy){
          const rd=c._renderData;const th=rd&&rd.texture&&rd.texture.getHash?rd.texture.getHash():(rd&&rd.dataHash);
          if(!out.hashOwners)out.hashOwners={};if(!out.hashOwners[th]){
            let chain=[];let p=n;while(p&&chain.length<5){chain.push(p.name);p=p.parent}
            out.hashOwners[th]=chain.join('<')+'|tex:'+((c.spriteFrame&&c.spriteFrame.texture)?'yes':'no')+'|'+(c.spriteFrame&&c.spriteFrame.rect?JSON.stringify(c.spriteFrame.rect):'')+(c.spriteFrame&&c.spriteFrame.texture&&c.spriteFrame.texture.image?'|img:'+c.spriteFrame.texture.image.width:'');}
          const m=c.getRenderMaterial?c.getRenderMaterial(0):null;
          const key=th+'|'+((m&&m._uuid)||'m')+'|'+(c.stencilStage||0);
          const rootName=(()=>{let p=n,nm='?';while(p){if(p.name&&['shell','spr','ico','lab','nav','profile','class','menuLayer','Text metrics'].includes(p.name))nm=p.name;p=p.parent}return nm})();
          if(key!==prev){out.merged++;out.runs.push(rootName+'/'+n.name+':'+key.slice(0,30));prev=key;}
        }}
        n.children.forEach(dfs)};
      dfs(d.menuLayer.node);dfs(d.ui);
      out.runs=out.runs.slice(0,80);
      // Per-node walk: which renderables flush? sample sibling pairs in 'spr'
      out.sprStats={};
      const walk=(n,fn)=>{if(!n.activeInHierarchy)return;fn(n);n.children.forEach(c=>walk(c,fn))};
      walk(d.menuLayer.node,n=>{const s=n.getComponent('cc.Sprite');if(s){
        const f=s.spriteFrame;const key=(f&&f.texture?f.texture._uuid||'t':'?')+'|'+(s._renderData?s._renderData.dataHash:'-');
        out.sprStats[key]=(out.sprStats[key]||0)+1;}});
      try{
        const bagSpr=[];walk(d.menuLayer.node,n=>{if(n.name==='spr'&&n.parent&&n.parent.name==='bag')bagSpr.push(n)});
        out.bagSpr=bagSpr.map(gn=>gn.children.map(c=>{
          const s=c.getComponent('cc.Sprite');
          if(!s||!s.spriteFrame)return c.name+':-';
          const rd=s._renderData;const th=rd&&rd.texture&&rd.texture.getHash?rd.texture.getHash():(rd&&rd.dataHash);
          return c.name+':'+th+':'+JSON.stringify(s.spriteFrame.rect);
        }));
      }catch(e){out.bagSprErr=String(e)}
      // Experiment A: force every menu Sprite to type SIMPLE (uniform vertex format/buffer)
      const sprs=[];walk(d.menuLayer.node,n=>{const s=n.getComponent('cc.Sprite');if(s)sprs.push(s)});
      const types=sprs.map(s=>s.type);
      sprs.forEach(s=>{if(s.type!==0)s.type=0});
      await frame();await frame();out.allSimple=d.stats().drawCalls;
      sprs.forEach((s,i)=>s.type=types[i]);
      await frame();await frame();out.restored=d.stats().drawCalls;
      globalThis.BATCHERDIAG=out;
    },800);`, skipPng: true },
  { name: 'sprite-batch-diag', run: `
    const d=__YUNLAN_COCOS__.debug,u=d.uiVm,g=d.game;
    if(!g.profile)g.start();u.itemId=null;u.dialog=null;u.open('bag');u.page=0;
    setTimeout(async()=>{try{
      const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const skin=d.uiLayer.skin,parent=d.menuLayer.node,out={};
      const ctor=Object.getPrototypeOf(parent).constructor;
      const mk=(type)=>{const n=new ctor('t');n.layer=parent.layer;
        const ut=n.addComponent('cc.UITransform');ut.setContentSize(30,30);
        const s=n.addComponent('cc.Sprite');
        s.spriteFrame=skin.rr.frame;s.type=type;n.parent=parent;
        n.setPosition(40+Math.random()*300,-50-Math.random()*200,0);return n};
      out.base=d.stats().drawCalls;
      const simples=[];for(let i=0;i<20;i++)simples.push(mk(0));
      await frame();await frame();out.simple20=d.stats().drawCalls;
      simples.forEach(n=>n.destroy());await frame();await frame();
      const sliceds=[];for(let i=0;i<20;i++)sliceds.push(mk(1));
      await frame();await frame();out.sliced20=d.stats().drawCalls;
      sliceds.forEach(n=>n.destroy());await frame();await frame();out.after=d.stats().drawCalls;
      globalThis.SPRDIAG=out;
    }catch(e){globalThis.SPRDIAG={error:String(e)}}},800);`, skipPng: true },
  { name: 'world-diag', run: `
    const d=__YUNLAN_COCOS__.debug,u=d.uiVm,g=d.game;
    if(!g.profile)g.start();u.close();if(g.mode!=='playing')g.enter(0);
    setTimeout(async()=>{
      const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const out={};
      await frame();await frame();out.full=d.stats().drawCalls;
      const b=d.battle.node;
      const walk=(n,fn)=>{if(!n.activeInHierarchy)return;fn(n);n.children.forEach(c=>walk(c,fn))};
      const quads=[],sprs=[],mats=[];
      walk(b,n=>{
        const q=n.getComponent('QuadSprite')||n.getComponent('cc.QuadSprite');
        if(q)quads.push(q);
        const s=n.getComponent('cc.Sprite');if(s)sprs.push(s);
      });
      out.quads=quads.length;out.sprs=sprs.length;
      // experiment: clear custom materials on quads
      const saved=quads.map(q=>q.customMaterial);
      quads.forEach(q=>q.customMaterial=null);
      await frame();await frame();out.noSway=d.stats().drawCalls;
      quads.forEach((q,i)=>q.customMaterial=saved[i]);
      // experiment: hide quads subtree (actors)
      const quadLayer=b.children.find(c=>c.name==='quads');
      if(quadLayer){quadLayer.active=false;await frame();await frame();out.noQuads=d.stats().drawCalls;quadLayer.active=true;}
      await frame();
      // list child layer draw contributions by toggling each child of battle.node
      out.layers={};
      for(const c of b.children){c.active=false;await frame();await frame();out.layers[c.name]=d.stats().drawCalls;c.active=true}
      globalThis.WORLDDIAG=out;
    },800);`, skipPng: true },
  { name: 'perf-diag', perf: true, skipPng: true },
  { name: 'ui-e2e', e2e: true, skipPng: true },
  { name: 'menu-e2e', e2eMenu: true, skipPng: true },
  { name: 'vfx-spear-0', vfx: { cls: 'spear', skill: 0, times: [0.15, 0.45] } },
  { name: 'vfx-spear-1', vfx: { cls: 'spear', skill: 1, times: [0.15, 0.45] } },
  { name: 'vfx-spear-2', vfx: { cls: 'spear', skill: 2, times: [0.15, 0.45] } },
  { name: 'vfx-boss-cast', vfx: { cls: 'sword', skill: 2, stage: 7, times: [0.3, 0.6],
    extra: 'g.player.stamina=9999;for(let i=0;i<10;i++)g.__realUpdate(0.05);g.cast(0);' } },
  { name: 'vfx-pet-artifact', vfx: { cls: 'sword', skill: 0, times: [0.2],
    extra: `g.profile.completed=Array.from({length:40},(_,i)=>i);
      const gr=g.profile.growth;
      gr.pets.ember={level:3};gr.pet='ember';
      gr.artifacts.seal={level:3};gr.artifact='seal';
      g.artifactCooldown=0;g.refreshStats&&g.refreshStats();g.castArtifact();` } },
  // Heavy-cast drawcall measurement: all three skills in rapid succession,
  // then sample drawcalls while the VFX are mid-flight (world-only variant too).
  { name: 'battle-casting', run: `
      const g=__YUNLAN_COCOS__.debug.game;
      if(!g.profile)g.start();
      if(g.mode!=='playing')g.enter(0);
      const sk=g.profile.skillLevels[g.profile.classId];for(let i=0;i<3;i++)sk[i]=Math.max(sk[i],1);
      g.cooldowns=[0,0,0];g.player.stamina=9999;`,
    acts: [`__YUNLAN_COCOS__.debug.game.cast(0)`,
      `__YUNLAN_COCOS__.debug.game.cast(1)`,
      `__YUNLAN_COCOS__.debug.game.cast(2)`] },
  { name: 'battle-casting-world', run: `
      const d=__YUNLAN_COCOS__.debug,g=d.game;
      d.ui.active=false;g.cooldowns=[0,0,0];g.player.stamina=9999;`,
    acts: [`__YUNLAN_COCOS__.debug.game.cast(0)`,
      `__YUNLAN_COCOS__.debug.game.cast(1)`,
      `__YUNLAN_COCOS__.debug.game.cast(2)`] },
  { name: 'battle-casting-ui', run: `__YUNLAN_COCOS__.debug.ui.active=true;`, skipPng: true },
  // A/B drawcall attribution: same cast storm with PS2D bursts off, then with
  // bursts off + nameplate/label layer hidden (diagnoses batching overhead).
  { name: 'casting-noburst', run: `
      const d=__YUNLAN_COCOS__.debug;d.ui.active=false;
      d.battle.fx.burstsOn=false;
      const g=d.game;g.cooldowns=[0,0,0];g.player.stamina=9999;`,
    acts: [`__YUNLAN_COCOS__.debug.game.cast(0)`,
      `__YUNLAN_COCOS__.debug.game.cast(1)`,
      `__YUNLAN_COCOS__.debug.game.cast(2)`], skipPng: true },
  { name: 'casting-nolabel', run: `
      const d=__YUNLAN_COCOS__.debug;d.ui.active=false;
      d.battle.fx.burstsOn=false;
      d.battle.labelsNode.active=false;
      const g=d.game;g.cooldowns=[0,0,0];g.player.stamina=9999;`,
    acts: [`__YUNLAN_COCOS__.debug.game.cast(0)`,
      `__YUNLAN_COCOS__.debug.game.cast(1)`,
      `__YUNLAN_COCOS__.debug.game.cast(2)`], skipPng: true },
  { name: 'casting-min', run: `
      const d=__YUNLAN_COCOS__.debug;d.ui.active=false;
      d.battle.fx.burstsOn=false;
      d.battle.labelsNode.active=false;d.battle.barsNode.active=false;
      const g=d.game;g.cooldowns=[0,0,0];g.player.stamina=9999;`,
    acts: [`__YUNLAN_COCOS__.debug.game.cast(0)`,
      `__YUNLAN_COCOS__.debug.game.cast(1)`,
      `__YUNLAN_COCOS__.debug.game.cast(2)`], skipPng: true },
  { name: 'casting-nofx', run: `
      const d=__YUNLAN_COCOS__.debug;d.ui.active=false;
      d.battle.fx.burstsOn=false;
      d.battle.fx.node.active=false;
      const g=d.game;g.cooldowns=[0,0,0];g.player.stamina=9999;`,
    acts: [`__YUNLAN_COCOS__.debug.game.cast(0)`,
      `__YUNLAN_COCOS__.debug.game.cast(1)`,
      `__YUNLAN_COCOS__.debug.game.cast(2)`], skipPng: true },
  { name: 'casting-noquad', run: `
      const d=__YUNLAN_COCOS__.debug;d.ui.active=false;
      d.battle.fx.burstsOn=false;
      d.battle.fx.node.active=false;
      d.battle.quadsNode.active=false;
      const g=d.game;g.cooldowns=[0,0,0];g.player.stamina=9999;`,
    acts: [`__YUNLAN_COCOS__.debug.game.cast(0)`,
      `__YUNLAN_COCOS__.debug.game.cast(1)`,
      `__YUNLAN_COCOS__.debug.game.cast(2)`], skipPng: true },
  { name: 'fxdiag', run: `
      const d=__YUNLAN_COCOS__.debug;d.ui.active=false;
      const g=d.game;g.cooldowns=[0,0,0];g.player.stamina=9999;`,
    acts: [`__YUNLAN_COCOS__.debug.game.cast(0)`,
      `__YUNLAN_COCOS__.debug.game.cast(1)`,
      `__YUNLAN_COCOS__.debug.game.cast(2)`,
      `throw new Error('FXDIAG '+JSON.stringify([...__YUNLAN_COCOS__.debug.battle.fx.groups].map(([k,g])=>[k,g.used,g.sprites.length]))+' bursts='+__YUNLAN_COCOS__.debug.battle.fx.bursts.filter(b=>b.node.active).length)`],
    skipPng: true },
  { name: 'bluediag', run: `
      const d=__YUNLAN_COCOS__.debug,g=d.game;
      d.ui.active=true;
      g.profile=null;g.selectedClass='thunder';g.start();
      const sk=g.profile.skillLevels['thunder'];for(let i=0;i<3;i++)sk[i]=3;
      g.profile.unlocked=9;g.enter(0);g.cooldowns=[0,0,0];
      g.player.stamina=9999;g.cast(1);`,
    acts: [800, `throw new Error('BLUE '+JSON.stringify((()=>{const b=__YUNLAN_COCOS__.debug.battle,out=[];
      const walk=(n,path)=>{for(const c of n.children){if(!c.activeInHierarchy)continue;
        const s=c.getComponent('cc.Sprite');
        if(s){const col=s.color;
          if(col.b>col.r&&col.b>150)out.push([path+c.name,Math.round(c.worldPosition.x),Math.round(c.worldPosition.y),
            Math.round(c.getComponent('cc.UITransform').contentSize.width),
            Math.round(c.getComponent('cc.UITransform').contentSize.height),
            '#'+col.r.toString(16)+col.g.toString(16)+col.b.toString(16),
            s.spriteFrame?s.spriteFrame.rect.x+','+s.spriteFrame.rect.y+' '+s.spriteFrame.rect.width+'x'+s.spriteFrame.rect.height:'-']);}
        walk(c,path+c.name+'/')}};
      walk(b.node,'');return out})()))`], skipPng: true },
  { name: 'casting-restore', run: `
      const d=__YUNLAN_COCOS__.debug;d.ui.active=true;
      d.battle.fx.burstsOn=true;
      d.battle.labelsNode.active=true;d.battle.barsNode.active=true;
      d.battle.fx.node.active=true;d.battle.quadsNode.active=true;`, skipPng: true },
  { name: 'bag', run: `const v=__YUNLAN_COCOS__.debug.screen;v.close();v.open('bag');` },
  { name: 'map', run: `const v=__YUNLAN_COCOS__.debug.screen;v.close();v.open('map');` },
  { name: 'cultivation', run: `const v=__YUNLAN_COCOS__.debug.screen;v.close();v.open('cultivation');` },
  { name: 'growth', run: `const v=__YUNLAN_COCOS__.debug.screen;v.close();v.open('growth');` },
  { name: 'progression', run: `const v=__YUNLAN_COCOS__.debug.screen;v.close();v.open('progression');` },
  { name: 'forge', run: `const v=__YUNLAN_COCOS__.debug.screen;v.close();v.open('forge');` },
  { name: 'settings', run: `const v=__YUNLAN_COCOS__.debug.screen;v.close();v.open('settings');` },
];
try {
  let targets;
  for (let i = 0; i < 60; i++) {
    targets = await fetch(`http://127.0.0.1:${cdpPort}/json/list`).then(r => r.json()).catch(() => null);
    if (targets?.some(t => t.type === 'page')) break;
    await sleep(500);
  }
  if (!targets) throw Error('Chrome DevTools endpoint never came up');
  const page = targets.find(t => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id).resolveP(m.result || m); pending.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') console.log('PAGEEX', JSON.stringify(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text || m.params).slice(0,500));
  };
  await send('Page.enable');
  await send('Runtime.enable');
  // Fresh save: wipe localStorage before any document script runs.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: 'try{localStorage.clear()}catch(e){}' });
  await send('Page.navigate', { url: `http://127.0.0.1:${httpPort}/index.html` });
  await waitFor('globalThis.__YUNLAN_COCOS__', 180000, '__YUNLAN_COCOS__');
  await sleep(1500);
  const marker = await evaluate('({version:__YUNLAN_COCOS__.version,creator:__YUNLAN_COCOS__.creator,backend:__YUNLAN_COCOS__.backend})');
  console.log('marker:', JSON.stringify(marker && { version: marker.version, creator: marker.creator, backend: marker.backend }));
  const report = { capturedAt: new Date().toISOString(), marker, scenarios: {} };
  const only = (process.env.PROBE_ONLY || '').split(',').filter(Boolean);
  for (const scenario of scenarios) {
    if (only.length && !only.some(o => scenario.name.startsWith(o))) continue;
    if (scenario.run) { const rv = await evaluate(`(()=>{${scenario.run}})()`); if (rv!==undefined) console.log(scenario.name,'RUNRET',JSON.stringify(rv)); }
    // Boon offers pop organically mid-capture and add nondeterminism to
    // golden comparisons; the two dedicated boon scenarios opt out.
    if (!['ui-boon', 'battle-fusion-aura'].includes(scenario.name))
      await evaluate(`(()=>{const g=__YUNLAN_COCOS__.debug.game;if(g){g.runBoons=null;g.boonOffer=null}})()`);
    if (scenario.acts) for (const act of scenario.acts) {
      if (typeof act === 'number') await sleep(act); else await evaluate(`(()=>{${act}})()`).catch(e => console.log('act failed:', e.message));
    }
    await sleep(700);
    const samples = await evaluate(`new Promise(done=>{
      const stats=__YUNLAN_COCOS__.debug.stats,out=[];
      let n=0;
      const step=()=>{out.push(stats());if(++n<120)requestAnimationFrame(step);else done(out)};
      requestAnimationFrame(step)})`, { awaitPromise: true });
    const drawCalls = samples.map(s => s.drawCalls), frameMs = samples.map(s => s.frameMs);
    const sorted = [...frameMs].sort((a, b) => a - b);
    const avg = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);
    report.scenarios[scenario.name] = {
      drawCalls: { avg: +avg(drawCalls).toFixed(2), max: Math.max(...drawCalls) },
      frameMs: { avg: +avg(frameMs).toFixed(3), p95: +sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * .95))].toFixed(3) },
      frameP95Inner: +samples[samples.length - 1].frameP95.toFixed(3),
      nodes: samples[samples.length - 1].nodes,
      frames: samples.length,
    };
    if (!scenario.skipPng) {
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      const png = join(outDir, scenario.name + '.png');
      await writeFile(png, Buffer.from(shot.data, 'base64'));
    }
    if (scenario.name === 'menu-diag') {
      await sleep(3000);
      const diag = await evaluate('globalThis.MENUDIAG');
      console.log('MENUDIAG', JSON.stringify(diag));
      report.scenarios[scenario.name].diag = diag;
    }
    if (scenario.name === 'world-diag') {
      await sleep(4000);
      const diag = await evaluate('globalThis.WORLDDIAG');
      console.log('WORLDDIAG', JSON.stringify(diag));
      report.scenarios[scenario.name].diag = diag;
    }
    if (scenario.name === 'lab-diag') {
      await sleep(4000);
      const diag = await evaluate('globalThis.LABDIAG');
      console.log('LABDIAG', JSON.stringify(diag));
      report.scenarios[scenario.name].diag = diag;
    }
    if (scenario.name === 'batcher-diag') {
      await sleep(4000);
      const diag = await evaluate('globalThis.BATCHERDIAG');
      console.log('BATCHERDIAG', JSON.stringify(diag));
      report.scenarios[scenario.name].diag = diag;
    }
    if (scenario.name === 'sprite-batch-diag') {
      await sleep(5000);
      const diag = await evaluate('globalThis.SPRDIAG');
      console.log('SPRDIAG', JSON.stringify(diag));
      report.scenarios[scenario.name].diag = diag;
    }
    if (scenario.perf) {
      const diag = await evaluate(`(async()=>{
        const d=__YUNLAN_COCOS__.debug,g=d.game,u=d.uiVm,gates=d.gates;
        const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const sample=async(n)=>{const o=[];for(let i=0;i<n;i++){await new Promise(r=>requestAnimationFrame(r));o.push(d.stats())}return o};
        const avg=a=>a.reduce((x,y)=>x+y,0)/(a.length||1);
        const states={
          home:{code:"u.panel=null;u.itemId=null;u.dialog=null;g.home()"},
          bag:{code:"u.itemId=null;u.dialog=null;u.open('bag');u.page=0;u.bagFilter='all'"},
          'detail-worn':{code:"u.dialog=null;u.itemId=g.profile.equipped.weapon"},
          settings:{code:"u.itemId=null;u.dialog=null;u.open('settings')"},
          battle:{code:"u.close();if(g.mode!=='playing')g.enter(0)",freeze:true},
          casting:{code:"u.close();if(g.mode!=='playing')g.enter(0);g.cooldowns=[0,0,0];g.player.stamina=9999;g.cast(0);g.cast(1);g.cast(2)",freeze:true},
        };
        const out={};
        for(const [name,st] of Object.entries(states)){
          if(!g.profile)g.start();
          new Function('d','g','u',st.code)(d,g,u);
          await frame();await frame();
          if(st.freeze){if(!g.__realUpdate)g.__realUpdate=g.update;g.update=()=>{};await frame();}
          const s=await sample(20);
          const dc=s.map(x=>x.drawCalls),ff=s.map(x=>x.frameFull);
          const e={full:+avg(dc).toFixed(1),max:Math.max(...dc),
            frameFull:+avg(ff).toFixed(2),frameFullP95:+s[s.length-1].frameFullP95.toFixed(2),
            scene:d.sceneStats()};
          for(const k of ['battle','hud','menu']){
            gates[k]=false;await frame();await frame();
            const s2=await sample(10);e['off-'+k]=+avg(s2.map(x=>x.drawCalls)).toFixed(1);
            e['scene-'+k]=d.sceneStats();
            gates[k]=true;await frame();
          }
          if(st.freeze&&g.__realUpdate){g.update=g.__realUpdate}
          out[name]=e;
        }
        gates.battle=gates.hud=gates.menu=true;
        if(g.__realUpdate)g.update=g.__realUpdate;
        return out})()`, { awaitPromise: true });
      for (const [k, v] of Object.entries(diag))
        console.log('PERF', k, JSON.stringify({ full: v.full, max: v.max, frameFull: v.frameFull, p95: v.frameFullP95,
          off: { battle: v['off-battle'], hud: v['off-hud'], menu: v['off-menu'] } }));
      report.scenarios[scenario.name].diag = diag;
    }
    console.log(scenario.name, JSON.stringify(report.scenarios[scenario.name]));
    if (scenario.parity || scenario.vfx) {
      // Freeze the simulation, render once through the legacy world path and
      // once through the native layer, then diff the two captures.
    }
    async function parityCapture(outName) {
      await evaluate(`(()=>{const b=__YUNLAN_COCOS__.debug.battle;
        if(b&&b.fx)b.fx.burstsOn=false;})()`);
      await evaluate(`(()=>{const g=__YUNLAN_COCOS__.debug.game,d=__YUNLAN_COCOS__.debug;
        if(!g.__realUpdate)g.__realUpdate=g.update;g.update=()=>{};
        if(d.quality){d.quality.lowQuality=false;d.quality.slowFrames=0;d.quality.pin=true}
        d.ui.active=true;})()`);
      await sleep(400);
      const nativeShot = await send('Page.captureScreenshot', { format: 'png' });
      // Native + event-driven ParticleSystem2D bursts (review image, not diffed).
      await evaluate(`(()=>{const b=__YUNLAN_COCOS__.debug.battle;
        if(b&&b.fx)b.fx.burstsOn=true;})()`);
      await sleep(400);
      const nativeBurst = await send('Page.captureScreenshot', { format: 'png' });
      await writeFile(join(outDir, outName + '-native-bursts.png'),
        Buffer.from(nativeBurst.data, 'base64'));
      await evaluate(`(()=>{const b=__YUNLAN_COCOS__.debug.battle;
        if(b&&b.fx)b.fx.burstsOn=false;})()`);
      // A/B: same frame with fog + edge-mist hidden, to isolate the haze layer.
      await evaluate(`(()=>{const b=__YUNLAN_COCOS__.debug.battle;
        b.overlayFog.node.active=false;b.mistSprites.forEach(s=>s.node.active=false)})()`);
      await sleep(300);
      const native2 = await send('Page.captureScreenshot', { format: 'png' });
      await writeFile(join(outDir, outName + '-native-nofog.png'), Buffer.from(native2.data, 'base64'));
      // Isolate: hide every battle-layer child except actor main sprites.
      await evaluate(`(()=>{const b=__YUNLAN_COCOS__.debug.battle;
        for(const n of [b.shadowsNode,b.ringFillsNode,b.ringEdgesNode,b.linesNode,b.beamsNode,
          b.glowsNode,b.iconsNode,b.barsNode,b.labelsNode,b.quadsNode])n.active=false;
        b.node.children.forEach(c=>{if(c!==b.actorsNode)c.active=false})})()`);
      await sleep(300);
      const native3 = await send('Page.captureScreenshot', { format: 'png' });
      await writeFile(join(outDir, outName + '-native-sprites.png'), Buffer.from(native3.data, 'base64'));
      await evaluate(`(()=>{const b=__YUNLAN_COCOS__.debug.battle;
        for(const n of [b.shadowsNode,b.ringFillsNode,b.ringEdgesNode,b.linesNode,b.beamsNode,
          b.glowsNode,b.iconsNode,b.barsNode,b.labelsNode,b.quadsNode])n.active=true;
        b.node.children.forEach(c=>c.active=true)})()`);
      await evaluate(`(()=>{const b=__YUNLAN_COCOS__.debug.battle;
        b.overlayFog.node.active=true;b.mistSprites.forEach(s=>s.node.active=true)})()`);
      await evaluate(`(()=>{const g=__YUNLAN_COCOS__.debug.game;
        if(g.__realUpdate){g.update=g.__realUpdate}})()`);
      const diag = await evaluate(`(()=>{const b=__YUNLAN_COCOS__.debug.battle,o={};
        for(const id of [...b.pieces.keys()]){const p=b.pieces.get(id);
          if(id.startsWith('object:')||id==='hero'){const s=p.sprite;
            o[id]={a:s.node.activeInHierarchy,alpha:Math.round(s.color.a),
              mat:(s.customMaterial||s.getMaterial(0))?.effectAsset?.name}}}
        o.fogA=b.overlayFog.color?Math.round(b.overlayFog.color.a):-1;
        o.terrain=b.tiles[0]&&b.tiles[0].customMaterial?1:0;
        o.live=b.live.size;o.swayMats=b.swayMatCount;
        o.lowQ=__YUNLAN_COCOS__.debug.quality?__YUNLAN_COCOS__.debug.quality.lowQuality:-1;
        const hp=b.pieces.get('hero');
        if(hp&&hp.icons[0])o.iconDistinct=hp.icons[0].main.spriteFrame!==hp.icons[0].outline.spriteFrame;
        return o})()`);
      console.log('  diag', JSON.stringify(diag));
      report.scenarios[outName].diag = diag;
      // World viewport in image pixels: design W x viewportHeight under SHOW_ALL.
      const geo = await evaluate(`(()=>{const c=document.querySelector('canvas').getBoundingClientRect();
        const vh=__YUNLAN_COCOS__.debug.screen.viewportHeight;
        return {cw:c.width,ch:c.height,vh,dpr:devicePixelRatio}})()`);
      const scale = Math.min(geo.cw / 432, geo.ch / geo.vh) * geo.dpr;
      const region = { x: Math.round((geo.cw * geo.dpr - 432 * scale) / 2),
        y: Math.round((geo.ch * geo.dpr - geo.vh * scale) / 2) + Math.round(85 * scale),
        w: Math.round(432 * scale), h: Math.round((geo.vh - 200) * scale) };
      const native = pngDecode(Buffer.from(nativeShot.data, 'base64'));
      const base = join(outDir, outName);
      await writeFile(base + '-native.png', Buffer.from(nativeShot.data, 'base64'));
      const goldenPath = join(outDir, 'golden', outName + '-native.png');
      try {
        const golden = pngDecode(await readFile(goldenPath));
        const diff = pngDiff(golden, native, region);
        await writeFile(base + '-diff.png', diff.diffPng);
        report.scenarios[outName].golden = {
          meanAbsDiff: +diff.meanAbs.toFixed(2), pctPixelsOver24: +diff.pctOver24.toFixed(2) };
        console.log('  golden', outName, JSON.stringify(report.scenarios[outName].golden));
      } catch { console.log('  golden', outName, 'no baseline'); }
    }
    if (scenario.e2e) {
      report.scenarios[scenario.name] = {};
      const R = report.scenarios[scenario.name];
      const check = async (label, expr) => {
        const v = await evaluate(expr);
        R[label] = v ? 'ok' : 'FAIL';
        console.log('  e2e', label, R[label]);
        return v;
      };
      const geo = await evaluate(`(()=>{const c=document.querySelector('canvas').getBoundingClientRect();
        const vh=__YUNLAN_COCOS__.debug.screen.viewportHeight;
        return {left:c.left,top:c.top,cw:c.width,ch:c.height,vh}})()`);
      const sc = Math.min(geo.cw / 432, geo.ch / geo.vh);
      const toCss = (x, y) => ({ x: geo.left + (geo.cw - 432 * sc) / 2 + x * sc,
        y: geo.top + (geo.ch - geo.vh * sc) / 2 + y * sc });
      // Headless Chrome exposes no touch points, so the engine only registers
      // mouse listeners; Cocos feeds mouse input into the same touch pipeline.
      const tap = async (x, y) => {
        const pt = toCss(x, y);
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
        await sleep(60);
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
        await sleep(250);
      };
      const swipeDown = async (x, y, dist) => {
        const p0 = toCss(x, y);
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p0.x, y: p0.y, button: 'left', clickCount: 1 });
        for (let i = 1; i <= 6; i++) {
          const pt = toCss(x, y + (dist * i) / 6);
          await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.x, y: pt.y, button: 'left', buttons: 1 });
          await sleep(40);
        }
        const pe = toCss(x, y + dist);
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pe.x, y: pe.y, button: 'left', clickCount: 1 });
        await sleep(300);
      };
      await evaluate(`(()=>{const g=__YUNLAN_COCOS__.debug.game;
        if(!g.profile)g.start();if(g.mode!=='playing')g.enter(0);
        g.paused=false;const u=__YUNLAN_COCOS__.debug.uiVm;
        u.close();u.battleGearOpen=u.battleMoreOpen=u.battleSkillsOpen=false;u.dialog=null;
        g.runBoons=null;g.boonOffer=null;})()`);
      await sleep(400);
      await tap(380, 754);           // dock: ··· 更多
      await check('more drawer opened', `!!__YUNLAN_COCOS__.debug.uiVm.battleMoreOpen`);
      await tap(214, 670);           // 保存并归宗
      await check('confirm dialog shown', `!!__YUNLAN_COCOS__.debug.uiVm.dialog`);
      await tap(303, 473);           // 确认
      await sleep(500);
      await check('camp reached or bag fallback',
        `__YUNLAN_COCOS__.debug.game.inCamp===true||__YUNLAN_COCOS__.debug.uiVm.panel==='bag'`);
      // Back into battle for drawer/pause checks.
      await evaluate(`(()=>{const d=__YUNLAN_COCOS__.debug;d.uiVm.close&&d.uiVm.panel&&d.uiVm.close();
        const g=d.game;g.paused=false;if(g.mode!=='playing'){g.enter(0);g.runBoons=null;}g.boonOffer=null;})()`);
      await sleep(400);
      await tap(62, 754);            // dock: 装备
      await check('gear drawer opened', `!!__YUNLAN_COCOS__.debug.uiVm.battleGearOpen`);
      await swipeDown(216, 500, 140);
      await check('gear closed by swipe-down', `!__YUNLAN_COCOS__.debug.uiVm.battleGearOpen`);
      await tap(384, 121);           // pause Ⅱ
      await check('paused', `__YUNLAN_COCOS__.debug.game.paused===true`);
      await tap(216, 405);           // 继续历练
      await check('resumed', `__YUNLAN_COCOS__.debug.game.paused===false`);
    }
    if (scenario.e2eMenu) {
      report.scenarios[scenario.name] = {};
      const R = report.scenarios[scenario.name];
      const check = async (label, expr) => {
        const v = await evaluate(expr);
        R[label] = v ? 'ok' : 'FAIL';
        console.log('  e2e-menu', label, R[label]);
        return v;
      };
      const geo = await evaluate(`(()=>{const c=document.querySelector('canvas').getBoundingClientRect();
        const vh=__YUNLAN_COCOS__.debug.screen.viewportHeight;
        return {left:c.left,top:c.top,cw:c.width,ch:c.height,vh}})()`);
      const sc = Math.min(geo.cw / 432, geo.ch / geo.vh);
      const toCss = (x, y) => ({ x: geo.left + (geo.cw - 432 * sc) / 2 + x * sc,
        y: geo.top + (geo.ch - geo.vh * sc) / 2 + y * sc });
      const tap = async (x, y) => {
        const pt = toCss(x, y);
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
        await sleep(60);
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
        await sleep(250);
      };
      // home -> start -> battle -> back home -> nav bag -> item -> equip -> close -> home
      await evaluate(`(()=>{const d=__YUNLAN_COCOS__.debug;const g=d.game;
        if(g.profile){g.profile=null}g.selectedClass='sword';g.mode='home';
        d.uiVm.panel=null;d.uiVm.itemId=null;d.uiVm.dialog=null;})()`);
      await sleep(400);
      await tap(83, 624);            // class card 剑修 already selected; tap start
      await tap(216, 710);           // 踏入仙途
      await check('started into battle', `__YUNLAN_COCOS__.debug.game.mode==='playing'`);
      await evaluate(`(()=>{const d=__YUNLAN_COCOS__.debug;d.uiVm.close();d.game.home();})()`);
      await sleep(400);
      await tap(129, geo.vh - 28);   // nav: 行囊
      await check('bag opened', `__YUNLAN_COCOS__.debug.uiVm.panel==='bag'`);
      const hasItem = await evaluate(`!!__YUNLAN_COCOS__.debug.game.profile.inventory.filter(i=>!Object.values(__YUNLAN_COCOS__.debug.game.profile.equipped).includes(i.uid)).length`);
      if (hasItem) {
        await tap(57, 506);          // first inventory cell
        await check('item detail opened', `!!__YUNLAN_COCOS__.debug.uiVm.itemId`);
        await tap(124, 556);         // 佩戴此装备 (or 正在佩戴 disabled)
        await sleep(200);
        await tap(216, 675);         // 收起详情
        await check('detail closed', `!__YUNLAN_COCOS__.debug.uiVm.itemId`);
      } else {
        await tap(59, 130);          // equipped weapon tile in the ring
        await check('equipped detail opened', `!!__YUNLAN_COCOS__.debug.uiVm.itemId`);
        await tap(216, 675);         // 收起详情
        await check('detail closed', `!__YUNLAN_COCOS__.debug.uiVm.itemId`);
      }
      await tap(43, geo.vh - 28);    // nav: 归山
      await check('back home', `__YUNLAN_COCOS__.debug.uiVm.panel===null&&__YUNLAN_COCOS__.debug.game.mode==='home'`);
    }
    if (scenario.ui) {
      await evaluate(`(()=>{const g=__YUNLAN_COCOS__.debug.game;
        if(!g.__realUpdate)g.__realUpdate=g.update;g.update=()=>{};
        const d=__YUNLAN_COCOS__.debug;if(d.quality){d.quality.lowQuality=false;d.quality.slowFrames=0;d.quality.pin=true}})()`);
      await sleep(400);
      const ns = await send('Page.captureScreenshot', { format: 'png' });
      await evaluate(`(()=>{const g=__YUNLAN_COCOS__.debug.game;if(g.__realUpdate)g.update=g.__realUpdate})()`);
      const geo = await evaluate(`(()=>{const c=document.querySelector('canvas').getBoundingClientRect();
        const vh=__YUNLAN_COCOS__.debug.screen.viewportHeight;
        return {cw:c.width,ch:c.height,vh,dpr:devicePixelRatio}})()`);
      const scale = Math.min(geo.cw / 432, geo.ch / geo.vh) * geo.dpr;
      const region = { x: Math.round((geo.cw * geo.dpr - 432 * scale) / 2),
        y: Math.round((geo.ch * geo.dpr - geo.vh * scale) / 2),
        w: Math.round(432 * scale), h: Math.round(geo.vh * scale) };
      const native = pngDecode(Buffer.from(ns.data, 'base64'));
      const base = join(outDir, scenario.name);
      await writeFile(base + '-native.png', Buffer.from(ns.data, 'base64'));
      try {
        const golden = pngDecode(await readFile(join(outDir, 'golden', scenario.name + '-native.png')));
        const diff = pngDiff(golden, native, region);
        await writeFile(base + '-diff.png', diff.diffPng);
        report.scenarios[scenario.name].golden = {
          meanAbsDiff: +diff.meanAbs.toFixed(2), pctPixelsOver24: +diff.pctOver24.toFixed(2) };
        console.log('  ui-golden', scenario.name, JSON.stringify(report.scenarios[scenario.name].golden));
      } catch { console.log('  ui-golden', scenario.name, 'no baseline'); }
    }
    if (scenario.parity) await parityCapture(scenario.name);
    if (scenario.vfx) {
      // Deterministic frozen-frame VFX parity: fresh profile of the class,
      // all skills unlocked, cast once, advance fixed 50ms steps manually.
      const v = scenario.vfx;
      await evaluate(`(()=>{const d=__YUNLAN_COCOS__.debug,g=d.game;
        d.ui.active=true;
        g.profile=null;g.selectedClass='${v.cls}';g.start();
        const sk=g.profile.skillLevels['${v.cls}'];for(let i=0;i<3;i++)sk[i]=3;
        g.profile.unlocked=9;g.enter(${v.stage ?? 0});
        g.cooldowns=[0,0,0];if(g.player)g.player.stamina=9999;
        if(!g.__realUpdate)g.__realUpdate=g.update;g.update=()=>{};
        for(let i=0;i<24;i++)g.__realUpdate(0.05);
        g.effects.length=0;g.particles.length=0;g.projectiles.length=0;
        g.texts.length=0;g.areas.length=0;g.cooldowns=[0,0,0];
        ${v.extra ?? ''}
        g.cast(${v.skill});
      })()`);
      report.scenarios[scenario.name] = {};
      let advanced = 0;
      for (const t of v.times) {
        const steps = Math.round((t - advanced) / 0.05);
        await evaluate(`(()=>{const g=__YUNLAN_COCOS__.debug.game;
          for(let i=0;i<${steps};i++)g.__realUpdate(0.05);})()`);
        advanced = t;
        const capName = `${scenario.name}-${Math.round(t * 1000)}ms`;
        report.scenarios[capName] = {};
        await parityCapture(capName);
      }
      await evaluate(`(()=>{const g=__YUNLAN_COCOS__.debug.game;
        if(g.__realUpdate){g.update=g.__realUpdate}})()`);
    }
  }
  await writeFile(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  console.log('report:', join(outDir, 'report.json'));
} finally {
  browser.kill('SIGKILL');
  await rm(profileDir, { recursive: true, force: true }).catch(() => {});
  server.close();
}
