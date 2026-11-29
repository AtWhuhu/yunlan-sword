import test from "node:test";
import assert from "node:assert/strict";
import { ESCORT_FOLLOW_RADIUS, Game } from "../src/engine.js";
import { View } from "../src/render.js";
import { seeded } from "../src/world.js";
import { qualityGlow, previewPose } from "../src/item-effects.js";
function setup() {
  const calls=[],gradient={addColorStop(){}},ctx=new Proxy({globalAlpha:1,measureText:s=>({width:String(s).length*7})},{
    get:(a,k)=>k in a?a[k]:String(k).startsWith("create")?()=>gradient:(...args)=>calls.push([k,...args]),
    set:(a,k,v)=>((a[k]=v),true)
  });
  const g=new Game(null,seeded(7));g.start();
  return {g,v:new View({getContext:()=>ctx},g),ctx,calls};
}
function tap(v,id) {
  const b=v.buttons.find(b=>b.id===id);assert.ok(b,id);
  v.pointerDown(9,b.x+b.w/2,b.y+b.h/2+v.contentOffset());v.pointerUp(9);
}
function reloadedView(g,v) {
  return new View(v.canvas,new Game(JSON.parse(JSON.stringify(g.toSave())),seeded(9)));
}
test("battle starts clear; drawers pause, are mutually exclusive and leave no hidden input shield",()=>{
  const {g,v}=setup();v.draw();
  assert.equal(v.battleGearOpen,false);
  assert.ok(!v.buttons.some(b=>/dodge|joy|skill\d|battleDockShield/.test(b.id)));
  tap(v,"battleGearToggle");v.draw();assert.ok(g.uiPaused);
  const slots=v.buttons.filter(b=>/^battleGear(weapon|robe|crown|boots|ring|charm)$/.test(b.id));
  assert.equal(slots.length,6);assert.ok(slots.every(b=>b.y>=510));
  const time=g.mission.time;g.update(.05);assert.equal(g.mission.time,time);
  v.pointerDown(7,22,300);v.pointerUp(7);v.draw();
  assert.equal(v.battleGearOpen,false);assert.equal(g.uiPaused,false);
  assert.ok(!v.buttons.some(b=>b.id==="battleDockShield"));
  v.pointerDown(1,60,540);v.pointerMove(1,110,540);assert.ok(g.move.x>.5);v.pointerUp(1);assert.equal(g.move.x,0);
  tap(v,"battleGearToggle");v.draw();tap(v,"battleSkillsToggle");v.draw();
  assert.equal(v.battleGearOpen,false);assert.equal(v.battleSkillsOpen,true);assert.equal(g.uiPaused,false);
  tap(v,"battleGearToggle");v.draw();tap(v,"battleGearweapon");
  assert.equal(v.panel,"bag");assert.equal(v.itemId,g.profile.equipped.weapon);assert.ok(g.uiPaused);
});
test("a tap navigates, dragging moves until release, cancellation never becomes a tap",()=>{
  const {g,v}=setup();v.draw();
  v.pointerDown(1,216,350);assert.equal(g.moveTarget,null);v.pointerUp(1);assert.ok(g.moveTarget);
  v.pointerDown(2,100,400);v.pointerMove(2,150,390);assert.ok(g.move.x>.5);assert.ok(g.move.y<0);
  v.pointerUp(2);assert.deepEqual(g.move,{x:0,y:0});assert.equal(g.moveTarget,null);
  v.pointerDown(3,200,400);v.pointerCancel(3);assert.equal(g.moveTarget,null);
  const charges=g.dodgeCharges;v.key("Space",true);v.key("Space",false);assert.equal(g.dodgeCharges,charges);
});
test("the battlefield hint stays through taps and disappears after the first saved drag",()=>{
  const {g,v,calls}=setup(),hint="按住空地拖动行走";
  const showsHint=view=>{
    calls.length=0;
    view.draw();
    return calls.some(([fn,text])=>fn==="fillText"&&text===hint);
  };
  assert.ok(showsHint(v));
  v.pointerDown(1,216,350);v.pointerMove(1,220,350);v.pointerUp(1);
  assert.ok(showsHint(v));
  v.pointerDown(2,216,350);v.pointerMove(2,245,350);v.pointerUp(2);
  assert.ok(!showsHint(v));
  const restored=new Game(JSON.parse(JSON.stringify(g.toSave())),seeded(9));
  restored.start();
  assert.ok(!showsHint(new View(v.canvas,restored)));
});
test("the battle dock uses and counts potions without opening a drawer",()=>{
  const {g,v,calls}=setup();
  const initial=g.profile.potions;
  g.player.hp=g.stats.hp*.3;
  v.draw();
  tap(v,"battlePotion");
  assert.equal(g.profile.potions,initial-1);
  assert.ok(g.player.hp>g.stats.hp*.3);
  calls.length=0;
  v.draw();
  assert.ok(calls.some(([fn,value])=>fn==="fillText"&&value===`回春丹 ×${initial-1}`));
  assert.ok(v.buttons.find(b=>b.id==="battlePotion").disabled);
  tap(v,"battleMoreToggle");v.draw();
  assert.equal(v.buttons.filter(b=>b.id==="battlePotion").length,1);
});
test("引路 follows the current hunt target and sends camp players to a ready story reward",()=>{
  const {g,v}=setup();
  v.draw();
  assert.equal(g.objective().target,g.nearest(Infinity));
  tap(v,"navigate");
  assert.ok(g.moveTarget);
  assert.equal(v.panel,null);
  g.profile.unlocked=6;
  g.enter(6);
  v.draw();tap(v,"navigate");
  assert.equal(g.moveTarget,null);
  assert.match(g.notices[0].text,/直到历练计时结束/);
  g.returnCamp();
  g.profile.completed=[0];
  v.draw();tap(v,"navigate");v.draw();
  assert.equal(v.panel,"story");
  assert.ok(!v.buttons.find(b=>b.id==="story-0-0").disabled);
});
test("long objective guidance wraps without dropping text at portrait size",()=>{
  const {g,v,ctx,calls}=setup();
  v.viewportHeight=936;g.viewportHeight=936;
  g.mission.farm=true;
  ctx.measureText=s=>({width:[...s].reduce((n,ch)=>n+(/\p{Script=Han}/u.test(ch)?13:7),0)});
  const lines=[];
  v.draw();
  for(const [fn,value,x,y] of calls)
    if(fn==="fillText"&&x===29&&y>=155&&y<186)lines.push(value);
  assert.ok(lines.length>1);
  assert.equal(lines.join(""),g.objective().detail);
});
test("portrait objectives wrap complete numbers and number-unit tokens",()=>{
  const {g,v,ctx,calls}=setup();
  v.viewportHeight=g.viewportHeight=935;
  const widthOf=s=>[...s].reduce((n,ch)=>n+(/\p{Script=Han}/u.test(ch)?13:7),0);
  const check=(token,scale=1)=>{
    calls.length=0;
    ctx.measureText=s=>({width:widthOf(s)*scale});
    v.draw();
    const lines=calls.filter(([fn,,x,y])=>fn==="fillText"&&x===29&&y>=155&&y<186)
      .map(([,value])=>value);
    assert.equal(lines.length,2);
    assert.equal(lines.join(""),g.objective().detail);
    assert.ok(lines.some(line=>line.includes(token)),lines.join("\n"));
  };
  g.mission.farm=true;
  g.farmRun={kills:32,spent:210,earned:78,budget:300,seconds:900,elapsed:100};
  check("90");

  g.farmRun=null;
  g.profile.unlocked=2;
  g.enter(2);
  const cache=g.world.objects[0];
  cache.activated=true;
  const checkBoundary=(token)=>{
    const detail=g.objective().detail;
    const prefix=detail.slice(0,detail.indexOf(token)+token.length-1);
    check(token,237/widthOf(prefix));
  };
  cache.waves=3;
  checkBoundary("3/4波");
  cache.waves=4;
  cache.progress=1.5;
  checkBoundary("100%");
});
test("escort navigation does not repeat the visible boat labels but keeps its offscreen caption",()=>{
  const {g,v,calls}=setup();
  v.viewportHeight=g.viewportHeight=935;
  g.profile.unlocked=4;
  g.enter(4);
  const boat=g.world.objects[0];
  g.player.x=boat.x+ESCORT_FOLLOW_RADIUS+1;
  g.player.y=boat.y;
  g.camera.x=boat.x;
  g.camera.y=boat.y;
  assert.ok(g.objective().escort.stopped);

  const labels=()=>{
    calls.length=0;
    v.draw();
    return calls.filter(([fn])=>fn==="fillText").map(([,label])=>label);
  };
  const caption="灵舟停 · 5步",nameplate=`引路灵舟 · ${g.objective().escort.pct}%`;
  for(const x of [216,0]){
    g.camera.x=boat.x-(v.screenToWorld(x,0).x-g.camera.x);
    const visible=labels();
    assert.ok(visible.includes(nameplate));
    assert.ok(visible.includes("离舟停航 · 靠近续行"));
    assert.ok(!visible.includes(caption));
  }

  g.camera.x=boat.x+600;
  assert.ok(labels().includes(caption));
});
test("the bamboo creek escort paints a curved river, stone crossings, and a boat",()=>{
  const {g,v,calls}=setup();
  g.profile.unlocked=9;
  g.enter(9);
  const boat=g.world.objects.find(o=>o.type==="escort");
  g.camera.x=boat.x;
  g.camera.y=700;
  const p=v.pos(boat.x,boat.y);
  v.ground();
  assert.ok(calls.some(([fn,x,y])=>fn==="moveTo"&&x===Math.sin(-1600/500)*160-119&&y===-1600));
  assert.ok(calls.some(([fn,x,y])=>fn==="translate"&&x===0&&y===700));
  calls.length=0;
  v.object(boat);
  assert.ok(calls.some(([fn,x,y])=>fn==="translate"&&x===p.x&&y===p.y-4));
  assert.ok(calls.some(([fn])=>fn==="bezierCurveTo"));
  assert.ok(calls.some(([fn,label])=>fn==="fillText"&&label==="引路灵舟 · 0%"));
  g.returnCamp();
  calls.length=0;
  v.ground();
  assert.ok(!calls.some(([fn])=>fn==="bezierCurveTo"));
});
test("both phase-two guard nameplates clear the boss HUD and waypoint in portrait",()=>{
  const {g,v,calls}=setup();
  v.viewportHeight=g.viewportHeight=935;
  g.profile.unlocked=7;
  g.enter(7);
  const gate=g.world.objects.find(o=>o.type==="bossGate");
  Object.assign(g.player,{x:gate.x,y:gate.y});
  g.updateMission(.05);
  const boss=g.enemies.find(e=>e.boss);
  g.hitEnemy(boss,1e8);
  g.updateEnemies(.05);
  const guards=g.enemies.filter(e=>e.guardFor===boss.id);
  assert.equal(guards.length,2);
  g.bossAbility(boss);
  Object.assign(g.player,{x:boss.x,y:guards[0].y+260});
  Object.assign(g.camera,{x:g.player.x,y:g.player.y});

  const boxes=[],rect=v.rect.bind(v);
  v.rect=(x,y,w,h,r,fill,...args)=>{
    boxes.push({y,h,fill});
    return rect(x,y,w,h,r,fill,...args);
  };
  for(const offset of [0,70]){
    g.camera.y=g.player.y+offset;
    boxes.length=calls.length=0;
    v.draw();
    const cast=boxes.find(({fill})=>fill==="#40272def");
    const waypoint=boxes.find(({fill})=>fill==="#21273fef");
    const plates=boxes.filter(({fill})=>fill==="#27243bee");
    assert.ok(cast&&waypoint);
    assert.equal(plates.length,2);
    assert.ok(plates.every(({y,h})=>y>cast.y+cast.h&&y+h<waypoint.y));
    assert.equal(calls.filter(([fn,label])=>fn==="fillText"&&label==="◆ 护阵使").length,2);
  }
});
test("offline departure from a reloaded home shows rejected confirmation and saves a valid run",()=>{
  const {g,v,calls}=setup();
  Object.assign(g.profile,{completed:[0,1],unlocked:2,realm:2,coins:3000});
  g.drop(g.player.x,g.player.y,"ore",{amount:2});
  const resumed=new Game(JSON.parse(JSON.stringify(g.toSave())),seeded(9));
  assert.equal(resumed.mode,"home");
  assert.equal(resumed.world,undefined);
  const view=new View(v.canvas,resumed);
  const p=resumed.profile,{budget,reserve}=p.farming.config,ore=p.ore;
  view.draw();tap(view,"homefarming");
  view.draw();tap(view,"farmOffline");
  p.coins=budget+reserve-1;
  view.draw();tap(view,"confirmYes");
  calls.length=0;
  view.draw();
  assert.ok(calls.some(([fn,label])=>fn==="fillText"&&label===`灵石不足：预留预算后至少保留${reserve}灵石`));
  assert.equal(view.panel,"farming");
  assert.equal(resumed.mode,"home");
  assert.equal(p.coins,budget+reserve-1);
  assert.equal(p.farming.pending,null);

  p.coins=3000;
  view.draw();tap(view,"farmOffline");
  view.draw();tap(view,"confirmYes");
  view.draw();
  assert.ok(view.buttons.some(({id})=>id==="farmStop"));
  assert.equal(resumed.inCamp,true);
  assert.equal(p.coins,3000-budget);
  assert.equal(p.ore,ore+2);
  assert.equal(p.farming.pending.kind,"offline");
  assert.equal(resumed.toSave().farming.pending.budget,budget);
});
test("a new offline patrol opens its active panel instead of the unread online settlement",()=>{
  const {g,v}=setup();
  Object.assign(g.profile,{completed:[0,1],unlocked:2,coins:3000});
  assert.ok(g.startFarming({kind:"online"}).done);
  assert.equal(g.stopFarming(),true);
  const view=reloadedView(g,v),p=view.game.profile;
  const previous=p.farming.last,coins=p.coins,budget=p.farming.config.budget;
  assert.equal(previous.unread,true);

  view.draw();tap(view,"homefarming");
  view.draw();tap(view,"farmOffline");
  view.draw();tap(view,"confirmYes");
  view.draw();
  assert.equal(view.panel,"farming");
  assert.ok(view.buttons.some(({id})=>id==="farmStop"));
  assert.equal(p.farming.pending.kind,"offline");
  assert.equal(p.coins,coins-budget);
  assert.equal(p.farming.last,previous);
  assert.equal(view.game.toSave().farming.last.unread,false);

  tap(view,"farmStop");
  view.draw();
  assert.equal(view.panel,"farmingResult");
  assert.equal(p.farming.last.kind,"offline");
});
test("the home map can enter a new stage without skipping the saved victory or entry confirmation",()=>{
  const {g,v}=setup();
  Object.assign(g.profile,{completed:[0,1],unlocked:16,coins:3000});
  assert.ok(g.startFarming({kind:"offline"}).done);
  g.settleFarming();
  assert.ok(g.enter(15));
  g.mission.finished=true;

  const view=reloadedView(g,v),resumed=view.game;
  assert.equal(resumed.mission,undefined);
  view.draw();tap(view,"navmap");
  view.draw();tap(view,"stage16");
  assert.equal(view.dialog.title,"整备后再挑战");
  view.draw();tap(view,"confirmYes");
  assert.equal(resumed.stageId,16);
  assert.equal(resumed.inCamp,false);
  assert.ok(resumed.profile.completed.includes(15));
  assert.ok(!resumed.profile.completed.includes(16));
  view.draw();
  assert.equal(view.panel,"farmingResult");
});
test("the home cultivation return to camp claims an earned battlefield reward",()=>{
  const {g,v}=setup();
  g.mission.finished=true;
  const view=reloadedView(g,v),resumed=view.game;
  view.draw();tap(view,"navcultivation");
  view.draw();tap(view,"campToChange");
  assert.equal(view.panel,null);
  assert.equal(resumed.inCamp,true);
  assert.deepEqual(resumed.profile.completed,[0]);
});
test("restarting a saved trial from home confirms the reset and keeps the original return stage",()=>{
  const {g,v}=setup();
  Object.assign(g.profile,{completed:[22],unlocked:23});
  assert.ok(g.enter(23,{camp:true}));
  assert.ok(g.beginTrial("daily","flight").ok);

  const view=reloadedView(g,v),resumed=view.game;
  view.draw();tap(view,"homeprogression");
  view.draw();tap(view,"tabtrials");
  view.draw();tap(view,"dailyflight");
  assert.equal(view.dialog.title,"重新入境");
  view.draw();tap(view,"confirmYes");
  assert.equal(resumed.mission.challenge.returnStage,23);
  assert.equal(view.panel,null);
});
test("the home farming panel can settle a saved online run without first continuing",()=>{
  const {g,v}=setup();
  Object.assign(g.profile,{completed:[0,1],unlocked:2,coins:3000});
  assert.ok(g.startFarming({kind:"online"}).done);
  const view=reloadedView(g,v),resumed=view.game,p=resumed.profile;
  view.draw();tap(view,"homefarming");
  view.draw();tap(view,"farmStop");
  assert.equal(p.farming.pending,null);
  assert.equal(p.coins,3000-p.farming.last.spent);
  view.draw();
  assert.equal(view.panel,"farmingResult");
});
test("drawers dismiss by downward swipe and UI taps do not issue world navigation",()=>{
  const {g,v}=setup();v.draw();tap(v,"battleGearToggle");v.draw();
  v.pointerDown(1,210,440);v.pointerMove(1,210,490);v.pointerUp(1);v.draw();
  assert.equal(v.battleGearOpen,false);assert.equal(g.moveTarget,null);
  tap(v,"battleMoreToggle");v.draw();tap(v,"battleEntrygrowth");assert.equal(v.panel,"growth");
  v.close();v.draw();tap(v,"battleMoreToggle");v.draw();tap(v,"battleEntryprogression");assert.equal(v.panel,"progression");
});
test("mobile battle fills its viewport and panel input retains its translated coordinates",()=>{
  const {g,v,calls}=setup();v.viewportHeight=936;g.viewportHeight=936;v.draw();
  assert.ok(v.buttons.find(b=>b.id==="battleGearToggle").y>850);
  assert.ok(calls.some(c=>c[0]==="rect"&&c[1]===0&&c[2]===0&&c[3]===432&&c[4]===936));
  v.open("bag");v.draw();assert.equal(v.contentOffset(),0);tap(v,"closePanel");assert.equal(v.panel,null);
});
test("grade effects differ by rank and preview motion uses visual time while combat is paused",()=>{
  const {g,v,ctx,calls}=setup();qualityGlow(ctx,0,0,60,0,0);const low=calls.filter(c=>c[0]==="arc").length;
  calls.length=0;qualityGlow(ctx,0,0,60,5,1);assert.ok(calls.filter(c=>c[0]==="arc").length>low);
  assert.notDeepEqual(previewPose(0,80),previewPose(1,80));
  v.open("bag");v.itemId=g.profile.equipped.weapon;v.draw();const t=g.visualTime,mission=g.mission.time;
  g.update(.05);assert.ok(g.visualTime>t);assert.equal(g.mission.time,mission);
});
