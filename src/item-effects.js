import { QUALITY } from "./equipment.js";

export function effectTier(color) {
  return QUALITY.findIndex((q) => q.color.toLowerCase() === String(color).toLowerCase());
}

// Small, bounded 2D effects: higher grades change both colour and motion.
export function qualityGlow(c, x, y, size, tier, time = 0, detail = false) {
  if (tier < 0 || tier >= QUALITY.length) return;
  const color = QUALITY[tier].color, r = size * (detail ? .84 : .61);
  c.save();
  c.globalAlpha *= .80 + Math.sin(time * (1.2 + tier * .2)) * .15;
  const glow = c.createRadialGradient(x, y, 0, x, y, r);
  glow.addColorStop(0, color + (tier > 2 ? "a8" : "70"));
  glow.addColorStop(1, color + "00");
  c.fillStyle = glow; c.fillRect(x-r,y-r,r*2,r*2);
  if (tier >= 2) {
    c.strokeStyle = color + "df"; c.lineWidth = detail ? 2 : 1.4;
    c.beginPath();
    c.ellipse(x,y,r*.77,r*.62,Math.sin(time*.4)*.18,time*.35,time*.35+Math.PI*(.55+tier*.14));
    c.stroke();
  }
  for (let i=0; i<Math.min(4,tier); i++) {
    const a=time*(.35+tier*.08)+i*Math.PI*2/Math.max(1,tier),
      px=x+Math.cos(a)*r*.8, py=y+Math.sin(a)*r*.67;
    c.globalAlpha = .8 + Math.sin(time*2+i)*.15;
    c.shadowColor=color;c.shadowBlur=5;c.fillStyle=color; c.beginPath();c.arc(px,py,detail?2.4:1.5,0,Math.PI*2);c.fill();
  }
  c.restore();
}

export function previewPose(time, size) {
  return { y: Math.sin(time*1.7)*Math.min(6,size*.05), angle: Math.sin(time*.9)*.055,
    scale: 1+Math.sin(time*1.5)*.032 };
}

export function drawItemIcon(v, draw, x, y, size, color, options = {}) {
  const tier=options.tier ?? effectTier(color), t=v.game.visualTime || 0,
    moving=options.detail || size >= 70, c=v.ctx;
  c.save();
  if(moving) {
    const p=previewPose(t,size);c.translate(x,y+p.y);c.rotate(p.angle);c.scale(p.scale,p.scale);c.translate(-x,-y);
  }
  if(!options.outlined)qualityGlow(c,x,y,size,tier,t,moving);
  draw();c.restore();
}

// Pre-rendered coloured alpha contours sit behind the untouched PNG artwork.
// This works with drawImage on both browser Canvas and wx.createCanvas().
export function drawSpriteOutline(v,image,index,columns,rows,x,y,size,tier) {
  if(!image?.width || tier<0 || tier>5)return;
  const c=v.ctx;
  c.save();c.globalAlpha*=.82+Math.sin((v.game.visualTime||0)*(1.3+tier*.16))*.14;
  const n=size*128/96;
  c.drawImage(image,(index%columns+tier%3*columns)*128,
    (Math.floor(index/columns)+Math.floor(tier/3)*rows)*128,
    128,128,x-n/2,y-n/2,n,n);
  c.restore();
}

export function qualityFrame(v,x,y,w,h,tier) {
  if(tier < 0) return;
  const c=v.ctx,t=v.game.visualTime||0,color=QUALITY[tier]?.color||QUALITY[0].color;
  c.save();c.globalAlpha=.80+Math.sin(t*(1+tier*.16))*.14;
  c.shadowColor=color;c.shadowBlur=tier?4+tier:2;
  v.rect(x+1,y+1,w-2,h-2,7,null,color);
  v.rect(x+7,y+h-4,w-14,3,1,color);
  if(tier>=4)v.rect(x+3,y+3,w-6,h-6,5,null,color+"a0");
  if(tier>=3) {
    const a=t*.65,px=x+w/2+Math.cos(a)*(w/2-5),py=y+h/2+Math.sin(a)*(h/2-5);
    c.globalAlpha=.8;c.fillStyle=color;c.beginPath();c.arc(px,py,1.3,0,Math.PI*2);c.fill();
  }
  c.restore();
}
