import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/engine.js";
import { newProfile, cleanProfile } from "../src/profile.js";
import { STAGES } from "../src/content.js";
import { makeItem, forgeCost, forgeEquipment } from "../src/equipment.js";
import { seeded } from "../src/world.js";
import {
  beginFarming,
  FARM_LIMIT,
  settleOffline,
  farmingQuote,
  farmingRules,
  repeatEntryFee,
  monsterUpkeep,
  canAutoSell,
  saleValue,
  fundEnemy,
  chargeFundedEnemy,
  releaseReservations,
  finishFarming,
} from "../src/farming.js";
import { View } from "../src/render.js";

function game(seed = 16) {
  const g = new Game(null, seeded(seed));
  g.start();
  g.profile.completed = [0, 1, 2, 3, 4, 5, 6, 7];
  g.profile.unlocked = 8;
  g.profile.realm = 2;
  g.profile.coins = 3000;
  g.refreshStats();
  return g;
}
test("farming rejects locked, unsafe, unaffordable and duplicate requests without spending", () => {
  const g = game(),
    p = g.profile;
  for (const options of [
    { stageId: 10 },
    { budget: 30000 },
    { kind: "payment" },
  ]) {
    const before = JSON.stringify(p);
    assert.ok(g.startFarming(options).error);
    assert.equal(JSON.stringify(p), before);
  }
  assert.ok(farmingQuote(p, { power: 1 }, { stageId: 0 }).error);
  p.completed = [];
  assert.ok(g.startFarming({ stageId: 0 }).error);
  p.completed = [0, 1];
  assert.ok(g.startFarming({ kind: "offline", stageId: 0 }).done);
  const before = JSON.stringify(p);
  assert.ok(g.startFarming({ kind: "online" }).error);
  assert.equal(JSON.stringify(p), before);
});
test("real online controller moves, uses skills, loots and stops within the reserved budget without clearing quests", () => {
  const g = game(),
    p = g.profile,
    before = p.coins,
    start = { x: g.player.x, y: g.player.y },
    clears = [...p.completed];
  assert.ok(g.startFarming({ kind: "online", stageId: 0, budget: 300 }).done);
  for (let i = 0; i < 18000 && g.farmRun; i++) g.update(0.05);
  const report = p.farming.last;
  assert.ok(report && report.kills > 0);
  assert.ok(report.spent <= report.budget);
  assert.equal(p.coins, before - report.spent + report.earned);
  assert.ok(g.events.some((e) => e.type === "skill"));
  assert.ok(report.elapsed > 0 && report.elapsed < 900);
  assert.deepEqual(p.completed, clears);
  assert.equal(g.inCamp, true);
  assert.equal(p.farming.pending, null);
  assert.equal(g.enemies.length, 0);
  assert.ok(p.coins >= 100);
});
test("spawn reservations charge once, release despawns and refund unused money exactly once", () => {
  const g = game(),
    p = g.profile,
    before = p.coins;
  const run = beginFarming(
      p,
      g.stats,
      { kind: "online", stageId: 0, budget: 300 },
      1000,
    ).run,
    enemy = { id: 123, hp: 20 };
  const available = run.available;
  assert.ok(fundEnemy(run, enemy, STAGES[0]));
  assert.ok(fundEnemy(run, enemy, STAGES[0]));
  assert.equal(run.available, available - farmingRules(STAGES[0]).normal);
  releaseReservations(run, []);
  assert.equal(run.available, available);
  assert.ok(fundEnemy(run, enemy, STAGES[0]));
  assert.ok(chargeFundedEnemy(run, enemy));
  assert.equal(chargeFundedEnemy(run, enemy), false);
  const report = finishFarming(p, "test", 2000);
  assert.equal(p.coins, before - report.spent);
  assert.equal(finishFarming(p), null);
  assert.equal(p.coins, before - report.spent);
});
test("online manual stop, time, danger and full-storage limits preserve money and protected ground gear", () => {
  for (const reason of ["manual", "time", "danger"]) {
    const g = game(),
      before = g.profile.coins;
    g.startFarming({ kind: "online", stageId: 0 });
    if (reason === "manual") g.stopFarming();
    else {
      if (reason === "time") g.farmRun.elapsed = 300;
      else g.player.hp = 1;
      if (reason === "time") g.farmRun.seconds = 300;
      g.update(0.05);
    }
    const r = g.profile.farming.last;
    assert.ok(r);
    assert.equal(g.profile.coins, before - r.spent + r.earned);
    assert.equal(g.inCamp, true);
  }
  const g = game(),
    p = g.profile;
  g.startFarming({ kind: "online", stageId: 0 });
  while (p.inventory.length < 120) p.inventory.push(makeItem(p, g.random, 0));
  while (p.vault.length < 600) p.vault.push(makeItem(p, g.random, 0));
  const rare = makeItem(p, g.random, 0, { tier: 5 });
  g.drop(g.player.x, g.player.y, "item", { item: rare });
  g.update(0.05);
  assert.equal(g.farmRun, null);
  assert.equal(g.paused, true);
  assert.ok(g.drops.some((d) => d.item?.uid === rare.uid));
  assert.equal(g.enemies.length, 0);
  const restored = new Game(JSON.parse(JSON.stringify(g.toSave())), seeded(17));
  restored.start();
  assert.ok(restored.drops.some((d) => d.item?.uid === rare.uid));
  assert.equal(restored.paused, true);
  restored.profile.inventory.pop();
  assert.equal(restored.returnCamp(), true);
  assert.ok(restored.profile.inventory.some((i) => i.uid === rare.uid));
  assert.equal(restored.inCamp, true);
});
test("refresh stops online farming, preserves actual loot and refunds reservations without inventing offline rewards", () => {
  const g = game(),
    p = g.profile,
    before = p.coins;
  g.startFarming({ kind: "online", stageId: 0 });
  for (let i = 0; i < 30; i++) g.update(0.05);
  const saved = JSON.parse(JSON.stringify(g.toSave()));
  const restored = new Game(saved, seeded(18));
  restored.start();
  const r = restored.profile.farming.last;
  assert.ok(r.reason.includes("刷新"));
  assert.equal(restored.inCamp, true);
  assert.equal(restored.profile.coins, before - r.spent + r.earned);
  assert.equal(restored.profile.farming.pending, null);
  const again = new Game(JSON.parse(JSON.stringify(restored.toSave())));
  again.start();
  assert.equal(again.profile.coins, restored.profile.coins);
});
test("legacy completed-field migration never charges unaccepted entry or strands a zero-balance character", () => {
  const original = game(),
    raw = JSON.parse(JSON.stringify(original.toSave()));
  raw.checkpoint.worldVersion = "legacy";
  delete raw.checkpoint.mission.paid;
  for (const coins of [0, 1000]) {
    const save = structuredClone(raw);
    save.coins = coins;
    const resumed = new Game(save, seeded(29));
    resumed.start();
    assert.ok(resumed.world && resumed.player);
    assert.equal(resumed.mode, "playing");
    assert.equal(resumed.profile.coins, coins);
    assert.equal(resumed.mission.paid, false);
    const enemy = resumed.spawn({
      x: resumed.player.x,
      y: resumed.player.y - 90,
    });
    resumed.kill(enemy);
    assert.ok(enemy.defeated);
    assert.ok(resumed.profile.coins > coins);
  }
});
test("current checkpoints retain the accepted per-kill price without a second entry fee", () => {
  const paid = game();
  paid.enter(0);
  const balance = paid.profile.coins,
    resumed = new Game(JSON.parse(JSON.stringify(paid.toSave())));
  resumed.start();
  assert.equal(resumed.profile.coins, balance);
  assert.equal(resumed.mission.paid, true);
  const enemy = resumed.spawn({
    x: resumed.player.x,
    y: resumed.player.y - 90,
  });
  resumed.kill(enemy);
  assert.ok(resumed.profile.coins < balance);
  const sponsored = new Game();
  sponsored.start();
  sponsored.mission.finished = true;
  sponsored.claimVictory();
  const free = new Game(JSON.parse(JSON.stringify(sponsored.toSave())));
  free.start();
  assert.equal(free.profile.coins, sponsored.profile.coins);
  assert.equal(free.mission.paid, false);
});
test("offline settlement is bounded, snapshot-based, idempotent and adds no simulated time to manual play", () => {
  const g = game(),
    p = g.profile,
    before = p.coins,
    played = p.played,
    start = 100000;
  beginFarming(
    p,
    g.stats,
    { kind: "offline", stageId: 0, budget: 1000, seconds: 10800 },
    start,
  );
  const snapshot = p.farming.pending.snapshot.power;
  const cleaned = cleanProfile(JSON.parse(JSON.stringify(p)));
  assert.equal(cleaned.farming.pending.snapshot.power, snapshot);
  const r = settleOffline(cleaned, start + 20 * 3600 * 1000);
  assert.ok(r.kills > 0 && r.kills <= 3600);
  assert.ok(r.spent <= 1000);
  assert.equal(cleaned.farming.config.seconds, FARM_LIMIT);
  assert.ok(r.elapsed <= FARM_LIMIT);
  assert.equal(cleaned.played, played);
  assert.equal(cleaned.coins, before - r.spent + r.earned);
  const balance = cleaned.coins;
  assert.equal(settleOffline(cleaned, start + 30 * 3600 * 1000), null);
  assert.equal(cleaned.coins, balance);
});
test("clock rollback yields zero offline encounters and a full store or unsafe snapshot ends conservatively", () => {
  const g = game(),
    p = g.profile;
  beginFarming(p, g.stats, { kind: "offline", stageId: 0 }, 100000);
  const r = settleOffline(p, 99999);
  assert.equal(r.kills, 0);
  assert.equal(r.spent, farmingRules(STAGES[0]).entry);
  beginFarming(p, g.stats, { kind: "offline", stageId: 0 }, 100000);
  p.farming.pending.snapshot.hp = 0;
  const danger = settleOffline(p, 100000 + 600000);
  assert.equal(danger.kills, 0);
  assert.ok(danger.reason.includes("危险"));
});
test("autosell never touches worn, forged, socketed or heaven gear and does not iterate existing inventory", () => {
  const g = game(),
    p = g.profile,
    worn = p.inventory[0],
    base = makeItem(p, g.random, 0, { tier: 3 });
  assert.equal(canAutoSell(p, worn, 4), false);
  assert.equal(canAutoSell(p, base, 4), true);
  for (const item of [
    { ...base, forge: 1 },
    { ...base, gems: ["ruby:1"] },
    { ...base, tier: 5 },
  ])
    assert.equal(canAutoSell(p, item, 4), false);
  assert.equal(canAutoSell(p, base, -1), false);
  p.inventory.push(base);
  const ids = p.inventory.map((i) => i.uid);
  g.startFarming({ kind: "online", sellFloor: 4 });
  g.stopFarming();
  assert.deepEqual(
    p.inventory.map((i) => i.uid),
    ids,
  );
});
test("repeat fields visibly consume entry and creature coins; empty balances cannot earn an unpaid kill", () => {
  const g = game(),
    p = g.profile,
    before = p.coins;
  assert.ok(g.enter(0));
  assert.equal(p.coins, before - repeatEntryFee(STAGES[0]));
  const e = g.spawn({ x: g.player.x, y: g.player.y - 90 });
  const balance = p.coins;
  g.kill(e);
  assert.ok(e.defeated);
  assert.ok(p.coins < balance);
  const next = g.spawn({ x: g.player.x, y: g.player.y - 90 }),
    kills = p.stats.kills;
  p.coins = 0;
  g.hitEnemy(next, 99999);
  assert.equal(p.coins, 0);
  assert.equal(p.stats.kills, kills);
  assert.equal(next.hp, 1);
  assert.equal(g.paused, true);
});
test("elite and boss upkeep cover guaranteed sale proceeds and all six fields are net sinks over seeded runs", () => {
  for (const stage of STAGES) {
    const rules = farmingRules(stage),
      maximum = saleValue({ level: stage.id + 2 }) + 3 + stage.region;
    assert.ok(rules.elite > maximum);
    assert.ok(
      rules.boss > saleValue({ level: stage.id + 2 }) * 3 + 3 + stage.region,
    );
  }
  for (let region = 0; region < 6; region++) {
    let spent = 0,
      earned = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const p = newProfile();
      p.completed = Array.from({ length: 48 }, (_, i) => i);
      p.unlocked = 47;
      p.coins = 100000;
      p.realm = 5;
      const stage = STAGES[region * 8];
      beginFarming(
        p,
        { power: stage.power * 3, hp: 10000, def: 10000 },
        {
          kind: "offline",
          stageId: stage.id,
          budget: 30000,
          seconds: 900,
          sellFloor: 4,
        },
        seed * 1000,
      );
      const r = settleOffline(p, seed * 1000 + 900000);
      spent += r.spent;
      earned += r.earned;
    }
    assert.ok(
      spent > earned,
      `region${region}: spent${spent} versus earned${earned}`,
    );
  }
});
test("repeat cache and rift entry covers actual objective cash, item sales and repeat victory payouts", () => {
  for (const stage of STAGES.filter((s) =>
    ["cache", "rift"].includes(s.type),
  )) {
    const g = game();
    g.profile.completed = STAGES.map((s) => s.id);
    g.profile.unlocked = 47;
    g.profile.coins = 100000;
    const before = g.profile.coins;
    assert.ok(g.enter(stage.id));
    g.enemies = [];
    for (const obj of g.world.objects) {
      obj.activated = true;
      obj.waves = 4;
      obj.waveClock = 6;
      obj.channelClock = 6;
      obj.progress = 21;
      g.player.x = obj.x;
      g.player.y = obj.y;
      g.updateMission(0);
    }
    assert.ok(g.world.objects.every((o) => o.done));
    const sales = g.drops
      .filter((d) => d.kind === "item")
      .reduce((sum, d) => sum + saleValue(d.item), 0);
    // No combat upkeep was charged in this deliberately generous upper bound.
    assert.ok(
      g.profile.coins + sales + Math.round(stage.coins * 0.45) < before,
      `stage${stage.id} objective replay created money`,
    );
  }
});
test("farming UI is reachable from the map, shows settings and exposes the stop action", () => {
  const g = game(),
    noop = () => {},
    gradient = { addColorStop() {} };
  const ctx = new Proxy(
    {
      measureText: (t) => ({ width: String(t).length * 7 }),
      createLinearGradient: () => gradient,
      createRadialGradient: () => gradient,
    },
    { get: (o, k) => (k in o ? o[k] : noop) },
  );
  const v = new View({ getContext: () => ctx }, g);
  v.open("map");
  v.draw();
  assert.ok(v.buttons.some((b) => b.id === "farmingOpen"));
  v.open("farming");
  v.draw();
  assert.ok(v.buttons.some((b) => b.id === "farmOnline"));
  assert.ok(v.buttons.some((b) => b.id === "farmOffline"));
  g.startFarming({ kind: "online" });
  v.open("farming");
  v.draw();
  assert.ok(v.buttons.some((b) => b.id === "farmStop"));
  g.farmRun.elapsed = FARM_LIMIT - 0.01;
  g.uiPaused = false;
  g.update(0.05);
  v.draw();
  assert.equal(g.profile.farming.last.elapsed, FARM_LIMIT);
  assert.equal(v.panel, "farmingResult");
  assert.ok(v.buttons.some((b) => b.id === "farmResultClose"));
  assert.ok(!v.buttons.some((b) => b.id === "farmOnline"));
  v.key("Escape", true);
  v.draw();
  assert.equal(v.panel, null);
  assert.equal(g.profile.farming.last.unread, false);
});
test("offline rewards match delivered materials and open a one-time result after resuming", () => {
  const g = game(), p = g.profile;
  const sumGems = (profile) => Object.values(profile.gems).reduce((a, b) => a + b, 0);
  const start = Date.now() - 1800 * 1000;
  p.coins = 4000;
  assert.ok(beginFarming(p, { power: 900, hp: 10000, def: 10000 },
    { kind: "offline", stageId: 0, budget: 3000, seconds: 10800 }, start).done);
  const resumed = new Game(JSON.parse(JSON.stringify(g.toSave())));
  resumed.start();
  const restored = resumed.profile;
  const report = restored.farming.last;
  assert.equal(report.elapsed, FARM_LIMIT);
  assert.equal(report.reason, "达到时限");
  assert.equal(report.rewards.cultivation, restored.cultivation - p.cultivation);
  assert.equal(report.rewards.ore, restored.ore - p.ore);
  assert.equal(report.rewards.essence, restored.essence - p.essence);
  assert.equal(report.rewards.gems, sumGems(restored) - sumGems(p));
  assert.equal(report.rewards.potions, restored.potions - p.potions + report.potionsUsed);
  assert.ok(report.rewards.cultivation >= 3 * report.kills);
  assert.ok(report.rewards.ore >= Math.floor(report.kills / 4));
  assert.equal(report.unread, true);
  assert.deepEqual(cleanProfile(resumed.toSave()).farming.last.rewards, report.rewards);
});

test("online funded kills and actual pickups appear in the settlement ledger", () => {
  const g = game(), p = g.profile;
  const before = { cultivation: p.cultivation, ore: p.ore };
  g.startFarming({ kind: "online", stageId: 0 });
  for (let i = 0; i < 4; i++) g.kill(g.spawn({ x: g.player.x, y: g.player.y + 25 }));
  g.drop(g.player.x, g.player.y, "ore", { amount: 2 });
  g.stopFarming();
  const report = p.farming.last;
  assert.equal(report.kills, 4);
  assert.equal(report.rewards.cultivation, 12);
  assert.equal(report.rewards.cultivation, p.cultivation - before.cultivation);
  assert.equal(report.rewards.ore, p.ore - before.ore);
  assert.ok(report.rewards.ore >= 3);
});

test("offline patrol reaches the cap and settles even with the panel open", () => {
  const g = game();
  g.startFarming({ kind: "offline", budget: 1000, seconds: 300 });
  g.uiPaused = true;
  g.profile.farming.pending.startAt -= 300000;
  g.update(0.05);
  assert.equal(g.profile.farming.pending, null);
  assert.equal(g.profile.farming.last.elapsed, 300);
  assert.equal(g.profile.farming.last.reason, "达到时限");
});

test("upgrading a higher-level weapon repeatedly creates scaled stone outlays", () => {
  const p = newProfile();
  const weapon = makeItem(p, seeded(16), 24, { slot: "weapon" });
  const opening = 10000;
  p.inventory.push(weapon);
  p.coins = opening;
  p.ore = 100;
  const first = forgeCost(weapon);
  assert.ok(first.coins > forgeCost({ ...weapon, level: 1 }).coins);
  assert.equal(forgeEquipment(p, weapon.uid).error, undefined);
  const second = forgeCost(weapon);
  assert.ok(second.coins > first.coins);
  assert.equal(forgeEquipment(p, weapon.uid).error, undefined);
  assert.equal(p.coins, opening - first.coins - second.coins);
});
