// Original painted spell textures. These poses are visual only: they never move
// the collision body, add damage, lock movement, or alter automatic targeting.
export function spellStamp(v, index, x, y, width, height = width, angle = 0, alpha = 1) {
  const img = v.assets.cloudwakeSpells;
  if (!img?.width) return;
  const c = v.ctx, cell = img.width / 2;
  c.save(); c.translate(x, y); c.rotate(angle); c.globalAlpha *= alpha;
  c.drawImage(img, index % 2 * cell, Math.floor(index / 2) * cell,
    cell, cell, -width / 2, -height / 2, width, height);
  c.restore();
}

export function castLift(time, cast) {
  if (!cast) return 0;
  const t = (time - cast.at) / 1.05;
  return t > 0 && t < .78 ? Math.sin(t / .78 * Math.PI) * [12,20,36][cast.index] : 0;
}

export function swordSpriteRotation(heading) {
  return heading - 3 * Math.PI / 4;
}

export function drawCastEcho(v, f, t) {
  if(t>=1)return;
  const p=v.pos(f.x,f.y),a=f.angle||0,q=v.pos(f.tx??f.x+Math.cos(a)*100,f.ty??f.y+Math.sin(a)*100);
  const ids={sword:["cleave","orbit","meteor"],thunder:["chain","storm","judgment"],spear:["thrust","spin","dragon"]};
  const id=f.spell||ids[f.style]?.[f.index];
  const phase=(start,length=.4)=>{const n=(t-start)/length;return n>=0&&n<=1?n:null;};
  const stamp=(i,x,y,w,h,angle,opacity)=>spellStamp(v,i,x,y,w,h,angle,opacity);
  const echo=(x,y,opacity)=>v.atlas("heroes",f.hero+3,4,256,320,x,y,100,Math.cos(a)>=0,opacity);
  const land=(x,y,n,size=180)=>stamp(3,x,y,size*(.6+n*.5),size*(.37+n*.18),0,Math.sin(n*Math.PI)*.85);
  const blade=(x,y,size,angle,opacity)=>{
    const img=v.assets.cloudwakeIcons;if(!img?.width)return;
    const c=v.ctx;c.save();c.translate(x,y);c.rotate(swordSpriteRotation(angle));c.globalAlpha*=opacity;
    c.drawImage(img,0,0,256,256,-size/2,-size/2,size,size);c.restore();
  };
  // Every spell has its own path and rhythm; all stamps remain cosmetic.
  if(id==="cleave") {
    for(let i=0;i<3;i++) {
      const n=phase(.04+i*.10,.55);if(n===null)continue;
      const yaw=a+(i-1)*.38,r=28+n*100;
      stamp(0,p.x+Math.cos(yaw)*r,p.y-34+Math.sin(yaw)*r*.7,147+n*36,100,yaw+(i-1)*.24,Math.sin(n*Math.PI));
    }
    if(t>.64)land(p.x+Math.cos(a)*85,p.y+Math.sin(a)*50,(t-.64)/.36,140);
  } else if(id==="orbit") {
    const op=Math.sin(t*Math.PI),r=46+op*38,sweep=Math.PI*1.8;
    const radial=38*Math.PI*Math.cos(t*Math.PI),tangent=r*sweep;
    for(let i=0;i<6;i++) {
      const yaw=i*Math.PI/3+t*sweep,cos=Math.cos(yaw),sin=Math.sin(yaw);
      const heading=Math.atan2((radial*sin+tangent*cos)*.57,radial*cos-tangent*sin);
      blade(p.x+cos*r,p.y-20+sin*r*.57,61,heading,op);
    }
    stamp(0,p.x,p.y-20,210,112,t*2.6,op*.65);
    stamp(3,p.x,p.y+4,190,92,0,op*.65);
  } else if(id==="meteor") {
    stamp(0,p.x,p.y-46,170,135,a,Math.max(0,1-t*1.6));
    echo(p.x-20,p.y-25,Math.sin(t*Math.PI)*.15);
    for(let i=0;i<3;i++) {
      const n=phase(.14+i*.18,.42);if(n===null)continue;
      const x=q.x+(i-1)*49,y=q.y+Math.abs(i-1)*13;
      blade(x,y-125*(1-n)-32,145,Math.PI/2,Math.sin(n*Math.PI));
      stamp(0,x,y-80*(1-n)-25,92,155,Math.PI/2,Math.sin(n*Math.PI)*.8);
      if(n>.48)land(x,y,(n-.48)/.52,170);
    }
  } else if(id==="chain") {
    for(let i=0;i<4;i++) {
      const n=phase(i*.14,.38);if(n===null)continue;
      const r=(i+1)/4,x=p.x+(q.x-p.x)*r,y=p.y+(q.y-p.y)*r-20;
      stamp(2,x,y,94+n*50,145,a+(i%2?.3:-.3),Math.sin(n*Math.PI));
    }
    if(t>.62)stamp(2,q.x,q.y-35,155,185,t*.3,Math.sin((t-.62)/.38*Math.PI));
  } else if(id==="storm") {
    const op=Math.sin(t*Math.PI);
    stamp(2,p.x,p.y-40,92,130,0,op*.55);
    for(let i=0;i<4;i++) {
      const yaw=i*Math.PI/2+t*1.6,r=46+Math.sin(t*Math.PI)*35;
      stamp(2,q.x+Math.cos(yaw)*r,q.y-15+Math.sin(yaw)*r*.55,89,116,yaw,op*.8);
    }
    stamp(3,q.x,q.y+12,240,110,0,op*.65);
  } else if(id==="judgment") {
    stamp(2,p.x,p.y-50,135,180,0,Math.max(0,1-t*1.35));
    for(let i=0;i<9;i++) {
      const n=phase(.05+i*.075,.25);if(n===null)continue;
      const yaw=i*2.4,r=i===8?0:30+i*7,x=q.x+Math.cos(yaw)*r,y=q.y+Math.sin(yaw)*r*.55;
      stamp(2,x,y-95*(1-n)-40,102,190,0,Math.sin(n*Math.PI));
      if(n>.4)land(x,y,(n-.4)/.6,110);
    }
    if(t>.74)land(q.x,q.y,(t-.74)/.26,270);
  } else if(id==="thrust") {
    for(let i=0;i<3;i++) {
      const n=phase(.02+i*.13,.45);if(n===null)continue;
      const r=15+n*130,x=p.x+Math.cos(a)*r,y=p.y-30+Math.sin(a)*r*.7;
      stamp(1,x,y,230,75,a,Math.sin(n*Math.PI));
      if(i<2)echo(x-Math.cos(a)*35,y+24,Math.sin(n*Math.PI)*.18);
    }
    if(t>.67)land(p.x+Math.cos(a)*140,p.y+Math.sin(a)*90,(t-.67)/.33,170);
  } else if(id==="spin") {
    const op=Math.sin(t*Math.PI),yaw=t*Math.PI*3;
    for(let i=0;i<2;i++) {
      const r=yaw+i*Math.PI;
      stamp(1,p.x+Math.cos(r)*30,p.y-24+Math.sin(r)*19,213,110,r,op);
    }
    stamp(3,p.x,p.y+6,210,103,0,op*.75);
    echo(p.x+Math.sin(yaw)*24,p.y-8,op*.15);
  } else if(id==="dragon") {
    for(let i=0;i<3;i++) {
      const n=phase(.04+i*.17,.5);if(n===null)continue;
      const r=30+n*150,side=(i-1)*28,x=p.x+Math.cos(a)*r-Math.sin(a)*side,y=p.y-36+Math.sin(a)*r*.6+Math.cos(a)*side*.65;
      stamp(1,x,y,245,105,a+(i-1)*.12,Math.sin(n*Math.PI));
      echo(x-Math.cos(a)*35,y+20,Math.sin(n*Math.PI)*.17);
    }
    if(t>.65)land(p.x+Math.cos(a)*120,p.y+Math.sin(a)*75,(t-.65)/.35,250);
  }
}
