import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { View } from "../src/render.js";
import { AudioMixer } from "../src/audio.js";
import { castLift } from "../src/skill-art.js";
import { drawCastEcho } from "../src/skill-art.js";
import { GEM_TYPES } from "../src/equipment.js";
import { Painter } from "../src/ui.js";
import { seeded } from "../src/world.js";
import { drawUpgrade } from "../src/upgrade-effects.js";

function setup(id="sword") {
  const g=new Game(null,seeded(34));g.selectedClass=id;g.start();g.enemies=[];
  g.profile.coins=50000;g.profile.ore=5000;g.entryGrace=0;
  return g;
}

test("all nine spell presentations keep the auto-cast collision body and cooldown contract",()=>{
  for(const id of ["sword","thunder","spear"]){
    const g=setup(id);g.profile.skillLevels[id]=[3,3,3];
    for(let index=0;index<3;index++){
      g.player.stamina=200;
      const {x,y}=g.player;
      assert.equal(g.cast(index,{automatic:true}),true);
      assert.equal(g.player.x,x);assert.equal(g.player.y,y);
      assert.ok(g.cooldowns[index]>0);
      assert.ok(g.effects.some(f=>f.type==="castEcho"&&f.style===id&&f.index===index&&!f.damage));
    }
    assert.ok(castLift(g.visualTime+.3,g.castVisual)>0);
    assert.equal(castLift(g.visualTime+1.1,g.castVisual),0);
  }
});

test("committed forging and gem merge snapshots match their real result; failure has no success cue",()=>{
  const g=setup(),item=g.profile.inventory[0];
  assert.ok(!g.transact("forge",item.uid).error);
  assert.equal(g.upgradeFx.title,"淬炼成功");
  assert.equal(g.upgradeFx.icon,item.slot);assert.equal(g.upgradeFx.tier,item.tier);
  assert.ok(g.events.some(e=>["upgrade","evolve"].includes(e.type)));
  g.profile.gems["moon:1"]=3;
  assert.equal(g.transact("gemMerge","moon:1").key,"moon:2");
  assert.equal(g.upgradeFx.gem,GEM_TYPES.moon.color);assert.equal(g.upgradeFx.tier,1);
  const count=g.events.length;
  assert.ok(g.transact("gemMerge","moon:1").error);
  assert.equal(g.upgradeFx,null);assert.equal(g.events.length,count);
});

test("upgrade flourishes finish on visual time while battle is paused, then drop their input region",()=>{
  const g=setup(),gradient={addColorStop(){}};
  const ctx=new Proxy({globalAlpha:1,measureText:s=>({width:String(s).length*7})},{
    get:(o,k)=>k in o?o[k]:String(k).startsWith("create")?()=>gradient:()=>{},
    set:(o,k,v)=>((o[k]=v),true),
  });
  const v=new View({getContext:()=>ctx},g);v.open("forge");v.forgeTab="forge";
  const rects=[],rect=v.rect.bind(v);v.rect=(...args)=>{rects.push(args);rect(...args);};
  g.transact("forge",g.profile.inventory[0].uid);
  const time=g.mission.time;g.update(.05);v.draw();
  assert.ok(v.buttons.some(b=>b.id==="upgradeFx"));
  assert.ok(!rects.some(a=>a[0]===163&&a[1]===344),"underlying forge detail is hidden during the flourish");
  for(let i=0;i<40;i++)g.update(.05);
  v.draw();assert.equal(g.mission.time,time);
  assert.ok(!v.buttons.some(b=>b.id==="upgradeFx"));
  assert.ok(rects.some(a=>a[0]===163&&a[1]===344),"forge details return once the flourish ends");
});

test("the hatch flourish draws the same species atlas cell as the active pet", () => {
  const petAtlas = { width: 768 };
  const gradient = { addColorStop() {} };
  for (const [index, id] of ["ember", "moss", "mist"].entries()) {
    const g = setup();
    g.profile.completed = [0, 1, 2];
    g.profile.growth.eggs = 1;
    assert.equal(g.grow("hatch", id).done, true);
    assert.equal(g.upgradeFx.petId, g.profile.growth.pet);
    g.visualTime += 0.3;
    const calls = [];
    const ctx = new Proxy({ globalAlpha: 1, drawImage: (...args) => calls.push(args) }, {
      get: (o, k) => k in o ? o[k] : String(k).startsWith("create") ? () => gradient : () => {},
    });
    const v = new View({ getContext: () => ctx }, g, { cloudwakeGrowth: petAtlas });
    drawUpgrade(v);
    assert.deepEqual(calls.map((args) => args.slice(0, 5)), [
      [petAtlas, index * 256, 256, 256, 256],
    ]);
  }
});

test("four gem types draw distinct PNG cells with a separate tier contour",()=>{
  const original={width:512},outline={width:768},draws=[];
  const ctx={globalAlpha:1,save(){},restore(){},drawImage(...a){draws.push(a)}};
  const v=new Painter({getContext:()=>ctx},{visualTime:0},{cloudwakeGems:original,cloudwakeGemOutlines:outline,cloudwakeIcons:{width:1024}});
  Object.values(GEM_TYPES).forEach((gem,i)=>{
    draws.length=0;v.gearIcon("gem",100,100,40,gem.color,{tier:4});
    assert.equal(draws[0][0],outline);assert.equal(draws[1][0],original);
    assert.deepEqual(draws[1].slice(1,5),[i%2*256,Math.floor(i/2)*256,256,256]);
  });
});

test("normal and high-tier success music is routed through the existing mute control",()=>{
  const plays=[],settings={music:false,sound:true};
  const mixer=new AudioMixer(()=>({pause(){},play(){plays.push({src:this.src,volume:this.volume})}}),()=>settings);
  mixer.unlock();mixer.event({type:"upgrade"});mixer.event({type:"evolve"});
  assert.ok(plays[0].src.endsWith("sfx-upgrade.mp3"));
  assert.ok(plays[1].src.endsWith("sfx-evolve.mp3"));
  assert.ok(plays[1].volume>plays[0].volume);
  settings.sound=false;mixer.event({type:"skill",index:2});
  assert.equal(plays.length,2);
});

test("same-frame automatic skills have one readable name, prioritising the highest spell",()=>{
  const g=setup();g.profile.skillLevels.sword=[1,1,1];g.player.stamina=200;
  for(const index of [2,1,0])g.cast(index,{automatic:true});
  const names=g.texts.filter(t=>t.channel==="skill");
  assert.equal(names.length,1);assert.equal(names[0].text,g.cls.skills[2].name);
  assert.ok(!g.texts.some(t=>t.text===g.cls.skills[0].name));
});

test("the nine spells produce distinct painted animation paths",()=>{
  const signatures=new Set();
  for(const id of ["sword","thunder","spear"]){
    const g=setup(id);
    for(let index=0;index<3;index++){
      const calls=[],ctx=new Proxy({globalAlpha:1},{get:(o,k)=>k in o?o[k]:(...a)=>calls.push([k,...a])});
      const v={ctx,assets:{cloudwakeSpells:{width:256},cloudwakeIcons:{width:1024}},pos:(x,y)=>({x,y}),atlas:(...a)=>calls.push(["atlas",...a])};
      for(const t of [.15,.35,.55,.75,.9])drawCastEcho(v,{x:200,y:400,tx:270,ty:390,style:id,hero:g.cls.hero,index,spell:g.cls.skills[index].id},t);
      assert.ok(calls.some(c=>c[0]==="drawImage"));signatures.add(JSON.stringify(calls));
    }
  }
  assert.equal(signatures.size,9);
});

test("headings support true centering without changing the default left alignment",()=>{
  const labels=[],ctx={save(){},restore(){},fillText(s,x,y){labels.push([s,x,y,this.textAlign]);}};
  const p=new Painter({getContext:()=>ctx},{},{});
  p.heading("淬炼成功",216,224,22,"#fff","center");
  p.heading("云岚工坊",25,100);
  assert.deepEqual(labels.map(a=>a[3]),["center","left"]);
});
