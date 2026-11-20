import { FLIGHTS } from "./late-content.js";
import { progressionUnlocked } from "./progression.js";
import { drawGrowthItem } from "./system-art.js";
export function mountedFlight(p) {
  const q = p.progression;
  return q?.riding &&
    q.flight &&
    q.flights[q.flight] &&
    progressionUnlocked(p, "flight")
    ? FLIGHTS[q.flight]
    : null;
}
export function drawFlight(
  v,
  id,
  x,
  y,
  angle = 0,
  scale = 1,
  time = 0,
  moving = false,
) {
  const spec = FLIGHTS[id];
  if (!spec) return;
  const c = v.ctx;
  if(v.assets.cloudwakeGrowth?.width){
    c.save();c.translate(x,y+Math.sin(time*3)*2);c.rotate(angle);
    drawGrowthItem(v,{leaf:0,ember:1,stone:2}[id],0,0,110*scale);c.restore();return;
  }
  c.save();
  c.translate(x, y + Math.sin(time * 3) * 2);
  c.rotate(angle);
  c.scale(scale, scale);
  c.shadowColor = spec.color;
  c.shadowBlur = 12;
  for (let i = 3; i > 0; i--) {
    c.globalAlpha = (moving ? 0.2 : 0.06) * (1 - i / 4);
    c.fillStyle = spec.color;
    c.beginPath();
    c.ellipse(-i * 22, 0, 45 + i * 4, 6 - i, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
  c.fillStyle = "#e8f5e3";
  c.strokeStyle = spec.color;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-34, 0);
  c.lineTo(26, -9);
  c.lineTo(57, 0);
  c.lineTo(26, 9);
  c.closePath();
  c.fill();
  c.stroke();
  c.strokeStyle = "#5c807b";
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(-31, 0);
  c.lineTo(49, 0);
  c.stroke();
  c.fillStyle = spec.color;
  c.fillRect(-35, -14, 6, 28);
  c.fillStyle = "#5c725f";
  c.fillRect(-55, -3, 20, 6);
  for (let i = 0; i < 3; i++) {
    c.globalAlpha = 0.5;
    c.fillStyle = spec.color;
    c.beginPath();
    c.arc(
      -67 - i * 13 - ((time * 15) % 13),
      Math.sin(time * 5 + i) * 4,
      2 - i * 0.4,
      0,
      Math.PI * 2,
    );
    c.fill();
  }
  c.restore();
}
