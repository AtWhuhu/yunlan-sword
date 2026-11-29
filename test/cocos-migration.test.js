import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Game } from '../src/engine.js';
import { View } from '../src/render.js';
import { newProfile } from '../src/profile.js';
import { seeded } from '../src/world.js';
import { DrawContext, Gradient, sampleGradient, identity, point } from '../cocos/assets/scripts/native/DrawContext.js';
import { SAVE_KEY, readSave, writeSave } from '../cocos/assets/scripts/native/SaveBridge.js';

class RecordingSink {
  commands=[];
  beginFrame(){this.commands=[];}
  emit(c){this.commands.push(c);}
  measureText(s,font){return [...s].length*Number(font.match(/([\d.]+)px/)?.[1]||14)*.8;}
}
const hash=data=>createHash('sha256').update(data).digest('hex');
const manifest=()=>readFile(new URL('../cocos/runtime-manifest.json',import.meta.url),'utf8').then(JSON.parse);
async function artAssets() {
  const m=await manifest(),assets={error:false};
  for(const [name,resource] of Object.entries(m.resources)) {
    const record=m.assets.find(r=>r.target.includes('/'+resource.bundle+'/'+resource.path+'.'));
    const data=await readFile(new URL('../'+record.source,import.meta.url));
    assets[name]=data[0]===137?{width:data.readUInt32BE(16),height:data.readUInt32BE(20)}:{width:1024,height:1536};
  }
  return assets;
}
function renderCheck(ctx,sink,v) {
  v.draw();assert.equal(ctx.stack.length,0,'all scene save/restore pairs balance');
  assert.ok(sink.commands.length>20);
  for(const c of sink.commands) {
    assert.ok(['path','image','text'].includes(c.kind));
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
