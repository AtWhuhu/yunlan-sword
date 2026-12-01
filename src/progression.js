import { growthLevel } from "./growth.js";
import { flightLevelCap } from "./progression-caps.js";
import {
  LATE_SYSTEMS,
  FLIGHTS,
  TITLES,
  GEAR_SETS,
  MERIDIANS,
} from "./late-content.js";
const owns = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const int = (v, max = 999999) =>
  Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0;
const keys = () =>
  Array.from({ length: 6 }, (_, r) =>
    [0, 1, 2, 3, "elite", "boss"].map((k) => `${r}:${k}`),
  ).flat();
export function newProgression() {
  return {
    grants: [],
    feathers: 0,
    ink: 0,
    flights: {},
    flight: null,
    riding: false,
    title: null,
    codex: {},
    setDust: 0,
    washSand: 0,
    tokens: 0,
    nodes: {},
    reroll: null,
    tower: { best: 0, claimed: [] },
    daily: { maxDay: -1, claims: {} },
  };
}
export function progressionUnlocked(p, id) {
  const s = LATE_SYSTEMS.find((s) => s.id === id);
  return !!s && growthLevel(p) >= s.level;
}
export function grantProgression(p) {
  const q = p.progression;
  for (const s of LATE_SYSTEMS.slice(0, 4))
    if (progressionUnlocked(p, s.id) && !q.grants.includes(s.id)) {
      q.grants.push(s.id);
      if (s.id === "flight") q.feathers += 12;
      else if (s.id === "collection") q.ink += 12;
      else if (s.id === "sets") {
        q.setDust += 12;
        q.washSand += 12;
      } else if (s.id === "meridians") q.tokens += 12;
    }
}
export function cleanProgression(raw, p) {
  const q = newProgression();
  if (raw && typeof raw === "object") {
    q.grants = Array.from(
      new Set(
        (Array.isArray(raw.grants) ? raw.grants : []).filter((k) =>
          LATE_SYSTEMS.some((s) => s.id === k),
        ),
      ),
    );
    q.feathers = int(raw.feathers);
    q.ink = int(raw.ink);
    for (const k of ["setDust", "washSand", "tokens"]) q[k] = int(raw[k]);
    q.tower.best = int(raw.tower?.best, 30);
    q.tower.claimed = Array.from(
      new Set(
        (Array.isArray(raw.tower?.claimed) ? raw.tower.claimed : []).filter(
          (f) => Number.isInteger(f) && f >= 1 && f <= q.tower.best,
        ),
      ),
    );
    q.daily.maxDay = Number.isInteger(raw.daily?.maxDay)
      ? Math.max(-1, Math.min(1e8, raw.daily.maxDay))
      : -1;
    for (const day of Object.keys(raw.daily?.claims || {}))
      if (
        /^\d+$/.test(day) &&
        +day >= q.daily.maxDay - 2 &&
        +day <= q.daily.maxDay
      )
        q.daily.claims[day] = Array.from(
          new Set(
            (Array.isArray(raw.daily.claims[day])
              ? raw.daily.claims[day]
              : []
            ).filter((k) => ["flight", "forge", "meridian"].includes(k)),
          ),
        );
    const view = { ...p, progression: q };
    for (const n of MERIDIANS) {
      const rank = Math.min(
        int(raw.nodes?.[n.id], n.max),
        meridianPoints(view),
      );
      if (rank && (!n.requires || (q.nodes[n.requires] || 0) >= 2))
        q.nodes[n.id] = rank;
    }
    const offer = raw.reroll,
      gear =
        offer &&
        [...p.inventory, ...p.vault].find(
          (i) => i.uid === offer.uid && i.tier >= 2,
        );
    if (gear && Array.isArray(offer.affixes)) {
      const affixes = offer.affixes
        .filter(
          (a) =>
            a &&
            ["atk", "hp", "def", "crit", "haste", "leech"].includes(a.stat) &&
            Number.isFinite(a.value) &&
            a.value >= 0,
        )
        .slice(0, 3)
        .map((a) => ({
          stat: a.stat,
          value: Math.min(
            ["crit", "haste", "leech"].includes(a.stat) ? 0.2 : 2000,
            a.value,
          ),
        }));
      if (affixes.length) q.reroll = { uid: gear.uid, affixes };
    }
    for (const id of Object.keys(FLIGHTS))
      if (owns(raw.flights || {}, id) && int(raw.flights[id], 10) > 0)
        q.flights[id] = int(raw.flights[id], 10);
    q.flight = owns(q.flights, raw.flight) ? raw.flight : null;
    q.riding = !!q.flight && raw.riding === true;
    for (const key of keys())
      if (owns(raw.codex || {}, key))
        q.codex[key] = {
          kills: int(raw.codex[key]?.kills),
          stars: int(raw.codex[key]?.stars, 3),
        };
    // Stars cannot claim milestones the recorded encounter count has not met.
    for (const [key, c] of Object.entries(q.codex))
      c.stars = Math.min(
        c.stars,
        researchThresholds(key).filter((n) => c.kills >= n).length,
      );
    q.title = TITLES.some((t) => t.id === raw.title) ? raw.title : null;
  }
  const view = { ...p, progression: q };
  grantProgression(view);
  if (q.title && !titleAvailable(view, q.title)) q.title = null;
  if (!progressionUnlocked(p, "flight")) {
    q.flight = null;
    q.riding = false;
  }
  return q;
}
export function researchThresholds(key) {
  return key.endsWith(":boss")
    ? [1, 3, 9]
    : key.endsWith(":elite")
      ? [1, 8, 24]
      : [1, 25, 100];
}
export function codexStars(p) {
  return Object.values(p.progression?.codex || {}).reduce(
    (n, c) => n + c.stars,
    0,
  );
}
export function titleCount(p, t) {
  return t.kind === "stars"
    ? codexStars(p)
    : t.kind === "tower"
      ? p.progression?.tower?.best || 0
      : t.kind === "clears"
        ? p.completed.length
        : p.stats[t.kind] || 0;
}
export function titleAvailable(p, id) {
  const t = TITLES.find((t) => t.id === id);
  return (
    !!t && progressionUnlocked(p, "collection") && titleCount(p, t) >= t.target
  );
}
export function recordProgressionKill(p, enemy, stageId, materials = true) {
  if (!p.progression) return;
  const q = p.progression;
  if (materials && progressionUnlocked(p, "flight") && p.stats.kills % 12 === 0)
    q.feathers++;
  if (
    materials &&
    progressionUnlocked(p, "sets") &&
    (enemy.elite || enemy.boss)
  ) {
    q.setDust += enemy.boss ? 3 : 1;
    q.washSand += enemy.boss ? 2 : 1;
  }
  if (
    materials &&
    progressionUnlocked(p, "meridians") &&
    (enemy.elite || enemy.boss || p.stats.kills % 20 === 0)
  )
    q.tokens += enemy.boss ? 3 : 1;
  if (!progressionUnlocked(p, "collection")) return;
  const region = Math.floor(int(stageId, 47) / 8),
    kind = enemy.boss
      ? "boss"
      : enemy.elite
        ? "elite"
        : int(enemy.skin ?? p.stats.kills % 4, 3),
    key = `${region}:${kind}`;
  q.codex[key] ||= { kills: 0, stars: 0 };
  q.codex[key].kills++;
  if (materials && (enemy.elite || enemy.boss || p.stats.kills % 20 === 0))
    q.ink += enemy.boss ? 3 : 1;
}
export function progressionCost(p, action, id, uid) {
  const q = p.progression;
  const gear = p.inventory.find(
    (i) => i.uid === (action === "imprint" ? uid : id),
  );
  if (
    action === "imprint" &&
    owns(GEAR_SETS, id) &&
    gear?.tier >= 2 &&
    gear.setId !== id &&
    q.reroll?.uid !== gear.uid
  )
    return { coins: 300 + gear.level * 8, ore: 25, setDust: 3, essence: 1 };
  if (action === "reroll" && gear?.tier >= 2 && !q.reroll)
    return {
      coins: 140 + gear.level * 12,
      ore: 8,
      washSand: 2 + Math.floor(gear.forge / 4),
    };
  if (action === "meridian") {
    const n = MERIDIANS.find((n) => n.id === id),
      rank = q.nodes[id] || 0;
    if (
      n &&
      rank < n.max &&
      meridianPoints(p) > 0 &&
      (!n.requires || (q.nodes[n.requires] || 0) >= 2)
    )
      return { coins: 160 + rank * 80, tokens: rank + 1 };
  }
  if (action === "resetMeridians" && Object.values(q.nodes).some(Boolean))
    return { coins: 200 };
  if (action === "awaken" && owns(FLIGHTS, id) && !q.flights[id] && flightLevelCap(p) >= 1)
    return { coins: 250, ore: 30, feathers: 4 };
  if (action === "flightLevel" && q.flights[id] && q.flights[id] < flightLevelCap(p)) {
    const lv = q.flights[id];
    return { coins: 90 + lv * 60, ore: 10 + lv * 4, feathers: lv + 1 };
  }
  if (action === "research" && keys().includes(id)) {
    const c = q.codex[id];
    if (c && c.stars < 3 && c.kills >= researchThresholds(id)[c.stars])
      return { coins: 60 * (c.stars + 1), ink: c.stars + 1 };
  }
  return null;
}
export function advanceProgression(p, action, id, uid, random = Math.random) {
  const q = p.progression;
  const system = ["awaken", "flightLevel", "equipFlight", "ride"].includes(
    action,
  )
    ? "flight"
    : ["imprint", "reroll", "acceptReroll", "rejectReroll"].includes(action)
      ? "sets"
      : ["meridian", "resetMeridians"].includes(action)
        ? "meridians"
        : "collection";
  if (!progressionUnlocked(p, system))
    return {
      error: `历练${LATE_SYSTEMS.find((s) => s.id === system).level}级开放`,
    };
  if (["acceptReroll", "rejectReroll"].includes(action)) {
    if (!q.reroll) return { error: "没有待定洗炼" };
    const gear = [...p.inventory, ...p.vault].find(
      (i) => i.uid === q.reroll.uid,
    );
    if (action === "acceptReroll" && !gear)
      return { error: "原灵器已不存在，请放弃此结果" };
    if (action === "acceptReroll") {
      gear.affixes = q.reroll.affixes.map((a) => ({ ...a }));
      gear.refined = true;
    }
    q.reroll = null;
    return { ok: true };
  }
  if (action === "equipFlight") {
    if (!owns(q.flights, id)) return { error: "请先唤醒这柄飞剑" };
    q.flight = id;
    return { ok: true };
  }
  if (action === "ride") {
    if (!q.flight || !q.flights[q.flight]) return { error: "请先装备飞剑" };
    q.riding = !q.riding;
    return { ok: true };
  }
  if (action === "title") {
    if (id !== null && !titleAvailable(p, id))
      return { error: "尚未达成称号条件" };
    q.title = id;
    return { ok: true };
  }
  const cost = progressionCost(p, action, id, uid);
  if (!cost) {
    if (action === "flightLevel" && q.flights[id] >= flightLevelCap(p) && q.flights[id] < 10) {
      return {
        error: `当前境飞剑上限 ${flightLevelCap(p)} 阶，开荒后续秘境可继续温养`,
      };
    }
    return { error: "无法培养、已满级或未满足研习条件" };
  }
  if (Object.entries(cost).some(([k, n]) => (k in q ? q[k] : p[k]) < n))
    return { error: "灵石或培养材料不足" };
  for (const [k, n] of Object.entries(cost))
    if (k in q) q[k] -= n;
    else p[k] -= n;
  if (action === "awaken") {
    q.flights[id] = 1;
    if (!q.flight) q.flight = id;
  }
  if (action === "flightLevel") q.flights[id]++;
  if (action === "research") q.codex[id].stars++;
  if (action === "imprint") p.inventory.find((i) => i.uid === uid).setId = id;
  if (action === "reroll") {
    const gear = p.inventory.find((i) => i.uid === id),
      stats = ["atk", "hp", "def", "crit", "haste", "leech"],
      affixes = [];
    for (let i = 0; i < Math.min(3, Math.max(1, gear.affixes.length)); i++) {
      const stat = stats.splice(
          Math.min(stats.length - 1, Math.floor(random() * stats.length)),
          1,
        )[0],
        scale = 0.85 + random() * 0.3;
      const base = {
        atk: 3 + gear.level * 0.6,
        hp: 22 + gear.level * 4,
        def: 3 + gear.level * 0.4,
        crit: 0.02,
        haste: 0.025,
        leech: 0.009,
      }[stat];
      affixes.push({ stat, value: +(base * scale).toFixed(4) });
    }
    q.reroll = { uid: gear.uid, affixes };
  }
  if (action === "meridian") q.nodes[id] = (q.nodes[id] || 0) + 1;
  if (action === "resetMeridians") {
    q.tokens += Object.values(q.nodes).reduce(
      (sum, r) => sum + (r * (r + 1)) / 2,
      0,
    );
    q.nodes = {};
  }
  return { ok: true, cost };
}
export function withProgression(p, b = {}) {
  const add = (k, n) => (b[k] = (b[k] || 0) + n),
    q = p.progression;
  if (!q) return b;
  if (progressionUnlocked(p, "flight") && q.flight && q.flights[q.flight]) {
    const spec = FLIGHTS[q.flight],
      lv = q.flights[q.flight];
    for (const k of ["atk", "hp", "def"]) add(k, spec[k] * lv);
    if (q.riding) add("speed", spec.speed + lv * 3);
  }
  if (progressionUnlocked(p, "collection")) {
    const stars = codexStars(p);
    add("atk", stars * 2);
    add("hp", stars * 7);
    add("def", stars);
    if (q.title && titleAvailable(p, q.title))
      for (const [k, n] of Object.entries(
        TITLES.find((t) => t.id === q.title).bonuses,
      ))
        add(k, n);
  }
  if (progressionUnlocked(p, "sets")) {
    const counts = equippedSets(p);
    if (counts.night >= 2) add("atkMul", 0.06);
    if (counts.night >= 4) add("chain", 1);
    if (counts.night >= 6) add("chain", 2);
    if (counts.ember >= 2) add("crit", 0.025);
    if (counts.ember >= 4) {
      add("burstRange", 26);
      add("burstAmp", 0.22);
    }
    if (counts.ember >= 6) {
      add("burstAmp", 0.4);
      add("burstRange", 18);
    }
    if (counts.clear >= 2) add("hpMul", 0.08);
    if (counts.clear >= 4) add("ward", 0.1);
    if (counts.clear >= 6) {
      add("defMul", 0.06);
      add("healKill", 0.004);
    }
  }
  if (progressionUnlocked(p, "meridians"))
    for (const n of MERIDIANS)
      for (const [k, value] of Object.entries(n.bonuses))
        add(k, value * (q.nodes[n.id] || 0));
  return b;
}
export function equippedSets(p) {
  const out = { night: 0, ember: 0, clear: 0 };
  for (const uid of Object.values(p.equipped)) {
    const gear = p.inventory.find((i) => i.uid === uid);
    if (gear && owns(out, gear.setId)) out[gear.setId]++;
  }
  return out;
}
export function meridianBudget(p) {
  return progressionUnlocked(p, "meridians")
    ? Math.max(0, growthLevel(p) - 18 + p.realm)
    : 0;
}
export function meridianPoints(p) {
  return Math.max(
    0,
    meridianBudget(p) -
      Object.values(p.progression.nodes).reduce((n, r) => n + r, 0),
  );
}
