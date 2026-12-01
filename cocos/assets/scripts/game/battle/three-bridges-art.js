import { seeded } from "../../../../../src/world.js";

const bank = y => Math.sin(y / 500) * 160;
const slope = y => Math.cos(y / 500) * 0.32;
const upstream = -2250;
const downstream = 2250;
const bridgeCenters = [-1350, -150, 1050];
const slate = ["#929bb1", "#a3aabe", "#8f9bb6", "#abadc2", "#9ca0b7", "#a9adba", "#8993ac"];

function riverEdge(c, start, end, offset) {
  const count = Math.ceil(Math.abs(end - start) / 200);
  for (let i = 0; i < count; i++) {
    const y = start + (end - start) * i / count;
    const next = start + (end - start) * (i + 1) / count;
    const d = (next - y) / 3;
    c.bezierCurveTo(bank(y) + offset + slope(y) * d, y + d,
      bank(next) + offset - slope(next) * d, next - d, bank(next) + offset, next);
  }
}

function ribbon(c, left, right, fill) {
  c.beginPath();
  c.moveTo(bank(upstream) + left, upstream);
  riverEdge(c, upstream, downstream, left);
  c.lineTo(bank(downstream) + right, downstream);
  riverEdge(c, downstream, upstream, right);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
}

const waterMarks = (() => {
  const random = seeded(73941);
  return Array.from({ length: 23 }, (_, band) =>
    Array.from({ length: 38 }, () => ({
      y: upstream + band * 200 + random() * 200,
      cross: (random() - 0.5) * 186,
      length: 8 + random() ** 2 * 86,
      tone: random(),
      phase: random() * 7,
      curl: (random() - 0.5) * 20,
    })));
})();

const paving = bridgeCenters.map((_, i) => {
  const random = seeded(15051 + i);
  return Array.from({ length: 4 }, (_, row) => {
    const joints = [-284];
    for (let x = -250 + row % 2 * 26; x < 265; x += 49 + random() * 34)
      joints.push(x);
    joints.push(284);
    const bottom = joints.map(x => x + (Math.abs(x) === 284 ? 0 : (random() - 0.5) * 13));
    return joints.slice(1).map((right, j) => ({
      left: joints[j], right, lowerLeft: bottom[j], lowerRight: bottom[j + 1], tone: Math.floor(random() * 7),
    }));
  });
});

function drawBridge(c, y, rows) {
  c.save();
  c.translate(0, y);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    for (let j = 0; j < 3; j++) {
      const x = 284 + j * 10, w = 10, h = 68 - j * 9;
      c.fillStyle = "#465471";
      c.rectFill(x, -h, w, h * 2);
      c.fillStyle = slate[2 + j];
      c.rectFill(x + 1, -h, w - 2, h * 2 - 4);
      c.fillStyle = "#d3d7e080";
      c.rectFill(x + 1, -h, w - 2, 3);
    }
    c.restore();
  }
  const shade = c.lighting === true ? c.groundShadowOffset(12) : { x: 0, y: 0 };
  c.fillStyle = "#22304f66";
  c.rectFill(-289 + shade.x, -79 + shade.y, 578, 177);
  c.fillStyle = "#404b69";
  c.rectFill(-285, -80, 570, 160);
  for (let row = 0; row < rows.length; row++) {
    const top = -64 + row * 32, bottom = top + 32;
    for (const p of rows[row]) {
      c.beginPath();
      c.moveTo(p.left + 1, top + 1);
      c.lineTo(p.right - 1, top + 1);
      c.lineTo(p.lowerRight - 1, bottom - 1);
      c.lineTo(p.lowerLeft + 1, bottom - 1);
      c.closePath();
      c.fillStyle = slate[p.tone];
      c.fill();
      if (p.right - p.left > 29) {
        const x = p.left * 0.58 + p.right * 0.42;
        c.beginPath();
        c.moveTo(x - 12, top + 12);
        c.quadraticCurveTo(x - 1, top + 6, x + 10, top + 9);
        c.quadraticCurveTo(x + 18, top + 15, x + 5, bottom - 6);
        c.quadraticCurveTo(x - 15, bottom - 6, x - 12, top + 12);
        c.fillStyle = p.tone % 2 ? "#d0d3eb42" : "#626d9453";
        c.fill();
      }
      c.beginPath();
      c.moveTo(p.lowerLeft + 3, bottom - 5);
      c.lineTo(p.left + 3, top + 3);
      c.lineTo(p.right - 4, top + 3);
      c.strokeStyle = "#d8e0efab";
      c.lineWidth = 1.7;
      c.stroke();
      if (p.right - p.left > 37) {
        c.beginPath();
        c.moveTo(p.right - 8, top + 2);
        c.lineTo(p.right - 18, top + 9);
        c.lineTo(p.right - 16, top + 14);
        c.lineTo(p.right - 24, top + 17);
        c.strokeStyle = "#59668588";
        c.lineWidth = 1.1;
        c.stroke();
      }
    }
  }
  for (const edge of [-80, 64]) {
    c.fillStyle = "#677490";
    c.rectFill(-285, edge, 570, 16);
    c.fillStyle = "#c4ccdb";
    c.rectFill(-285, edge + 1, 570, 3);
    c.fillStyle = "#3a4769";
    c.rectFill(-285, edge + 13, 570, 3);
    for (let x = -283; x < 285; x += 41) {
      c.fillStyle = "#4d5878";
      c.rectFill(x, edge + 4, 2, 9);
      c.fillStyle = "#d5d8e6";
      c.rectFill(x + 2, edge + 4, 1.5, 9);
    }
    for (const x of [-274, 274]) {
      c.fillStyle = "#b790a1";
      c.rectFill(x - 8, edge + 4, 16, 9);
    }
  }
  c.restore();
}

export function drawThreeBridges(c, cameraY, halfHeight, time) {
  const top = cameraY - halfHeight - 110;
  const bottom = cameraY + halfHeight + 110;
  c.save();
  ribbon(c, -149, 151, "#333e606b");
  ribbon(c, -140, 140, "#687c9b");
  ribbon(c, -134, 134, "#b0bbcaaa");
  ribbon(c, -127, 127, "#3c607a");
  const water = c.createLinearGradient(0, upstream, 0, downstream);
  water.addColorStop(0, "#739fae");
  water.addColorStop(0.48, "#517f9c");
  water.addColorStop(1, "#82aeb6");
  ribbon(c, -119, 119, water);

  c.lineCap = "round";
  for (let y = upstream + Math.max(0, Math.floor((top - upstream) / 22)) * 22; y < Math.min(downstream, bottom); y += 22) {
    for (const side of [-1, 1]) {
      const x = bank(y) + side * (131 + Math.sin(y * 1.7) * 5);
      c.beginPath();
      c.ellipse(x, y + Math.sin(y) * 6, 3 + 2.5 * Math.sin(y + side), 6 + 4 * Math.cos(y), -slope(y), 0, Math.PI * 2);
      c.fillStyle = y % 3 === 0 ? "#9faec1" : "#515e7d";
      c.fill();
    }
  }
  for (let band = Math.max(0, Math.floor((top - upstream) / 200));
    band < waterMarks.length && upstream + band * 200 < bottom; band++) {
    for (const mark of waterMarks[band]) {
      const y = mark.y + Math.sin(time * 0.9 + mark.phase) * 8, end = y + mark.length;
      const offset = mark.cross + Math.sin(time * 0.6 + mark.phase) * 5;
      const x = bank(y) + offset, x2 = bank(end) + offset;
      if (end > downstream || y < upstream) continue;
      c.beginPath();
      c.moveTo(x, y);
      c.bezierCurveTo(x - mark.curl, y + mark.length * 0.28,
        x2 + mark.curl * 0.42, end - mark.length * 0.25, x2 + mark.curl * 0.6, end);
      c.strokeStyle = mark.tone < 0.18 ? "#d2e8e68a" : mark.tone < 0.55 ? "#a5ccdb60"
        : mark.tone < 0.8 ? "#344d7753" : "#a4d5d825";
      c.lineWidth = mark.tone < 0.8 ? 1.3 + mark.tone : 4 + mark.length * 0.08;
      c.stroke();
    }
  }
  for (let y = upstream + Math.max(0, Math.floor((top - upstream) / 73)) * 73; y < Math.min(downstream - 42, bottom); y += 73) {
    const offset = Math.sin(y) * 6;
    for (const side of [-1, 1]) {
      const x = bank(y) + side * (117 + offset), end = y + 26 + offset;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(bank(y + 12) + side * (102 + offset), y + 11,
        bank(end) + side * (114 + offset), end);
      c.strokeStyle = "#c4e2e5a8";
      c.lineWidth = 1.9;
      c.stroke();
    }
  }
  for (let i = 0; i < bridgeCenters.length; i++) {
    const y = bridgeCenters[i];
    if (y >= top && y <= bottom) drawBridge(c, y, paving[i]);
  }
  c.restore();
}
