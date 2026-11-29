import { Painter, C } from "./ui.js";
import { drawBattleHud, guardNameplateHeight, guardNameplateMinY } from "./battle-view.js";
import { qualityGlow } from "./item-effects.js";
import { castLift, drawCastEcho, swordSpriteRotation } from "./skill-art.js";
import { drawPet } from "./pet-art.js";
import { mountedFlight, drawFlight } from "./flight-art.js";
import { TITLES } from "./late-content.js";
import { W, H, REALMS, CLASSES, MAP_OPENERS } from "./content.js";
import { QUALITY, GEM_TYPES } from "./equipment.js";
import { project, unproject, GROUND } from "./space.js";
import { range, clamp } from "./world.js";
import { altarHoldTime } from "./combat-balance.js";
import { drawThreeBridges } from "./three-bridges-art.js";
import { drawSpiritBoat } from "./spirit-boat-art.js";
const TAU = Math.PI * 2;
// Each of the 6 regions uses thematic monsters across all 12 cells of cloudwake-actors:
// [skin0, skin1, skin2, skin3, elite]
const REGION_ACTORS = [
  [1, 4, 2, 9, 6],   // 青崖古庭: boar, wolf, spear imp, lantern wisp, crystal golem
  [10, 8, 5, 9, 6],  // 碧篁幽林: thorn sprite, beetle, spirit fox, lantern wisp, crystal golem
  [0, 5, 11, 3, 7],  // 霜华废墟: crystal cub, spirit fox, shadow bat, cloud orb, spirit bell
  [1, 8, 2, 10, 6],  // 赤砂地脉: boar, beetle, spear imp, coral sprite, crystal golem
  [3, 11, 2, 9, 7],  // 浮岚天阙: cloud orb, shadow bat, spear imp, lantern wisp, spirit bell
  [0, 10, 8, 3, 7],  // 玄潮归墟: crystal cub, coral sprite, beetle, cloud orb, spirit bell
];
export function enemyActorIndex(region, skin = 0, elite = false) {
  const row = REGION_ACTORS[region] || REGION_ACTORS[0];
  return elite ? row[4] : row[skin % 4] ?? row[0];
}
export class Scene extends Painter {
  pos(x, y, z = 0) {
    const p=project(x,y,z,this.game.camera);
    p.y+=(this.viewportHeight||H)/2-GROUND.y;
    return p;
  }
  screenToWorld(x, y) {
    return unproject(x,y-((this.viewportHeight||H)/2-GROUND.y),this.game.camera);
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
      startY = Math.floor((g.camera.y - (this.viewportHeight||H)/2/GROUND.sy - 256) / tile),
      endY = Math.ceil((g.camera.y + (this.viewportHeight||H)/2/GROUND.sy + 256) / tile);
    c.fillStyle = "#52715f";
    c.fillRect(0, 0, W, this.viewportHeight||H);
    if (img?.width)
      for (let x = startX; x <= endX; x++)
        for (let y = startY; y <= endY; y++) {
          const p = this.pos(x * tile, y * tile);
          const args = [
            img,
            (tx % 2) * 512,
            Math.floor(tx / 2) * 512,
            512,
            512,
            p.x,
            p.y,
            tile * GROUND.sx + 1,
            tile * GROUND.sy + 1,
          ];
          if (c.lighting === true) c.drawTerrain(...args);
          else c.drawImage(...args);
        }
    c.save();
    c.translate(
      GROUND.x - g.camera.x * GROUND.sx,
      (this.viewportHeight||H)/2 - g.camera.y * GROUND.sy,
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
      if (g.stage.region === 1 && !g.inCamp)
        drawThreeBridges(c, g.camera.y, (this.viewportHeight || H) / (2 * GROUND.sy), g.visualTime);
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
      // The painted terrain is the path. Broad translucent polylines read as
      // leftover UI masks, especially at right-angle route corners.
    }
    for (const o of g.world.objects)
      if (o.type !== "escort") {
        const near = layout.road.reduce((a, b) =>
          range(a, o) < range(b, o) ? a : b,
        );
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
    // The former 75-unit dark border looked like opaque rectangular corruption
    // whenever the camera followed a player into a map corner. Keep the actual
    // play bounds, but dissolve the out-of-bounds terrain into pale cloud banks.
    const left=-layout.width/2,right=layout.width/2,
      top=-layout.height/2,bottom=layout.height/2;
    const mist=(x1,y1,x2,y2,x,y,w,h)=>{
      const grad=c.createLinearGradient(x1,y1,x2,y2);
      grad.addColorStop(0,"#bdc7e300");
      grad.addColorStop(.4,"#bdc7e359");
      grad.addColorStop(1,"#cbd3ecee");
      c.fillStyle=grad;c.fillRect(x,y,w,h);
    };
    mist(left+8,0,left-180,0,left-4000,top-4000,4008,layout.height+8000);
    mist(right-8,0,right+180,0,right-8,top-4000,4008,layout.height+8000);
    mist(0,top+8,0,top-180,left-4000,top-4000,layout.width+8000,4008);
    mist(0,bottom-8,0,bottom+180,left-4000,bottom-8,layout.width+8000,4008);
    c.strokeStyle="#e3e3f357";c.lineWidth=2;
    c.strokeRect(left,top,layout.width,layout.height);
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
  drawEscortGuide() {
    const g = this.game,
      c = this.ctx;
    if (g.inCamp || g.stage.type !== "escort" || g.mission?.finished) return;
    const o = g.world.objects.find((obj) => obj.type === "escort");
    if (!o) return;
    const es = g.escortStatus(o),
      route = g.world.layout.route || [];
    if (o.waypoint < route.length) {
      const pts = [this.pos(o.x, o.y)];
      for (let i = o.waypoint; i < route.length; i++)
        pts.push(this.pos(route[i].x, route[i].y));
      c.save();
      c.beginPath();
      pts.forEach((pt, i) => (i ? c.lineTo(pt.x, pt.y) : c.moveTo(pt.x, pt.y)));
      c.setLineDash([8, 7]);
      c.strokeStyle = es.stopped ? "#ffad8a88" : "#f4dc9888";
      c.lineWidth = 2.5;
      c.stroke();
      c.restore();
      const end = route[route.length - 1],
        ep = this.pos(end.x, end.y);
      this.groundRing(
        end.x,
        end.y,
        46 + Math.sin(g.visualTime * 3) * 3,
        "#ffe39aaa",
        "#f2cb7222",
        2.5,
      );
      if (ep.x > -40 && ep.x < W + 40 && ep.y > 40 && ep.y < (this.viewportHeight || H) - 40) {
        this.rect(ep.x - 24, ep.y - 34, 48, 20, 6, "#142334cc", "#ffe39a99");
        this.text("终点", ep.x, ep.y - 24, 10, C.gold, "center", "600");
      }
    }
    const pulse = es.stopped
      ? Math.sin(g.visualTime * 5) * 4
      : es.attackers.length
        ? Math.sin(g.visualTime * 6) * 3
        : 0;
    const ringColor = es.stopped
      ? "#ffad8acc"
      : es.attackers.length
        ? "#ff8e80bb"
        : "#9cecca88";
    const ringFill = es.stopped
      ? "#ff8e7018"
      : es.attackers.length
        ? "#ff6e5a14"
        : "#9cecca10";
    this.groundRing(o.x, o.y, es.followRadius + pulse, ringColor, ringFill, es.stopped ? 2.5 : 2);
    const bp = this.pos(o.x, o.y);
    for (const atk of es.attackers) {
      const ap = this.pos(atk.x, atk.y);
      this.line({ x: ap.x, y: ap.y - 18 }, { x: bp.x, y: bp.y - 22 }, "#ff7b6baa", 2);
    }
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
      escort: `引路灵舟 · ${g.escortStatus(o).pct}%`,
      vanguard: `${(g.stage.opener || MAP_OPENERS[g.stage.region])?.stageName || "境门初战"} · 第${Math.max(1, o.waves || 1)}/3波`,
      bossGate: "灵脉禁域",
    };
    if (o.type === "bossGate") {
      if (!o.done) {
        this.groundRing(o.x, o.y, 86, "#e8be8477", "#bb894422");
        this.atlas("props", 6, 4, 256, 320, p.x, p.y, 150);
      }
    } else if (o.type === "escort") {
      const es = g.escortStatus(o);
      this.groundRing(
        o.x,
        o.y,
        40,
        es.attackers.length ? "#ff8e80cc" : "#c6f5dd99",
        es.attackers.length ? "#ff6e5a2a" : "#9cecca33",
      );
      this.shadow(p.x, p.y, 47);
      drawSpiritBoat(this.ctx, p.x, p.y - 4, g.visualTime, o.hitFlash > 0);
      this.bar(
        p.x - 30,
        p.y - 86,
        60,
        5,
        o.hp / o.maxHP,
        es.attackers.length ? "#ff8e80" : "#9cecca",
      );
      if (es.stopped || es.attackers.length) {
        const badge =
          es.stopped && es.attackers.length
            ? "离舟停航 · 被围攻"
            : es.stopped
              ? "离舟停航 · 靠近续行"
              : "受攻 · 清敌护舟";
        const badgeColor = es.stopped ? "#ffad8a" : "#ff8e80",
          bx = clamp(p.x - 62, 8, W - 132);
        this.rect(bx, p.y - 112, 124, 21, 6, "#142033dd", badgeColor + "aa");
        this.text(badge, bx + 62, p.y - 101, 10, badgeColor, "center", "600");
      }
    } else if (o.type === "vanguard") {
      const op = g.stage.opener || MAP_OPENERS[g.stage.region],
        color = op?.color || "#e8be84";
      if (!o.done) {
        this.groundRing(
          o.x,
          o.y,
          76 + Math.sin(g.visualTime * 2.4) * 4,
          color + "aa",
          color + "1c",
          2.4,
        );
        this.shadow(p.x, p.y, 33, 0.23);
        this.atlas("props", 6, 4, 256, 320, p.x, p.y + 4, 118, false, o.activated ? 0.85 : 1);
      }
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
        this.bar(p.x - 36, p.y - 120, 72, 5, o.progress / altarHoldTime(g.stage));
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
    if (g.swordIntent > 0) {
      const intent = g.swordIntent;
      this.ellipse(p.x, p.y, 31 + intent * 9, 15 + intent * 4,
        `rgba(255,202,128,${intent * 0.18})`, `rgba(255,226,151,${intent * 0.86})`, 1 + intent * 2);
    }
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
      p.y - 2 - bob - Math.min(castLift(g.visualTime,g.castVisual),Math.max(0,p.y-270)) - (mountedFlight(g.profile) ? 8 : 0),
      104,
      pose === 3 ? Math.cos(g.facing) >= 0 : Math.cos(g.facing) < 0,
      alpha,
      moving ? 1 + Math.sin(g.player.step * 2) * 0.015 : 1,
      p,
    );
    const weapon=g.profile.inventory.find(i=>i.uid===g.profile.equipped.weapon);
    if(weapon)qualityGlow(this.ctx,p.x+Math.cos(g.facing)*22,p.y-45+Math.sin(g.facing)*8,45,weapon.tier,g.visualTime);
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
    if (p.x < -120 || p.x > W + 120 || p.y < -20 || p.y > (this.viewportHeight || H) + size) return;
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
    const boat =
      !dead && g.stage.type === "escort"
        ? g.world.objects.find((o) => o.type === "escort")
        : null;
    const hittingBoat =
      !!boat && (range(e, boat) < 72 || (e.escortHit || 0) > 0);
    if (hittingBoat)
      this.groundRing(
        e.x,
        e.y,
        e.radius + 10,
        "#ff7b6b",
        "#ff5a4a2a",
        2.5,
      );
    if (e.vanguard && !dead) {
      const op = MAP_OPENERS[e.vanguardRegion ?? g.stage.region],
        vc = op?.color || C.gold;
      this.groundRing(e.x, e.y, e.radius + 8, vc + "cc", vc + "22", 2);
    }
    if (e.boss)
      this.groundRing(e.x, e.y, e.radius + 14, "#ffcc9966", "#c7745012");
    if (!dead && e.guardFor)
      this.groundRing(e.x, e.y, e.radius + 9, "#ffe19b", "#b4774240", 3);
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
          enemyActorIndex(g.stage.region, e.skin, e.elite),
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
      p,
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
      (e.hp < e.maxHP || e.elite || e.goalId || e.guardFor || hittingBoat || e.vanguard)
    ) {
      const vOp = e.vanguard ? MAP_OPENERS[e.vanguardRegion ?? g.stage.region] : null;
      this.bar(
        p.x - (e.elite ? 27 : 16),
        p.y - size + 5,
        e.elite ? 54 : 32,
        4,
        e.hp / e.maxHP,
        hittingBoat ? "#ff7b6b" : vOp ? vOp.color : e.elite ? "#f2c17f" : "#b1d29d",
      );
      if (hittingBoat)
        this.text("攻舟", p.x, p.y - size - 7, 9, "#ff9b8e", "center", "600");
      else if (e.vanguard && e.vanguardName)
        this.text(e.vanguardName, p.x, p.y - size - 7, 9, vOp?.color || C.gold, "center", "600");
      else if (!e.guardFor && (e.elite || e.goalId))
        this.text(
          e.goalId ? "目标守卫" : e.huntCaptain ? "督战使" : "领主",
          p.x,
          p.y - size - 7,
          9,
          C.gold,
          "center",
        );
      if (e.guardFor) {
        const y = Math.max(p.y - size - 35, guardNameplateMinY);
        this.rect(p.x - 39, y, 78, guardNameplateHeight, 6, "#27243bee", "#ffe19b");
        this.text("◆ 护阵使", p.x, y + 11, 11, "#ffe19b", "center", "600");
      }
    }
  }
  drawSword(x, y, angle, scale = 1, color = "#dcffe3") {
    const c = this.ctx;
    if(this.assets.cloudwakeIcons?.width) {
      c.save();c.translate(x,y);c.rotate(swordSpriteRotation(angle));
      this.rawGearIcon("weapon",0,0,scale*43,color,{tier:-1});c.restore();return;
    }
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
      if (p.x < -40 || p.x > W + 40 || p.y < 70 || p.y > (this.viewportHeight || H)) continue;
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
      if (d.kind === "item") {
        const tall = 43 + d.item.tier * 15,
          half = 4 + d.item.tier * 2,
          beam = c.createLinearGradient(p.x, p.y - tall, p.x, p.y);
        beam.addColorStop(0, color + "00");
        beam.addColorStop(0.4, color + "77");
        beam.addColorStop(1, color + "e6");
        c.beginPath();
        c.moveTo(p.x - half / 3, p.y - tall);
        c.lineTo(p.x + half / 3, p.y - tall);
        c.lineTo(p.x + half, p.y);
        c.lineTo(p.x - half, p.y);
        c.closePath();
        c.fillStyle = beam;
        c.fill();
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
        {tier:d.kind==="item"?d.item.tier:d.kind==="gem"?Math.min(5,+d.key.split(":")[1]-1):-1},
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
          active ? "#ffbd7b99" : h.bossId ? "#ff8b6955" : "#ff8b6933",
          h.bossId ? "#ffe0ae" : "#ffb184cc",
        );
        c.restore();
      } else {
        const ratio = active ? 1 : clamp(1 - h.delay / h.originalDelay, 0, 1);
        this.groundRing(
          h.x,
          h.y,
          h.r,
          h.bossId && !active ? "#ffd0a9" : color + "b0",
          color + (active ? "55" : h.bossId ? "46" : "20"),
          h.bossId && !active ? 3 : 2,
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
      const color = QUALITY[a.tier ?? 1]?.color || g.cls.color;
      this.groundRing(a.x, a.y, a.r, color + "99", color + "1a", 2.2);
      const center = this.pos(a.x, a.y);
      const rx = a.r * GROUND.sx, ry = a.r * GROUND.sy;
      if (a.kind === "orbit") {
        c.save();
        c.globalCompositeOperation = "lighter";
        c.globalAlpha *= 0.72;
        c.beginPath();
        c.ellipse(center.x, center.y, rx * 0.88, ry * 0.88, 0, 0, TAU);
        c.strokeStyle = color + "88";
        c.lineWidth = 2;
        c.stroke();
        // Rotating hexagram sword formation beneath the orbiting blades
        for (let tri = 0; tri < 2; tri++) {
          c.beginPath();
          for (let k = 0; k <= 3; k++) {
            const ang = g.visualTime * 1.6 + ((k * 2 + tri) * TAU) / 6;
            const px = center.x + Math.cos(ang) * rx * 0.86;
            const py = center.y + Math.sin(ang) * ry * 0.86;
            if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
          }
          c.closePath();
          c.strokeStyle = color + "aa";
          c.lineWidth = 1.8;
          c.stroke();
        }
        c.restore();
        for (let i = 0; i < 6; i++) {
          const angle = g.visualTime * 4.8 + (i * TAU) / 6,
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
            0.94,
            "#dcffe6",
          );
        }
      }
      if (a.kind === "storm") {
        c.save();
        c.globalCompositeOperation = "lighter";
        c.globalAlpha *= 0.78;
        c.beginPath();
        for (let k = 0; k <= 4; k++) {
          const ang = -g.visualTime * 2.1 + (k * TAU) / 4;
          const px = center.x + Math.cos(ang) * rx * 0.9;
          const py = center.y + Math.sin(ang) * ry * 0.9;
          if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
        }
        c.closePath();
        c.strokeStyle = "#c896ffaa";
        c.lineWidth = 2.2;
        c.stroke();
        c.strokeStyle = "#ffffff";
        c.lineWidth = 0.9;
        c.stroke();
        c.restore();
        for (let i = 0; i < 3; i++) {
          const angle = g.visualTime * 2.2 + (i * TAU) / 3,
            from = this.pos(
              a.x + Math.cos(angle) * a.r * 0.72,
              a.y + Math.sin(angle) * a.r * 0.72,
              76,
            ),
            to = this.pos(
              a.x - Math.sin(angle) * a.r * 0.58,
              a.y + Math.cos(angle) * a.r * 0.58,
              0,
            );
          this.lightning(from, to, g.visualTime + i, "#dfbeff", 0.68);
        }
      }
      if (a.once && !a.done) {
        const pulse = 0.65 + 0.35 * Math.sin(g.visualTime * 16);
        c.save();
        c.globalCompositeOperation = "lighter";
        c.globalAlpha *= pulse * 0.82;
        c.beginPath();
        c.moveTo(center.x - 9, center.y - 190);
        c.lineTo(center.x + 9, center.y - 190);
        c.lineTo(center.x + 14, center.y);
        c.lineTo(center.x - 14, center.y);
        c.closePath();
        c.fillStyle = color + "44";
        c.fill();
        c.beginPath();
        c.moveTo(center.x - 2.5, center.y - 190);
        c.lineTo(center.x + 2.5, center.y - 190);
        c.lineTo(center.x + 4, center.y);
        c.lineTo(center.x - 4, center.y);
        c.closePath();
        c.fillStyle = "#ffffffcc";
        c.fill();
        this.circle(center.x, center.y - 105 - a.clock * 60, 6, "#ffffff");
        c.restore();
      }
    }
  }
  lightning(from, to, seed, color = "#e8cfff", alpha = 1) {
    const c = this.ctx;
    const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const pts = [{ x: from.x, y: from.y }];
    for (let i = 1; i < 8; i++) {
      const u = i / 8;
      const offset = Math.sin(seed * 23 + i * 3.7) * Math.min(18, len * 0.13) * Math.sin(u * Math.PI);
      pts.push({ x: from.x + dx * u + nx * offset, y: from.y + dy * u + ny * offset });
    }
    pts.push({ x: to.x, y: to.y });
    c.save();
    c.globalCompositeOperation = "lighter";
    c.globalAlpha *= alpha;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.beginPath();
    c.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
    c.lineWidth = 8.5;
    c.strokeStyle = color + "77";
    c.stroke();
    c.lineWidth = 3.2;
    c.strokeStyle = color;
    c.stroke();
    c.lineWidth = 1.4;
    c.strokeStyle = "#ffffff";
    c.stroke();
    for (const idx of [2, 5]) {
      const b = pts[idx], dir = idx === 2 ? 1 : -1;
      const bx = b.x + dx * 0.14 + nx * dir * 16, by = b.y + dy * 0.14 + ny * dir * 16;
      c.beginPath();
      c.moveTo(b.x, b.y);
      c.lineTo(bx, by);
      c.lineWidth = 2.2;
      c.strokeStyle = color + "aa";
      c.stroke();
      c.lineWidth = 0.9;
      c.strokeStyle = "#ffffff";
      c.stroke();
    }
    c.beginPath();
    c.arc(to.x, to.y, 8, 0, TAU);
    c.strokeStyle = "#ffffffcc";
    c.lineWidth = 1.6;
    c.stroke();
    c.restore();
  }
  drawProjectiles() {
    const g = this.game,
      c = this.ctx;
    for (const s of g.projectiles) {
      if (s.delay > 0) {
        const from = this.pos(s.x, s.y, 25),
          to = this.pos(s.x + Math.cos(s.angle) * 310, s.y + Math.sin(s.angle) * 310, 25);
        this.line(from, to, "#ffbb9899", 2);
        continue;
      }
      const p = this.pos(s.x, s.y, 25),
        angle = Math.atan2(
          Math.sin(s.angle) * GROUND.sy,
          Math.cos(s.angle) * GROUND.sx,
        ),
        color = s.owner === "enemy" ? "#ffaf97" : QUALITY[s.tier ?? g.profile.inventory.find(i=>i.uid===g.profile.equipped.weapon)?.tier ?? 0].color;
      c.save();
      c.translate(p.x, p.y);
      c.rotate(angle);
      if(s.owner!=="enemy")qualityGlow(c,0,0,35,s.tier??g.profile.inventory.find(i=>i.uid===g.profile.equipped.weapon)?.tier??0,g.visualTime);
      c.save();
      if (s.owner !== "enemy") c.globalCompositeOperation = "lighter";
      const grad = c.createLinearGradient(-s.width * 5.4, 0, 28, 0);
      grad.addColorStop(0, color + "00");
      grad.addColorStop(0.65, color + "88");
      grad.addColorStop(1, "#ffffffdd");
      c.beginPath();
      c.moveTo(-s.width * 5.4, -s.width * 0.45);
      c.quadraticCurveTo(42, -s.width, 37, 0);
      c.quadraticCurveTo(42, s.width, -s.width * 5.4, s.width * 0.45);
      c.closePath();
      c.fillStyle = grad;
      c.fill();
      c.restore();
      if (s.kind === "orb") {
        c.save();
        if (s.owner !== "enemy") c.globalCompositeOperation = "lighter";
        this.circle(6, 0, s.owner === "hero" ? 11 : 7, color + "66");
        this.circle(6, 0, s.owner === "hero" ? 7.5 : 5.5, "#ffffff", color, 2);
        c.restore();
      } else if (s.kind === "dragon") {
        c.save();
        c.globalCompositeOperation = "lighter";
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(-62, 0);
        for (let i = 0; i <= 11; i++)
          c.lineTo(-62 + i * 11.5, Math.sin(i * 0.85 + g.visualTime * 14) * (11 + (11 - i) * 0.45));
        c.strokeStyle = "#ff8f3f99";
        c.lineWidth = 18;
        c.stroke();
        c.strokeStyle = "#ffe8aa";
        c.lineWidth = 7.5;
        c.stroke();
        c.strokeStyle = "#ffffff";
        c.lineWidth = 2.4;
        c.stroke();
        this.circle(64, -1, 14, "#ffae5588");
        this.circle(65, -1, 7.5, "#fff8e0");
        c.restore();
      } else
        this.drawSword(
          0,
          0,
          0,
          s.boosted ? 1.4 : 0.82,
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
        color = QUALITY[f.tier]?.color || f.color || g.cls.color;
      c.save();
      c.globalAlpha = f.type === "castEcho" ? 1 : 1 - t;
      if (f.type === "castEcho") drawCastEcho(this,f,t);
      else if (f.type === "lightning")
        this.lightning(
          this.pos(f.x, f.y, 34),
          this.pos(f.tx, f.ty, 32),
          g.visualTime,
          color,
        );
      else if (["slash", "spin", "thrust"].includes(f.type)) {
        c.globalCompositeOperation = "lighter";
        c.translate(p.x, p.y - 22);
        c.scale(GROUND.sx, GROUND.sy);
        c.rotate(f.angle || 0);
        c.lineCap = "round";
        if (f.type === "thrust") {
          const len = (f.r || 320) * (0.55 + t * 0.45),
            hw = 28 * (1 - t * 0.55);
          // Tapered piercing spear shock-cone + razor core + twin sonic rings
          c.beginPath();
          c.moveTo(-18, 0);
          c.lineTo(len * 0.35, -hw);
          c.lineTo(len, 0);
          c.lineTo(len * 0.35, hw);
          c.closePath();
          c.fillStyle = color + "88";
          c.fill();
          c.beginPath();
          c.moveTo(-6, 0);
          c.lineTo(len * 0.45, -hw * 0.36);
          c.lineTo(len * 1.04, 0);
          c.lineTo(len * 0.45, hw * 0.36);
          c.closePath();
          c.fillStyle = "#fff8dc";
          c.fill();
          for (const frac of [0.28, 0.62]) {
            c.beginPath();
            c.ellipse(len * frac, 0, Math.max(4, hw * 0.28), hw * (1.25 - frac * 0.4), 0, 0, TAU);
            c.strokeStyle = "#fff4cc";
            c.lineWidth = 3 * (1 - t) + 1.2;
            c.stroke();
          }
        } else {
          const rad = (f.r || 150) * (0.74 + t * 0.28),
            start = f.type === "spin" ? t * 9.5 : -0.95,
            end = f.type === "spin" ? t * 9.5 + 5.2 : 0.95;
          c.beginPath();
          c.arc(0, 0, rad, start, end);
          c.strokeStyle = color + "88";
          c.lineWidth = 26 * (1 - t) + 3;
          c.stroke();
          c.beginPath();
          c.arc(0, 0, rad * 0.97, start + 0.08, end - 0.08);
          c.strokeStyle = "#fff4cc";
          c.lineWidth = 10 * (1 - t) + 2;
          c.stroke();
          c.beginPath();
          c.arc(0, 0, rad * 0.95, start + 0.18, end - 0.18);
          c.strokeStyle = "#ffffff";
          c.lineWidth = 3 * (1 - t) + 1;
          c.stroke();
        }
      } else if (["meteor", "judgment"].includes(f.type)) {
        c.globalCompositeOperation = "lighter";
        this.groundRing(
          f.x,
          f.y,
          f.r * (0.58 + t * 0.95),
          color,
          color + "28",
          5 * (1 - t) + 1.4,
        );
        this.groundRing(
          f.x,
          f.y,
          f.r * (0.32 + t * 1.15),
          "#ffffffcc",
          null,
          2.2 * (1 - t) + 0.8,
        );
        // Sky impact pillar fading out after strike
        const bw = (f.type === "judgment" ? 26 : 34) * (1 - t * 0.7);
        c.beginPath();
        c.moveTo(p.x - bw, p.y - 260);
        c.lineTo(p.x + bw, p.y - 260);
        c.lineTo(p.x + bw * 1.2, p.y);
        c.lineTo(p.x - bw * 1.2, p.y);
        c.closePath();
        c.fillStyle = color + "44";
        c.fill();
        if (f.type === "meteor")
          this.drawSword(
            p.x,
            p.y - 95 * (1 - t),
            Math.PI / 2,
            2.7 * (1 - t * 0.28),
            "#f6f9ca",
          );
        else
          this.lightning({ x: p.x - 16, y: p.y - 265 }, p, g.visualTime, color);
      } else {
        c.globalCompositeOperation = "lighter";
        this.groundRing(
          f.x,
          f.y,
          (f.r || 60) * (0.5 + t),
          color,
          color + "18",
          3.4 * (1 - t) + 1,
        );
      }
      c.restore();
    }
    for (const particle of g.particles) {
      const p = this.pos(particle.x, particle.y, particle.z);
      c.save();
      c.globalCompositeOperation = "lighter";
      c.globalAlpha = Math.min(1, particle.life * 3);
      this.circle(p.x, p.y, particle.size * 1.15, particle.color);
      c.restore();
    }
    c.save();
    c.shadowBlur = 3;
    c.shadowColor = "#0e241c";
    for (const t of g.texts) {
      const p = this.pos(t.x, t.y, t.z);
      c.globalAlpha = Math.min(1, t.life * 3);
      if(t.channel==="skill") {
        const w=Math.min(224,t.text.length*14+24),x=Math.max(w/2+12,Math.min(W-w/2-12,p.x));
        const y=Math.max(184,p.y-112);
        this.rect(x-w/2,y-13,w,26,7,"#172338ed",t.color+"8a");
        this.text(t.text,x,y,14,"#fff4e3","center","700");
      } else this.text(t.text, p.x, p.y, t.large ? 19 : 13, t.color, "center", "700");
    }
    c.restore();
  }
  worldScene() {
    const g = this.game,
      c = this.ctx;
    c.save();
    c.beginPath();
    c.rect(0, 0, W, this.viewportHeight||H);
    c.clip();
    if (g.profile.settings.shake && g.shake > 0)
      c.translate(
        Math.sin(g.visualTime * 100) * g.shake * 15,
        Math.cos(g.visualTime * 86) * g.shake * 9,
      );
    this.ground();
    const lighting = c.lighting === true;
    const bloom = lighting
      ? c.drawBattleLights(g, (x,y,z) => this.pos(x,y,z), tier => QUALITY[tier]?.color, W, this.viewportHeight||H)
      : null;
    this.drawEscortGuide();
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
    if (lighting) c.beginShadowLayer();
    for (const actor of actors)
      if (actor.kind === "hero") this.hero();
      else if (actor.kind === "prop") this.prop(actor);
      else if (actor.kind === "object") this.object(actor);
      else if (actor.kind === "pet") {
        const p = this.pos(actor.x, actor.y);
        drawPet(this, actor.petId, p.x, p.y - 3, 1, g.visualTime);
      } else this.enemy(actor);
    if (lighting) c.endShadowLayer();
    this.drawProjectiles();
    bloom?.();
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
    c.fillRect(0, 0, W, this.viewportHeight||H);
    if (g.flash > 0) {
      c.fillStyle = `rgba(211,77,50,${g.flash * 1.3})`;
      c.fillRect(0, 0, W, this.viewportHeight||H);
    }
    c.restore();
  }
  minimap() {
    const g = this.game,
      c = this.ctx,
      l = g.world.layout,
      x = 309,
      y = 117,
      w = 108,
      h = 108;
    const scale = Math.min((w - 10) / l.width, (h - 10) / l.height);
    const px = (v) => x + w / 2 + v * scale,
      py = (v) => y + h / 2 + v * scale;
    this.rect(x, y, w, h, 8, "#9ca4bb", "#d3d1e4");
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
    if (g.stage.type === "escort" && l.route?.length) {
      const boat = g.world.objects.find((o) => o.type === "escort");
      c.beginPath();
      if (boat) c.moveTo(px(boat.x), py(boat.y));
      for (let i = boat ? boat.waypoint : 0; i < l.route.length; i++)
        c.lineTo(px(l.route[i].x), py(l.route[i].y));
      c.strokeStyle = "#f4d892cc";
      c.lineWidth = 2;
      c.stroke();
      const end = l.route[l.route.length - 1];
      this.circle(px(end.x), py(end.y), 4, "#ffe59c", "#6f4f1d");
    }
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
    const escortBoat =
      g.stage.type === "escort"
        ? g.world.objects.find((o) => o.type === "escort")
        : null;
    for (const e of g.enemies)
      if (escortBoat && (range(e, escortBoat) < 72 || (e.escortHit || 0) > 0))
        this.circle(px(e.x), py(e.y), 3.8, "#ff6e5e", "#5b1a14");
      else if ((e.goalId && e.goalId === target?.id) || e.guardFor)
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
    return drawBattleHud(this);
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
    this.circle(x, y + 3, r, "#0d1429a6");
    const fill = c.createRadialGradient(x - 6, y - 8, 1, x, y, r);
    fill.addColorStop(0, "#546083e6");
    fill.addColorStop(1, "#24304cf2");
    this.circle(x, y, r, fill, disabled ? "#727b94" : "#ded3e58f", 2);
    this.circle(x, y, r - 4, null, "#c4bfdf33");
    const tier=disabled?-1:id.startsWith("skill")?Math.min(5,g.profile.skillLevels[g.profile.classId][+id.slice(-1)]||0):2;
    qualityGlow(c,x,y,r*2,tier,g.visualTime);
    this.gearIcon(icon, x, y - 2, r * 1.25, disabled ? "#809c88" : g.cls.color,{tier});
    if (cooldown > 0) {
      const total=id.startsWith("skill")?g.cls.skills[+id.slice(-1)].cd:24;
      c.save();c.beginPath();c.arc(x,y,r-1,-Math.PI/2,-Math.PI/2+TAU*Math.min(1,cooldown/total));
      c.strokeStyle="#e2d6f5";c.lineWidth=2.5;c.stroke();c.restore();
      this.rect(x+3,y+9,29,18,6,"#15203aeb","#c4bfdf66");
      this.text(
        cooldown.toFixed(cooldown < 10 ? 1 : 0),
        x+17,
        y+18,
        11,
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
}
