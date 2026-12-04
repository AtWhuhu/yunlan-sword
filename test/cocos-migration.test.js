import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packageWeChatBundles } from '../scripts/package-cocos-wechat.mjs';
import { Game } from '../src/engine.js';
import { makeItem } from '../src/equipment.js';
import { newProfile } from '../src/profile.js';
import { seeded } from '../src/world.js';
import { Gradient, sampleGradient, identity, point, rgba } from '../cocos/assets/scripts/game/transform.js';
import { GROUND } from '../src/space.js';
import { SAVE_KEY, readSave, writeSave } from '../cocos/assets/scripts/native/SaveBridge.js';
import { UiState } from '../cocos/assets/scripts/game/ui/model/state.js';
import { pointerDown, pointerMove, pointerCancel } from '../cocos/assets/scripts/game/ui/model/input.js';
import { homeModel } from '../cocos/assets/scripts/game/ui/model/menus.js';

const hash=data=>createHash('sha256').update(data).digest('hex');
const manifest=()=>readFile(new URL('../cocos/runtime-manifest.json',import.meta.url),'utf8').then(JSON.parse);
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
test('Creator staging retains every source byte and all rules/layout inputs',async()=>{
  const m=await manifest();assert.equal(Object.keys(m.resources).length,41);
  assert.deepEqual(m.resources.uiKit,{bundle:'world',path:'uiKit'},'手绘界面切图随 world 分包加载');
  for(const name of ['cloudSea','stageMap','towerArt','farmScene'])assert.deepEqual(m.resources[name],{bundle:'world',path:name});
  assert.ok(!('sectMap' in m.resources),'cloudwake-sect-map.jpg 不再入包');
  for(const name of ['sunriseCamp','sunriseForge','sunriseStone'])
    assert.deepEqual(m.resources[name],{bundle:'world',path:name});
  for(const r of m.assets) {
    const source=await readFile(new URL('../'+r.source,import.meta.url));
    const target=await readFile(new URL('../'+r.target,import.meta.url));
    assert.equal(hash(source),r.sha256,r.source);assert.equal(hash(target),r.sha256,r.target);
    assert.ok(!/\.(webp|woff2?)$/.test(r.target));
  }
  for(const [path,digest] of Object.entries(m.inputs))assert.equal(hash(await readFile(new URL('../'+path,import.meta.url))),digest,path);
  for(const path of ['src/engine.js','src/profile.js','src/combat-balance.js','src/visual-data.js','src/growth.js','src/progression.js','src/farming.js'])assert.ok(m.inputs[path],path);
  assert.ok(!Object.keys(m.inputs).some(p=>/src\/(web|wechat|render|scene|ui|-view|-art)\.js$/.test(p)));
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
test('native gradients preserve alpha and both concentric and offset radial stops',()=>{
  const g=new Gradient('linear',[0,0,0,100],identity());g.addColorStop(0,'#ff000080');g.addColorStop(1,'#0000ff00');
  assert.deepEqual(sampleGradient(g,20,50),[128,0,128,64]);
  const r=new Gradient('radial',[0,0,10,0,0,30],identity());r.addColorStop(0,'#ffffff');r.addColorStop(1,'transparent');
  assert.deepEqual(sampleGradient(r,20,0),[128,128,128,128]);
  const moved=new Gradient('radial',[-6,-8,1,0,0,30],identity());moved.addColorStop(0,'#ffffff');moved.addColorStop(1,'#ffffff00');
  assert.deepEqual(sampleGradient(moved,-6,-7),[255,255,255,255]);
  assert.deepEqual(sampleGradient(moved,30,0),[255,255,255,0]);
});
test('retained UI follows short drags and reversals without leaving movement active on cancel',()=>{
  const g=new Game(null,seeded(71)),ui=new UiState(g,{touch:true});
  g.start();
  pointerDown(ui,1,220,400);
  pointerMove(ui,1,225,400);
  assert.deepEqual(g.move,{x:1,y:0});
  pointerMove(ui,1,280,400);
  pointerMove(ui,1,272,402);
  assert.ok(g.move.x<0&&g.move.y>0);
  assert.ok(Math.abs(g.move.x*GROUND.sx+g.move.y*GROUND.sy)<1e-8);
  pointerCancel(ui,1);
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
  let GameClass,read=readSave,write=writeSave,decodePaint=rgba;
  const generated=await readFile(new URL('../cocos/assets/scripts/generated/GameRuntime.ts',import.meta.url));
  ({Game:GameClass}=await import('data:text/javascript;base64,'+generated.toString('base64')));
  assert.deepEqual(Array.from(decodePaint('#abcd')),[170,187,204,221]);
  const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
  for(const [completed,level] of [[[],1],[[0,24,24],26]]) {
    const profile=newProfile('sword',seeded(42));
    profile.completed=completed;
    profile.unlocked=25;
    profile.realm=3;
    profile.growth.talents=['edge','edge',null];
    profile.progression.tower.best=2;
    profile.progression.tower.claimed=[1,1];
    profile.progression.tower.dailyBonusDay=42;
    write(storage,profile);
    const game=new GameClass(read(storage),seeded(43));
    const ui=new UiState(game,{touch:true});ui.ready=()=>true;ui.assets={error:false};
    const home=homeModel(game,ui);
    assert.equal(home.hasProfile,true,`存档保留（历练 ${level} 级档）`);
    assert.deepEqual(Array.from(game.profile.completed),[...new Set(completed)]);
    assert.deepEqual(game.profile.growth.talents,['edge',null,null],'心性去重且 tier 校验保留');
    assert.deepEqual(Array.from(game.profile.progression.tower.claimed),[1]);
    assert.equal(game.profile.progression.tower.dailyBonusDay,42);
    assert.equal('grants' in game.profile.progression,false,'旧 grants/daily 字段已退役');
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
