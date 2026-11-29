function paint(c, fill, stroke, width, start, ...segments) {
  c.beginPath();
  c.moveTo(...start);
  for (const points of segments) {
    if (points.length === 2) c.lineTo(...points);
    else if (points.length === 4) c.quadraticCurveTo(...points);
    else c.bezierCurveTo(...points);
  }
  if (fill) {
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}

const sailStart = [4, -66];
const sailShape = [[-8, -61, -22, -56], [-21, -43, -40, -27],
  [-20, -24, -4, -28], [-8, -46, 4, -66]];
const hullStart = [-56, -22];
const hullShape = [[-45, -13, -25, -12], [19, -6, 42, -17],
  [49, -20, 51, -29, 59, -28], [54, -23, 54, -17, 49, -12],
  [38, 3, 20, 8, -4, 6], [-32, 6, -47, -1, -51, -13], [-53, -18, -56, -22]];

export function drawSpiritBoat(c, x, y, time, hit) {
  const bob = Math.sin(time * 3) * 2.5;
  if (c.lighting === true) c.castPathShadow(x, y + 4, shade => {
    c.translate(0, bob - 4);
    paint(c, shade, null, 0, sailStart, ...sailShape);
    paint(c, shade, null, 0, hullStart, ...hullShape);
  });
  c.save();
  c.translate(x, y + bob);
  c.lineCap = "round";
  c.lineJoin = "round";
  const ink = "#272843", silver = "#e1ddec", coral = "#eea09b";
  const hull = c.createLinearGradient(0, -21, 0, 7);
  hull.addColorStop(0, "#98a8ca");
  hull.addColorStop(0.45, "#595882");
  hull.addColorStop(1, "#2f3659");
  const sail = c.createLinearGradient(-32, -52, 12, -32);
  sail.addColorStop(0, "#a6a5c7");
  sail.addColorStop(0.55, "#f2e7e8");
  sail.addColorStop(1, "#a39ebf");

  paint(c, null, "#bddeef75", 1.4,
    [-62, -1], [-43, 8, -24, 7], [-12, 10, 6, 7]);
  paint(c, null, "#e0ddec76", 1.2,
    [-55, 8], [-44, 13, -32, 11]);
  paint(c, "#57587b", ink, 1.7,
    [-48, -15], [-37, -24, -12, -23], [13, -26, 40, -21], [48, -20, 54, -24],
    [34, -8, -10, -8], [-36, -9, -48, -15]);
  paint(c, "#887f9c", null, 0,
    [-39, -16], [-19, -24, 7, -22], [26, -25, 44, -19], [23, -13, -12, -12], [-29, -11, -39, -16]);
  for (const start of [-30, -19, -8, 3, 14, 25]) {
    paint(c, null, "#403e6280", 1,
      [start, -19 - (start + 30) * 0.055], [start + 7, -13]);
  }

  paint(c, "#bf9fb4", ink, 1.3, [9, -65], [26, -56, 27, -41, 43, -25], [30, -25, 22, -20], [17, -46, 9, -65]);
  paint(c, null, "#f6c6c4", 1.1, [13, -58], [25, -46, 29, -28]);
  paint(c, "#a5acc7", ink, 1.2, [3, -69], [7, -72], [1, -15], [-3, -15]);
  paint(c, "#a76383", ink, 1.1, [6, -70], [22, -66, 32, -75], [28, -66, 22, -63],
    [14, -62, 5, -65]);
  paint(c, null, "#efa8a1", 1.1, [8, -68], [22, -65, 29, -72]);
  paint(c, sail, ink, 1.7, sailStart, ...sailShape);
  paint(c, "#908baa75", null, 0, [-23, -53], [-16, -48, -16, -41], [-20, -31, -7, -29],
    [-20, -25, -38, -28], [-24, -40, -23, -53]);
  paint(c, null, "#9e627c", 2.1, [-31, -31], [-24, -33, -23, -38, -18, -41],
    [-9, -46, -12, -52, -18, -50], [-23, -48, -19, -45, -16, -46]);
  paint(c, null, "#f6f2ed", 1.2, [-35, -29], [-22, -26, -7, -29]);
  paint(c, null, "#a7a2bc", 1, [-34, -27], [-46, -15]);

  paint(c, hull, ink, 2, hullStart, ...hullShape);
  paint(c, null, silver, 2, [-54, -20], [-40, -8, -13, -9], [22, -6, 43, -15],
    [51, -19, 52, -25, 57, -27]);
  paint(c, null, "#b6b0ce", 1.1, [-44, -9], [-26, 3, 10, 2], [31, 1, 44, -11]);
  paint(c, null, "#eeacac", 2.3, [-35, -6], [-21, -2, -1, -1], [22, 0, 37, -9]);
  paint(c, "#4a4162", silver, 1.25, [16, -9], [22, -14], [28, -10], [23, -4]);
  paint(c, "#f7b7ad", null, 0, [19, -9], [22, -12], [25, -10], [23, -7]);

  paint(c, null, "#ddd1df", 1.3, [47, -17], [46, -7]);
  const lamp = c.createRadialGradient(47, -5, 0, 47, -5, 12);
  lamp.addColorStop(0, hit ? "#ff9a86c9" : "#ffd4aca8");
  lamp.addColorStop(1, "#ff9a8600");
  c.fillStyle = lamp;
  c.fillRect(35, -17, 24, 24);
  paint(c, coral, "#503653", 1.25, [47, -10], [51, -7], [50, -2], [46, -1], [43, -4], [44, -8]);
  paint(c, null, "#fff2cc", 1.35, [47, -8], [48, -5], [47, -3]);
  paint(c, null, coral, 1.3, [47, -1], [49, 4, 45, 6]);
  if (hit)
    paint(c, null, "#ffa58c", 2, [-50, -16], [-28, 4, 5, 4], [32, 4, 46, -11]);
  c.restore();
}
