import { W, H, REALMS, RELICS } from "./engine.js";
const C = {
  ink: "#234b45",
  muted: "#82928b",
  jade: "#4f9f8d",
  cream: "#fcf8ee",
  gold: "#cda05d",
};
const sans = '"PingFang SC", "Microsoft YaHei", "Yunlan Sans", sans-serif',
  serif = '"Songti SC", "Noto Serif CJK SC", "Yunlan Sans", serif';
export class View {
  constructor(canvas, game, hero) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.game = game;
    this.hero = hero;
    this.buttons = [];
    this.help = false;
    this.hover = "";
    this.resumeAfterHelp = false;
  }
  openHelp() {
    if (this.help) return;
    this.help = true;
    this.resumeAfterHelp = this.game.mode === "playing";
    if (this.resumeAfterHelp) this.game.pause();
  }
  closeHelp() {
    this.help = false;
    if (this.resumeAfterHelp && this.game.mode === "paused") this.game.pause();
    this.resumeAfterHelp = false;
  }
  rect(x, y, w, h, r = 12, fill = C.cream, stroke) {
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
  circle(x, y, r, fill, stroke, width = 1) {
    const c = this.ctx;
    c.beginPath();
    c.arc(x, y, r, 0, 6.283);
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
  text(
    t,
    x,
    y,
    size = 14,
    color = C.ink,
    align = "left",
    weight = "normal",
    family = sans,
  ) {
    const c = this.ctx;
    c.font = `${weight} ${size}px ${family}`;
    c.textAlign = align;
    c.textBaseline = "middle";
    c.fillStyle = color;
    c.fillText(String(t), x, y);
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
  pill(t, x, y, w, color = C.jade) {
    this.rect(x, y, w, 24, 12, color + "16");
    this.text(t, x + w / 2, y + 12, 11, color, "center", "500");
  }
  button(id, label, x, y, w, h, action, kind = "primary", disabled = false) {
    this.rect(
      x,
      y,
      w,
      h,
      13,
      disabled
        ? "#dce3db"
        : kind === "primary"
          ? this.hover === id
            ? "#367c6c"
            : C.jade
          : "#f6f6ed",
      kind === "secondary" ? "#dce5d9" : null,
    );
    this.text(
      label,
      x + w / 2,
      y + h / 2,
      15,
      disabled ? "#8f9d94" : kind === "primary" ? "#fffdf4" : C.ink,
      "center",
      "600",
    );
    this.buttons.push({ id, x, y, w, h, action, disabled });
  }
  icon(name, x, y, size = 24, color = C.jade) {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.scale(size / 28, size / 28);
    c.strokeStyle = color;
    c.lineWidth = 1.7;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.beginPath();
    if (name === "sword") {
      c.moveTo(-1, 5);
      c.lineTo(9, -10);
      c.lineTo(12, -12);
      c.lineTo(12, -7);
      c.lineTo(2, 8);
      c.moveTo(-5, 3);
      c.lineTo(5, 10);
      c.moveTo(-1, 7);
      c.lineTo(-6, 14);
    } else if (name === "thunder") {
      c.moveTo(4, -13);
      c.lineTo(-8, 2);
      c.lineTo(0, 2);
      c.lineTo(-3, 14);
      c.lineTo(10, -3);
      c.lineTo(2, -3);
      c.closePath();
    } else if (name === "pause") {
      c.moveTo(-5, -7);
      c.lineTo(-5, 7);
      c.moveTo(5, -7);
      c.lineTo(5, 7);
    } else if (name === "arrow") {
      c.moveTo(-8, 0);
      c.lineTo(8, 0);
      c.moveTo(2, -6);
      c.lineTo(8, 0);
      c.lineTo(2, 6);
    } else {
      c.arc(0, 0, 10, 0, 6.28);
      c.moveTo(0, -5);
      c.lineTo(0, 1);
      c.moveTo(0, 6);
      c.lineTo(0, 6.5);
    }
    c.stroke();
    c.restore();
  }
  cloud(x, y, s = 1, alpha = 0.4) {
    const c = this.ctx;
    c.save();
    c.globalAlpha = alpha;
    c.fillStyle = "#fffef7";
    c.beginPath();
    c.ellipse(x, y, 47 * s, 12 * s, 0, 0, 6.28);
    c.ellipse(x - 15 * s, y - 8 * s, 20 * s, 14 * s, 0, 0, 6.28);
    c.ellipse(x + 12 * s, y - 12 * s, 25 * s, 19 * s, 0, 0, 6.28);
    c.fill();
    c.restore();
  }
  flower(x, y, r, color) {
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257;
      this.circle(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.65, color);
    }
    this.circle(x, y, r * 0.4, "#f1dcaa");
  }
  mountains() {
    const c = this.ctx,
      g = this.game,
      grd = c.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, "#e7eee5");
    grd.addColorStop(0.55, "#f4f3e7");
    grd.addColorStop(1, "#e6eee0");
    c.fillStyle = grd;
    c.fillRect(0, 0, W, H);
    this.circle(342, 135, 40, "#fff7d9");
    for (let layer = 0; layer < 3; layer++) {
      c.beginPath();
      c.moveTo(-70, 380);
      for (let i = 0; i < 7; i++) {
        const x = i * 100 - 90 - ((g.scroll * (layer * 0.25 + 0.2)) % 100),
          peak = 150 + layer * 60 + Math.sin(i * 2.3 + layer) * 36;
        c.lineTo(x, 360);
        c.bezierCurveTo(x + 25, 280, x + 29, peak, x + 50, peak);
        c.bezierCurveTo(x + 70, peak + 40, x + 68, 320, x + 100, 365);
      }
      c.lineTo(550, 470);
      c.lineTo(-70, 470);
      c.closePath();
      c.fillStyle = ["#c7dcd2", "#b9d0c4", "#a3bfae"][layer];
      c.globalAlpha = 0.6;
      c.fill();
      c.globalAlpha = 1;
    }
    this.cloud(85 + Math.sin(g.time * 0.08) * 15, 205, 1.5, 0.5);
    this.cloud(320, 287, 1.2, 0.6);
    this.cloud(120, 344, 1.8, 0.45);
    c.fillStyle = "#dce7d5";
    c.beginPath();
    c.moveTo(0, 400);
    c.bezierCurveTo(130, 366, 258, 399, 432, 364);
    c.lineTo(432, 700);
    c.lineTo(0, 700);
    c.fill();
    c.fillStyle = "#e9ead7";
    c.beginPath();
    c.moveTo(0, 445);
    c.bezierCurveTo(170, 425, 220, 430, 432, 400);
    c.lineTo(432, 550);
    c.bezierCurveTo(260, 580, 120, 550, 0, 570);
    c.closePath();
    c.fill();
    for (let i = 0; i < 18; i++) {
      const x = ((((i * 71 - g.scroll * 0.85) % 500) + 500) % 500) - 30,
        y = 404 + ((i * 37) % 205);
      c.fillStyle = i % 3 ? "#b6c9a8" : "#b1c6ae";
      c.beginPath();
      c.ellipse(x, y, 3 + (i % 3), 1.5, 0, 0, 6.28);
      c.fill();
    }
    c.fillStyle = "#a8bba5";
    c.beginPath();
    c.moveTo(0, 580);
    c.bezierCurveTo(130, 570, 260, 605, 432, 558);
    c.lineTo(432, 674);
    c.lineTo(0, 674);
    c.fill();
    c.fillStyle = "#c7d2b9";
    c.beginPath();
    c.moveTo(0, 574);
    c.bezierCurveTo(150, 555, 260, 595, 432, 552);
    c.lineTo(432, 577);
    c.bezierCurveTo(260, 620, 120, 577, 0, 599);
    c.closePath();
    c.fill();
    for (let i = 0; i < 7; i++) {
      const x = i * 77 - 30,
        y = 611 + (i % 2) * 15;
      this.line({ x, y }, { x: x + 13, y: y + 23 }, "#92aa96", 2);
    }
    this.cloud(50, 678, 2, 0.8);
    this.cloud(310, 658, 2.5, 0.85);
    c.strokeStyle = "#94a998";
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(435, 278);
    c.quadraticCurveTo(391, 259, 369, 215);
    c.moveTo(399, 259);
    c.quadraticCurveTo(373, 274, 352, 268);
    c.stroke();
    for (let i = 0; i < 10; i++)
      this.flower(360 + ((i * 17) % 73), 217 + ((i * 29) % 73), 4.5, "#e8bcb1");
    for (let i = 0; i < 8; i++) {
      const x = ((i * 73 - g.time * (7 + (i % 3)) * 1.2 + 500) % 500) - 30,
        y = 180 + ((i * 51 + g.time * 8) % 470);
      c.save();
      c.translate(x, y);
      c.rotate(g.time + i);
      c.fillStyle = "#e9beb0";
      c.beginPath();
      c.ellipse(0, 0, 3.5, 1.7, 0.4, 0, 6.28);
      c.fill();
      c.restore();
    }
  }
  demon(e) {
    const c = this.ctx,
      bob = Math.sin(e.phase) * 3,
      s = e.r / 19;
    c.save();
    c.translate(e.x, e.y + bob);
    c.scale(s, s);
    c.fillStyle = "#35595420";
    c.beginPath();
    c.ellipse(0, 19, 19, 5, 0, 0, 6.28);
    c.fill();
    if (e.boss) {
      this.circle(0, -5, 38, null, "#806d9c44", 2);
      this.circle(0, -5, 43, null, "#806d9c22", 1);
    }
    c.fillStyle =
      e.flash > 0
        ? "#f9ead0"
        : e.boss
          ? "#665978"
          : e.tough
            ? "#687177"
            : "#77848d";
    c.beginPath();
    c.moveTo(-15, -8);
    c.quadraticCurveTo(-28, -27, -12, -22);
    c.quadraticCurveTo(0, -31, 12, -22);
    c.quadraticCurveTo(30, -27, 18, -6);
    c.bezierCurveTo(31, 15, 17, 26, 4, 21);
    c.quadraticCurveTo(0, 28, -5, 21);
    c.bezierCurveTo(-22, 28, -28, 5, -15, -8);
    c.fill();
    c.fillStyle = e.flash > 0 ? "#ffffff77" : "#a6adb080";
    c.beginPath();
    c.ellipse(-5, -12, 10, 5, -0.4, 0, 6.28);
    c.fill();
    this.line({ x: -10, y: -3 }, { x: -4, y: -1 }, "#f8efe3", 2.5);
    this.line({ x: 9, y: -3 }, { x: 3, y: -1 }, "#f8efe3", 2.5);
    this.circle(-6, 2, 1.5, "#26343f");
    this.circle(6, 2, 1.5, "#26343f");
    c.strokeStyle = "#455264";
    c.lineWidth = 1.3;
    c.beginPath();
    c.arc(0, 10, 4, 3.5, 5.8);
    c.stroke();
    if (e.tough) {
      this.rect(-17, -12, 34, 5, 2, "#a1a7a5");
      this.circle(0, -10, 2, "#c9b585");
    }
    if (e.boss) {
      c.strokeStyle = "#b9a27a";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(-12, -19);
      c.lineTo(-18, -31);
      c.lineTo(-5, -25);
      c.lineTo(0, -34);
      c.lineTo(5, -25);
      c.lineTo(18, -31);
      c.lineTo(12, -19);
      c.stroke();
    }
    c.restore();
    if (e.hp < e.maxHP && !e.boss) {
      this.rect(e.x - 14, e.y - e.r - 14, 28, 3, 2, "#64777133");
      this.rect(
        e.x - 14,
        e.y - e.r - 14,
        Math.max(1, (28 * e.hp) / e.maxHP),
        3,
        2,
        "#a497a6",
      );
    }
  }
  sword(x, y, angle = 0, scale = 1, color = "#b1e0cb") {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(scale, scale);
    c.fillStyle = color;
    c.strokeStyle = "#5b9c8b";
    c.lineWidth = 1.3;
    c.beginPath();
    c.moveTo(22, 0);
    c.lineTo(10, -5);
    c.lineTo(-14, -4);
    c.lineTo(-14, 4);
    c.lineTo(10, 5);
    c.closePath();
    c.fill();
    c.stroke();
    this.line({ x: -15, y: -8 }, { x: -15, y: 8 }, "#d5ac6c", 3);
    this.line({ x: -16, y: 0 }, { x: -27, y: 0 }, "#5d8379", 4);
    this.line({ x: -25, y: 1 }, { x: -31, y: 8 }, "#c4926c", 1.5);
    c.restore();
  }
  cultivator(x = 91, y = 438, scale = 1) {
    const c = this.ctx,
      t = this.game.time;
    c.save();
    c.translate(x, y + Math.sin(t * 3) * 3);
    c.scale(scale, scale);
    c.fillStyle = "#426b5520";
    c.beginPath();
    c.ellipse(0, 47, 35, 7, 0, 0, 6.28);
    c.fill();
    this.sword(0, 38, -0.07, 1.8, "#a9d5bf");
    c.fillStyle = "#638d7d";
    c.beginPath();
    c.moveTo(-12, 6);
    c.lineTo(14, 5);
    c.lineTo(22, 30);
    c.quadraticCurveTo(2, 40, -20, 29);
    c.closePath();
    c.fill();
    c.fillStyle = "#f9f2df";
    c.beginPath();
    c.moveTo(-10, 8);
    c.lineTo(-26, 18);
    c.lineTo(-19, 29);
    c.lineTo(-1, 16);
    c.lineTo(20, 30);
    c.lineTo(31, 19);
    c.lineTo(12, 7);
    c.closePath();
    c.fill();
    c.fillStyle = "#88b7a3";
    c.beginPath();
    c.moveTo(-7, 7);
    c.lineTo(0, 23);
    c.lineTo(12, 6);
    c.lineTo(6, 28);
    c.lineTo(-7, 28);
    c.closePath();
    c.fill();
    this.rect(-12, 24, 26, 5, 2, "#dbb57b");
    this.circle(0, -31, 10, "#dce4d9");
    this.line({ x: -10, y: -33 }, { x: 8, y: -32 }, "#85b29a", 4);
    this.circle(3, -43, 3, "#d3ad6f");
    this.circle(0, -9, 24, "#e7ebe0");
    this.circle(2, -6, 20, "#f8dfc4");
    c.fillStyle = "#e9ede4";
    c.beginPath();
    c.moveTo(-22, -13);
    c.quadraticCurveTo(-18, -37, 4, -31);
    c.quadraticCurveTo(25, -32, 24, -7);
    c.lineTo(13, -17);
    c.lineTo(9, -8);
    c.lineTo(3, -18);
    c.lineTo(-7, -7);
    c.lineTo(-5, -19);
    c.lineTo(-20, -3);
    c.closePath();
    c.fill();
    this.circle(-5, -5, 2.1, "#3f5550");
    this.circle(12, -5, 2.1, "#3f5550");
    this.circle(-10, 1, 3, "#eab39b80");
    this.circle(17, 1, 3, "#eab39b80");
    this.line({ x: 1, y: 5 }, { x: 6, y: 5 }, "#bd947f", 1.2);
    c.restore();
    const n = this.game.equipment.length;
    for (let i = 0; i < n; i++) {
      const a = t * 1.6 + (i * 6.28) / Math.max(1, n);
      this.sword(
        x + Math.cos(a) * 44,
        y + Math.sin(a) * 21 - 25,
        a + 1.5,
        0.65,
      );
    }
  }
  wave(s) {
    const c = this.ctx;
    c.save();
    c.translate(s.x, s.y);
    c.rotate(s.angle + (s.returning ? Math.PI : 0));
    const r = s.radius;
    c.globalAlpha = Math.min(1, s.life * 3);
    c.shadowColor = s.returning ? "#b2b8e4" : "#a2e4cf";
    c.shadowBlur = 15;
    const grad = c.createLinearGradient(-45, 0, 19, 0);
    grad.addColorStop(0, "#b2e6d000");
    grad.addColorStop(1, s.returning ? "#cfcee5cc" : "#96d4becc");
    c.fillStyle = grad;
    c.beginPath();
    c.moveTo(-35, -r);
    c.quadraticCurveTo(45, 0, -35, r);
    c.quadraticCurveTo(5, 0, -35, -r);
    c.fill();
    c.strokeStyle = s.returning ? "#e9e5ff" : "#edfff2";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(-34, -r);
    c.quadraticCurveTo(45, 0, -34, r);
    c.stroke();
    c.restore();
  }
  effects() {
    const c = this.ctx,
      g = this.game;
    for (const f of g.effects) {
      const p = 1 - f.life / f.max;
      c.save();
      c.globalAlpha = Math.max(0, f.life / f.max);
      if (f.type === "ring")
        this.circle(f.x, f.y, f.r * (0.5 + p), null, f.color, 2);
      if (f.type === "lightning") {
        c.strokeStyle = f.color;
        c.lineWidth = 2.3;
        c.shadowColor = f.color;
        c.shadowBlur = 9;
        c.beginPath();
        c.moveTo(f.a.x, f.a.y);
        for (let i = 1; i <= 6; i++) {
          const t = i / 6;
          c.lineTo(
            f.a.x + (f.b.x - f.a.x) * t + (i % 2 ? 8 : -8),
            f.a.y + (f.b.y - f.a.y) * t,
          );
        }
        c.stroke();
      }
      if (f.type === "slash") {
        c.translate(f.x, f.y);
        c.rotate(f.angle);
        c.strokeStyle = "#e6fff1";
        c.lineWidth = 6;
        c.beginPath();
        c.arc(-7, 0, 65, -1.15, 1.15);
        c.stroke();
      }
      if (f.type === "focus") {
        this.circle(f.x, f.y, 14 + p * 18, null, C.gold, 1.5);
        this.line({ x: f.x - 5, y: f.y }, { x: f.x + 5, y: f.y }, C.gold, 1);
      }
      if (f.type === "ultimate") {
        for (let i = 0; i < 12; i++)
          this.sword(
            50 + p * 600 - i * 40,
            240 + (i % 5) * 70,
            -0.4,
            2.4,
            "#f5dfaa",
          );
        this.circle(95, 444, p * 650, null, "#e1be7a", 12 * (1 - p) + 1);
        this.text(
          "一 剑 破 境",
          216,
          330,
          31,
          "#566c4c",
          "center",
          "600",
          serif,
        );
      }
      c.restore();
    }
    for (const p of g.particles) {
      c.globalAlpha = Math.max(0, p.life / p.max);
      c.fillStyle = p.color;
      c.beginPath();
      c.ellipse(p.x, p.y, p.size, p.size * 0.5, p.life * 4, 0, 6.28);
      c.fill();
    }
    c.globalAlpha = 1;
    for (const d of g.drops) {
      c.save();
      c.translate(d.x, d.y);
      c.rotate(0.785);
      this.rect(-d.size / 2, -d.size / 2, d.size, d.size, 1, d.color);
      c.restore();
    }
    for (const t of g.texts) {
      c.globalAlpha = Math.min(1, t.life * 3);
      this.text(t.text, t.x, t.y, t.size, t.color, "center", "700");
    }
    c.globalAlpha = 1;
  }
  hud() {
    const g = this.game;
    this.rect(16, 18, 400, 87, 17, "#fffdf4eb", "#ffffff99");
    this.pill("青崖境", 30, 30, 65);
    this.text("试剑历练", 108, 43, 14, C.ink, "left", "600");
    this.text(
      `${Math.min(60, Math.floor(g.elapsed)).toString().padStart(2, "0")} / 60 息`,
      356,
      43,
      13,
      C.muted,
      "right",
    );
    this.icon("pause", 388, 44, 18, C.ink);
    this.buttons.push({
      id: "pause",
      x: 368,
      y: 22,
      w: 38,
      h: 42,
      action: () => g.pause(),
    });
    this.rect(30, 68, 284, 5, 3, "#e5eadf");
    this.rect(30, 68, Math.max(3, (284 * g.elapsed) / 60), 5, 3, C.jade);
    this.text("气血", 30, 88, 10, C.muted);
    this.rect(59, 84, 149, 5, 3, "#e7e9dd");
    this.rect(59, 84, Math.max(1, (149 * g.hp) / 100), 5, 3, "#b0bfa0");
    this.text(`${Math.ceil(g.hp)}`, 218, 87, 10, C.muted);
    this.text(`${REALMS[g.realm]}境`, 390, 86, 12, C.jade, "right", "600");
    this.text("斩妖", 31, 135, 11, C.muted);
    this.text(g.kills, 31, 163, 32, C.ink, "left", "600", serif);
    if (g.combo > 2) {
      this.text(`${g.combo} 连斩`, 398, 140, 17, C.gold, "right", "600", serif);
      this.text(
        g.combo >= 30 ? "势如破竹" : "剑意渐盛",
        398,
        164,
        10,
        C.muted,
        "right",
      );
    }
    if (g.bannerTime > 0) {
      this.ctx.globalAlpha = Math.min(1, g.bannerTime);
      this.rect(70, 199, 292, 37, 18, "#fff9e9d9");
      this.text(g.banner, 216, 218, 13, "#678272", "center", "500");
      this.ctx.globalAlpha = 1;
    }
    const boss = g.enemies.find((e) => e.boss);
    if (boss) {
      this.text("墨 魇", 216, 255, 14, "#786780", "center", "600");
      this.rect(124, 271, 184, 5, 3, "#c9c2cb");
      this.rect(
        124,
        271,
        Math.max(1, (184 * boss.hp) / boss.maxHP),
        5,
        3,
        "#9c85a4",
      );
    }
    this.bottom();
  }
  bottom() {
    const g = this.game,
      grad = this.ctx.createLinearGradient(0, 655, 0, 800);
    grad.addColorStop(0, "#f9f8ee00");
    grad.addColorStop(0.27, "#f9f8eef5");
    this.ctx.fillStyle = grad;
    this.ctx.fillRect(0, 655, W, 145);
    this.text("本命法宝", 25, 686, 11, C.muted);
    for (let i = 0; i < 3; i++) {
      const r = RELICS.find((r) => r.id === g.equipment[i]),
        x = 25 + i * 55;
      this.rect(
        x,
        704,
        45,
        45,
        11,
        r ? r.color + "17" : "#eef0e7",
        r ? r.color + "60" : "#dce2d5",
      );
      if (r) this.icon(r.icon, x + 22, 725, 24, r.color);
      else this.text("·", x + 22, 725, 19, "#bdc9bc", "center");
    }
    const ready = g.energy >= 100,
      x = 211,
      y = 700,
      w = 196;
    this.rect(x, y, w, 53, 14, ready ? "#d9b26f" : "#507f71");
    this.rect(
      x + 7,
      y + 46,
      ((w - 14) * g.energy) / 100,
      3,
      2,
      ready ? "#fff3c8" : "#a2c8af",
    );
    this.icon("sword", x + 24, y + 23, 23, ready ? "#6e542b" : "#dceee0");
    this.text(
      ready ? "一剑破境" : `剑意 ${Math.floor(g.energy)}%`,
      x + 112,
      y + 23,
      16,
      ready ? "#5f4b2a" : "#f1f7e8",
      "center",
      "600",
    );
    this.buttons.push({
      id: "cast",
      x,
      y,
      w,
      h: 53,
      action: () => g.cast(),
      disabled: !ready,
    });
    this.text(
      ready ? "点击释放 · 清场并提升境界" : "斩妖与炼化，皆可积攒剑意",
      x + w / 2,
      771,
      10,
      C.muted,
      "center",
    );
  }
  home() {
    const c = this.ctx,
      g = this.game;
    this.mountains();
    if (this.hero && this.hero.width) {
      c.save();
      this.rect(0, 0, W, 628, 0);
      c.clip();
      const scale = 628 / this.hero.height;
      c.drawImage(
        this.hero,
        (W - this.hero.width * scale) / 2 - 35,
        0,
        this.hero.width * scale,
        628,
      );
      c.restore();
    }
    const grad = c.createLinearGradient(0, 410, 0, 740);
    grad.addColorStop(0, "#f9f6e800");
    grad.addColorStop(0.58, "#f9f6e8f2");
    grad.addColorStop(1, "#f9f6e8");
    c.fillStyle = grad;
    c.fillRect(0, 410, W, 390);
    this.pill("原 创 修 仙 · 战 斗 试 玩", 104, 31, 224, "#5d8977");
    this.text("云岚剑记", 216, 111, 47, "#28584b", "center", "700", serif);
    this.text(
      "一 剑 横 山 海",
      216,
      157,
      14,
      "#718b78",
      "center",
      "400",
      serif,
    );
    this.rect(31, 515, 370, 82, 15, "#fffff3c9", "#ffffff99");
    this.pill("初入仙途", 46, 529, 76);
    this.text("青崖境 · 六十息试剑", 46, 566, 19, C.ink, "left", "600", serif);
    this.text("壹", 371, 558, 35, "#c9b78d", "right", "normal", serif);
    this.text(
      "斩妖爆法宝，破境斩群山",
      216,
      621,
      15,
      "#688374",
      "center",
      "400",
      serif,
    );
    this.button("start", "入 山 试 剑", 36, 650, 360, 59, () => g.start());
    this.icon("arrow", 356, 679, 22, "#e7f2df");
    this.text(
      "自动横推  /  法宝掉落  /  一剑破境",
      216,
      730,
      11,
      C.muted,
      "center",
    );
    this.text(
      g.save.runs
        ? `最高斩妖 ${g.save.best} · 已历练 ${g.save.runs} 次`
        : "无需下载，即刻入山",
      216,
      762,
      11,
      "#98a28f",
      "center",
    );
    this.buttons.push({
      id: "help",
      x: 368,
      y: 179,
      w: 45,
      h: 45,
      action: () => this.openHelp(),
    });
    this.circle(391, 202, 15, "#fff9e3b0");
    this.text("?", 391, 202, 15, C.jade, "center");
  }
  veil() {
    this.ctx.fillStyle = "#173e3966";
    this.ctx.fillRect(0, 0, W, H);
  }
  loot() {
    const g = this.game,
      r = g.pending;
    if (!r) return;
    this.veil();
    this.rect(28, 151, 376, 495, 25, "#fcf9ef", "#ffffff");
    this.text("机 缘 已 至", 216, 188, 13, C.muted, "center", "500");
    this.text("斩妖得灵宝", 216, 227, 29, C.ink, "center", "600", serif);
    this.circle(216, 318, 57, r.color + "0c");
    this.circle(216, 318, 44, null, r.color + "40");
    this.icon(r.icon, 216, 318, 60, r.color);
    this.pill(r.rarity, 277, 273, 53, r.color);
    this.text(r.name, 216, 399, 25, C.ink, "center", "600", serif);
    this.text(r.effect, 216, 436, 15, r.color, "center", "600");
    (r.desc.match(/.{1,20}/g) || []).forEach((t, i) =>
      this.text(t, 216, 470 + i * 24, 12, C.muted, "center"),
    );
    this.button("equip", "佩戴 · 改变剑招", 51, 533, 330, 49, () =>
      g.takeLoot(true),
    );
    this.button(
      "refine",
      "炼化 · 剑意 +48 / 伤害 +18%",
      51,
      592,
      330,
      36,
      () => g.takeLoot(false),
      "secondary",
    );
    this.text("此刻时间暂停，选好再战", 216, 676, 11, "#f9f4df", "center");
  }
  paused() {
    const g = this.game;
    this.veil();
    this.rect(36, 225, 360, 345, 24, "#fcf9ef");
    this.text("暂歇片刻", 216, 271, 28, C.ink, "center", "600", serif);
    this.text("山风不急，仙途还长", 216, 313, 13, C.muted, "center");
    this.button("resume", "继续试剑", 61, 352, 310, 49, () => g.pause());
    this.button(
      "sound",
      `音效：${g.save.sound ? "开" : "关"}`,
      61,
      414,
      148,
      41,
      () => {
        g.save.sound = !g.save.sound;
        g.emit("save");
      },
      "secondary",
    );
    this.button(
      "shake",
      `震屏：${g.save.shake ? "开" : "关"}`,
      222,
      414,
      149,
      41,
      () => {
        g.save.shake = !g.save.shake;
        g.emit("save");
      },
      "secondary",
    );
    this.button(
      "home",
      "返回山门",
      61,
      481,
      310,
      41,
      () => {
        g.mode = "home";
      },
      "secondary",
    );
  }
  result() {
    const g = this.game;
    this.veil();
    this.rect(30, 143, 372, 520, 25, "#fcf9ef");
    this.pill(g.hp > 0 ? "六十息 · 试剑完成" : "胜败乃修行常事", 121, 166, 190);
    this.text(
      g.hp > 0 ? "剑起青崖" : "仙途未尽",
      216,
      223,
      35,
      C.ink,
      "center",
      "600",
      serif,
    );
    this.text(g.kills, 216, 303, 70, C.jade, "center", "500", serif);
    this.text("此行斩妖", 216, 355, 13, C.muted, "center");
    this.line({ x: 67, y: 386 }, { x: 365, y: 386 }, "#e2e6d9");
    [
      ["最高连斩", g.bestCombo],
      ["破境次数", g.castCount],
      ["本命法宝", g.equipment.length],
    ].forEach(([t, v], i) => {
      this.text(v, 107 + i * 110, 422, 24, C.ink, "center", "600", serif);
      this.text(t, 107 + i * 110, 453, 10, C.muted, "center");
    });
    this.pill(
      g.bossSlain ? "墨魇已斩 · 仙途初成" : "墨魇未伏 · 下次更早破境",
      66,
      483,
      300,
      g.bossSlain ? C.gold : C.muted,
    );
    this.button("replay", "再 闯 一 次", 55, 539, 322, 49, () => g.start());
    this.button(
      "back",
      "回到山门",
      55,
      601,
      322,
      36,
      () => {
        g.mode = "home";
      },
      "secondary",
    );
    this.text(
      "战斗切片 · 最高斩妖保存在本机",
      216,
      696,
      10,
      "#fff7e1",
      "center",
    );
  }
  guide() {
    this.veil();
    this.rect(28, 138, 376, 533, 24, "#fcf9ef");
    this.text("试剑小笺", 216, 185, 28, C.ink, "center", "600", serif);
    [
      [
        "一 · 自动御剑",
        "无需走位，剑气自动追向妖群。",
        "点击战场可短暂集中剑气方向。",
      ],
      [
        "二 · 斩妖得宝",
        "八、二十二、三十七息出现法宝。",
        "佩戴改变打法，炼化积攒破境剑意。",
      ],
      [
        "三 · 一剑破境",
        "剑意满后点击底部金色按钮。",
        "清斩群妖、恢复气血，并提升境界。",
      ],
      [
        "四 · 六十息历练",
        "墨魇会在四十四息现身。",
        "试试更早成型，带着破境迎战。",
      ],
    ].forEach((a, i) => {
      const y = 243 + i * 84;
      this.text(a[0], 55, y, 16, C.jade, "left", "600", serif);
      this.text(a[1], 55, y + 28, 11, C.muted);
      this.text(a[2], 55, y + 47, 11, C.muted);
    });
    this.button("close", "知 道 了", 54, 607, 324, 43, () => {
      this.closeHelp();
    });
  }
  draw() {
    const c = this.ctx,
      g = this.game;
    this.buttons = [];
    c.save();
    c.clearRect(0, 0, W, H);
    if (g.mode === "home") this.home();
    else {
      this.mountains();
      c.save();
      if (g.shake > 0 && g.save.shake)
        c.translate(
          Math.sin(g.time * 157) * g.shake * 5,
          Math.cos(g.time * 137) * g.shake * 4,
        );
      [...g.enemies].sort((a, b) => a.y - b.y).forEach((e) => this.demon(e));
      this.cultivator();
      for (const s of g.waves) this.wave(s);
      this.effects();
      c.restore();
      this.hud();
      if (["loot", "paused", "result"].includes(g.mode)) {
        this.buttons = [];
        if (g.mode === "loot") this.loot();
        if (g.mode === "paused") this.paused();
        if (g.mode === "result") this.result();
      }
    }
    if (this.help) {
      this.buttons = [];
      this.guide();
    }
    c.restore();
  }
  hit(x, y) {
    return [...this.buttons]
      .reverse()
      .find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  }
  click(x, y) {
    const b = this.hit(x, y);
    if (this.help && b?.id !== "close") return;
    if (b) {
      if (!b.disabled) b.action();
      return;
    }
    if (this.game.mode === "playing") this.game.focusAt(x, y);
  }
}
