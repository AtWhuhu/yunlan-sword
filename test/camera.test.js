import test from "node:test";
import assert from "node:assert/strict";
import { confineCamera, GROUND } from "../src/space.js";
import { MAPS } from "../src/maps.js";
test("all map corners keep the complete hero below the top HUD and above the bottom dock",()=>{
  for(const height of [800,934.8923076923077,1100])for(const layout of MAPS)
    for(const sx of [-1,1])for(const sy of [-1,1]){
      const p={x:sx*(layout.width/2-1),y:sy*(layout.height/2-1)},camera={...p};
      confineCamera(camera,layout,height,p);
      const x=216+(p.x-camera.x)*GROUND.sx,y=height/2+(p.y-camera.y)*GROUND.sy;
      assert.ok(x>=53.99&&x<=378.01,`${layout.name} horizontal safe margin`);
      assert.ok(y>=259.99&&y<=height-124.99,`${layout.name} vertical safe margin: ${y}`);
    }
});
test("reported stage16 top-edge position is visible instead of projecting above the canvas",()=>{
  const p={x:469.6086986412641,y:-1598.9657551173516},camera={x:469.608698641264,y:-792.0583554376658},height=934.8923076923077;
  confineCamera(camera,MAPS[2],height,p);
  assert.ok(height/2+(p.y-camera.y)*GROUND.sy>=259.99);
});
