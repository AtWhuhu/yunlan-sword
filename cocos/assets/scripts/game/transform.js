// 2D matrix + color helpers shared by the retained-mode layers and the
// Matrix/color helpers for path-pen.js static scenery pens.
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
