import { multiply, point, rgba } from './transform.js';
import { Color } from 'cc';

// Path pen that bakes static arena ground art (islands, furnace vents, cloud
// boundary) into a single cc.Graphics. Gradients collapse to their middle stop —
// acceptable for static scenery, per the native rewrite rules.
function toColor(value, fallback = Color.BLACK) {
  try {
    if (value && typeof value === 'object' && value.__gradient) return value.color;
    const [r, g, b, a] = rgba(value);
    return new Color(r, g, b, a);
  } catch { return fallback; }
}
const TAU = Math.PI * 2;

export class PathPen {
  constructor(graphics) {
    this.g = graphics;
    this.matrix = [1, 0, 0, 1, 0, 0];
    this.stack = [];
    this.fillStyle = '#000';
    this.strokeStyle = '#000';
    this.lineWidth = 1;
    this.lineCap = 'butt';
    this.lineJoin = 'miter';
    this.shadowColor = 'transparent';
    this.shadowBlur = 0;
    this.lighting = false;
  }
  save() { this.stack.push({ m: this.matrix.slice(), f: this.fillStyle, s: this.strokeStyle, w: this.lineWidth }); }
  restore() {
    const s = this.stack.pop();
    if (s) { this.matrix = s.m; this.fillStyle = s.f; this.strokeStyle = s.s; this.lineWidth = s.w; }
  }
  transform(a, b, c, d, e, f) { this.matrix = multiply(this.matrix, [a, b, c, d, e, f]); }
  translate(x, y) { this.transform(1, 0, 0, 1, x, y); }
  scale(x, y) { this.transform(x, 0, 0, y, 0, 0); }
  rotate(a) { this.transform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0); }
  pt(x, y) { const p = point(this.matrix, x, y); return { x: p.x, y: -p.y }; }
  // Gradient stand-ins: pick the midpoint stop color.
  createLinearGradient() { const g = { __gradient: true, stops: [], color: Color.GRAY,
    addColorStop(t, c) { this.stops.push([t, c]); this.stops.sort((a, b) => a[0] - b[0]);
      const mid = this.stops[Math.min(this.stops.length - 1, Math.floor(this.stops.length / 2))];
      this.color = toColor(mid[1]); } }; return g; }
  createRadialGradient() { return this.createLinearGradient(); }
  setLineDash() {}
  castPathShadow() {}
  groundShadowOffset() { return { x: 0, y: 0 }; }
  beginPath() {}
  moveTo(x, y) { const p = this.pt(x, y); this.g.moveTo(p.x, p.y); }
  lineTo(x, y) { const p = this.pt(x, y); this.g.lineTo(p.x, p.y); }
  quadraticCurveTo(cx, cy, x, y) {
    const a = this.pt(cx, cy), b = this.pt(x, y); this.g.quadraticCurveTo(a.x, a.y, b.x, b.y);
  }
  bezierCurveTo(x1, y1, x2, y2, x, y) {
    const a = this.pt(x1, y1), b = this.pt(x2, y2), c = this.pt(x, y);
    this.g.bezierCurveTo(a.x, a.y, b.x, b.y, c.x, c.y);
  }
  closePath() { this.g.close(); }
  rect(x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); }
  roundRect(x, y, w, h, r = 0) { this.rect(x, y, w, h); }
  arc(x, y, r, start = 0, end = TAU) { this.ellipse(x, y, r, r, 0, start, end); }
  ellipse(x, y, rx, ry, angle = 0, start = 0, end = TAU) {
    const n = Math.max(6, Math.min(64, Math.ceil(Math.abs(end - start) * Math.max(rx, ry) / 8)));
    const co = Math.cos(angle), si = Math.sin(angle);
    for (let i = 0; i <= n; i++) {
      const a = start + (end - start) * i / n, xx = Math.cos(a) * rx, yy = Math.sin(a) * ry;
      const p = this.pt(x + xx * co - yy * si, y + xx * si + yy * co);
      if (i === 0) this.g.moveTo(p.x, p.y); else this.g.lineTo(p.x, p.y);
    }
  }
  applyStroke() {
    this.g.strokeColor = toColor(this.strokeStyle);
    const m = this.matrix, s = (Math.hypot(m[0], m[1]) + Math.hypot(m[2], m[3])) / 2 || 1;
    this.g.lineWidth = this.lineWidth * s;
    this.g.stroke();
  }
  fill() { this.g.fillColor = toColor(this.fillStyle); this.g.fill(); }
  stroke() { this.applyStroke(); }
  rectFill(x, y, w, h) { this.rect(x, y, w, h); this.fill(); }
  rectStroke(x, y, w, h) { this.rect(x, y, w, h); this.applyStroke(); }
}
