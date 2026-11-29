import test from "node:test";
import assert from "node:assert/strict";
import { Painter } from "../src/ui.js";
import { CLASSES, REGIONS } from "../src/content.js";
import { enemyActorIndex } from "../src/scene.js";

test("PNG contour light is a separate draw before the untouched full-opacity original icon",()=>{
  const draws=[],stack=[],original={width:1024},outline={width:512};
  const ctx={globalAlpha:1,
    save(){stack.push(this.globalAlpha);},restore(){this.globalAlpha=stack.pop();},
    drawImage(...args){draws.push({args,alpha:this.globalAlpha});}};
  const view=new Painter({getContext:()=>ctx},{visualTime:2},{cloudwakeIcons:original,cloudwakeIconOutlines:outline});
  view.gearIcon("weapon",100,200,40,"#ff9f8b",{tier:5});
  assert.equal(draws.length,2);
  assert.equal(draws[0].args[0],outline);
  assert.ok(draws[0].alpha>0.6&&draws[0].alpha<1);
  assert.deepEqual(draws[1],{args:[original,0,0,256,256,74,174,52,52],alpha:1});
  assert.equal(ctx.filter,undefined);
  assert.equal(ctx.globalCompositeOperation,undefined);
  assert.equal(ctx.shadowColor,undefined);
});

test("all nine class skills draw distinct painted cells from cloudwakeSkills with separate contour outlines",()=>{
  const skills={width:384},outlines={width:1152},seen=new Set();
  for(const cls of CLASSES){
    for(const sk of cls.skills){
      const draws=[],stack=[];
      const ctx={globalAlpha:1,save(){stack.push(this.globalAlpha);},restore(){this.globalAlpha=stack.pop();},drawImage(...a){draws.push(a);}};
      const view=new Painter({getContext:()=>ctx},{visualTime:0},{cloudwakeSkills:skills,cloudwakeSkillOutlines:outlines});
      view.gearIcon(sk.icon,100,100,34,cls.color,{tier:3});
      assert.equal(draws.length,2,sk.id);
      assert.equal(draws[0][0],outlines,sk.id);
      assert.equal(draws[1][0],skills,sk.id);
      seen.add(draws[1].slice(1,5).join(","));
    }
  }
  assert.equal(seen.size,9);
});

test("all six regions use distinct painted terrains and cover all twelve monster sprites",()=>{
  assert.deepEqual(REGIONS.map(r=>r.terrain),[0,1,2,3,4,5]);
  const used=new Set();
  for(let region=0;region<6;region++){
    for(let skin=0;skin<4;skin++) used.add(enemyActorIndex(region,skin,false));
    used.add(enemyActorIndex(region,0,true));
  }
  assert.equal(used.size,12);
});
