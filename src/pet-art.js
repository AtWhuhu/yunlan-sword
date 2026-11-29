import { PETS } from "./growth.js";
import { drawGrowthItem } from "./system-art.js";

export function drawPet(view, id, x, y, scale = 1, phase = 0, tier) {
  const spec = PETS[id];
  if (!spec) return;
  if(drawGrowthItem(view, {ember:3,moss:4,mist:5}[id], x, y-12*scale+Math.sin(phase*4)*scale, 60*scale, tier))return;
  const c = view.ctx,
    bob = Math.sin(phase * 6) * 1.5;
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  c.fillStyle = "#102c254f";
  c.beginPath();
  c.ellipse(0, 10, 16, 5, 0, 0, Math.PI * 2);
  c.fill();
  c.translate(0, bob);
  const shade = c.createRadialGradient(-5, -12, 1, 1, -5, 25);
  shade.addColorStop(0, "#f7f2d9");
  shade.addColorStop(0.45, spec.color);
  shade.addColorStop(1, "#456d67");
  if (id === "ember") {
    view.circle(-13, -2, 8, spec.color);
    view.circle(13, -2, 8, spec.color);
    for (let i = -1; i <= 1; i++)
      view.line({ x: i * 4, y: 5 }, { x: i * 8, y: 21 }, "#e9c276", 4);
  } else {
    view.circle(-8, -24, 5, spec.color);
    view.circle(8, -24, 5, spec.color);
    view.circle(15, 3, 6, spec.color);
  }
  view.circle(0, -1, 13, shade);
  view.circle(0, -13, 11, shade);
  view.circle(-7, 9, 4, "#d8dcc4");
  view.circle(7, 9, 4, "#d8dcc4");
  if (id === "moss") {
    for (const side of [-1, 1]) {
      view.line(
        { x: side * 7, y: -21 },
        { x: side * 10, y: -33 },
        "#b4d9a8",
        3,
      );
      view.line(
        { x: side * 9, y: -27 },
        { x: side * 15, y: -30 },
        "#b4d9a8",
        2,
      );
    }
  }
  if (id === "mist") {
    view.circle(-5, -14, 4, "#617686");
    view.circle(5, -14, 4, "#617686");
  }
  view.circle(-4, -14, 1.8, "#18352e");
  view.circle(4, -14, 1.8, "#18352e");
  view.circle(-4.5, -14.7, 0.65, "#fffbea");
  view.circle(3.5, -14.7, 0.65, "#fffbea");
  view.circle(0, -9, 1.4, id === "ember" ? "#d88a4f" : "#405a54");
  view.circle(-8, -10, 2, "#e6af9690");
  view.circle(8, -10, 2, "#e6af9690");
  c.restore();
}
