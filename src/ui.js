export const C = {
  ink: "#f5ecd5",
  muted: "#a9bdb1",
  jade: "#9be4c3",
  gold: "#e8c78c",
  panel: "#102f2bee",
  line: "#93b19a45",
  red: "#f4aa96",
};
const FONT = '"PingFang SC", "Microsoft YaHei", "Yunlan Sans", sans-serif';
export class Painter {
  constructor(canvas, game, assets) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.game = game;
    this.assets = assets;
    this.touch =
      typeof matchMedia === "function" &&
      matchMedia("(pointer: coarse)").matches;
    this.buttons = [];
    this.hover = "";
  }
  rect(x, y, w, h, r = 10, fill = C.panel, stroke = null) {
    const c = this.ctx;
    c.beginPath();
    if (c.roundRect) c.roundRect(x, y, w, h, r);
    else {
      c.moveTo(x + r, y);
      c.arcTo(x + w, y, x + w, y + h, r);
      c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r);
      c.arcTo(x, y, x + w, y, r);
    }
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = 1;
      c.stroke();
    }
  }
  circle(x, y, r, fill, stroke = null, width = 1) {
    const c = this.ctx;
    c.beginPath();
    c.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke();
    }
  }
  ellipse(x, y, rx, ry, fill, stroke = null, width = 1) {
    const c = this.ctx;
    c.beginPath();
    c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke();
    }
  }
  line(a, b, color, width = 1) {
    const c = this.ctx;
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = "round";
    c.stroke();
  }
  text(
    value,
    x,
    y,
    size = 14,
    color = C.ink,
    align = "left",
    weight = "normal",
  ) {
    const c = this.ctx;
    c.font = `${weight} ${size}px ${FONT}`;
    c.textAlign = align;
    c.textBaseline = "middle";
    c.fillStyle = color;
    c.fillText(String(value), x, y);
  }
  wrap(value, x, y, maxWidth, size = 13, color = C.muted, lineHeight = 21) {
    let line = "",
      yy = y;
    this.ctx.font = `${size}px ${FONT}`;
    for (const ch of String(value)) {
      if (
        this.ctx.measureText(line + ch).width > maxWidth &&
        !/[，。、；：！？）]/.test(ch)
      ) {
        this.text(line, x, yy, size, color);
        line = ch;
        yy += lineHeight;
      } else line += ch;
    }
    if (line) this.text(line, x, yy, size, color);
    return yy + lineHeight;
  }
  button(id, label, x, y, w, h, action, kind = "primary", disabled = false) {
    const c = this.ctx,
      primary = kind === "primary",
      selected = kind === "selected",
      grad = c.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(
      0,
      disabled
        ? "#40584d"
        : primary
          ? "#ebd8a8"
          : selected
            ? "#397b65"
            : "#284d42",
    );
    grad.addColorStop(
      1,
      disabled ? "#2a4239" : primary ? "#bd995e" : "#173c33",
    );
    this.rect(x, y + 3, w, h, 8, "#061d1a88");
    this.rect(
      x,
      y,
      w,
      h,
      8,
      grad,
      primary ? "#f3dda3" : selected ? C.jade : "#94b59a55",
    );
    this.rect(x + 3, y + 3, w - 6, h - 6, 6, null, "#fff2c512");
    if (this.hover === id && !disabled) this.rect(x, y, w, h, 8, "#ffffff11");
    this.text(
      label,
      x + w / 2,
      y + h / 2,
      h < 32 ? 11 : 14,
      disabled ? "#a8b3a4" : primary ? "#393323" : C.ink,
      "center",
      "600",
    );
    this.hotspot(id, x, y, w, h, action, disabled);
  }
  hotspot(id, x, y, w, h, action, disabled = false) {
    this.buttons.push({ id, x, y, w, h, action, disabled });
  }
  bar(x, y, w, h, value, color = C.jade, bg = "#061d1cc9") {
    this.rect(x, y, w, h, h / 2, bg);
    const n = Math.max(0, Math.min(1, value));
    if (n > 0)
      this.rect(
        x + 1,
        y + 1,
        Math.max(h - 2, (w - 2) * n),
        h - 2,
        (h - 2) / 2,
        color,
      );
  }
  chip(value, x, y, w, color = C.gold) {
    this.rect(x, y, w, 23, 5, "#173f35", color + "66");
    this.text(value, x + w / 2, y + 12, 10, color, "center");
  }
  atlas(
    name,
    index,
    cols,
    sw,
    sh,
    x,
    y,
    height,
    flip = false,
    alpha = 1,
    squash = 1,
  ) {
    const img = this.assets[name];
    if (!img?.width) return;
    const c = this.ctx,
      width = (height * sw) / sh;
    c.save();
    c.translate(x, y);
    c.scale(flip ? -1 : 1, squash);
    c.globalAlpha *= alpha;
    c.drawImage(
      img,
      (index % cols) * sw,
      Math.floor(index / cols) * sh,
      sw,
      sh,
      -width / 2,
      -height * 0.94,
      width,
      height,
    );
    c.restore();
  }
  gearIcon(slot, x, y, size = 32, color = C.gold) {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.scale(size / 36, size / 36);
    c.lineWidth = 1.7;
    c.strokeStyle = color;
    c.fillStyle = "#bcd2c01c";
    c.lineJoin = "round";
    c.beginPath();
    if (slot === "weapon" || slot === "sword") {
      c.moveTo(-3, 7);
      c.lineTo(9, -13);
      c.lineTo(14, -17);
      c.lineTo(14, -10);
      c.lineTo(3, 10);
      c.closePath();
      c.fillStyle = color;
      c.fill();
      c.moveTo(-7, 4);
      c.lineTo(7, 12);
      c.moveTo(-1, 9);
      c.lineTo(-8, 18);
    } else if (slot === "robe") {
      c.moveTo(-5, -14);
      c.lineTo(-16, -5);
      c.lineTo(-11, 2);
      c.lineTo(-7, -1);
      c.lineTo(-10, 15);
      c.lineTo(11, 15);
      c.lineTo(7, -1);
      c.lineTo(12, 2);
      c.lineTo(17, -5);
      c.lineTo(6, -14);
      c.lineTo(0, -8);
      c.closePath();
      c.fill();
      c.moveTo(0, -8);
      c.lineTo(3, 15);
      c.moveTo(-7, 3);
      c.lineTo(8, 3);
    } else if (slot === "crown") {
      c.moveTo(-15, 10);
      c.lineTo(-16, -8);
      c.lineTo(-7, -3);
      c.lineTo(0, -15);
      c.lineTo(7, -3);
      c.lineTo(16, -8);
      c.lineTo(14, 10);
      c.closePath();
      c.fill();
      c.moveTo(-13, 5);
      c.lineTo(13, 5);
    } else if (slot === "boots") {
      c.moveTo(-8, -15);
      c.lineTo(6, -15);
      c.lineTo(5, 5);
      c.lineTo(14, 10);
      c.lineTo(14, 15);
      c.lineTo(-10, 15);
      c.closePath();
      c.fill();
      c.moveTo(-8, -9);
      c.lineTo(5, -9);
      c.moveTo(-6, 2);
      c.lineTo(5, 2);
    } else if (slot === "ring") {
      c.ellipse(0, 4, 12, 12, 0, 0, 6.284);
      c.moveTo(-6, -8);
      c.lineTo(0, -16);
      c.lineTo(6, -8);
      c.lineTo(0, -2);
      c.closePath();
    } else if (slot === "charm") {
      c.moveTo(0, -17);
      c.lineTo(11, -8);
      c.lineTo(9, 8);
      c.lineTo(0, 16);
      c.lineTo(-9, 8);
      c.lineTo(-11, -8);
      c.closePath();
      c.fill();
      c.moveTo(0, -8);
      c.lineTo(0, 9);
      c.moveTo(-5, 0);
      c.lineTo(5, 0);
    } else if (slot === "thunder") {
      c.moveTo(5, -17);
      c.lineTo(-13, 2);
      c.lineTo(-2, 2);
      c.lineTo(-6, 18);
      c.lineTo(13, -3);
      c.lineTo(3, -3);
      c.closePath();
      c.fill();
    } else if (slot === "gem") {
      c.moveTo(0, -16);
      c.lineTo(12, -5);
      c.lineTo(8, 10);
      c.lineTo(0, 17);
      c.lineTo(-8, 10);
      c.lineTo(-12, -5);
      c.closePath();
      c.fill();
      c.moveTo(0, -16);
      c.lineTo(4, -3);
      c.lineTo(0, 17);
      c.moveTo(-12, -5);
      c.lineTo(4, -3);
      c.lineTo(12, -5);
    } else if (slot === "potion") {
      c.moveTo(-5, -16);
      c.lineTo(5, -16);
      c.lineTo(5, -7);
      c.bezierCurveTo(19, 4, 12, 17, 0, 17);
      c.bezierCurveTo(-12, 17, -19, 4, -5, -7);
      c.closePath();
      c.fill();
      c.moveTo(-6, 3);
      c.lineTo(6, 3);
      c.moveTo(0, -3);
      c.lineTo(0, 9);
    } else if (slot === "dodge") {
      c.moveTo(-15, 8);
      c.lineTo(4, -12);
      c.moveTo(-2, -12);
      c.lineTo(13, -12);
      c.lineTo(13, 2);
      c.moveTo(-14, 0);
      c.lineTo(-7, -7);
      c.moveTo(-5, 13);
      c.lineTo(5, 3);
    } else if (slot === "orbit") {
      c.ellipse(0, 0, 16, 9, -0.4, 0, 6.284);
      c.moveTo(0, -16);
      c.lineTo(0, 16);
      c.moveTo(-10, -10);
      c.lineTo(10, 10);
    } else if (slot === "meteor") {
      c.moveTo(-3, -19);
      c.lineTo(-3, 8);
      c.lineTo(1, 13);
      c.lineTo(5, 8);
      c.lineTo(5, -19);
      c.moveTo(-16, 10);
      c.lineTo(-10, 16);
      c.lineTo(11, 16);
      c.lineTo(17, 9);
      c.moveTo(-11, -12);
      c.lineTo(-11, 0);
      c.moveTo(13, -7);
      c.lineTo(13, 3);
    } else {
      c.arc(0, 0, 13, 0, 6.284);
      c.moveTo(-5, 0);
      c.lineTo(5, 0);
    }
    c.stroke();
    c.restore();
  }
  hit(x, y) {
    return [...this.buttons]
      .reverse()
      .find(
        (b) =>
          !b.disabled &&
          x >= b.x &&
          x <= b.x + b.w &&
          y >= b.y &&
          y <= b.y + b.h,
      );
  }
  click(x, y) {
    const button = this.hit(x, y);
    if (button) {
      button.action();
      return true;
    }
    return false;
  }
}
