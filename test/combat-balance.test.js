import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { seeded } from "../src/world.js";
import { EQUIPMENT_DROP_RATES, equipmentDropChance, enemyVitality, altarHoldTime } from "../src/combat-balance.js";
import { STAGES } from "../src/content.js";
test("starter normal mobs fall to two basic hits without changing elite or boss health",()=>{
  for(const id of ["sword","thunder","spear"]){
    const g=new Game(null,seeded(61));g.selectedClass=id;g.start();g.enemies=[];
    const e=g.spawn({x:g.player.x+100,y:g.player.y});
    assert.equal(e.hp,60);assert.equal(e.damage,4.95);
    const basic=g.stats.atk*(id==="spear"?.85:.7);
    g.random=()=>.5;g.hitEnemy(e,basic);assert.ok(e.hp>0&&e.hp<60);
    g.hitEnemy(e,basic);assert.equal(e.hp,0);
  }
  for(const kind of [{elite:true},{boss:true},{trial:true}])
    assert.equal(enemyVitality(STAGES[0],kind),enemyVitality(STAGES[0],kind,3));
});
test("equipment drops have a reduced, shared normal/elite rate and exactly one boss item",()=>{
  assert.deepEqual(EQUIPMENT_DROP_RATES,{normal:.025,elite:.18,boss:1});
  for(const type of [{},{elite:true},{boss:true}]){
    const g=new Game(null,seeded(52));g.start();g.enemies=[];g.random=()=>.5;
    const e=g.spawn({...type,x:g.player.x+130,y:g.player.y});g.kill(e);
    assert.equal(g.drops.filter(d=>d.kind==="item").length,type.boss?1:0);
    assert.equal(equipmentDropChance(type),type.boss?1:type.elite?.18:.025);
  }
});
test("old enemy durability upgrades once, preserving health fraction and entry balance",()=>{
  const g=new Game(null,seeded(55));g.start();
  const cp=g.checkpoint();delete cp.combatVersion;delete cp.mission.huntTarget;
  const e=cp.enemies.find(e=>!e.boss&&!e.elite);
  e.maxHP=44;e.hp=22;
  const p=JSON.parse(JSON.stringify(g.profile));p.checkpoint=cp;
  const restored=new Game(p,seeded(55));restored.start();
  const after=restored.enemies.find(a=>a.id===e.id);assert.equal(after.maxHP,60);assert.equal(after.hp,30);
  assert.equal(restored.mission.huntTarget,80);
  const coins=restored.profile.coins;const again=new Game(restored.toSave(),seeded(55));again.start();
  assert.equal(again.enemies.find(a=>a.id===e.id).maxHP,60);assert.equal(again.profile.coins,coins);
  assert.equal(again.mission.huntTarget,80);
  assert.equal(enemyVitality(STAGES[0],{boss:true}),enemyVitality(STAGES[0],{boss:true},true));
});
test("automatic targeting breaks boss guards before wasting attacks on a shielded boss",()=>{
  const g=new Game(null,seeded(45));g.start();g.enemies=[];
  const boss=g.spawn({boss:true,x:g.player.x+80,y:g.player.y});
  const guard=g.spawn({elite:true,guardFor:boss.id,x:g.player.x+180,y:g.player.y});
  assert.equal(g.nearest(300),guard);
  guard.hp=0;assert.equal(g.nearest(300),boss);
});
test("1-2 reduces pressure at the first lamps without shortening later altar stages",()=>{
  const g=new Game(null,seeded(63));g.start();g.profile.unlocked=1;g.enter(1);
  const saved=g.checkpoint(), savedEnemy=saved.enemies[0];
  assert.equal(savedEnemy.maxHP,66);
  assert.equal(savedEnemy.damage,15.8*.42);
  assert.equal(altarHoldTime(STAGES.find(s=>s.id>1&&s.type==="altar")),24);
  saved.combatVersion=2;
  Object.assign(savedEnemy,{hp:81.5,maxHP:163,damage:17.8});
  const resumed=new Game({...g.profile,checkpoint:saved},seeded(63));resumed.start();
  const enemy=resumed.enemies.find(e=>e.id===savedEnemy.id);
  assert.equal(enemy.maxHP,66);assert.equal(enemy.hp,33);assert.equal(enemy.damage,15.8*.42);
  g.enemies=[];
  g.spawnClock=0;
  g.update(.05);
  assert.equal(g.enemies.length,12);
  assert.equal(g.spawnClock,6.2);
  const lamp=g.world.objects[0];
  g.enemies=[];
  Object.assign(g.player,{x:lamp.x,y:lamp.y});
  g.updateMission(15.9);assert.equal(lamp.done,false);
  g.updateMission(.15);assert.equal(lamp.done,true);
});
test("projectile boss wind-ups mark the attack and cannot deal damage before release",()=>{
  const g=new Game(null,seeded(64));g.start();g.profile.unlocked=23;g.enter(23);
  const boss=g.spawn({boss:true,x:g.player.x+200,y:g.player.y});
  g.bossAbility(boss);
  const shot=g.projectiles[0], origin={x:shot.x,y:shot.y};
  assert.equal(shot.bossId,boss.id);
  assert.ok(shot.warning);
  g.updateProjectiles(.5);
  assert.deepEqual({x:shot.x,y:shot.y},origin);
  g.updateProjectiles(.31);
  assert.notDeepEqual({x:shot.x,y:shot.y},origin);
});
