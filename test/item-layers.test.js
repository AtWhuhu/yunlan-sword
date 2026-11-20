import test from "node:test";
import assert from "node:assert/strict";
import { Painter } from "../src/ui.js";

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
