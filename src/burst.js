// 剑意无双 + 凌波破招: cc-free constants and pure helpers for the burst
// gauge, the unleash blast, and the dodge-parry threat check. Engine keeps
// the mutable state; these functions never touch Cocos.

export const BURST_MAX = 100;
export const BURST_GAIN = Object.freeze({
  hit: 2.5,
  kill: 4.5,
  elite: 18,
  parry: 40,
});
export const BURST_HIT_THROTTLE = 0.12;
export const BURST_DURATION = 8;
export const BURST_BUFF = Object.freeze({
  cdRate: 2,
  haste: 0.35,
  regen: 2,
  crit: 0.2,
  damage: 1.28,
});
export const PARRY_WINDOW = 0.35;
export const PARRY_INVINCIBLE = 0.85;
export const PARRY_COOLDOWN = 1.2;
export const UNLEASH_RADIUS = 860;
export const UNLEASH_DAMAGE = 7.5;

export function newBurstState() {
  return { gauge: 0, active: 0, hitClock: 0, parryClock: 0 };
}

export function cleanBurstState(raw) {
  const s = newBurstState();
  const g = Number(raw?.gauge);
  s.gauge = Math.min(BURST_MAX, Math.max(0, Number.isFinite(g) ? g : 0));
  return s;
}

export const burstActive = (s) => !!s && s.active > 0;

// No charge while the burst is running.
export function gainBurst(s, amount) {
  if (!s || s.active > 0) return;
  s.gauge = Math.min(BURST_MAX, s.gauge + amount);
}

// Is a dodge right now inside the 凌波破招 window? Mirrors the hazard inside
// test in updateHazards (circle vs charge rect), projectile closest approach
// within PARRY_WINDOW, and melee windup range.
export function parryThreat(player, hazards, projectiles, enemies) {
  for (const h of hazards ?? []) {
    if (!(h.delay > 0 && h.delay <= PARRY_WINDOW)) continue;
    if (h.kind === "charge") {
      const x = player.x - h.x,
        y = player.y - h.y,
        forward = x * Math.cos(h.angle) + y * Math.sin(h.angle),
        side = Math.abs(x * Math.sin(h.angle) - y * Math.cos(h.angle));
      if (forward > -15 && forward < h.r && side < 52) return true;
    } else if (Math.hypot(h.x - player.x, h.y - player.y) < h.r) return true;
  }
  for (const s of projectiles ?? []) {
    if (s.owner !== "enemy" || s.life <= 0 || s.delay > 0) continue;
    const vx = Math.cos(s.angle) * s.speed,
      vy = Math.sin(s.angle) * s.speed;
    const t = Math.min(
      PARRY_WINDOW,
      Math.max(
        0,
        ((player.x - s.x) * vx + (player.y - s.y) * vy) / (vx * vx + vy * vy || 1),
      ),
    );
    if (
      Math.hypot(player.x - (s.x + vx * t), player.y - (s.y + vy * t)) <
      (s.width || 0) + 14
    )
      return true;
  }
  for (const e of enemies ?? [])
    if (
      e.hp > 0 &&
      e.windup > 0 &&
      Math.hypot(e.x - player.x, e.y - player.y) <= (e.radius || 0) + 40
    )
      return true;
  return false;
}
