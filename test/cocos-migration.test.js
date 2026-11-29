import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';
import { transform } from 'esbuild';
import { packageWeChatBundles } from '../scripts/package-cocos-wechat.mjs';
import { Game } from '../src/engine.js';
import { View } from '../src/render.js';
import { forgeCost, makeItem } from '../src/equipment.js';
import { newProfile } from '../src/profile.js';
import { seeded } from '../src/world.js';
import { DrawContext, Gradient, sampleGradient, identity, point, rgba } from '../cocos/assets/scripts/native/DrawContext.js';
import { GROUND } from '../src/space.js';
import { processDeathBursts } from '../src/growth-combat.js';
import { SAVE_KEY, readSave, writeSave } from '../cocos/assets/scripts/native/SaveBridge.js';

class RecordingSink {
  commands=[];
  beginFrame(){this.commands=[];}
  emit(c){this.commands.push(c);}
  measureText(s,font){return [...s].length*Number(font.match(/([\d.]+)px/)?.[1]||14)*.8;}
}
const hash=data=>createHash('sha256').update(data).digest('hex');
const manifest=()=>readFile(new URL('../cocos/runtime-manifest.json',import.meta.url),'utf8').then(JSON.parse);
async function builtCreatorModules(target) {
  const root=new URL('../cocos/build/'+target+'/',import.meta.url);
  const modules=new Map(),context=createContext({
    System:{register(id,deps,declare) {
      if(Array.isArray(id))deps(()=>{}).execute();
      else modules.set(id,{deps,declare});
    }},
  });
  for(const [dir,prefix] of [['assets/main','index'],['src/chunks','bundle']]) {
    const url=new URL(dir+'/',root);
    const files=(await readdir(url)).filter(name=>name.startsWith(prefix+'.')&&name.endsWith('.js'));
    assert.equal(files.length,1,dir);
    runInContext(await readFile(new URL(files[0],url),'utf8'),context);
  }
  return function load(id) {
    if(id==='cc')return {cclegacy:{_RF:{push(){},pop(){}}}};
    const {deps,declare}=modules.get(id.replace(/^\.\//,'chunks:///_virtual/'));
    const exports={};
    const module=declare((name,value)=>typeof name==='string'?(exports[name]=value):Object.assign(exports,name));
    module.setters?.forEach((setter,i)=>setter(load(deps[i])));
    module.execute();
    return exports;
  };
}
function jpegSize(data) {
  for(let i=2;i+9<data.length;){
    if(data[i]!==0xff){i++;continue;}
    const marker=data[i+1];
    if((marker>=0xc0&&marker<=0xc3)||(marker>=0xc5&&marker<=0xc7)||(marker>=0xc9&&marker<=0xcb)||(marker>=0xcd&&marker<=0xcf))
      return {width:data.readUInt16BE(i+7),height:data.readUInt16BE(i+5)};
    const len=data.readUInt16BE(i+2);
    if(len<2)break;
    i+=2+len;
  }
  return {width:1024,height:1536};
}
async function artAssets() {
  const m=await manifest(),assets={error:false};
  for(const [name,resource] of Object.entries(m.resources)) {
    const record=m.assets.find(r=>r.target.includes('/'+resource.bundle+'/'+resource.path+'.'));
    const data=await readFile(new URL('../'+record.source,import.meta.url));
    assets[name]=data[0]===137?{width:data.readUInt32BE(16),height:data.readUInt32BE(20)}:jpegSize(data);
  }
  return assets;
}
function renderCheck(ctx,sink,v) {
  v.draw();assert.equal(ctx.stack.length,0,'all scene save/restore pairs balance');
  assert.ok(sink.commands.length>20);
  for(const c of sink.commands) {
    assert.ok(['path','image','text','glow'].includes(c.kind));
    assert.ok(Number.isFinite(c.alpha));
    const points=c.points||c.paths?.flatMap(p=>p.points)||(c.origin?[c.origin]:[]);
    assert.ok(points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)),'native vertices are finite');
    if(c.kind==='image')assert.ok(c.source.w>0&&c.source.h>0);
    if(c.style instanceof Gradient)assert.ok(c.style.stops.length>=2);
  }
}
function tap(v,id) {
  const b=v.buttons.find(b=>b.id===id);assert.ok(b,id);
  v.pointerDown(1,b.x+b.w/2,b.y+b.h/2+v.contentOffset());v.pointerUp(1);
}
test('Creator staging retains every source byte and all rules/layout inputs',async()=>{
  const m=await manifest();assert.equal(Object.keys(m.resources).length,17);
  for(const r of m.assets) {
    const source=await readFile(new URL('../'+r.source,import.meta.url));
    const target=await readFile(new URL('../'+r.target,import.meta.url));
    assert.equal(hash(source),r.sha256,r.source);assert.equal(hash(target),r.sha256,r.target);
    assert.ok(!/\.(webp|woff2?)$/.test(r.target));
  }
  for(const [path,digest] of Object.entries(m.inputs))assert.equal(hash(await readFile(new URL('../'+path,import.meta.url))),digest,path);
  for(const path of ['src/engine.js','src/profile.js','src/combat-balance.js','src/render.js','src/growth.js','src/progression.js','src/farming.js'])assert.ok(m.inputs[path],path);
  assert.ok(!Object.keys(m.inputs).some(p=>/src\/(web|wechat)\.js$/.test(p)));
});
test('Creator sources explicitly convert non-array iterables instead of spreading them',async()=>{
  const m=await manifest();
  const root=new URL('../',import.meta.url),native='cocos/assets/scripts/native/';
  const paths=[...Object.keys(m.inputs),'cocos/assets/scripts/YunlanBootstrap.ts',
    ...(await readdir(new URL(native,root))).filter(f=>/\.(js|ts)$/.test(f)).map(f=>native+f)];
  for(const path of paths) {
    const source=await readFile(new URL(path,root),'utf8');
    assert.doesNotMatch(source,/\.\.\.\s*(?:new\s+(?:Set|Map)\b|['"`]|(?!Object\.)[\w$.]+\.(?:keys|values|entries|matchAll)\s*\()/,path);
    for(const [,name] of source.matchAll(/\b(\w+)\s*=\s*new\s+(?:Set|Map)\s*\(/g))
      assert.doesNotMatch(source,new RegExp('\\.\\.\\.\\s*'+name+'(?![\\w$.])'),path);
  }
});
test('WeChat packaging keeps the Creator bundle resolver and game subpackages in sync',async t=>{
  const root=await mkdtemp(join(tmpdir(),'yunlan-cocos-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const settings=join(root,'src','settings.build.json'),game=join(root,'game.json');
  const names=['characters','sound','world'];
  await mkdir(join(root,'src'));
  await writeFile(settings,JSON.stringify({assets:{projectBundles:names,subpackages:[],bundleVers:{world:'build'}}}));
  await writeFile(game,'{}');
  for(const name of names) {
    const dir=join(root,'assets',name),suffix=name==='world'?'.build':'';
    await mkdir(dir,{recursive:true});
    await writeFile(join(dir,'config'+suffix+'.json'),'{}');
    await writeFile(join(dir,'index'+suffix+'.js'),name);
  }
  await packageWeChatBundles(root);
  await packageWeChatBundles(root);
  assert.deepEqual(JSON.parse(await readFile(game,'utf8')).subpackages,names.map(name=>({name,root:'subpackages/'+name+'/'})));
  assert.deepEqual(JSON.parse(await readFile(settings,'utf8')).assets.subpackages,names);
  assert.equal(await readFile(join(root,'subpackages','world','config.build.json'),'utf8'),'{}');
  assert.equal(await readFile(join(root,'subpackages','world','game.js'),'utf8'),'world');
  await assert.rejects(readFile(join(root,'assets','world','config.build.json')),{code:'ENOENT'});
});
test('native paint transforms, curves and clips survive nested state without stale masks',()=>{
  const sink=new RecordingSink(),c=new DrawContext(sink);
  c.translate(10,20);c.save();c.rotate(Math.PI/2);c.scale(2,3);
  c.drawImage({width:100,height:100},0,0,10,20);
  const p=sink.commands[0].points[3];assert.ok(Math.abs(p.x+50)<1e-8);assert.ok(Math.abs(p.y-40)<1e-8);
  c.beginPath();c.roundRect(0,0,40,50,6);c.clip();c.fillRect(0,0,40,50);
  assert.equal(sink.commands.at(-1).clips.length,1);c.restore();c.fillRect(0,0,1,1);
  assert.equal(sink.commands.at(-1).clips.length,0);
  c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(10,-20,20,0);c.bezierCurveTo(25,10,35,10,40,0);c.stroke();
  assert.ok(sink.commands.at(-1).paths[0].points.length>40);
  c.clearRect(0,0,432,800);c.fillRect(0,0,432,800);
  assert.equal(sink.commands.length,1);assert.deepEqual(sink.commands[0].paths[0].points[0],{x:0,y:0});
});
test('native gradients preserve alpha and both concentric and offset radial stops',()=>{
  const g=new Gradient('linear',[0,0,0,100],identity());g.addColorStop(0,'#ff000080');g.addColorStop(1,'#0000ff00');
  assert.deepEqual(sampleGradient(g,20,50),[128,0,128,64]);
  const r=new Gradient('radial',[0,0,10,0,0,30],identity());r.addColorStop(0,'#ffffff');r.addColorStop(1,'transparent');
  assert.deepEqual(sampleGradient(r,20,0),[128,128,128,128]);
  const moved=new Gradient('radial',[-6,-8,1,0,0,30],identity());moved.addColorStop(0,'#ffffff');moved.addColorStop(1,'#ffffff00');
  assert.deepEqual(sampleGradient(moved,-6,-7),[255,255,255,255]);
  assert.deepEqual(sampleGradient(moved,30,0),[255,255,255,0]);
});
test('all approved screens emit native geometry with unchanged battle controls',async()=>{
  const assets=await artAssets();
  for(const role of ['sword','thunder','spear']) {
    const sink=new RecordingSink(),ctx=new DrawContext(sink),g=new Game(null,seeded(71)),v=new View({getContext:()=>ctx},g,assets);
    g.selectedClass=role;v.viewportHeight=936;renderCheck(ctx,sink,v);
    g.start();g.profile.unlocked=30;g.profile.completed=Array.from({length:30},(_,i)=>i);g.profile.realm=6;
    renderCheck(ctx,sink,v);assert.ok(sink.commands.some(c=>c.kind==='image'));
    assert.ok(!v.buttons.some(b=>/joy|dodge|skill\d/.test(b.id)));
    tap(v,'battleSkillsToggle');renderCheck(ctx,sink,v);assert.equal(v.battleSkillsOpen,true);
    tap(v,'battleGearToggle');renderCheck(ctx,sink,v);assert.ok(g.uiPaused);
    tap(v,'battleGearToggle');renderCheck(ctx,sink,v);assert.equal(v.battleGearOpen,false);assert.equal(g.uiPaused,false);
    assert.ok(!v.buttons.some(b=>/battleDockShield/.test(b.id)));
    for(const panel of ['bag','vault','lootFilter','salvage','map','forge','cultivation','growth','progression','story','farming','settings']) {
      v.open(panel);renderCheck(ctx,sink,v);v.close();
    }
    v.open('bag');v.itemId=g.profile.equipped.weapon;renderCheck(ctx,sink,v);
  }
});
test('Creator battle relights the ground, projects the exact actor silhouette and blooms only below the HUD',async()=>{
  const assets=await artAssets(),sink=new RecordingSink(),ctx=new DrawContext(sink,true);
  const g=new Game(null,seeded(71)),v=new View({getContext:()=>ctx},g,assets);
  g.start();
  g.profile.settings.shake=false;
  const monster={id:12,x:g.player.x+110,y:g.player.y-86,hp:100,maxHP:100,skin:0};
  g.enemies=[monster];
  g.effect('castEcho',g.player.x,g.player.y,{style:'sword',index:0,hero:0,angle:0,tx:monster.x,ty:monster.y});
  g.effect('lightning',g.player.x,g.player.y,{tx:monster.x,ty:monster.y});
  renderCheck(ctx,sink,v);
  const commands=sink.commands;
  const shadows=commands.filter(c=>c.surface==='shadow'),lights=commands.filter(c=>c.kind==='glow');
  assert.equal(shadows.length,2);
  assert.equal(lights.length,4);
  assert.ok(commands.some(c=>c.surface==='terrain'&&c.image===assets.terrain));
  for(const shadow of shadows){
    const sprite=commands.find(c=>c.kind==='image'&&!c.surface&&c.image===shadow.image);
    assert.ok(sprite);
    assert.deepEqual(shadow.source,sprite.source);
    assert.ok(shadow.points[0].x < shadow.points[2].x);
    assert.ok(shadow.points[0].y > shadow.points[2].y);
    assert.ok(commands.indexOf(shadow)<commands.indexOf(sprite));
    assert.ok(commands.indexOf(lights[0])<commands.indexOf(shadow));
    assert.ok(commands.indexOf(sprite)<commands.indexOf(lights.at(-1)));
  }
  sink.lowQuality=true;
  renderCheck(ctx,sink,v);
  assert.equal(sink.commands.filter(c=>c.kind==='glow').length,3);
  g.effects=[];
  renderCheck(ctx,sink,v);
  assert.ok(!sink.commands.some(c=>c.kind==='glow'));
  v.open('settings');
  renderCheck(ctx,sink,v);
  assert.ok(!sink.commands.some(c=>c.surface||c.kind==='glow'));
});
test('Creator lighting falls back at sustained four FPS and ignores the first frame after resume',async()=>{
  const source=await readFile(new URL('../cocos/assets/scripts/native/CocosRenderer.ts',import.meta.url),'utf8');
  const {code}=await transform(source,{loader:'ts',format:'cjs',tsconfigRaw:{compilerOptions:{experimentalDecorators:true}}});
  const module={exports:{}};
  runInContext(code,createContext({module,require:id=>id==='cc'?{_decorator:{ccclass:()=>cls=>cls},Sprite:class {}}:{}}));
  const {trackPerformance}=module.exports.CocosRenderer.prototype;
  const renderer={lightQuad:{},slowFrames:0,lowQuality:false};
  for(let i=0;i<59;i++)trackPerformance.call(renderer,.25,true);
  assert.equal(renderer.lowQuality,false);
  trackPerformance.call(renderer,2,true,true);
  assert.equal(renderer.lowQuality,false);
  assert.equal(renderer.slowFrames,59);
  trackPerformance.call(renderer,.25,true);
  assert.equal(renderer.lowQuality,true);
});
test('Creator renders available upgrade dots in the HUD and workshop and clears them after spending',async()=>{
  const target=process.env.COCOS_BUILD_TARGET,load=target&&await builtCreatorModules(target);
  const {Game:RuntimeGame,View:RuntimeView}=load?load('chunks:///_virtual/GameRuntime.ts'):{Game,View};
  const Context=load?load('chunks:///_virtual/DrawContext.js').DrawContext:DrawContext;
  const assets=await artAssets(),sink=new RecordingSink(),ctx=new Context(sink,true);
  const g=new RuntimeGame(null,seeded(71)),v=new RuntimeView({getContext:()=>ctx},g,assets);
  g.start();
  const weapon=g.profile.inventory.find(item=>item.uid===g.profile.equipped.weapon);
  Object.assign(g.profile,forgeCost(weapon));
  g.profile.gems={};
  const hasDot=id=>{
    const b=v.buttons.find(b=>b.id===id);assert.ok(b,id);
    return sink.commands.some(c=>c.kind==='path'&&!c.stroke&&c.style==='#f4aa96'&&
      c.paths.some(path=>path.points.some(p=>Math.abs(p.x-(b.x+b.w-3.5))<1e-8&&
        Math.abs(p.y-(b.y+v.contentOffset()+7))<1e-8)));
  };
  renderCheck(ctx,sink,v);
  assert.ok(hasDot('battleMoreToggle'));
  v.open('forge');v.forgeTab='forge';
  renderCheck(ctx,sink,v);
  assert.ok(hasDot('tabforge'));
  assert.ok(hasDot('forgeNow'));
  tap(v,'forgeNow');
  assert.equal(weapon.forge,1);
  renderCheck(ctx,sink,v);
  assert.equal(hasDot('forgeNow'),false);
});
test('Creator shows distinct gear level and forge labels and inherits upgrades on equip',async()=>{
  const target=process.env.COCOS_BUILD_TARGET,load=target&&await builtCreatorModules(target);
  const {Game:RuntimeGame,View:RuntimeView}=load?load('chunks:///_virtual/GameRuntime.ts'):{Game,View};
  const Context=load?load('chunks:///_virtual/DrawContext.js').DrawContext:DrawContext;
  const assets=await artAssets(),sink=new RecordingSink(),ctx=new Context(sink,true);
  const g=new RuntimeGame(null,seeded(71)),v=new RuntimeView({getContext:()=>ctx},g,assets);
  g.start();
  const p=g.profile,worn=p.inventory.find(item=>item.uid===p.equipped.weapon);
  const replacement=makeItem(p,g.random,0,{tier:3,level:8,slot:'weapon'});
  Object.assign(worn,{forge:7,gems:['ruby:3']});
  p.inventory.push(replacement);
  g.refreshStats();
  v.open('gearGuide');renderCheck(ctx,sink,v);
  const labels=()=>sink.commands.filter(c=>c.kind==='text').map(c=>c.text);
  assert.ok(labels().includes('装备说明'));
  v.open('bag');v.itemId=replacement.uid;renderCheck(ctx,sink,v);
  assert.ok(labels().some(s=>s.includes('8级')));
  assert.ok(labels().includes('词条（已计入上方属性）'));
  tap(v,'equipDetail');
  assert.equal(p.equipped.weapon,replacement.uid);
  assert.equal(replacement.forge,7);
  assert.equal(replacement.gems.join(','),'ruby:3');
  assert.equal(worn.gems.length,0);
  renderCheck(ctx,sink,v);
  assert.ok(labels().includes(replacement.name+' +7'));
});
test('Creator one-touch equip takes both set pieces when only the pair raises power',async()=>{
  const target=process.env.COCOS_BUILD_TARGET,load=target&&await builtCreatorModules(target);
  const {Game:RuntimeGame,View:RuntimeView}=load?load('chunks:///_virtual/GameRuntime.ts'):{Game,View};
  const Context=load?load('chunks:///_virtual/DrawContext.js').DrawContext:DrawContext;
  const assets=await artAssets(),sink=new RecordingSink(),ctx=new Context(sink,true);
  const g=new RuntimeGame(null,seeded(71)),v=new RuntimeView({getContext:()=>ctx},g,assets);
  g.start();
  const p=g.profile;
  p.completed=[14];
  const pieces=['weapon','ring'].map(slot=>{
    const worn=makeItem(p,g.random,0,{tier:2,level:20,slot});
    const set=makeItem(p,g.random,0,{tier:2,level:19,slot});
    worn.setId=null;set.setId='night';worn.affixes=set.affixes=[];
    p.inventory.push(worn,set);
    assert.ok(g.equip(worn.uid));
    assert.ok(g.equipmentGain(set)<=0);
    return set;
  });
  v.open('bag');renderCheck(ctx,sink,v);
  assert.ok(v.hasUpgrade('equipBest'));
  const before=g.stats.power;
  tap(v,'equipBest');
  for(const item of pieces)assert.equal(p.equipped[item.slot],item.uid);
  assert.ok(g.stats.power>before);
  renderCheck(ctx,sink,v);
  assert.equal(v.hasUpgrade('equipBest'),false);
});
test('Creator A/B combat feedback lights the ground and blooms within the mobile budget',async()=>{
  const assets=await artAssets(),sink=new RecordingSink(),ctx=new DrawContext(sink,true);
  const g=new Game(null,seeded(71)),v=new View({getContext:()=>ctx},g,assets);
  g.start();
  g.profile.settings.shake=false;
  const {x,y}=g.player;
  g.enemies=[];
  g.combo=16;
  g.deathBursts.push({x:x+70,y,r:122,damage:10});
  processDeathBursts(g);
  g.effect('seal',x-70,y,{r:105,color:'#ffe0a2'});
  renderCheck(ctx,sink,v);
  const colors=()=>sink.commands.filter(c=>c.kind==='glow').map(c=>c.color);
  for(const color of ['#ffb180','#ffe0a2','#ffe297'])
    assert.equal(colors().filter(c=>c===color).length,2);
  sink.lowQuality=true;
  renderCheck(ctx,sink,v);
  assert.equal(colors().length,3);
  g.combo=0;
  for(const effect of g.effects)effect.life=0;
  renderCheck(ctx,sink,v);
  assert.deepEqual(colors(),[]);
});
test('Creator bundles the painted escort scene with directional boat shadows and tip-first swords',async()=>{
  const target=process.env.COCOS_BUILD_TARGET;
  const load=target&&await builtCreatorModules(target);
  const {Game:RuntimeGame,View:RuntimeView}=load?load('chunks:///_virtual/GameRuntime.ts'):{Game,View};
  const Context=load?load('chunks:///_virtual/DrawContext.js').DrawContext:DrawContext;
  const assets=await artAssets(),sink=new RecordingSink(),ctx=new Context(sink,true);
  const g=new RuntimeGame(null,seeded(71)),v=new RuntimeView({getContext:()=>ctx},g,assets);
  g.start();g.profile.unlocked=9;g.enter(9);
  const boat=g.world.objects.find(o=>o.type==='escort');
  g.camera.x=boat.x;g.camera.y=700;boat.y=700;
  renderCheck(ctx,sink,v);
  const commands=sink.commands;
  const terrain=commands.findIndex(c=>c.surface==='terrain');
  const crossing=commands.findIndex(c=>c.style==='#c4ccdb');
  const lantern=commands.findIndex(c=>c.kind==='glow'&&c.color==='#ffd4ac');
  const hullShadow=commands.findIndex(c=>c.style==='#15173545');
  const hull=commands.findIndex(c=>c.style==='#eeacac');
  assert.ok(terrain>=0&&terrain<crossing&&crossing<lantern&&lantern<hullShadow&&hullShadow<hull);
  const route=commands.find(c=>c.stroke&&['#ffad8a88','#f4dc9888'].includes(c.style));
  assert.ok(route&&route.paths.length>1);
  assert.ok(commands[hullShadow].paths[0].points[0].x<v.pos(boat.x,boat.y).x-40);
  assert.ok(commands.some(c=>c.kind==='text'&&c.text.startsWith('引路灵舟')));
  sink.commands=[];
  v.drawSword(200,400,0);
  const blade=sink.commands.find(c=>c.image===assets.cloudwakeIcons);
  assert.ok(blade&&blade.points[2].x>blade.points[1].x);
  assert.ok(Math.abs(blade.points[2].y-blade.points[1].y)<1e-8);
});
test('Creator text and measurement bypass the shared character atlas',async()=>{
  const source=await readFile(new URL('../cocos/assets/scripts/native/CocosRenderer.ts',import.meta.url),'utf8');
  assert.doesNotMatch(source,/Label\.CacheMode\.CHAR/);
  assert.match(source,/this\.measure\.cacheMode=Label\.CacheMode\.NONE/);
  assert.match(source,/else if\(kind==='text'\)\{comp=node\.addComponent\(Label\);comp\.cacheMode=Label\.CacheMode\.NONE;/);
});
test('Generated Creator runtime follows short drags and reversals without leaving movement active on cancel',async()=>{
  const generated=await readFile(new URL('../cocos/assets/scripts/generated/GameRuntime.ts',import.meta.url));
  const runtime=await import('data:text/javascript;base64,'+generated.toString('base64'));
  const sink=new RecordingSink(),ctx=new DrawContext(sink),g=new runtime.Game(null,seeded(71));
  const v=new runtime.View({getContext:()=>ctx},g);
  v.touch=true;g.start();
  v.pointerDown(1,220,400);
  v.pointerMove(1,225,400);
  assert.deepEqual(g.move,{x:1,y:0});
  v.pointerMove(1,280,400);
  v.pointerMove(1,272,402);
  assert.ok(g.move.x<0&&g.move.y>0);
  assert.ok(Math.abs(g.move.x*GROUND.sx+g.move.y*GROUND.sy)<1e-8);
  v.pointerCancel(1);
  assert.deepEqual(g.move,{x:0,y:0});
  assert.equal(g.moveTarget,null);
});
test('Creator package excludes the live QA overlay and its hooks',{skip:!process.env.COCOS_BUILD_TARGET},async()=>{
  const target=process.env.COCOS_BUILD_TARGET;
  assert.ok(['web-mobile','wechatgame'].includes(target),'expected a Creator build target');
  const root=fileURLToPath(new URL('../cocos/build/'+target+'/',import.meta.url));
  await readFile(join(root,target==='web-mobile'?'index.html':'game.js'));
  const marker=/\bLive\s+QA\b|\b__qa[\w$]*/i;
  async function scan(dir) {
    for(const entry of await readdir(dir,{withFileTypes:true})) {
      const path=join(dir,entry.name);
      if(entry.isDirectory()){await scan(path);continue;}
      const match=marker.exec(entry.name)||marker.exec(await readFile(path,'latin1'));
      assert.ok(!match,`QA marker ${match?.[0]} found in ${path}`);
    }
  }
  await scan(root);
});
test('Creator reload renders the camp level and preserves saved progression',async()=>{
  let GameClass,ViewClass,read=readSave,write=writeSave,decodePaint=rgba;
  if(process.env.COCOS_BUILD_TARGET) {
    const load=await builtCreatorModules(process.env.COCOS_BUILD_TARGET);
    ({Game:GameClass,View:ViewClass}=load('chunks:///_virtual/GameRuntime.ts'));
    ({readSave:read,writeSave:write}=load('chunks:///_virtual/SaveBridge.js'));
    ({rgba:decodePaint}=load('chunks:///_virtual/DrawContext.js'));
  } else {
    const generated=await readFile(new URL('../cocos/assets/scripts/generated/GameRuntime.ts',import.meta.url));
    ({Game:GameClass,View:ViewClass}=await import('data:text/javascript;base64,'+generated.toString('base64')));
  }
  assert.deepEqual(Array.from(decodePaint('#abcd')),[170,187,204,221]);
  const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
  for(const [completed,level] of [[[],1],[[0,24,24],26]]) {
    const profile=newProfile('sword',seeded(42));
    profile.completed=completed;
    profile.unlocked=25;
    profile.claimed=['firstForge','firstForge'];
    profile.growth.storyClaims=['story-0-0','story-0-0'];
    profile.progression.grants=['flight','flight'];
    profile.progression.tower.best=2;
    profile.progression.tower.claimed=[1,1];
    profile.progression.daily={maxDay:1,claims:{1:['forge','forge']}};
    write(storage,profile);
    const game=new GameClass(read(storage),seeded(43)),sink=new RecordingSink();
    const view=new ViewClass({getContext:()=>new DrawContext(sink)},game);
    view.home();
    const text=sink.commands.filter(command=>command.kind==='text').map(command=>command.text);
    assert.equal(text.find(line=>line.startsWith('历练 ')),`历练 ${level} 级`);
    assert.deepEqual(text.filter(line=>['听','云','台'].includes(line)),['听','云','台']);
    assert.deepEqual(Array.from(game.profile.completed),[...new Set(completed)]);
    assert.deepEqual(Array.from(game.profile.claimed),['firstForge']);
    assert.deepEqual(Array.from(game.profile.growth.storyClaims),['story-0-0']);
    assert.equal(game.profile.progression.grants.filter(grant=>grant==='flight').length,1);
    assert.deepEqual(Array.from(game.profile.progression.tower.claimed),[1]);
    assert.deepEqual(Array.from(game.profile.progression.daily.claims[1]),['forge']);
  }
});
test('Creator save bridge uses the existing key and retains inventory and combat migrations',()=>{
  const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
  assert.equal(readSave(storage),null);
  const original=newProfile('spear',seeded(100)),g=new Game(original,seeded(19));g.start();
  g.profile.gems={'ruby:1':4};g.profile.settings.autoSkills=false;
  writeSave(storage,g.toSave());assert.ok(values.has(SAVE_KEY));
  const saved=readSave(storage),restored=new Game(saved,seeded(20));
  assert.equal(restored.profile.classId,'spear');assert.deepEqual(restored.profile.inventory,g.profile.inventory);
  assert.deepEqual(restored.profile.gems,{'ruby:1':4});assert.equal(restored.profile.settings.autoSkills,false);
  values.clear();assert.deepEqual(readSave(storage,{getStorageSync:()=>saved}),saved);
  assert.deepEqual(point(identity(),1,2),{x:1,y:2});
});
