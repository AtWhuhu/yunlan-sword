import { challengeName } from "./trials.js";
export function updateChallenge(g, dt) {
  const c = g.mission.challenge;
  if (!c || c.finished || g.inCamp || g.mode !== "playing") return;
  g.mission.time += dt;
  if (c.kind === "daily" && c.id === "meridian") {
    g.trialHazardClock = (g.trialHazardClock ?? 8) - dt;
    if (g.trialHazardClock <= 0) {
      g.trialHazardClock = 8;
      g.hazard(g.player.x, g.player.y, 75, 1.5, 110, "circle");
    }
  }
  if (g.enemies.some((e) => e.hp > 0)) return;
  if (c.wave >= 3) {
    c.finished = true;
    g.mission.finished = true;
    g.mode = "victory";
    g.claimVictory();
    g.emit("victory");
    g.notify(
      `${challengeName(c)}已清 · ${c.rewarded ? "养成材料已领取" : c.claimed ? "重修不重复给材料" : "本次日期变更，材料未领"}`,
    );
    g.saveNow();
    return;
  }
  c.clock -= dt;
  if (c.clock > 0) return;
  c.clock = 2;
  c.wave++;
  const count = 8 + c.wave * 4,
    floor = c.kind === "tower" ? c.id : 0;
  const summon = (i, elite = false, boss = false) => {
    const angle = i * 2.4,
      r = 220 + (i % 3) * 30;
    const e = g.spawn({
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
      elite,
      boss,
      skin: c.id === "meridian" ? (i % 2 ? 0 : 3) : i % 4,
    });
    if (!e) return;
    const scale =
      c.kind === "daily"
        ? elite
          ? 5
          : c.wave + 6
        : boss
          ? 1 + floor * 0.06 + floor * floor * 0.0025
          : elite
            ? 3 + floor * 0.16 + floor * floor * 0.005
            : 5 + floor * 0.3 + floor * floor * 0.02;
    e.hp = e.maxHP = Math.round(
      e.maxHP * scale * (c.id === "forge" ? 1.25 : 1),
    );
    e.damage *= c.kind === "daily" ? 2.6 : 1 + floor * 0.09;
    e.speed *= c.id === "flight" ? 1.15 : c.id === "forge" ? 0.85 : 1;
    e.aggro = "chase";
  };
  for (let i = 0; i < count; i++) summon(i);
  if (c.wave === 3) {
    summon(count, true, c.kind === "tower" && floor % 5 === 0);
    if (c.id === "forge") summon(count + 1, true);
  }
  g.floating(`第${c.wave}波`, g.player.x, g.player.y - 45, "#ffe1a0", true);
  g.notify(`第${c.wave}/3波 · 留意精英与首领预警`);
}
