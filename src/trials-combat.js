// tower combat driver: three waves inside a 60 second limit per floor
import { challengeName, TOWER_LIMIT } from "./trials.js";

export function updateChallenge(g, dt) {
  const c = g.mission.challenge;
  if (!c || c.finished || c.timeout || g.inCamp || g.mode !== "playing") return;
  g.mission.time += dt;
  c.time += dt;
  // timeout at 60 seconds fails the floor
  if (c.time >= TOWER_LIMIT) {
    c.timeout = true;
    g.mission.failed = true;
    g.mode = "dead";
    g.emit("defeat");
    g.notify(`${challengeName(c)}时限已到 · 本层未通`, "#ffc4a2");
    g.saveNow();
    return;
  }
  if (g.enemies.some((e) => e.hp > 0)) return;
  if (c.wave >= 3) {
    c.finished = true;
    g.mission.finished = true;
    g.mode = "victory";
    g.claimVictory();
    g.emit("victory");
    g.notify(
      `${challengeName(c)}已清 · ${c.rewarded ? "首通奖励已领取" : "重修不重复给奖励"}`,
    );
    g.saveNow();
    return;
  }
  c.clock -= dt;
  if (c.clock > 0) return;
  c.clock = 2;
  c.wave++;
  const count = 8 + c.wave * 4,
    floor = c.id;
  const summon = (i, elite = false, boss = false) => {
    const angle = i * 2.4,
      r = 220 + (i % 3) * 30;
    const e = g.spawn({
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
      elite,
      boss,
      skin: i % 4,
    });
    if (!e) return;
    const scale = boss
      ? 1 + floor * 0.06 + floor * floor * 0.0025
      : elite
        ? 3 + floor * 0.16 + floor * floor * 0.005
        : 5 + floor * 0.3 + floor * floor * 0.02;
    e.hp = e.maxHP = Math.round(e.maxHP * scale);
    e.damage *= 1 + floor * 0.09;
    e.aggro = "chase";
  };
  for (let i = 0; i < count; i++) summon(i);
  if (c.wave === 3) summon(count, true, floor % 5 === 0);
  g.floating(`第${c.wave}波`, g.player.x, g.player.y - 45, "#ffe1a0", true);
  g.notify(`第${c.wave}/3波 · 60息内斩尽`);
}
