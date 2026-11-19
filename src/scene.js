import { Painter, C } from "./ui.js";
import { drawPet } from "./pet-art.js";
import { ARTIFACTS } from "./growth.js";
import { mountedFlight, drawFlight } from "./flight-art.js";
import { TITLES } from "./late-content.js";
import { W, H, REALMS, CLASSES } from "./content.js";
import { QUALITY, GEM_TYPES } from "./equipment.js";
import { project, unproject, GROUND } from "./space.js";
import { range, clamp } from "./world.js";
const TAU = Math.PI * 2;
export class Scene extends Painter {
  pos(x, y, z = 0) {
    return project(x, y, z, this.game.camera);
  }
  screenToWorld(x, y) {
    return unproject(x, y, this.game.camera);
  }
  shadow(x, y, rx, alpha = 0.4) {
    this.ellipse(x, y, rx, rx * 0.38, `rgba(7,24,23,${alpha})`);
  }
  ground() {
    const c = this.ctx,
      g = this.game,
      img = this.assets.terrain,
      region = g.stage.region,
      tile = 256,
      tx = g.region.terrain;
    const startX = Math.floor((g.camera.x - 350) / tile),
      endX = Math.ceil((g.camera.x + 350) / tile),
      startY = Math.floor((g.camera.y - 580) / tile),
      endY = Math.ceil((g.camera.y + 670) / tile);
    c.fillStyle = "#52715f";
    c.fillRect(0, 0, W, H);
    if (img?.width)
      for (let x = startX; x <= endX; x++)
        for (let y = startY; y <= endY; y++) {
          const p = this.pos(x * tile, y * tile);
          c.drawImage(
            img,
            (tx % 2) * 512,
            Math.floor(tx / 2) * 512,
            512,
            512,
            p.x,
            p.y,
            tile * GROUND.sx + 1,
            tile * GROUND.sy + 1,
          );
        }
    c.save();
    c.translate(
      GROUND.x - g.camera.x * GROUND.sx,
      GROUND.y - g.camera.y * GROUND.sy,
    );
    c.scale(GROUND.sx, GROUND.sy);
    const layout = g.world.layout;
    const road = (points, width, color) => {
      c.beginPath();
      points.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
      c.lineWidth = width;
      c.lineCap = "round";
      c.lineJoin = "round";
      c.strokeStyle = color;
      c.stroke();
    };
    if (layout.islands) {
      c.fillStyle = "#354b65bd";
      c.fillRect(-2500, -2500, 5000, 5000);
      for (const p of layout.islands) {
        c.beginPath();
        c.arc(p.x, p.y + 24, p.r, 0, TAU);
        c.fillStyle = "#405b7199";
        c.fill();
        c.beginPath();
        c.arc(p.x, p.y, p.r, 0, TAU);
        c.fillStyle = "#829383";
        c.fill();
        c.strokeStyle = "#d3d3a4";
        c.lineWidth = 8;
        c.stroke();
      }
      road(layout.road, 155, "#b1ab89");
      road(layout.road, 130, "#cbcaab");
    } else {
      if (g.stage.region === 1 && !g.inCamp) {
        const stream = [];
        for (let y = -1600; y <= 1600; y += 40)
          stream.push({ x: Math.sin(y / 500) * 160, y });
        road(stream, 260, "#65a0a7");
        road(stream, 150, "#87bdc055");
        for (const y of [-900, -100, 700]) {
          c.fillStyle = "#baab80";
          c.fillRect(-285, y - 80, 570, 160);
          c.strokeStyle = "#e4cba2";
          c.lineWidth = 8;
          c.strokeRect(-285, y - 80, 570, 160);
        }
      }
      if (g.stage.region === 5 && !g.inCamp) {
        c.beginPath();
        c.arc(0, 0, 1180, 0, TAU);
        c.fillStyle = g.mission.time % 24 < 12 ? "#5b95acaa" : "#9cb9b866";
        c.fill();
        for (let r = 300; r < 1100; r += 250) {
          c.beginPath();
          c.arc(0, 0, r + Math.sin(g.visualTime) * 12, 0, TAU);
          c.strokeStyle = "#d0eee344";
          c.lineWidth = 3;
          c.stroke();
        }
      }
      road(
        layout.road,
        160,
        [
          "#aaa68caa",
          "#99a977aa",
          "#b4c8d4bb",
          "#b49671aa",
          "#bcb48faa",
          "#b0bab1aa",
        ][g.stage.region],
      );
      road(layout.road, 3, "#ece1b755");
    }
    for (const o of g.world.objects)
      if (o.type !== "escort") {
        const near = layout.road.reduce((a, b) =>
          range(a, o) < range(b, o) ? a : b,
        );
        road([near, o], 55, "#ded5b355");
        c.beginPath();
        c.arc(o.x, o.y, 110, 0, TAU);
        c.fillStyle = "#b3c3a13a";
        c.fill();
        c.strokeStyle = "#ded8b77a";
        c.lineWidth = 5;
        c.stroke();
      }
    for (const pool of layout.pools || []) {
      c.beginPath();
      c.arc(pool.x, pool.y, 175, 0, TAU);
      c.fillStyle = "#492f32";
      c.fill();
      c.strokeStyle = "#ed9b64";
      c.lineWidth = 10;
      c.stroke();
      c.beginPath();
      c.arc(pool.x, pool.y, 130 + Math.sin(g.visualTime * 2) * 10, 0, TAU);
      c.fillStyle = "#e4854eaa";
      c.fill();
    }
    c.strokeStyle = "#243e4dbb";
    c.lineWidth = 75;
    c.strokeRect(
      -layout.width / 2 - 36,
      -layout.height / 2 - 36,
      layout.width + 72,
      layout.height + 72,
    );
    c.restore();
    for (let i = 0; i < 12; i++) {
      const x =
          (i * 89 + Math.sin(g.visualTime * 0.3 + i) * 24 - g.camera.x * 0.08) %
          490,
        y = (i * 143 + g.visualTime * (5 + (i % 3))) % 800;
      this.circle(x, y, 1.3, "#f9eec555");
    }
  }
  groundRing(x, y, r, color, fill = null, width = 2) {
    const p = this.pos(x, y);
    this.ellipse(p.x, p.y, r * GROUND.sx, r * GROUND.sy, fill, color, width);
  }
  prop(p) {
    const s = this.pos(p.x, p.y);
    if (s.x < -170 || s.x > W + 170 || s.y < -50 || s.y > H + p.size) return;
    const hero = this.pos(this.game.player.x, this.game.player.y),
      obscures =
        p.y > this.game.player.y &&
        Math.abs(s.x - hero.x) < p.size * 0.35 &&
        s.y - hero.y < p.size * 0.7;
    this.shadow(s.x, s.y, p.size * 0.28, 0.2);
    this.atlas(
      "props",
      p.type,
      4,
      256,
      320,
      s.x,
      s.y,
      p.size,
      false,
      obscures ? 0.32 : 1,
    );
  }
  object(o) {
    const g = this.game,
      p = this.pos(o.x, o.y);
    if (p.x < -140 || p.x > W + 140 || p.y < 30 || p.y > H + 180) return;
    const names = {
      spring: "灵泉 · 靠近恢复",
      forge: "云岚工坊",
      portal: "六境传送阵",
      altar: o.done ? "灵灯已明" : "待净化灵灯",
      cache: `历练古匣${Number(o.id.slice(1)) + 1} · ${o.done ? "已开" : "待解封"}`,
      rift: o.done ? "裂隙已封" : "浊气裂隙",
      elite: o.done ? "领主已伏" : "妖灵领地",
      escort: "引路灵舟",
      bossGate: "灵脉禁域",
    };
    if (o.type === "bossGate") {
      if (!o.done) {
        this.groundRing(o.x, o.y, 86, "#e8be8477", "#bb894422");
        this.atlas("props", 6, 4, 256, 320, p.x, p.y, 150);
      }
    } else if (o.type === "escort") {
      this.groundRing(o.x, o.y, 40, "#c6f5dd99", "#9cecca33");
      this.shadow(p.x, p.y, 34);
      this.rect(
        p.x - 30,
        p.y - 35 + Math.sin(g.visualTime * 3) * 3,
        60,
        28,
        12,
        "#497d70",
        "#ebd49b",
      );
      this.gearIcon(
        "gem",
        p.x,
        p.y - 38 + Math.sin(g.visualTime * 3) * 3,
        36,
        "#e1ffd1",
      );
      this.bar(p.x - 30, p.y - 65, 60, 5, o.hp / o.maxHP);
    } else {
      const index = {
        spring: 4,
        forge: 7,
        portal: 6,
        altar: 4,
        cache: 5,
        rift: 6,
        elite: 3,
      }[o.type];
      this.shadow(p.x, p.y, 33, 0.23);
      this.atlas(
        "props",
        index,
        4,
        256,
        320,
        p.x,
        p.y + 4,
        o.type === "cache" ? 78 : 130,
        false,
        o.done ? 0.7 : 1,
      );
      if (!o.done && ["spring", "altar", "portal", "rift"].includes(o.type))
        this.groundRing(
          o.x,
          o.y,
          57 + Math.sin(g.visualTime * 2) * 3,
          "#aaf9dc66",
        );
      if (o.type === "altar" && !o.done && o.progress > 0)
        this.bar(p.x - 36, p.y - 120, 72, 5, o.progress / 24);
      if (o.type === "cache") {
        const status = g.cacheStatus(o);
        this.groundRing(o.x, o.y, 51, o.done ? "#a2b9a366" : "#ffe6a2bb");
        this.text(status.text, p.x, p.y - 86, 9, C.gold, "center");
        this.bar(p.x - 33, p.y - 74, 66, 4, status.ratio);
      }
      if (o.type === "rift" && !o.done && o.progress > 0)
        this.bar(p.x - 36, p.y - 120, 72, 5, o.progress / 16);
    }
    if (o.done && o.type === "bossGate") return;
    if (Math.abs(p.x - W / 2) < 220) {
      this.rect(p.x - 65, p.y + 11, 130, 23, 5, "#092a24bb");
      this.text(
        names[o.type],
        p.x,
        p.y + 23,
        10,
        o.done ? C.muted : C.gold,
        "center",
      );
    }
  }
  hero() {
    const g = this.game,
      p = this.pos(g.player.x, g.player.y),
      moving = Math.hypot(g.move.x, g.move.y) > 0.1 || g.moveTarget;
    const bob = moving
      ? Math.abs(Math.sin(g.player.step)) * 5
      : Math.sin(g.visualTime * 2) * 1.2;
    this.shadow(p.x, p.y + 2, 22, 0.4);
    if (mountedFlight(g.profile))
      drawFlight(
        this,
        g.profile.progression.flight,
        p.x,
        p.y - 5,
        Math.atan2(
          Math.sin(g.facing) * GROUND.sy,
          Math.cos(g.facing) * GROUND.sx,
        ),
        0.9,
        g.visualTime,
        !!moving,
      );
    this.ellipse(p.x, p.y, 29, 14, "#a2e5bf12", "#d6f2c48c");
    if (g.player.shield > 0)
      this.ellipse(p.x, p.y - 40, 39, 53, "#ffe2a91a", "#f4d696a9", 2);
    const pose =
      g.attackAnim > 0.3
        ? 3
        : g.attackAnim > 0.07
          ? 1
          : Math.sin(g.facing) < -0.35
            ? 2
            : 0;
    let alpha = g.player.invincible > 0.5 || g.player.dodge > 0 ? 0.68 : 1;
    if (g.flash > 0) alpha = 0.68;
    this.atlas(
      "heroes",
      g.cls.hero + pose,
      4,
      256,
      320,
      p.x,
      p.y - 2 - bob - (mountedFlight(g.profile) ? 8 : 0),
      104,
      pose === 3 ? Math.cos(g.facing) >= 0 : Math.cos(g.facing) < 0,
      alpha,
      moving ? 1 + Math.sin(g.player.step * 2) * 0.015 : 1,
    );
    if (g.profile.classId === "sword")
      for (let i = 0; i < 2; i++) {
        const a = g.visualTime * 1.9 + i * Math.PI;
        this.drawSword(
          p.x + Math.cos(a) * 31,
          p.y - 43 + Math.sin(a) * 11,
          a - 0.8,
          0.46,
          "#d7f8ca",
        );
      }
    this.bar(p.x - 20, p.y + 10, 40, 4, g.player.hp / g.stats.hp);
    const title = TITLES.find((t) => t.id === g.profile.progression?.title);
    if (title) this.text(title.name, p.x, p.y - 94, 9, "#efdba0", "center");
  }
  enemy(e) {
    const g = this.game,
      p = this.pos(e.x, e.y),
      dead = e.hp <= 0,
      size = e.boss ? 152 : e.elite ? 96 : e.skin === 2 ? 72 : 62;
    if (p.x < -120 || p.x > W + 120 || p.y < -20 || p.y > H + size) return;
    const bob = dead
        ? 0
        : Math.abs(Math.sin(g.visualTime * 5 + e.id)) * (e.boss ? 2 : 4),
      alpha = dead ? e.life / 0.42 : 1;
    this.shadow(p.x, p.y, size * 0.24, 0.25 * alpha);
    if (!dead && e.aggro === "idle" && g.nearest(400)?.id === e.id)
      this.groundRing(
        e.x,
        e.y,
        e.boss ? 450 : e.elite ? 310 : e.skin === 3 ? 240 : 185,
        "#dccb8144",
        "#bbae6510",
      );
    if (!dead && e.aggro === "return")
      this.text("回巢", p.x, p.y - size - 18, 10, "#bdd4d1", "center");
    else if (!dead && e.alert > 0)
      this.text("!", p.x, p.y - size - 19, 18, "#ffbc83", "center");
    else if (!dead && e.aggro === "idle" && !e.elite && !e.boss)
      this.circle(p.x, p.y - size + 3, 2.5, "#acbeb3");
    if (e.boss)
      this.groundRing(e.x, e.y, e.radius + 14, "#ffcc9966", "#c7745012");
    if (e.aimShot) {
      const to = this.pos(
        e.x + Math.cos(e.aimShot.angle) * 400,
        e.y + Math.sin(e.aimShot.angle) * 400,
        18,
      );
      this.line({ x: p.x, y: p.y - 18 }, to, "#f7b4ac99", 2);
      this.groundRing(e.x, e.y, 27, "#eaa4d5", "#ce99d52a");
    }
    const args = e.boss
      ? ["bosses", g.stage.region, 3, 320, 320]
      : [
          "actors",
          e.elite
            ? 6
            : e.skin === 0
              ? 4
              : e.skin === 1
                ? 5
                : e.skin === 2
                  ? 6
                  : 5,
          4,
          256,
          320,
        ];
    this.atlas(
      ...args,
      p.x,
      p.y - bob,
      size,
      Math.cos(e.facing || 0) > 0,
      alpha,
      dead ? 0.7 : 1,
    );
    if (e.flash > 0) {
      this.ctx.save();
      this.ctx.globalCompositeOperation = "lighter";
      this.atlas(
        ...args,
        p.x,
        p.y - bob,
        size,
        Math.cos(e.facing || 0) > 0,
        e.flash * 4,
      );
      this.ctx.restore();
    }
    if (
      !dead &&
      !e.boss &&
      (e.hp < e.maxHP || e.elite || e.goalId || e.guardFor)
    ) {
      this.bar(
        p.x - (e.elite ? 27 : 16),
        p.y - size + 5,
        e.elite ? 54 : 32,
        4,
        e.hp / e.maxHP,
        e.elite ? "#f2c17f" : "#b1d29d",
      );
      if (e.elite || e.goalId || e.guardFor)
        this.text(
          e.guardFor
            ? "护阵使 · 先斩"
            : e.goalId
              ? "目标守卫"
              : e.huntCaptain
                ? "督战使"
                : "领主",
          p.x,
          p.y - size - 7,
          9,
          C.gold,
          "center",
        );
    }
  }
  drawSword(x, y, angle, scale = 1, color = "#dcffe3") {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(scale, scale);
    c.shadowColor = color;
    c.shadowBlur = 7;
    c.beginPath();
    c.moveTo(-18, -3);
    c.lineTo(26, -3);
    c.lineTo(38, 0);
    c.lineTo(26, 3);
    c.lineTo(-18, 3);
    c.closePath();
    c.fillStyle = color;
    c.fill();
    this.line({ x: -17, y: -8 }, { x: -17, y: 8 }, "#d7be7a", 3);
    this.line({ x: -29, y: 0 }, { x: -18, y: 0 }, "#89b79d", 4);
    c.restore();
  }
  drawDrops() {
    const g = this.game,
      c = this.ctx;
    for (const d of g.drops) {
      const p = this.pos(d.x, d.y);
      if (p.x < -40 || p.x > W + 40 || p.y < 70 || p.y > H) continue;
      const bob = Math.sin(g.visualTime * 3 + d.id) * 3,
        color =
          d.kind === "item"
            ? QUALITY[d.item.tier].color
            : d.kind === "gem"
              ? GEM_TYPES[d.key.split(":")[0]]?.color || C.gold
              : d.kind === "ore"
                ? "#c9d4c2"
                : "#f0c895";
      this.ellipse(p.x, p.y, 15, 7, `${color}33`, `${color}77`);
      if (d.kind === "item" && d.item.tier >= 3) {
        const beam = c.createLinearGradient(p.x, p.y - 72, p.x, p.y);
        beam.addColorStop(0, color + "00");
        beam.addColorStop(1, color + "80");
        this.rect(p.x - 6, p.y - 75, 12, 75, 0, beam);
      }
      this.gearIcon(
        d.kind === "item"
          ? d.item.slot
          : d.kind === "gem"
            ? "gem"
            : d.kind === "potion"
              ? "potion"
              : "charm",
        p.x,
        p.y - 11 - bob,
        d.kind === "item" ? 23 : 15,
        color,
      );
      if (d.kind === "item" && range(d, g.player) < 145) {
        this.rect(p.x - 47, p.y - 42, 94, 20, 4, "#0b211ee6");
        this.text(
          `${QUALITY[d.item.tier].name} ${d.item.name}`,
          p.x,
          p.y - 32,
          9,
          color,
          "center",
        );
      }
    }
  }
  drawHazards() {
    const g = this.game,
      c = this.ctx;
    for (const h of g.hazards) {
      const active = h.delay <= 0,
        p = this.pos(h.x, h.y),
        color =
          h.kind === "poison"
            ? "#b4d67b"
            : h.kind === "vortex"
              ? "#a5c6ff"
              : "#ff9a7d";
      if (h.kind === "charge") {
        c.save();
        c.translate(p.x, p.y);
        c.scale(GROUND.sx, GROUND.sy);
        c.rotate(h.angle);
        this.rect(
          0,
          -47,
          h.r,
          94,
          2,
          active ? "#ffbd7b99" : "#ff8b6933",
          "#ffb184cc",
        );
        c.restore();
      } else {
        const ratio = active ? 1 : clamp(1 - h.delay / h.originalDelay, 0, 1);
        this.groundRing(
          h.x,
          h.y,
          h.r,
          color + "b0",
          color + (active ? "55" : "20"),
        );
        this.groundRing(h.x, h.y, h.r * ratio, color + "aa", color + "13");
        if (active) {
          for (let i = 0; i < 7; i++) {
            const a = g.visualTime * 2 + (i * TAU) / 7,
              r = h.r * (0.4 + (i % 3) * 0.2),
              pp = this.pos(
                h.x + Math.cos(a) * r,
                h.y + Math.sin(a) * r,
                12 + Math.sin(a) * 12,
              );
            this.circle(pp.x, pp.y, h.kind === "vortex" ? 3 : 5, color + "88");
          }
        }
      }
    }
  }
  drawAreas() {
    const g = this.game,
      c = this.ctx;
    for (const a of g.areas) {
      const color = g.cls.color;
      this.groundRing(a.x, a.y, a.r, color + "88", color + "18");
      if (a.kind === "orbit")
        for (let i = 0; i < 6; i++) {
          const angle = g.visualTime * 4.6 + (i * TAU) / 6,
            p = this.pos(
              a.x + Math.cos(angle) * a.r,
              a.y + Math.sin(angle) * a.r,
              30,
            );
          this.drawSword(
            p.x,
            p.y,
            Math.atan2(
              Math.cos(angle) * GROUND.sy,
              -Math.sin(angle) * GROUND.sx,
            ),
            0.9,
            "#d4ffd8",
          );
        }
      if (a.kind === "storm")
        for (let i = 0; i < 3; i++) {
          const angle = g.visualTime * 2 + (i * TAU) / 3,
            from = this.pos(
              a.x + Math.cos(angle) * a.r * 0.7,
              a.y + Math.sin(angle) * a.r * 0.7,
              60,
            ),
            to = this.pos(
              a.x - Math.sin(angle) * a.r * 0.6,
              a.y + Math.cos(angle) * a.r * 0.6,
              0,
            );
          this.lightning(from, to, g.visualTime + i, "#e6c6ff", 0.5);
        }
      if (a.once && !a.done) {
        const p = this.pos(a.x, a.y);
        this.circle(p.x, p.y - 100 - a.clock * 60, 5, color);
        this.line(
          { x: p.x, y: p.y - 70 },
          { x: p.x, y: p.y - 150 },
          color + "55",
          2,
        );
      }
    }
  }
  lightning(from, to, seed, color = "#e8cfff", alpha = 1) {
    const c = this.ctx;
    c.save();
    c.globalAlpha *= alpha;
    c.shadowColor = color;
    c.shadowBlur = 12;
    c.beginPath();
    c.moveTo(from.x, from.y);
    for (let i = 1; i < 9; i++)
      c.lineTo(
        from.x +
          ((to.x - from.x) * i) / 8 +
          (i === 8 ? 0 : Math.sin(seed * 21 + i * 3) * 12),
        from.y + ((to.y - from.y) * i) / 8,
      );
    c.lineWidth = 5;
    c.strokeStyle = color + "99";
    c.stroke();
    c.lineWidth = 1.7;
    c.strokeStyle = "#fffff5";
    c.stroke();
    c.restore();
  }
  drawProjectiles() {
    const g = this.game,
      c = this.ctx;
    for (const s of g.projectiles) {
      const p = this.pos(s.x, s.y, 25),
        angle = Math.atan2(
          Math.sin(s.angle) * GROUND.sy,
          Math.cos(s.angle) * GROUND.sx,
        ),
        color = s.owner === "enemy" ? "#ffaf97" : g.cls.color;
      c.save();
      c.translate(p.x, p.y);
      c.rotate(angle);
      c.shadowColor = color;
      c.shadowBlur = s.boosted ? 20 : 8;
      const grad = c.createLinearGradient(-s.width * 5, 0, 25, 0);
      grad.addColorStop(0, color + "00");
      grad.addColorStop(1, color + "bb");
      c.beginPath();
      c.moveTo(-s.width * 5, -s.width * 0.45);
      c.quadraticCurveTo(40, -s.width, 35, 0);
      c.quadraticCurveTo(40, s.width, -s.width * 5, s.width * 0.45);
      c.closePath();
      c.fillStyle = grad;
      c.fill();
      if (s.kind === "orb") {
        this.circle(6, 0, s.owner === "hero" ? 8 : 6, "#f4e9ff", color, 2);
      } else if (s.kind === "dragon") {
        c.beginPath();
        c.moveTo(-50, 0);
        for (let i = 0; i < 10; i++)
          c.lineTo(-50 + i * 12, Math.sin(i + g.visualTime * 10) * 10);
        c.strokeStyle = "#ffedc1";
        c.lineWidth = 8;
        c.stroke();
        this.circle(55, -2, 10, "#fff3d5");
      } else
        this.drawSword(
          0,
          0,
          0,
          s.boosted ? 1.35 : 0.8,
          s.owner === "hero" ? "#f1ffe4" : "#ffe4c1",
        );
      c.restore();
    }
  }
  drawEffects() {
    const g = this.game,
      c = this.ctx;
    for (const f of g.effects) {
      const t = clamp(1 - f.life / f.max, 0, 1),
        p = this.pos(f.x, f.y),
        color = f.color || g.cls.color;
      c.save();
      c.globalAlpha = 1 - t;
      if (f.type === "lightning")
        this.lightning(
          this.pos(f.x, f.y, 34),
          this.pos(f.tx, f.ty, 32),
          g.visualTime,
          color,
        );
      else if (["slash", "spin", "thrust"].includes(f.type)) {
        c.translate(p.x, p.y - 22);
        c.scale(GROUND.sx, GROUND.sy);
        c.rotate(f.angle || 0);
        c.shadowColor = color;
        c.shadowBlur = 15;
        if (f.type === "thrust") {
          this.rect(
            -10,
            -12,
            f.r * (t * 0.4 + 0.6),
            24 * (1 - t),
            6,
            "#ffe1a6aa",
          );
        } else {
          c.beginPath();
          c.arc(
            0,
            0,
            (f.r || 150) * (0.75 + t * 0.25),
            f.type === "spin" ? t * 9 : -0.9,
            f.type === "spin" ? t * 9 + 5.2 : 0.9,
          );
          c.strokeStyle = "#fff9d4";
          c.lineWidth = 12 * (1 - t) + 2;
          c.stroke();
          c.lineWidth = 22 * (1 - t) + 2;
          c.strokeStyle = color + "77";
          c.stroke();
        }
      } else if (["meteor", "judgment"].includes(f.type)) {
        this.groundRing(
          f.x,
          f.y,
          f.r * (0.6 + t),
          color,
          color + "22",
          4 * (1 - t) + 1,
        );
        if (f.type === "meteor")
          this.drawSword(
            p.x,
            p.y - 85 * (1 - t),
            Math.PI / 2,
            2.6 * (1 - t * 0.3),
            "#f6f9ca",
          );
        else
          this.lightning({ x: p.x - 20, y: p.y - 260 }, p, g.visualTime, color);
      } else
        this.groundRing(
          f.x,
          f.y,
          (f.r || 60) * (0.5 + t),
          color,
          color + "11",
          3 * (1 - t) + 1,
        );
      c.restore();
    }
    for (const particle of g.particles) {
      const p = this.pos(particle.x, particle.y, particle.z);
      c.save();
      c.globalAlpha = Math.min(1, particle.life * 3);
      this.circle(p.x, p.y, particle.size, particle.color);
      c.restore();
    }
    c.save();
    c.shadowBlur = 3;
    c.shadowColor = "#0e241c";
    for (const t of g.texts) {
      const p = this.pos(t.x, t.y, t.z);
      c.globalAlpha = Math.min(1, t.life * 3);
      this.text(t.text, p.x, p.y, t.large ? 19 : 13, t.color, "center", "700");
    }
    c.restore();
  }
  worldScene() {
    const g = this.game,
      c = this.ctx;
    c.save();
    c.beginPath();
    c.rect(0, 104, W, 634);
    c.clip();
    if (g.profile.settings.shake && g.shake > 0)
      c.translate(
        Math.sin(g.visualTime * 100) * g.shake * 15,
        Math.cos(g.visualTime * 86) * g.shake * 9,
      );
    this.ground();
    this.drawHazards();
    this.drawDrops();
    this.drawAreas();
    const actors = [
      ...g.world.props.map((p) => ({ ...p, kind: "prop" })),
      ...g.world.objects.map((o) => ({ ...o, kind: "object" })),
      ...g.enemies.map((e) => ({ ...e, kind: "enemy" })),
      ...g.corpses.map((e) => ({ ...e, kind: "enemy" })),
      ...(g.petActor ? [{ ...g.petActor, kind: "pet" }] : []),
      { kind: "hero", y: g.player.y },
    ].sort((a, b) => a.y - b.y);
    for (const actor of actors)
      if (actor.kind === "hero") this.hero();
      else if (actor.kind === "prop") this.prop(actor);
      else if (actor.kind === "object") this.object(actor);
      else if (actor.kind === "pet") {
        const p = this.pos(actor.x, actor.y);
        drawPet(this, actor.petId, p.x, p.y - 3, 1, g.visualTime);
      } else this.enemy(actor);
    this.drawProjectiles();
    this.drawEffects();
    if (g.moveTarget)
      this.groundRing(
        g.moveTarget.x,
        g.moveTarget.y,
        12 + Math.sin(g.visualTime * 5) * 2,
        "#fff3b8aa",
      );
    const fog = c.createRadialGradient(216, 390, 130, 216, 390, 440);
    fog.addColorStop(0, "#092d2900");
    fog.addColorStop(1, "#0b202f77");
    c.fillStyle = fog;
    c.fillRect(0, 104, W, 634);
    if (g.flash > 0) {
      c.fillStyle = `rgba(211,77,50,${g.flash * 1.3})`;
      c.fillRect(0, 104, W, 634);
    }
    c.restore();
  }
  minimap() {
    const g = this.game,
      c = this.ctx,
      l = g.world.layout,
      x = 309,
      y = 181,
      w = 108,
      h = 108;
    const scale = Math.min((w - 10) / l.width, (h - 10) / l.height);
    const px = (v) => x + w / 2 + v * scale,
      py = (v) => y + h / 2 + v * scale;
    this.rect(x, y, w, h, 8, "#a2b59c", "#d6d9b4");
    c.save();
    c.beginPath();
    c.rect(x + 3, y + 3, w - 6, h - 6);
    c.clip();
    if (l.islands) {
      this.rect(x, y, w, h, 0, "#536f88");
      for (const p of l.islands)
        this.circle(px(p.x), py(p.y), p.r * scale, "#a0b397");
    }
    c.beginPath();
    l.road.forEach((p, i) =>
      i ? c.lineTo(px(p.x), py(p.y)) : c.moveTo(px(p.x), py(p.y)),
    );
    c.strokeStyle = "#eee3bc";
    c.lineWidth = 5;
    c.stroke();
    for (const p of g.world.props) this.circle(px(p.x), py(p.y), 1, "#526c55");
    const target = g.objective().target;
    g.world.objects.forEach((o, i) => {
      if (o.done) return;
      this.circle(
        px(o.x),
        py(o.y),
        o === target ? 5 : 3.5,
        o === target ? "#fff3ad" : "#e7cc83",
        "#705c31",
      );
      this.text(
        String(i + 1),
        px(o.x),
        py(o.y) + 1,
        7,
        "#473c27",
        "center",
        "700",
      );
    });
    for (const e of g.enemies)
      if ((e.goalId && e.goalId === target?.id) || e.guardFor)
        this.circle(px(e.x), py(e.y), 4, "#fff0ac", "#8b572f");
      else if (e.elite || e.boss) this.circle(px(e.x), py(e.y), 3, "#ab4c3c");
      else
        this.circle(
          px(e.x),
          py(e.y),
          1.7,
          e.aggro === "chase"
            ? "#e5ad83"
            : e.aggro === "return"
              ? "#a8dbdf"
              : "#adc7ad99",
        );
    c.strokeStyle = "#f5f4d6aa";
    c.lineWidth = 1;
    c.strokeRect(
      px(g.camera.x - 260),
      py(g.camera.y - 330),
      520 * scale,
      660 * scale,
    );
    this.circle(px(g.player.x), py(g.player.y), 3.5, "#1c775d", "#ffffff", 1.5);
    c.restore();
    this.text("点开秘境图", x + w / 2, y + h + 11, 9, C.muted, "center");
    this.hotspot("minimap", x, y, w, h, () => this.open("map"));
  }
  hud() {
    const g = this.game,
      s = g.stats,
      p = g.profile,
      c = this.ctx;
    const grad = c.createLinearGradient(0, 0, 0, 109);
    grad.addColorStop(0, "#0b2522");
    grad.addColorStop(1, "#153b31");
    this.rect(0, 0, W, 108, 0, grad);
    this.atlas("heroes", g.cls.hero, 4, 256, 320, 30, 66, 59);
    this.text(
      `${g.cls.name} · ${REALMS[p.realm]}`,
      60,
      23,
      14,
      C.ink,
      "left",
      "600",
    );
    this.text(`武力 ${s.power}`, 60, 45, 13, C.gold, "left", "600");
    this.bar(59, 61, 189, 12, g.player.hp / s.hp, "#b6d091");
    this.text(
      `${Math.ceil(g.player.hp)} / ${s.hp}`,
      154,
      67,
      9,
      "#173128",
      "center",
      "600",
    );
    this.bar(59, 78, 145, 9, g.player.stamina / s.stamina, "#87cdd6");
    this.text(
      `体力 ${Math.floor(g.player.stamina)}`,
      251,
      83,
      9,
      "#c6eaf0",
      "right",
      "600",
    );
    this.text(`灵石 ${p.coins}`, 265, 25, 11, C.gold);
    this.text(`玄铁 ${p.ore}`, 265, 45, 11, C.muted);
    this.text(`修为 ${Math.floor(p.cultivation)}`, 265, 65, 11, C.muted);
    this.button("pause", "Ⅱ", 376, 16, 39, 35, () => g.pause(), "secondary");
    this.button(
      "recall",
      "归宗",
      342,
      76,
      72,
      24,
      () =>
        this.confirm(
          "返回宗门",
          "保留已拾取的装备与材料，当前历练需重试。",
          () => g.returnCamp(),
        ),
      "secondary",
    );
    const o = g.objective();
    this.rect(12, 116, 408, 57, 9, "#0d2b25df", "#bbca9b55");
    this.text(o.title, 25, 133, 13, C.gold, "left", "600");
    this.text(o.detail, 25, 153, 10, C.ink);
    this.bar(24, 166, 384, 3, o.ratio);
    if (!g.inCamp)
      this.hotspot("questinfo", 12, 116, 408, 57, () => {
        if (g.mission.finished) g.mode = "victory";
        else if (g.mission.challenge) {
          this.lateTab = "trials";
          this.open("progression");
        } else this.open("map");
      });
    this.minimap();
    if (g.mission.finished)
      this.button(
        "reopenVictory",
        "查看历练捷报 ›",
        20,
        205,
        176,
        31,
        () => {
          g.mode = "victory";
        },
        "secondary",
      );
    if (!g.inCamp && !g.mission.finished) {
      this.text(
        g.mission.challenge
          ? "宗门演武庭 · 限次材料，无普通掉落"
          : g.world.layout.rule,
        24,
        192,
        11,
        C.gold,
        "left",
        "600",
      );
      if (o.target)
        this.button(
          "navigate",
          g.moveTarget ? "正在引路 · 摇杆可取消" : "前往当前目标 ›",
          20,
          205,
          176,
          31,
          () => {
            const waypoint = o.waypoint || o.target;
            g.moveTo(waypoint.x, waypoint.y);
          },
          "secondary",
        );
      else this.text("法诀清群 · 闪避躲红圈", 24, 216, 11, C.jade);
    }
    if (g.drops.length)
      this.button(
        "gather",
        `聚拢附近掉落 · ${g.drops.length}`,
        20,
        247,
        176,
        29,
        () => g.gather(),
        "secondary",
      );
    if (g.combo >= 6) {
      this.text(`${g.combo}`, 24, 307, 30, "#ffe4b3", "left", "700");
      this.text("连斩", 27, 330, 11, C.gold);
    }
    const waypoint = o.waypoint || o.target;
    if (waypoint && range(waypoint, g.player) > 120) {
      const direction =
        g.moveTarget && g.moveRoute?.length ? g.moveRoute[0] : waypoint;
      const target = this.pos(direction.x, direction.y),
        hero = this.pos(g.player.x, g.player.y),
        a = Math.atan2(target.y - hero.y, target.x - hero.x),
        x = clamp(target.x, 39, 393),
        y = clamp(target.y, 325, 535);
      c.save();
      c.translate(x, y);
      c.rotate(a);
      c.beginPath();
      c.moveTo(12, 0);
      c.lineTo(-6, -7);
      c.lineTo(-3, 0);
      c.lineTo(-6, 7);
      c.closePath();
      c.fillStyle = C.gold;
      c.fill();
      c.restore();
      this.text(
        `${waypoint !== o.target ? "守卫" : "目标"}约${Math.ceil(range(waypoint, g.player) / 40)}步`,
        x,
        y + 20,
        9,
        C.gold,
        "center",
      );
    }
    const boss = g.enemies.find((e) => e.boss);
    if (boss) {
      this.rect(68, 270, 296, 40, 7, "#20302deb", "#cba87b88");
      this.text(
        `${g.region.boss}${boss.phase === 2 ? " · 激荡" : ""}`,
        216,
        282,
        11,
        C.gold,
        "center",
      );
      this.bar(82, 295, 268, 7, boss.hp / boss.maxHP, "#dca383");
    }
    this.controls();
  }
  skillButton(
    id,
    label,
    icon,
    x,
    y,
    r,
    action,
    cooldown = 0,
    disabled = false,
    small = "",
  ) {
    const c = this.ctx,
      g = this.game;
    this.circle(x, y + 3, r, "#061c18a6");
    const fill = c.createRadialGradient(x - 6, y - 8, 1, x, y, r);
    fill.addColorStop(0, "#476d58e6");
    fill.addColorStop(1, "#153b30f2");
    this.circle(x, y, r, fill, disabled ? "#587365" : "#e3d0a28f", 2);
    this.circle(x, y, r - 4, null, "#b4d1b133");
    this.gearIcon(icon, x, y - 2, r * 0.8, disabled ? "#809c88" : g.cls.color);
    if (cooldown > 0) {
      this.circle(x, y, r - 1, "#071e22b8");
      this.text(
        cooldown.toFixed(cooldown < 10 ? 1 : 0),
        x,
        y - 2,
        17,
        C.ink,
        "center",
        "600",
      );
    }
    this.text(label, x, y + r + 11, 10, C.ink, "center", "600");
    if (small) this.text(small, x, y - r - 10, 8, C.muted, "center");
    this.hotspot(
      id,
      x - r - 4,
      y - r - 4,
      r * 2 + 8,
      r * 2 + 15,
      action,
      false,
    );
  }
  controls() {
    const g = this.game,
      c = this.ctx;
    const fade = c.createLinearGradient(0, 549, 0, 740);
    if (g.farmRun || g.profile.farming.pending?.kind === "offline")
      this.button(
        "farmQuick",
        g.farmRun ? "停止挂机" : "离线结算",
        23,
        207,
        104,
        30,
        () => {
          if (g.farmRun) g.stopFarming();
          this.open("farming");
        },
        "secondary",
      );
    fade.addColorStop(0, "#09251f00");
    fade.addColorStop(1, "#0a2826c9");
    c.fillStyle = fade;
    c.fillRect(0, 549, W, 191);
    const joy = this.joystick;
    this.circle(74, 647, 50, "#0a2d276e", "#d7ebc533", 2);
    this.circle(74, 647, 36, null, "#e4efd31a");
    this.circle(
      74 + (joy?.dx || 0) * 28,
      647 + (joy?.dy || 0) * 28,
      21,
      "#c1d9b15e",
      "#d0e9bd88",
    );
    this.text("移动", 74, 712, 10, C.muted, "center");
    if (g.profile.growth.artifact) {
      const spec = ARTIFACTS[g.profile.growth.artifact];
      this.skillButton(
        "artifact",
        spec.name,
        "orbit",
        76,
        548,
        25,
        () => g.castArtifact(),
        g.artifactCooldown,
        g.inCamp,
        this.touch ? "独立冷却" : "T · 法宝",
      );
    }
    this.skillButton(
      "dodge",
      `闪避 ${g.dodgeCharges}/2`,
      "dodge",
      183,
      677,
      26,
      () => g.dodge(),
      g.dodgeCharges ? g.dodgeCooldown : 4.5 - g.dodgeRecharge,
      g.dodgeCharges <= 0,
      this.touch ? "独立充能" : "空格 · 充能",
    );
    this.skillButton(
      "potion",
      `回春丹 ${g.profile.potions}`,
      "potion",
      179,
      592,
      23,
      () => g.usePotion(),
      g.potionCooldown,
      !g.profile.potions,
      this.touch ? "恢复气血" : "R",
    );
    for (let i = 0; i < 3; i++) {
      const skill = g.cls.skills[i],
        pos = [
          [272, 677, 31],
          [360, 635, 33],
          [287, 560, 29],
        ][i],
        level = g.profile.skillLevels[g.profile.classId][i];
      this.skillButton(
        `skill${i}`,
        level ? skill.name : `${skill.name}·未悟`,
        skill.icon,
        ...pos,
        () => g.cast(i),
        g.cooldowns[i],
        !level || g.player.stamina < skill.cost,
        level
          ? `${this.touch ? "" : ["Q", "E", "F"][i] + " · "}${skill.cost}体力`
          : "筑基·修行领悟",
      );
    }
    if (g.inCamp) {
      const near = g.world.objects.find((o) => range(o, g.player) < 145);
      if (near)
        this.button(
          "interact",
          near.type === "forge"
            ? "打开工坊"
            : near.type === "spring"
              ? "灵泉修行"
              : "选择历练",
          144,
          472,
          144,
          35,
          () =>
            this.open(
              near.type === "forge"
                ? "forge"
                : near.type === "spring"
                  ? "cultivation"
                  : "map",
            ),
        );
    }
    if (
      !g.profile.settings.pickup &&
      g.drops.some((d) => range(d, g.player) < 100)
    )
      this.button(
        "pickup",
        "拾取附近物品",
        141,
        509,
        150,
        30,
        () => g.collectNearby(),
        "secondary",
      );
  }
}
