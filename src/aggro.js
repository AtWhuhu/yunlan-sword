import { range } from "./world.js";

export function awarenessRanges(enemy) {
  if (enemy.trial) return { detect: 1600, leash: 2000, roam: 0 };
  // 战场妖灵全程追击，不回巢。
  if (enemy.arena && !enemy.guardFor) return { detect: 2400, leash: 4000, roam: 0 };
  if (enemy.boss) return { detect: 450, leash: 800, roam: 18 };
  if (enemy.guardFor || enemy.goalId)
    return { detect: enemy.elite ? 310 : 220, leash: 260, roam: 24 };
  if (enemy.elite) return { detect: 310, leash: 620, roam: 28 };
  return { detect: enemy.skin === 3 ? 240 : 185, leash: 460, roam: 34 };
}

export function initAwareness(enemy, home = enemy) {
  const valid = (n, fallback) => (Number.isFinite(n) ? n : fallback);
  enemy.home = {
    x: valid(enemy.home?.x, home.x),
    y: valid(enemy.home?.y, home.y),
  };
  if (!["idle", "chase", "return"].includes(enemy.aggro)) enemy.aggro = "idle";
  enemy.alert = Math.min(1.2, Math.max(0, valid(enemy.alert, 0)));
  enemy.peace = Math.min(2, Math.max(0, valid(enemy.peace, 0)));
  enemy.patrolClock = Math.min(6, Math.max(0, valid(enemy.patrolClock, 0)));
  enemy.patrol = null;
  enemy.route = [];
  enemy.navClock = 0;
  return enemy;
}

export function provokeEnemy(enemy) {
  if (enemy.aggro === "return") return false;
  if (enemy.aggro !== "chase") {
    enemy.alert = 1.2;
    enemy.route = [];
    enemy.navClock = 0;
  }
  enemy.aggro = "chase";
  enemy.peace = 0;
  return true;
}

// Intent is kept separate from locomotion/attacks so an unaware creature can
// never run the combat branch merely because an ability timer has expired.
export function awarenessIntent(
  enemy,
  player,
  dt,
  time,
  grace = 0,
  post = null,
) {
  if (!enemy.home) initAwareness(enemy);
  const home = post || enemy.home,
    ranges = awarenessRanges(enemy),
    homeDistance = range(enemy, home),
    playerDistance = range(player, home);
  enemy.alert = Math.max(0, enemy.alert - dt);
  enemy.peace = Math.max(0, enemy.peace - dt);
  if (
    enemy.aggro !== "return" &&
    (homeDistance > ranges.leash ||
      (enemy.aggro === "chase" && playerDistance > ranges.leash))
  ) {
    enemy.aggro = "return";
    enemy.aimShot = null;
    enemy.windup = 0;
    enemy.route = [];
    enemy.navClock = 0;
  }
  if (enemy.aggro === "return") {
    if (homeDistance <= 16) {
      enemy.aggro = "idle";
      enemy.peace = 2;
      enemy.route = [];
      enemy.aimShot = null;
      return { kind: "reset", target: home };
    }
    return { kind: "return", target: home };
  }
  let awoke = false;
  if (
    enemy.aggro === "idle" &&
    grace <= 0 &&
    enemy.peace <= 0 &&
    range(enemy, player) < ranges.detect &&
    playerDistance <= ranges.leash
  ) {
    provokeEnemy(enemy);
    awoke = true;
  }
  if (enemy.aggro === "chase") return { kind: "chase", target: player, awoke };
  enemy.patrolClock -= dt;
  if (!enemy.patrol || enemy.patrolClock <= 0) {
    const a = enemy.id * 1.713 + Math.floor(time / 6) * 1.1;
    enemy.patrol = {
      x: home.x + Math.cos(a) * ranges.roam,
      y: home.y + Math.sin(a) * ranges.roam,
    };
    enemy.patrolClock = 3 + (enemy.id % 4) * 0.6;
  }
  return { kind: "idle", target: enemy.patrol };
}
