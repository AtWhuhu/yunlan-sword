import { PETS, ARTIFACTS, growthUnlocked } from "./growth.js";
import { moveBody, range, canStand } from "./world.js";

export function updateGrowthCombat(g, dt) {
  for (const key of [
    "petClock",
    "artifactCooldown",
    "growthChainClock",
    "growthHealClock",
  ])
    g[key] = Math.max(0, (g[key] || 0) - dt);
  const p = g.profile,
    owned = growthUnlocked(p, "pets") && p.growth.pets[p.growth.pet];
  if (!owned) {
    g.petActor = null;
    return;
  }
  const id = p.growth.pet,
    spec = PETS[id];
  if (!g.petActor || g.petActor.petId !== id)
    g.petActor = {
      petId: id,
      x: g.player.x,
      y: g.player.y,
      facing: 0,
      route: [],
      navClock: 0,
    };
  const actor = g.petActor,
    d = range(actor, g.player);
  if (d > 700)
    Object.assign(actor, {
      x: g.player.x,
      y: g.player.y + (canStand(g.world, g.player.x, g.player.y + 20) ? 20 : 0),
    });
  else if (d > 56) {
    actor.facing = Math.atan2(g.player.y - actor.y, g.player.x - actor.x);
    g.advanceEnemy(actor, actor.facing, g.stats.speed * 1.2, dt, g.player);
  }
  if (g.inCamp || g.petClock > 0) return;
  const target = g.enemies
    .filter((e) => e.hp > 0 && e.aggro === "chase" && range(e, actor) < 500)
    .sort((a, b) => range(a, actor) - range(b, actor))[0];
  if (!target) return;
  g.petClock = spec.cd * (g.boonFx?.petCdMult ?? 1);
  const factor =
      (0.6 + owned.level * 0.08 + owned.star * 0.15) *
      (g.boonFx?.petDamage ?? 1),
    angle = Math.atan2(target.y - actor.y, target.x - actor.x);
  if (id === "ember") {
    const n = 1 + Math.floor(owned.star / 2) + (owned.level >= 5 ? 1 : 0);
    for (let i = 0; i < n; i++)
      g.shoot(angle + (i - (n - 1) / 2) * 0.2, {
        x: actor.x,
        y: actor.y - 12,
        kind: "feather",
        color: spec.color,
        damage: g.stats.atk * factor,
        life: 0.95,
        speed: 550,
        pierce: 3,
      });
  } else if (id === "moss") {
    const heal = Math.min(
      g.stats.hp - g.player.hp,
      g.stats.hp * (0.035 + owned.level * 0.003 + owned.star * 0.007),
    );
    g.player.hp += heal;
    g.radialDamage(actor.x, actor.y, 145, g.stats.atk * factor * 0.65, 1.2);
    for (const e of g.enemies)
      if (
        e.hp > 0 &&
        !e.boss &&
        e.aggro !== "return" &&
        range(e, actor) < 145
      ) {
        const distance = Math.max(1, range(e, actor));
        moveBody(
          g.world,
          e,
          ((e.x - actor.x) * 45) / distance,
          ((e.y - actor.y) * 45) / distance,
        );
      }
    g.effect("heal", g.player.x, g.player.y, {
      r: 95,
      life: 0.7,
      max: 0.7,
      color: spec.color,
    });
    if (heal > 0)
      g.floating(
        "青息 +" + Math.round(heal),
        g.player.x,
        g.player.y,
        spec.color,
      );
  } else {
    g.radialDamage(
      target.x,
      target.y,
      100 + owned.level * 3,
      g.stats.atk * factor,
      2.4,
    );
    g.effect("spin", target.x, target.y, {
      r: 110,
      life: 0.6,
      max: 0.6,
      color: spec.color,
    });
  }
  g.burst(actor.x, actor.y, spec.color, 6);
}

export function castArtifact(g) {
  const p = g.profile,
    id = p?.growth.artifact,
    owned = p?.growth.artifacts[id];
  if (
    !g.active ||
    g.inCamp ||
    !owned ||
    !growthUnlocked(p, "artifacts") ||
    g.artifactCooldown > 0
  )
    return false;
  const level = owned.level,
    spec = ARTIFACTS[id],
    a = g.aim(),
    player = g.player,
    waves = 1 + Math.floor(level / 3);
  g.artifactCooldown =
    spec.cd * (1 - level * 0.012) * (g.boonFx?.artifactCdMult ?? 1);
  if (id === "seal") {
    const count = 3 + Math.floor(level / 3) * 2;
    for (let i = 0; i < count; i++)
      g.shoot(a + (i - (count - 1) / 2) * 0.16, {
        kind: "sword",
        skill: "seal",
        damage: g.stats.atk * (1.25 + level * 0.16),
        boosted: true,
        width: 20,
        life: 0.95,
        speed: 520,
        pierce: 12,
      });
  } else {
    const target = id === "bell" ? g.nearest(360) || player : player,
      center = { x: target.x, y: target.y },
      radius = 155 + level * 7;
    if (id === "mirror")
      player.shield = Math.max(
        player.shield,
        g.stats.hp * (0.12 + level * 0.015),
      );
    if (id === "bell") {
      for (const e of g.enemies)
        if (
          e.hp > 0 &&
          !e.boss &&
          !e.elite &&
          e.aggro !== "return" &&
          range(e, center) < 240 + level * 10
        ) {
          const d = Math.max(1, range(e, center)),
            step = Math.min(d, 110);
          moveBody(
            g.world,
            e,
            ((center.x - e.x) * step) / d,
            ((center.y - e.y) * step) / d,
          );
        }
    }
    for (let i = 0; i < waves; i++)
      g.areas.push({
        kind: "spin",
        ...center,
        r: radius,
        curR: 28,
        expand: true,
        hits: [],
        life: 0.36 + i * 0.35,
        max: 0.36 + i * 0.35,
        clock: i * 0.35,
        once: true,
        damage: g.stats.atk * (0.9 + level * 0.12),
      });
    g.effect("spin", center.x, center.y, {
      r: radius,
      color: spec.color,
      life: 1,
      max: 1,
    });
  }
  g.floating(spec.name, player.x, player.y - 20, spec.color, true);
  g.emit("cast", { style: "orbit" });
  g.shake = 0.1;
  return true;
}

export function growthHit(g, enemy, damage, crit, secondary) {
  const rank = g.growth?.chain || 0;
  if (secondary || !crit || !rank || damage <= 0 || g.growthChainClock > 0)
    return;
  g.growthChainClock = 2.5;
  const targets = g.enemies
    .filter(
      (e) =>
        e.id !== enemy.id &&
        e.hp > 0 &&
        e.aggro !== "return" &&
        range(e, enemy) < 230,
    )
    .sort((a, b) => range(a, enemy) - range(b, enemy))
    .slice(0, 1 + Math.floor(rank / 3));
  for (const e of targets) {
    g.effect("lightning", enemy.x, enemy.y, {
      tx: e.x,
      ty: e.y,
      life: 0.25,
      max: 0.25,
      color: "#d4bbff",
      chain: true,
    });
    g.hitEnemy(e, damage * (0.15 + rank * 0.1), { secondary: true });
  }
}

export function growthKill(g, enemy) {
  if (g.growth?.healKill > 0 && !(g.growthHealClock > 0)) {
    g.growthHealClock = 0.6;
    g.player.hp = Math.min(
      g.stats.hp,
      g.player.hp + g.stats.hp * g.growth.healKill,
    );
  }
  const awakened = g.profile.realm > 0;
  if (awakened || enemy.sealMarked)
    g.deathBursts.push({
      x: enemy.x, y: enemy.y,
      r: 104 + (awakened ? g.growth.burstRange : 0) + (enemy.sealMarked ? 18 : 0),
      damage: g.stats.atk * ((awakened ? 0.9 + g.growth.burstAmp : 0.72) + (awakened && enemy.sealMarked ? 0.22 : 0)),
      delay: 0.11,
    });
}

export const MAX_DEATH_BURSTS_PER_FRAME = 8;

export function processDeathBursts(g, dt) {
  if (dt !== undefined) {
    const pending = [];
    let fired = 0;
    for (const item of g.deathBursts) {
      if (item.delay > 0) item.delay -= dt;
      if (item.delay <= 0 && fired < MAX_DEATH_BURSTS_PER_FRAME) {
        fired++;
        // Tag as deathBurst so fx.js renders at most 2 subtle ripples instead of per-mob skill casts.
        g.effect("spin", item.x, item.y, { r: item.r, color: "#ffb180", life: 0.28, max: 0.28, deathBurst: true });
        g.radialDamage(item.x, item.y, item.r, item.damage, 0, true);
      } else {
        pending.push(item);
      }
    }
    g.deathBursts = pending;
    return;
  }
  for (let i = 0; i < MAX_DEATH_BURSTS_PER_FRAME && g.deathBursts.length; i++) {
    const {x, y, r, damage} = g.deathBursts.shift();
    // Tag as deathBurst so fx.js renders at most 2 subtle ripples instead of per-mob skill casts.
    g.effect("spin", x, y, { r, color: "#ffb180", life: 0.28, max: 0.28, deathBurst: true });
    g.radialDamage(x, y, r, damage, 0, true);
  }
}
