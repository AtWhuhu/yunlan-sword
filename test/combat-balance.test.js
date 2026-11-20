import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { seeded } from "../src/world.js";
import { EQUIPMENT_DROP_RATES, equipmentDropChance, enemyVitality } from "../src/combat-balance.js";
import { STAGES } from "../src/content.js";
test("starter normal mobs withstand multiple basic hits without gaining attack",()=>{
  for(const id of ["sword","thunder","spear"]){
    const g=new Game(null,seeded(61));g.selectedClass=id;g.start();g.enemies=[];
    const e=g.spawn({x:g.player.x+100,y:g.player.y});
    assert.equal(e.hp,125);assert.ok(e.hp>g.stats.atk*2);assert.equal(e.damage,15);
    const hp=e.hp;g.random=()=>.5;g.hitEnemy(e,g.stats.atk);assert.ok(e.hp>0&&e.hp<hp);
  }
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
  const cp=g.checkpoint();delete cp.combatVersion;
  const e=cp.enemies.find(e=>!e.boss&&!e.elite);
  e.maxHP=44;e.hp=22;
  const p=JSON.parse(JSON.stringify(g.profile));p.checkpoint=cp;
  const restored=new Game(p,seeded(55));restored.start();
  const after=restored.enemies.find(a=>a.id===e.id);assert.equal(after.maxHP,125);assert.equal(after.hp,62.5);
  const coins=restored.profile.coins;const again=new Game(restored.toSave(),seeded(55));again.start();
  assert.equal(again.enemies.find(a=>a.id===e.id).maxHP,125);assert.equal(again.profile.coins,coins);
  assert.equal(enemyVitality(STAGES[0],{boss:true}),enemyVitality(STAGES[0],{boss:true},true));
});
test("automatic targeting breaks boss guards before wasting attacks on a shielded boss",()=>{
  const g=new Game(null,seeded(45));g.start();g.enemies=[];
  const boss=g.spawn({boss:true,x:g.player.x+80,y:g.player.y});
  const guard=g.spawn({elite:true,guardFor:boss.id,x:g.player.x+180,y:g.player.y});
  assert.equal(g.nearest(300),guard);
  guard.hp=0;assert.equal(g.nearest(300),boss);
});
