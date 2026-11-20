import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { cleanProfile } from "../src/profile.js";
import { seeded } from "../src/world.js";
function setup(id="sword") {
  const g=new Game(null,seeded(61));g.selectedClass=id;g.start();g.enemies=[];
  g.player.x=0;g.player.y=0;g.entryGrace=0;
  return g;
}
function target(g,d=100){const e=g.spawn({x:g.player.x+d,y:g.player.y});e.x=g.player.x+d;e.y=g.player.y;e.hp=e.maxHP=1e7;e.aggro="chase";return e;}
test("auto skills migrate on by default, but a saved manual choice survives",()=>{
  const g=setup();assert.equal(g.profile.settings.autoSkills,true);
  delete g.profile.settings.autoSkills;assert.equal(cleanProfile(g.profile).settings.autoSkills,true);
  g.profile.settings.autoSkills=false;assert.equal(cleanProfile(g.profile).settings.autoSkills,false);
});
test("automatic combat requires valid targets, learned skills, stamina and cooldowns",()=>{
  const g=setup(),p=g.player;g.profile.skillLevels.sword=[1,1,1];
  const stamina=p.stamina;g.autoSkills();assert.equal(p.stamina,stamina);assert.deepEqual(g.cooldowns,[0,0,0]);
  const e=target(g,800);g.autoSkills();assert.equal(p.stamina,stamina);
  e.x=100;e.aggro="return";g.autoSkills();assert.equal(p.stamina,stamina);
  e.aggro="chase";g.profile.skillLevels.sword=[0,0,0];g.autoSkills();assert.deepEqual(g.cooldowns,[0,0,0]);
  g.profile.skillLevels.sword=[1,0,0];p.stamina=0;g.autoSkills();assert.equal(g.cooldowns[0],0);
  p.stamina=100;g.autoSkills();assert.ok(g.cooldowns[0]>0);const spent=p.stamina;
  g.autoSkills();assert.equal(p.stamina,spent);
  assert.ok(g.projectiles.some(p=>p.tier===1));
});
test("auto cast runs while folded but stops in manual mode or paused inventory",()=>{
  const g=setup();target(g);g.update(.05);assert.ok(g.cooldowns[0]>0);
  g.cooldowns=[0,0,0];g.profile.settings.autoSkills=false;g.update(.05);assert.equal(g.cooldowns[0],0);
  g.profile.settings.autoSkills=true;g.uiPaused=true;g.update(.05);assert.equal(g.cooldowns[0],0);
  g.uiPaused=false;g.autoSkills();assert.ok(g.cooldowns[0]>0);
});
test("automatic spear thrust never displaces or cancels a held movement input",()=>{
  const g=setup("spear");target(g);g.profile.skillLevels.spear=[1,0,0];g.setMove(.7,.4);
  const before={x:g.player.x,y:g.player.y},move={...g.move};g.autoSkills();
  assert.deepEqual({x:g.player.x,y:g.player.y},before);assert.deepEqual(g.move,move);assert.ok(g.cooldowns[0]>0);
});
test("automatic artifact waits for combat and shares the manual/automatic preference",()=>{
  const g=setup();g.profile.completed=Array.from({length:6},(_,i)=>i);g.profile.growth.artifact="seal";
  g.profile.growth.artifacts.seal={level:3};g.autoSkills();assert.equal(g.artifactCooldown,0);
  target(g);g.autoSkills();assert.ok(g.artifactCooldown>0);
  assert.ok(g.projectiles.some(p=>p.tier===3));
  g.artifactCooldown=0;g.profile.settings.autoSkills=false;g.autoSkills();assert.equal(g.artifactCooldown,0);
});
