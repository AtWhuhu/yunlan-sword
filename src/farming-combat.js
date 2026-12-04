// farm-hunt online driving: P2 patrols are free, no budget and no elixirs
import { range } from "./world.js";

export function updateFarming(g, dt) {
  const run = g.farmRun;
  if (!run) return true;
  run.elapsed = Math.min(run.seconds, run.elapsed + dt);
  let reason = g.farmStopReason;
  if (run.elapsed >= run.seconds) reason = "达到时限";
  else if (g.player.hp <= g.stats.hp * 0.25) reason = "气血危险，已撤离";
  else if (g.profile.inventory.length >= 120 && g.profile.vault.length >= 600)
    reason = "行囊与宝库已满";
  if (reason) {
    g.stopFarming(reason);
    return false;
  }
  g.gatherClock = 2;
  g.farmBrain = (g.farmBrain || 0) - dt;
  if (g.farmBrain > 0) return true;
  g.farmBrain = 0.35;
  const target = g.nearest(Infinity);
  if (!target) return true;
  const distance = range(target, g.player);
  if (Math.hypot(g.move.x, g.move.y) < 0.05) {
    if (distance > 190) g.moveTo(target.x, target.y);
    else if (distance < 100)
      g.moveTo(
        g.player.x + ((g.player.x - target.x) / Math.max(1, distance)) * 125,
        g.player.y + ((g.player.y - target.y) / Math.max(1, distance)) * 125,
      );
    else {
      g.moveTarget = null;
      g.moveRoute = [];
    }
  }
  if (distance < 370 && g.profile.settings.autoSkills) {
    g.autoSkills();
  }
  if (
    distance < 100 &&
    g.player.hp < g.stats.hp * 0.65 &&
    g.dodgeCharges > 0 &&
    g.dodgeCooldown <= 0
  ) {
    const old = { ...g.move };
    g.setMove(
      (g.player.x - target.x) / Math.max(1, distance),
      (g.player.y - target.y) / Math.max(1, distance),
    );
    g.dodge();
    g.move = old;
  }
  return true;
}
