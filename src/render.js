import { W, H, REALMS, RELICS } from "./engine.js";
import { project, GROUND } from "./space.js";

const C = {
  ink: "#f3ead4",
  muted: "#b0bdb1",
  jade: "#7ce1bf",
  gold: "#e4c281",
  panel: "#102d29ed",
};
const sans = '"PingFang SC", "Microsoft YaHei", "Yunlan Sans", sans-serif';
const serif = '"Songti SC", "Noto Serif CJK SC", "Yunlan Sans", serif';

export class View {
  constructor(canvas, game, assets = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.game = game;
    this.assets = assets || {};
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
  ready() {
    return [this.assets.arena, this.assets.actors].every(
      (a) => a?.width > 0 && a.complete !== false,
    );
  }
  rect(x, y, w, h, r = 10, fill = C.panel, stroke) {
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
    c.arc(x, y, r, 0, Math.PI * 2);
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
  ellipse(x, y, rx, ry, fill, stroke, width = 1) {
    const c = this.ctx;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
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
    this.rect(x, y, w, 23, 5, "#142e2acc", color + "55");
    this.text(t, x + w / 2, y + 12, 10, color, "center", "500");
  }
  button(id, label, x, y, w, h, action, kind = "primary", disabled = false) {
    const c = this.ctx,
      primary = kind === "primary";
    const grad = c.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(
      0,
      disabled ? "#4b6055" : primary ? "#ebd49e" : "#284c43",
    );
    grad.addColorStop(
      1,
      disabled ? "#35493f" : primary ? "#bd9353" : "#153c33",
    );
    this.rect(x, y + 3, w, h, 9, "#071d1b99");
    this.rect(x, y, w, h, 9, grad, primary ? "#ffe8b8" : "#77938177");
    this.rect(
      x + 4,
      y + 4,
      w - 8,
      h - 8,
      6,
      null,
      primary ? "#fff1c533" : "#a9c4ac11",
    );
    if (this.hover === id && !disabled) this.rect(x, y, w, h, 9, "#ffffff15");
    this.text(
      label,
      x + w / 2,
      y + h / 2,
      15,
      disabled ? "#b5bcb0" : primary ? "#3d341d" : C.ink,
      "center",
      "600",
    );
    this.buttons.push({ id, x, y, w, h, action, disabled });
  }
  icon(name, x, y, size = 24, color = C.gold) {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.scale(size / 28, size / 28);
    c.strokeStyle = color;
    c.lineWidth = 1.8;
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
      c.moveTo(-4, -7);
      c.lineTo(-4, 7);
      c.moveTo(4, -7);
      c.lineTo(4, 7);
    } else {
      c.arc(0, 0, 10, 0, 6.283);
      c.moveTo(0, -5);
      c.lineTo(0, 1);
      c.moveTo(0, 6);
      c.lineTo(0, 6.4);
    }
    c.stroke();
    c.restore();
  }
  backdrop() {
    const c = this.ctx;
    c.fillStyle = "#193b32";
    c.fillRect(0, 0, W, H);
    if (this.assets.arena?.width)
      c.drawImage(this.assets.arena, -28, 0, W + 56, H);
    // Edge falloff leaves the ground legible, unlike a flat opaque HUD sheet.
    const shade = c.createRadialGradient(216, 405, 90, 216, 405, 430);
    shade.addColorStop(0, "#061b1500");
    shade.addColorStop(1, "#041e2377");
    c.fillStyle = shade;
    c.fillRect(0, 0, W, H);
  }
  ambient() {
    const c = this.ctx,
      t = this.game.time;
    for (let i = 0; i < 15; i++) {
      const x = (i * 91 + Math.sin(t * 0.25 + i) * 18) % 432;
      const y = (i * 63 + t * (4 + (i % 3))) % 730;
      c.globalAlpha = 0.35 + Math.sin(t * 1.5 + i) * 0.2;
      this.ellipse(x, y, 1.2, 1.8, "#fce5a2");
    }
    for (let i = 0; i < 7; i++) {
      const x = ((i * 97 + t * 13) % 500) - 30,
        y = (i * 87 + t * 19) % 700;
      c.save();
      c.translate(x, y);
      c.rotate(t + i);
      c.globalAlpha = 0.55;
      this.ellipse(0, 0, 3, 1.5, "#efb88c");
      c.restore();
    }
    c.globalAlpha = 1;
  }
  sprite(index, x, y, height, flip = false, alpha = 1, squash = 1) {
    const img = this.assets.actors;
    if (!img?.width) return;
    const c = this.ctx,
      w = height * 0.8;
    c.save();
    c.translate(x, y);
    c.scale(flip ? -1 : 1, squash);
    c.globalAlpha *= alpha;
    c.drawImage(
      img,
      (index % 4) * 256,
      Math.floor(index / 4) * 320,
      256,
      320,
      -w / 2,
      (-height * 300) / 320,
      w,
      height,
    );
    c.restore();
  }
  shadow(x, y, rx = 19, alpha = 0.3) {
    const c = this.ctx;
    c.save();
    c.translate(x + 3, y + 1);
    c.scale(1, 0.37);
    const shade = c.createRadialGradient(0, 0, 1, 0, 0, rx);
    shade.addColorStop(0, `rgba(7,23,26,${alpha})`);
    shade.addColorStop(1, "#07171a00");
    this.circle(0, 0, rx, shade);
    c.restore();
  }
  sword(x, y, angle, scale = 1, color = "#b3ffdd") {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(scale, scale);
    c.shadowColor = color;
    c.shadowBlur = 6;
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(25, 0);
    c.lineTo(12, -3);
    c.lineTo(-13, -2);
    c.lineTo(-13, 2);
    c.lineTo(12, 3);
    c.closePath();
    c.fill();
    this.line({ x: -14, y: -6 }, { x: -14, y: 6 }, "#f7d58d", 2);
    this.line({ x: -14, y: 0 }, { x: -23, y: 0 }, "#6b8971", 3);
    c.restore();
  }
  actor(e) {
    const c = this.ctx,
      p = project(e.x, e.y),
      dying = e.life !== undefined;
    const opacity = dying
      ? Math.max(0, e.life / e.max)
      : Math.min(1, e.age * 4);
    const size = e.boss ? 126 : e.tough ? 91 : e.skin === 5 ? 57 : 65;
    const bob =
      Math.sin(e.phase * (e.skin === 5 ? 2 : 3)) * (e.skin === 5 ? 5 : 2);
    this.shadow(p.x, p.y, size * 0.25, opacity * 0.4);
    if (e.boss) this.ellipse(p.x, p.y, 46, 23, "#a979c71a", "#dec3eb99", 1.5);
    const index = e.boss ? 7 : e.tough ? 6 : e.skin;
    this.sprite(
      index,
      p.x,
      p.y - bob - (dying ? (1 - opacity) * 15 : 0),
      size * (dying ? 0.8 + opacity * 0.2 : 1),
      e.x < 0,
      opacity,
      1 + Math.sin(e.phase * 7) * 0.018,
    );
    if (e.flash > 0) {
      c.save();
      c.globalCompositeOperation = "lighter";
      this.sprite(index, p.x, p.y - bob, size, e.x < 0, e.flash * 3);
      c.restore();
    }
    if (!dying && e.hp < e.maxHP && !e.boss) {
      this.rect(p.x - 15, p.y - size + 5, 30, 3, 1, "#18372cd9");
      this.rect(
        p.x - 15,
        p.y - size + 5,
        Math.max(0, e.hp / e.maxHP) * 30,
        3,
        1,
        "#e1ae72",
      );
    }
  }
  hero(home = false) {
    const g = this.game,
      p = project(0, 0),
      t = g.time;
    const x = p.x,
      y = home ? 451 : p.y;
    const scale = home ? 1.8 : 1;
    this.shadow(x, y + 2, 24 * scale, 0.65);
    this.ellipse(x, y, 34 * scale, 17 * scale, "#8affcf0b", "#d5f6c57a", 1);
    this.ellipse(x, y, 39 * scale, 20 * scale, null, "#b7f0bf44");
    let pose = home
      ? 0
      : g.attackAnim > 0.18
        ? 1
        : g.attackAnim > 0.03
          ? 3
          : Math.sin(g.facing) < -0.35
            ? 2
            : 0;
    const flip =
      !home && (pose === 3 ? Math.cos(g.facing) >= 0 : Math.cos(g.facing) < 0);
    this.sprite(pose, x, y - 3 - Math.sin(t * 2.4) * 1.5, 105 * scale, flip);
    const n = home ? 3 : g.equipment.length;
    for (let i = 0; i < n; i++) {
      const a = t * 1.8 + (i * Math.PI * 2) / n;
      this.sword(
        x + Math.cos(a) * 42 * scale,
        y - 36 * scale + Math.sin(a) * 23 * scale,
        a + Math.PI / 2,
        0.48 * scale,
      );
    }
    if (!home) {
      this.rect(x - 19, y + 8, 38, 4, 2, "#071e25aa");
      this.rect(x - 19, y + 8, (38 * g.hp) / 100, 4, 2, "#8be5b6");
    }
  }
  wave(s) {
    const c = this.ctx,
      p = project(s.x, s.y, 18);
    c.save();
    c.translate(p.x, p.y);
    c.scale(GROUND.sx, GROUND.sy);
    c.rotate(s.angle);
    c.globalAlpha = Math.min(0.85, s.life * 4);
    const color = s.returning ? "#d9c1ff" : "#b1ffda";
    c.shadowColor = color;
    c.shadowBlur = 12;
    const fill = c.createLinearGradient(-45, 0, 25, 0);
    fill.addColorStop(0, s.returning ? "#aa91f000" : "#43e4b000");
    fill.addColorStop(1, color + "aa");
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(-32, -s.radius);
    c.quadraticCurveTo(50, 0, -32, s.radius);
    c.quadraticCurveTo(10, 0, -32, -s.radius);
    c.fill();
    c.beginPath();
    c.moveTo(-32, -s.radius);
    c.quadraticCurveTo(50, 0, -32, s.radius);
    c.strokeStyle = "#f3fff2";
    c.lineWidth = 3;
    c.stroke();
    this.sword(-7, 0, 0, 0.7, color);
    c.restore();
  }
  effects() {
    const c = this.ctx,
      g = this.game;
    for (const f of g.effects) {
      const p = 1 - f.life / f.max,
        a = project(f.x || 0, f.y || 0, 6);
      c.save();
      c.globalAlpha = Math.max(0, 1 - p);
      if (f.type === "ring")
        this.ellipse(
          a.x,
          a.y,
          f.r * (1 + p) * 0.78,
          f.r * (0.6 + p) * 0.4,
          null,
          f.color,
          2,
        );
      if (f.type === "lightning") {
        const from = project(f.a.x, f.a.y, 32),
          to = project(f.b.x, f.b.y, 29);
        c.shadowColor = "#cfb8ff";
        c.shadowBlur = 12;
        c.beginPath();
        c.moveTo(from.x, from.y);
        for (let i = 1; i <= 7; i++)
          c.lineTo(
            from.x + ((to.x - from.x) * i) / 7 + (i % 2 ? 6 : -6),
            from.y + ((to.y - from.y) * i) / 7,
          );
        c.strokeStyle = "#c7a3ff";
        c.lineWidth = 5;
        c.stroke();
        c.strokeStyle = "#fff5ff";
        c.lineWidth = 1.8;
        c.stroke();
        this.ellipse(
          to.x,
          to.y + 27,
          14 + p * 20,
          7 + p * 10,
          null,
          "#e4c4ff",
          2,
        );
      }
      if (f.type === "slash") {
        c.translate(a.x, a.y - 22);
        c.scale(0.78, 0.58);
        c.rotate(f.angle);
        c.shadowColor = "#a1ffdb";
        c.shadowBlur = 12;
        c.beginPath();
        c.arc(0, 0, 62 + p * 23, -1.2, 1.2);
        c.strokeStyle = "#efffe3";
        c.lineWidth = 5 * (1 - p) + 1;
        c.stroke();
      }
      if (f.type === "focus") {
        this.ellipse(a.x, a.y, 18 + p * 18, 10 + p * 10, null, C.gold, 2);
        this.line({ x: a.x - 7, y: a.y }, { x: a.x + 7, y: a.y }, C.gold, 1.5);
      }
      if (f.type === "ultimate") {
        this.ellipse(
          GROUND.x,
          GROUND.y,
          p * 550,
          p * 355,
          null,
          "#fff0c3",
          11 * (1 - p) + 1,
        );
        this.ellipse(GROUND.x, GROUND.y, p * 460, p * 295, null, "#91f5d6", 3);
        for (let i = 0; i < 12; i++) {
          const angle = (i * Math.PI) / 6;
          const pos = project(
            Math.cos(angle) * p * 500,
            Math.sin(angle) * p * 500,
            35,
          );
          this.sword(
            pos.x,
            pos.y,
            Math.atan2(Math.sin(angle) * 0.58, Math.cos(angle) * 0.78),
            1.6,
            "#ffe5a4",
          );
        }
        c.shadowColor = "#132a20";
        c.shadowBlur = 8;
        this.text(
          "一 剑 破 境",
          216,
          298 - p * 15,
          32,
          "#fff3c5",
          "center",
          "700",
          serif,
        );
      }
      c.restore();
    }
    c.save();
    for (const p of g.particles) {
      const a = project(p.x, p.y, (1 - p.life / p.max) * 16);
      c.globalAlpha = Math.max(0, p.life / p.max);
      this.ellipse(a.x, a.y, p.size * 0.65, p.size * 0.4, p.color);
    }
    for (const d of g.drops) {
      const a = project(d.x, d.y, Math.sin(d.life * 4) * 12);
      c.globalAlpha = Math.min(1, d.life * 3);
      c.shadowColor = d.color;
      c.shadowBlur = 5;
      c.save();
      c.translate(a.x, a.y);
      c.rotate(Math.PI / 4);
      this.rect(-d.size / 2, -d.size / 2, d.size, d.size, 1, d.color);
      c.restore();
    }
    c.shadowBlur = 3;
    c.shadowColor = "#162b20";
    for (const t of g.texts) {
      const a = project(t.x, t.y, 45 + (1 - t.life / 0.55) * 15);
      c.globalAlpha = Math.min(1, t.life * 5);
      this.text(t.text, a.x, a.y, t.size, t.color, "center", "700");
    }
    c.restore();
  }
  battlefield() {
    const c = this.ctx,
      g = this.game;
    c.save();
    if (g.shake > 0 && g.save.shake)
      c.translate(
        Math.sin(g.time * 157) * g.shake * 5,
        Math.cos(g.time * 137) * g.shake * 4,
      );
    this.backdrop();
    // Draw all actors, including the player, in a single ground-depth pass.
    const actors = [...g.enemies, ...g.corpses, { player: true, y: 0 }].sort(
      (a, b) => a.y - b.y,
    );
    for (const e of actors) e.player ? this.hero() : this.actor(e);
    for (const w of g.waves) this.wave(w);
    this.effects();
    this.ambient();
    if (g.flash > 0) {
      c.fillStyle = `rgba(255,237,173,${g.flash * 0.85})`;
      c.fillRect(0, 0, W, H);
    }
    c.restore();
  }
  hud() {
    const g = this.game;
    this.rect(12, 16, 408, 83, 12, "#112e29e8", "#cfbd7a66");
    this.pill("青 崖 境", 24, 27, 72, C.gold);
    this.text("试剑历练", 108, 40, 15, C.ink, "left", "600", serif);
    this.text(
      `${Math.floor(g.elapsed).toString().padStart(2, "0")} / 60 息`,
      357,
      40,
      12,
      C.gold,
      "right",
    );
    this.icon("pause", 391, 40, 20);
    this.buttons.push({
      id: "pause",
      x: 370,
      y: 20,
      w: 42,
      h: 37,
      action: () => g.pause(),
    });
    this.rect(24, 58, 384, 3, 1, "#96bba52a");
    this.rect(24, 58, Math.max(1, (384 * g.elapsed) / 60), 3, 1, C.gold);
    this.text("气血", 25, 79, 10, C.muted);
    this.rect(58, 76, 125, 5, 2, "#061f1f");
    this.rect(58, 76, (125 * g.hp) / 100, 5, 2, "#7dce9c");
    this.text(Math.ceil(g.hp), 192, 79, 10, "#b6d9b6");
    this.text(`${REALMS[g.realm]}境`, 359, 79, 12, C.gold, "right");
    this.circle(391, 79, 10, "#77978722", "#96bda955");
    this.text("?", 391, 79, 12, C.ink, "center");
    this.buttons.push({
      id: "help",
      x: 373,
      y: 62,
      w: 35,
      h: 33,
      action: () => this.openHelp(),
    });
    this.rect(16, 115, 86, 61, 9, "#102e29ad", "#d2c08d22");
    this.text("斩 妖", 29, 131, 10, "#c6ccb4");
    this.text(g.kills, 29, 156, 28, C.ink, "left", "600", serif);
    if (g.combo > 2) {
      this.ctx.save();
      this.ctx.shadowColor = "#192b22";
      this.ctx.shadowBlur = 6;
      this.text(
        `${g.combo} 连斩`,
        407,
        132,
        23,
        "#ffe4a7",
        "right",
        "700",
        serif,
      );
      this.text(
        g.combo >= 30 ? "势 如 破 竹" : "剑 意 渐 盛",
        407,
        159,
        10,
        C.ink,
        "right",
      );
      this.ctx.restore();
    }
    if (g.bannerTime > 0) {
      this.ctx.globalAlpha = Math.min(1, g.bannerTime);
      this.rect(72, 187, 288, 31, 4, "#173c32d6", "#dbbd7755");
      this.text(g.banner, 216, 203, 12, "#f3dfaa", "center");
      this.ctx.globalAlpha = 1;
    }
    const boss = g.enemies.find((e) => e.boss && !e.dead);
    if (boss) {
      this.rect(91, 229, 250, 40, 7, "#241d33dc", "#c8afd255");
      this.text("墨 魇 · 妖 将", 216, 241, 11, "#f1def3", "center", "600");
      this.rect(105, 255, 222, 4, 2, "#0c1020");
      this.rect(
        105,
        255,
        Math.max(1, (222 * boss.hp) / boss.maxHP),
        4,
        2,
        "#c996ce",
      );
    }
    this.bottom();
  }
  bottom() {
    const g = this.game,
      c = this.ctx,
      grad = c.createLinearGradient(0, 654, 0, 800);
    grad.addColorStop(0, "#081d2000");
    grad.addColorStop(0.45, "#0b2526dd");
    grad.addColorStop(1, "#081d24ff");
    c.fillStyle = grad;
    c.fillRect(0, 654, W, 146);
    this.text("本 命 法 宝", 22, 686, 10, "#b9c9b3");
    for (let i = 0; i < 3; i++) {
      const r = RELICS.find((r) => r.id === g.equipment[i]),
        x = 22 + i * 54;
      this.rect(
        x,
        703,
        44,
        46,
        7,
        r ? "#24493d" : "#0b2627bb",
        r ? "#d7bd78aa" : "#78998455",
      );
      if (r) {
        this.icon(r.icon, x + 22, 724, 25, i === 1 ? "#e0c6ff" : C.gold);
        this.circle(x + 37, 707, 2, C.gold);
      } else this.text("·", x + 22, 725, 20, "#7d9788", "center");
    }
    this.text(
      g.equipment.length ? `${g.equipment.length} 件已佩戴` : "斩妖可获法宝",
      95,
      767,
      10,
      "#91aa97",
      "center",
    );
    const ready = g.energy >= 100;
    if (ready) {
      c.save();
      c.globalAlpha = 0.4 + Math.sin(g.time * 5) * 0.2;
      c.shadowColor = "#f6d78c";
      c.shadowBlur = 17;
      this.rect(209, 700, 201, 57, 10, null, "#ffe3a4");
      c.restore();
    }
    this.button(
      "cast",
      ready ? "一 剑 破 境" : `剑意 ${Math.floor(g.energy)}%`,
      211,
      702,
      196,
      53,
      () => g.cast(),
      ready ? "primary" : "secondary",
    );
    this.buttons.at(-1).disabled = !ready;
    this.rect(219, 747, 180, 3, 1, "#122c2a");
    this.rect(
      219,
      747,
      (180 * g.energy) / 100,
      3,
      1,
      ready ? "#fff2c3" : "#8cd8aa",
    );
    this.text(
      ready ? "点击清场 · 踏入下一境" : "斩妖 / 炼化 · 积攒剑意",
      309,
      773,
      10,
      ready ? "#f5daa4" : "#9aafa0",
      "center",
    );
  }
  home() {
    const c = this.ctx,
      g = this.game;
    this.backdrop();
    const grad = c.createLinearGradient(0, 0, 0, 800);
    grad.addColorStop(0, "#09232de8");
    grad.addColorStop(0.34, "#0c302c66");
    grad.addColorStop(0.58, "#142f1600");
    grad.addColorStop(0.8, "#08272de6");
    grad.addColorStop(1, "#07212aff");
    c.fillStyle = grad;
    c.fillRect(0, 0, W, H);
    this.pill("卷 一  ·  青 崖 试 剑", 129, 41, 174, C.gold);
    c.save();
    c.shadowColor = "#051b22";
    c.shadowBlur = 9;
    this.text("云岚剑记", 216, 142, 49, "#fff1c9", "center", "700", serif);
    this.text(
      "一 剑 横 山 海",
      216,
      192,
      15,
      "#ded1aa",
      "center",
      "400",
      serif,
    );
    c.restore();
    this.line({ x: 131, y: 224 }, { x: 301, y: 224 }, "#ddca8344");
    this.hero(true);
    this.ambient();
    this.text(
      "青崖古庭 · 六十息历练",
      216,
      548,
      21,
      C.ink,
      "center",
      "600",
      serif,
    );
    this.text(
      "群妖围境，剑落成潮",
      216,
      583,
      13,
      "#c0cbb0",
      "center",
      "400",
      serif,
    );
    this.button(
      "start",
      this.ready() ? "入 山 试 剑" : "秘 境 载 入 中…",
      36,
      650,
      360,
      59,
      () => g.start(),
      "primary",
      !this.ready(),
    );
    this.text(
      "自动御剑  /  法宝机缘  /  一剑破境",
      216,
      735,
      11,
      "#a7b9a7",
      "center",
    );
    this.text(
      g.save.runs
        ? `最高斩妖 ${g.save.best} · 已历练 ${g.save.runs} 次`
        : "点击入山，即刻试剑",
      216,
      770,
      10,
      "#7e9f95",
      "center",
    );
    this.circle(389, 49, 15, "#092d2a99", "#d0bb7a77");
    this.text("?", 389, 49, 15, C.gold, "center");
    this.buttons.push({
      id: "help",
      x: 369,
      y: 29,
      w: 40,
      h: 40,
      action: () => this.openHelp(),
    });
    if (this.assets.error)
      this.text("素材载入失败，请刷新重试", 216, 621, 12, "#ffcb9e", "center");
  }
  veil() {
    this.ctx.fillStyle = "#061b22bf";
    this.ctx.fillRect(0, 0, W, H);
  }
  panel(x, y, w, h) {
    this.rect(x, y + 6, w, h, 17, "#061a2199");
    this.rect(x, y, w, h, 17, "#112f2bf7", "#c8af7366");
    this.rect(x + 6, y + 6, w - 12, h - 12, 12, null, "#bdd0aa15");
    this.line({ x: x + 28, y: y + 17 }, { x: x + 82, y: y + 17 }, "#ddc18a66");
    this.line(
      { x: x + w - 28, y: y + 17 },
      { x: x + w - 82, y: y + 17 },
      "#ddc18a66",
    );
  }
  loot() {
    const g = this.game,
      r = g.pending;
    if (!r) return;
    this.veil();
    this.panel(28, 151, 376, 495);
    this.text("机 缘 已 至", 216, 188, 12, C.gold, "center");
    this.text("斩妖得灵宝", 216, 228, 29, C.ink, "center", "600", serif);
    this.circle(216, 321, 61, "#e6d6a00a", "#dec48a33");
    this.circle(216, 321, 47, "#85b9a10b", "#cbb27677");
    this.ctx.save();
    this.ctx.shadowColor = "#d5e9bb";
    this.ctx.shadowBlur = 17;
    this.icon(r.icon, 216, 321, 66, r.id === "thunder" ? "#d9beff" : "#ecdfb2");
    this.ctx.restore();
    this.pill(r.rarity, 279, 277, 52, C.gold);
    this.text(r.name, 216, 399, 25, C.ink, "center", "600", serif);
    this.text(r.effect, 216, 437, 15, C.jade, "center", "600");
    (r.desc.match(/.{1,20}/g) || []).forEach((t, i) =>
      this.text(t, 216, 470 + i * 23, 12, C.muted, "center"),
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
    this.text("此刻时间暂停，选好再战", 216, 677, 11, "#d4d6bc", "center");
  }
  paused() {
    const g = this.game;
    this.veil();
    this.panel(36, 225, 360, 345);
    this.text("暂歇片刻", 216, 272, 28, C.ink, "center", "600", serif);
    this.text("山风不急，仙途还长", 216, 314, 13, C.muted, "center");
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
    this.panel(30, 143, 372, 520);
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
    this.text(g.kills, 216, 303, 70, C.gold, "center", "500", serif);
    this.text("此行斩妖", 216, 355, 13, C.muted, "center");
    this.line({ x: 67, y: 386 }, { x: 365, y: 386 }, "#b3ba8b33");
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
    this.text("最高斩妖保存在本机", 216, 695, 10, C.muted, "center");
  }
  guide() {
    this.veil();
    this.panel(28, 138, 376, 533);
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
      this.text(a[0], 55, y, 16, C.gold, "left", "600", serif);
      this.text(a[1], 55, y + 28, 11, C.muted);
      this.text(a[2], 55, y + 47, 11, C.muted);
    });
    this.button("close", "知 道 了", 54, 607, 324, 43, () => this.closeHelp());
  }
  draw() {
    const c = this.ctx,
      g = this.game;
    this.buttons = [];
    c.save();
    c.clearRect(0, 0, W, H);
    if (g.mode === "home") this.home();
    else {
      this.battlefield();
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
