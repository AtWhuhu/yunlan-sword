import { projectShadow, skillLights, SUN } from './BattleLighting.js';

// Coordinate/paint vocabulary shared with the approved interface. This is not a
// browser Canvas: commands become native Cocos Graphics, Labels and textured
// Sprite meshes. Keeping the vocabulary avoids a second, divergent game UI.
export const identity = () => [1, 0, 0, 1, 0, 0];
export const point = (m, x, y) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });
export function multiply(a, b) {
  return [a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1],
    a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3],
    a[0]*b[4]+a[2]*b[5]+a[4], a[1]*b[4]+a[3]*b[5]+a[5]];
}
export function rgba(value) {
  if (value === 'transparent') return [0,0,0,0];
  if (value === 'white') return [255,255,255,255];
  if (value === 'black') return [0,0,0,255];
  if (String(value).startsWith('#')) {
    let hex=value.slice(1);
    if (hex.length===3 || hex.length===4) hex=Array.from(hex,c=>c+c).join('');
    if (hex.length===6) hex+='ff';
    if (!/^[\da-f]{8}$/i.test(hex)) throw Error('Unsupported paint: '+value);
    return [0,2,4,6].map(i=>parseInt(hex.slice(i,i+2),16));
  }
  const values=String(value).match(/^rgba?\(([^)]+)\)$/)?.[1].split(',').map(Number);
  if (values?.length===3 || values?.length===4)
    return [values[0],values[1],values[2],Math.round((values[3]??1)*255)];
  throw Error('Unsupported paint: '+value);
}
export class Gradient {
  constructor(kind, args, matrix) { this.kind=kind;this.args=args;this.matrix=matrix.slice();this.stops=[]; }
  addColorStop(position, color) {
    this.stops.push([Math.max(0,Math.min(1,position)),rgba(color)]);
    this.stops.sort((a,b)=>a[0]-b[0]);
  }
}
export function sampleGradient(gradient,x,y) {
  const m=gradient.matrix,det=m[0]*m[3]-m[1]*m[2];
  if (Math.abs(det)<1e-12) return [0,0,0,0];
  const xx=x-m[4],yy=y-m[5],px=(xx*m[3]-yy*m[2])/det,py=(yy*m[0]-xx*m[1])/det;
  const a=gradient.args;
  let t;
  if (gradient.kind==='linear') {
    const dx=a[2]-a[0],dy=a[3]-a[1];
    t=((px-a[0])*dx+(py-a[1])*dy)/(dx*dx+dy*dy||1);
  } else {
    const dx=a[3]-a[0],dy=a[4]-a[1],dr=a[5]-a[2],xx=px-a[0],yy=py-a[1];
    const qa=dx*dx+dy*dy-dr*dr,qb=-2*(xx*dx+yy*dy+a[2]*dr),qc=xx*xx+yy*yy-a[2]*a[2];
    if(Math.abs(qa)<1e-12)t=Math.abs(qb)<1e-12?0:-qc/qb;
    else {
      const disc=qb*qb-4*qa*qc;
      if(disc<0)return [0,0,0,0];
      const roots=[(-qb-Math.sqrt(disc))/(2*qa),(-qb+Math.sqrt(disc))/(2*qa)].filter(r=>a[2]+r*dr>=0);
      if(!roots.length)return [0,0,0,0];
      t=Math.max(...roots);
    }
  }
  const s=gradient.stops;
  if (!s.length) return [0,0,0,0];
  if (t<=s[0][0]) return s[0][1];
  for(let i=1;i<s.length;i++) if(t<=s[i][0]) {
    const f=(t-s[i-1][0])/(s[i][0]-s[i-1][0]||1);
    return s[i][1].map((c,j)=>Math.round(s[i-1][1][j]+(c-s[i-1][1][j])*f));
  }
  return s[s.length-1][1];
}
const defaultState=()=>({matrix:identity(),globalAlpha:1,fillStyle:'#000000',strokeStyle:'#000000',
  lineWidth:1,lineCap:'butt',lineJoin:'miter',font:'14px sans-serif',textAlign:'left',textBaseline:'alphabetic',
  globalCompositeOperation:'source-over',shadowColor:'transparent',shadowBlur:0,clips:[],dash:[]});
const fields=Object.keys(defaultState()).filter(k=>k!=='matrix'&&k!=='clips'&&k!=='dash');
export class DrawContext {
  constructor(sink, lighting = false) { this.sink=sink;this.lighting=lighting;this.state=defaultState();this.stack=[];this.path=[];this.current=null; }
  save() { this.stack.push({...this.state,matrix:this.state.matrix.slice()}); }
  restore() { if(this.stack.length)this.state=this.stack.pop(); }
  transform(a,b,c,d,e,f) { this.state.matrix=multiply(this.state.matrix,[a,b,c,d,e,f]); }
  setTransform(a,b,c,d,e,f) { this.state.matrix=[a,b,c,d,e,f]; }
  translate(x,y) { this.transform(1,0,0,1,x,y); }
  scale(x,y) { this.transform(x,0,0,y,0,0); }
  rotate(a) { this.transform(Math.cos(a),Math.sin(a),-Math.sin(a),Math.cos(a),0,0); }
  clearRect() {
    // The game clears the entire viewport once, before painting its background.
    this.stack=[];this.state=defaultState();this.beginPath();this.sink.beginFrame();
  }
  beginPath() { this.path=[];this.current=null; }
  moveTo(x,y) { this.current={points:[point(this.state.matrix,x,y)],closed:false};this.path.push(this.current); }
  lineTo(x,y) { this.linePoint(point(this.state.matrix,x,y)); }
  linePoint(p) { if(!this.current){this.current={points:[p],closed:false};this.path.push(this.current);}else this.current.points.push(p); }
  closePath() { if(this.current)this.current.closed=true; }
  rect(x,y,w,h) { this.moveTo(x,y);this.lineTo(x+w,y);this.lineTo(x+w,y+h);this.lineTo(x,y+h);this.closePath(); }
  roundRect(x,y,w,h,r=0) {
    r=Math.max(0,Math.min(Array.isArray(r)?r[0]:r,Math.abs(w)/2,Math.abs(h)/2));
    if(!r){this.rect(x,y,w,h);return;}
    this.moveTo(x+r,y);this.lineTo(x+w-r,y);this.arc(x+w-r,y+r,r,-Math.PI/2,0);
    this.lineTo(x+w,y+h-r);this.arc(x+w-r,y+h-r,r,0,Math.PI/2);
    this.lineTo(x+r,y+h);this.arc(x+r,y+h-r,r,Math.PI/2,Math.PI);
    this.lineTo(x,y+r);this.arc(x+r,y+r,r,Math.PI,Math.PI*1.5);this.closePath();
  }
  arc(x,y,r,start,end,ccw=false) { this.ellipse(x,y,r,r,0,start,end,ccw); }
  ellipse(x,y,rx,ry,angle,start,end,ccw=false) {
    const tau=Math.PI*2,original=end-start;
    let delta=original;
    if(!ccw){delta=original>=tau?tau:((original%tau)+tau)%tau;}
    else {delta=original<=-tau?-tau:-(((-original%tau)+tau)%tau);}
    const m=this.state.matrix,scale=Math.max(Math.hypot(m[0],m[1]),Math.hypot(m[2],m[3]));
    const n=Math.max(2,Math.min(128,Math.ceil(Math.abs(delta)*Math.sqrt(Math.max(rx,ry)*scale+1))));
    const co=Math.cos(angle),si=Math.sin(angle);
    for(let i=0;i<=n;i++) {
      const a=start+delta*i/n,xx=Math.cos(a)*rx,yy=Math.sin(a)*ry;
      this.lineTo(x+xx*co-yy*si,y+xx*si+yy*co);
    }
  }
  quadraticCurveTo(cx,cy,x,y) {
    if(!this.current){this.moveTo(cx,cy);}
    const a=this.current.points[this.current.points.length-1],b=point(this.state.matrix,cx,cy),c=point(this.state.matrix,x,y);
    for(let i=1;i<=20;i++){const t=i/20,u=1-t;this.linePoint({x:u*u*a.x+2*u*t*b.x+t*t*c.x,y:u*u*a.y+2*u*t*b.y+t*t*c.y});}
  }
  bezierCurveTo(x1,y1,x2,y2,x,y) {
    if(!this.current)this.moveTo(x1,y1);
    const a=this.current.points[this.current.points.length-1],b=point(this.state.matrix,x1,y1),c=point(this.state.matrix,x2,y2),d=point(this.state.matrix,x,y);
    for(let i=1;i<=28;i++){const t=i/28,u=1-t;this.linePoint({x:u*u*u*a.x+3*u*u*t*b.x+3*u*t*t*c.x+t*t*t*d.x,y:u*u*u*a.y+3*u*u*t*b.y+3*u*t*t*c.y+t*t*t*d.y});}
  }
  clip() { this.state.clips=[...this.state.clips,{paths:this.copyPath()}]; }
  copyPath() { return this.path.map(p=>({points:p.points.slice(),closed:p.closed})); }
  setLineDash(values) {
    if(values.some(v=>!Number.isFinite(v)||v<0))return;
    this.state.dash=values.some(v=>v>0)?values.concat(values.length%2?values:[]):[];
  }
  dashedPath() {
    const dash=this.state.dash,result=[];
    const [a,b,c,d]=this.state.matrix,det=a*d-b*c;
    if(!det)return this.copyPath();
    for(const path of this.path) {
      const points=path.closed?path.points.concat(path.points[0]):path.points;
      let index=0,left=dash[0],line=null;
      for(let i=1;i<points.length;i++) {
        const p=points[i-1],q=points[i],dx=q.x-p.x,dy=q.y-p.y;
        const length=Math.hypot(dx*d-dy*c,dy*a-dx*b)/Math.abs(det);
        const at=t=>({x:p.x+dx*t/length,y:p.y+dy*t/length});
        for(let pos=0;pos<length;) {
          if(left<=0){index=(index+1)%dash.length;left=dash[index];if(index%2&&left>0)line=null;continue;}
          const step=Math.min(left,length-pos);
          if(index%2===0) {
            if(!line){line={points:[at(pos)],closed:false};result.push(line);}
            line.points.push(at(pos+step));
          }
          pos+=step;left-=step;
        }
      }
    }
    return result;
  }
  emit(command) {
    if(this.state.globalAlpha<=0)return;
    const c={...command,alpha:this.state.globalAlpha,blend:this.state.globalCompositeOperation,clips:this.state.clips};
    if(this.actorLayer)this.actorLayer.push(c);
    else this.sink.emit(c);
  }
  beginShadowLayer() { this.actorLayer=[];this.shadows=[]; }
  shadowFoot(p) { return point(this.state.matrix,p.x,p.y); }
  groundShadowOffset(height) {
    const [a,b,c,d]=this.state.matrix,det=a*d-b*c;
    const x=-SUN.x*height,y=-SUN.y*height;
    return {x:(x*d-y*c)/det,y:(y*a-x*b)/det};
  }
  castPathShadow(x,y,draw) {
    if(!this.shadows)return;
    const actors=this.actorLayer;
    this.actorLayer=this.shadows;
    this.save();
    this.transform(1,0,SUN.x,SUN.y,x,y);
    try{draw('#15173545');}
    finally{this.restore();this.actorLayer=actors;}
  }
  endShadowLayer() {
    const actors=this.actorLayer,shadows=this.shadows;
    this.actorLayer=this.shadows=null;
    for(const c of shadows)this.sink.emit(c);
    for(const c of actors)this.sink.emit(c);
  }
  drawBattleLights(g,project,qualityColor,width,height) {
    const low=this.sink.lowQuality;
    const lights=skillLights(g,project,qualityColor,width,height,low?2:7);
    for(const l of lights)this.glow(l.p,l.radius,l.radius*.72,l.color,l.intensity);
    return () => {
      for(const l of lights.slice(0,low?1:4))
        this.glow(l.emitter,l.radius*.62,l.radius*.57,l.color,l.intensity*.58);
    };
  }
  glow(p,rx,ry,color,alpha) {
    this.save();this.globalAlpha*=alpha;
    this.emit({kind:'glow',color,points:this.quad(p.x-rx,p.y-ry,rx*2,ry*2)});
    this.restore();
  }
  paint(stroke=false) {
    const style=stroke?this.state.strokeStyle:this.state.fillStyle;
    const m=this.state.matrix;
    this.emit({kind:'path',paths:stroke&&this.state.dash.length?this.dashedPath():this.copyPath(),style,stroke,
      matrix:m.slice(),nativeLineWidth:this.state.lineWidth,
      lineWidth:this.state.lineWidth*(Math.hypot(m[0],m[1])+Math.hypot(m[2],m[3]))/2,
      lineCap:this.state.lineCap,lineJoin:this.state.lineJoin,shadowColor:this.state.shadowColor,shadowBlur:this.state.shadowBlur});
  }
  fill() { this.paint(); }
  stroke() { this.paint(true); }
  fillRect(x,y,w,h) { const prev=this.path,cur=this.current;this.beginPath();this.rect(x,y,w,h);this.fill();this.path=prev;this.current=cur; }
  strokeRect(x,y,w,h) { const prev=this.path,cur=this.current;this.beginPath();this.rect(x,y,w,h);this.stroke();this.path=prev;this.current=cur; }
  createLinearGradient(...args) { return new Gradient('linear',args,this.state.matrix); }
  createRadialGradient(...args) { return new Gradient('radial',args,this.state.matrix); }
  quad(x,y,w,h) {
    const m=this.state.matrix;
    return [point(m,x,y),point(m,x+w,y),point(m,x,y+h),point(m,x+w,y+h)];
  }
  drawTerrain(image,sx,sy,sw,sh,x,y,w,h) {
    this.emit({kind:'image',surface:'terrain',image,source:{x:sx,y:sy,w:sw,h:sh},points:this.quad(x,y,w,h)});
  }
  drawActorImage(foot,image,sx,sy,sw,sh,x,y,w,h) {
    const source={x:sx,y:sy,w:sw,h:sh},points=this.quad(x,y,w,h);
    if(this.shadows && this.globalAlpha>0) {
      this.shadows.push({kind:'image',surface:'shadow',image,source,points:projectShadow(points,foot),
        alpha:this.globalAlpha*.68,clips:this.state.clips});
    }
    this.emit({kind:'image',image,source,points});
  }
  drawImage(image,...args) {
    if(!image?.width || !image?.height)return;
    let sx=0,sy=0,sw=image.width,sh=image.height,x,y,w,h;
    if(args.length===2){[x,y]=args;w=sw;h=sh;}
    else if(args.length===4)[x,y,w,h]=args;
    else if(args.length===8)[sx,sy,sw,sh,x,y,w,h]=args;
    else throw Error('Unsupported image command');
    if(!sw||!sh||!w||!h)return;
    this.emit({kind:'image',image,source:{x:sx,y:sy,w:sw,h:sh},points:this.quad(x,y,w,h)});
  }
  fillText(value,x,y) {
    this.emit({kind:'text',text:String(value),origin:point(this.state.matrix,x,y),matrix:this.state.matrix.slice(),
      font:this.state.font,align:this.state.textAlign,baseline:this.state.textBaseline,style:this.state.fillStyle});
  }
  measureText(value) { return {width:this.sink.measureText(String(value),this.state.font)}; }
}
for(const key of fields)Object.defineProperty(DrawContext.prototype,key,{get(){return this.state[key];},set(v){this.state[key]=v;}});
