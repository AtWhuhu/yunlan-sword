// Save v3 -> v4 migration. The six removed systems (flying sword, meridians,
// codex, gear-set refining, artifacts, mind method) plus leftover materials are
// converted into coins and cultivation via MIGRATION_RATES.
// Pure function: never mutates the input, returns a new version: 4 object.
import {
  PET_LEVEL_CAPS,
  PET_STAR_CAPS,
  unlockedRegion,
} from "./progression-caps.js";

const REALM_MAX = 7;
const TALENT_SLOTS = 7;
const PET_IDS = ["ember", "moss", "mist"];

/**
 * Conversion rates (contract 3.1 / PROGRESSION_CAPS_DESIGN section 7).
 * - coins / cultivation / ore: total spend of the removed systems; coin spend
 *   returns `coins` as coins and `cultivation` as cultivation; ore spend
 *   returns `ore` as coins.
 * - materials: leftover stock of removed materials and healing pills, per unit.
 * - setAffix: gear-set bonus becomes one extra affix of equal worth.
 */
export const MIGRATION_RATES = Object.freeze({
  // coin spend: 40% back as coins, 12% as cultivation
  coins: 0.4,
  cultivation: 0.12,
  // ore spend: 50% back as coins
  ore: 0.5,
  materials: Object.freeze({
    // spirit-vein cores convert to cultivation only
    essence: Object.freeze({ coins: 0, cultivation: 80 }),
    // healing pills (potions) leftover
    potions: Object.freeze({ coins: 25, cultivation: 15 }),
    feathers: Object.freeze({ coins: 60, cultivation: 40 }),
    ink: Object.freeze({ coins: 50, cultivation: 35 }),
    setDust: Object.freeze({ coins: 45, cultivation: 30 }),
    washSand: Object.freeze({ coins: 45, cultivation: 30 }),
    tokens: Object.freeze({ coins: 60, cultivation: 45 }),
    eggs: Object.freeze({ coins: 80, cultivation: 40 }),
    petFood: Object.freeze({ coins: 18, cultivation: 12 }),
    petSigils: Object.freeze({ coins: 55, cultivation: 35 }),
    artifactDust: Object.freeze({ coins: 40, cultivation: 30 }),
  }),
  // gear set: bonus becomes one affix, capped like the cleaner
  setAffix: Object.freeze({ maxAffixes: 3 }),
});

// Unit prices of the removed systems, matching progressionCost / growthCost
// in .rework/p1-src.
const FLIGHT_AWAKEN = { coins: 250, ore: 30, feathers: 4 };
const flightLevelCost = (lv) => ({
  coins: 90 + lv * 60,
  ore: 10 + lv * 4,
  feathers: lv + 1,
});
const meridianCost = (rank) => ({ coins: 160 + rank * 80, tokens: rank + 1 });
const researchCost = (star) => ({ coins: 60 * (star + 1), ink: star + 1 });
const imprintCost = (level) => ({
  coins: 300 + level * 8,
  ore: 25,
  setDust: 3,
  essence: 1,
});
const rerollCost = (level, forge) => ({
  coins: 140 + level * 12,
  ore: 8,
  washSand: 2 + Math.floor(forge / 4),
});
const artifactAwakenCost = { coins: 120, artifactDust: 10 };
const artifactLevelCost = (lv) => ({
  coins: 50 + lv * 60,
  artifactDust: 3 + lv * 2,
});
const mindLearnCost = (owned) => ({ coins: 60 + owned * 35 });
const mindResetCost = (nodes) => ({ coins: 80 + nodes * 20 });

// Gear-set id -> equivalent affix (stat plus a value derived from item level).
const SET_AFFIX = {
  // night: crit family
  night: { stat: "crit", value: (level) => 0.02 },
  // ember: crit
  ember: { stat: "crit", value: (level) => 0.025 },
  // clear: hp
  clear: { stat: "hp", value: (level) => 20 + level * 4 },
};

const clone = (value) =>
  value && typeof value === "object" ? JSON.parse(JSON.stringify(value)) : value;
const int = (value, fallback = 0) =>
  Number.isFinite(value) ? Math.max(0, Math.floor(value)) : fallback;
const owns = (object, key) =>
  !!object && Object.prototype.hasOwnProperty.call(object, key);

function addCost(total, cost) {
  for (const [key, value] of Object.entries(cost || {}))
    total[key] = (total[key] || 0) + value;
  return total;
}

// Total spend of the six removed systems: flying sword, meridians, codex,
// gear sets (imprint + refine), artifacts, mind method.
function deletedInvestments(raw) {
  const total = {};
  const q = raw.progression || {};
  const g = raw.growth || {};

  // flying sword: awaken + per-level upgrades
  for (const id of Object.keys(q.flights || {})) {
    const level = Math.min(10, int(q.flights[id]));
    if (level < 1) continue;
    addCost(total, FLIGHT_AWAKEN);
    for (let lv = 1; lv < level; lv++) addCost(total, flightLevelCost(lv));
  }

  // meridians: unit price grows with rank
  for (const id of Object.keys(q.nodes || {})) {
    const rank = int(q.nodes[id]);
    for (let r = 0; r < rank; r++) addCost(total, meridianCost(r));
  }

  // codex: cost of each researched star
  for (const key of Object.keys(q.codex || {})) {
    const stars = Math.min(3, int(q.codex[key]?.stars));
    for (let s = 0; s < stars; s++) addCost(total, researchCost(s));
  }

  // gear sets: imprint fee + refine fee per item
  const items = [...(raw.inventory || []), ...(raw.vault || [])];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const level = int(item.level, 1) || 1;
    if (owns(SET_AFFIX, item.setId)) addCost(total, imprintCost(level));
    if (item.refined === true) addCost(total, rerollCost(level, int(item.forge)));
  }
  // an unsettled refine offer (v3 progression.reroll) counts as one refine
  if (q.reroll && typeof q.reroll === "object") {
    const gear = items.find((i) => i?.uid === q.reroll.uid);
    if (gear)
      addCost(total, rerollCost(int(gear.level, 1) || 1, int(gear.forge)));
  }

  // artifacts: awaken + per-level upgrades
  for (const id of Object.keys(g.artifacts || {})) {
    const level = Math.min(9, int(g.artifacts[id]?.level));
    if (level < 1) continue;
    addCost(total, artifactAwakenCost);
    for (let lv = 1; lv < level; lv++) addCost(total, artifactLevelCost(lv));
  }

  // mind method: per-layer learning + reset count
  let nodeCount = 0;
  for (const id of Object.keys(g.nodes || {})) {
    const n = Math.min(3, int(g.nodes[id]));
    for (let k = 0; k < n; k++) addCost(total, mindLearnCost(k));
    nodeCount += n;
  }
  const resets = int(g.resets);
  if (resets > 0 && nodeCount > 0)
    for (let r = 0; r < resets; r++) addCost(total, mindResetCost(nodeCount));

  return total;
}

// Leftover stock of removed materials and healing pills (raw counts).
function materialBalances(raw) {
  const g = raw.growth || {};
  const q = raw.progression || {};
  return {
    essence: int(raw.essence),
    potions: int(raw.potions),
    feathers: int(q.feathers),
    ink: int(q.ink),
    setDust: int(q.setDust),
    washSand: int(q.washSand),
    tokens: int(q.tokens),
    eggs: int(g.eggs),
    petFood: int(g.petFood),
    petSigils: int(g.petSigils),
    artifactDust: int(g.artifactDust),
  };
}

// Gear-set item: set bonus becomes one extra affix, then setId/refined clear.
function migrateItem(item) {
  if (!item || typeof item !== "object") return item;
  const level = int(item.level, 1) || 1;
  const set = owns(SET_AFFIX, item.setId) ? SET_AFFIX[item.setId] : null;
  if (set) {
    const affixes = (Array.isArray(item.affixes) ? item.affixes : []).filter(
      (a) => a && typeof a.stat === "string" && Number.isFinite(a.value),
    );
    if (affixes.length < MIGRATION_RATES.setAffix.maxAffixes)
      affixes.push({ stat: set.stat, value: +set.value(level).toFixed(4) });
    item.affixes = affixes.slice(0, MIGRATION_RATES.setAffix.maxAffixes);
  }
  item.setId = null;
  item.refined = false;
  return item;
}

// Pets: kept as-is, clamped to the cap of the unlocked region.
function migratePets(raw, out) {
  const g = raw.growth || {};
  const view = { unlocked: out.unlocked, completed: out.completed };
  const levelCap = PET_LEVEL_CAPS[unlockedRegion(view)];
  const starCap = PET_STAR_CAPS[unlockedRegion(view)];
  const pets = {};
  for (const id of PET_IDS) {
    const pet = g.pets?.[id];
    if (!pet || typeof pet !== "object") continue;
    pets[id] = {
      level: Math.max(1, Math.min(levelCap, int(pet.level, 1) || 1)),
      star: Math.max(0, Math.min(starCap, int(pet.star))),
    };
  }
  const pet = typeof g.pet === "string" && owns(pets, g.pet) ? g.pet : null;
  return { pets, pet };
}

function migrateFarming(raw) {
  const f = raw.farming;
  if (!f || typeof f !== "object") return raw.farming;
  if (f.config && typeof f.config === "object") {
    delete f.config.budget;
    delete f.config.reserve;
  }
  for (const key of ["pending", "last"]) {
    const run = f[key];
    if (!run || typeof run !== "object") continue;
    for (const field of [
      "budget",
      "spent",
      "available",
      "reserved",
      "potionsUsed",
    ])
      delete run[field];
    if (run.rewards && typeof run.rewards === "object") {
      delete run.rewards.essence;
      delete run.rewards.potions;
    }
  }
  return f;
}

// Conversion: removed-system spend (coins / ore / materials) and leftovers
// become coins and cultivation.
function yieldOf(invested, materials) {
  let coins = 0;
  let cultivation = 0;
  let ore = 0;
  for (const [key, amount] of Object.entries(invested)) {
    if (key === "coins") {
      coins += amount * MIGRATION_RATES.coins;
      cultivation += amount * MIGRATION_RATES.cultivation;
    } else if (key === "ore") {
      ore += amount * MIGRATION_RATES.ore;
    } else {
      const rate = MIGRATION_RATES.materials[key];
      if (!rate) continue;
      coins += amount * rate.coins;
      cultivation += amount * rate.cultivation;
    }
  }
  for (const [key, amount] of Object.entries(materials)) {
    const rate = MIGRATION_RATES.materials[key];
    if (!rate) continue;
    coins += amount * rate.coins;
    cultivation += amount * rate.cultivation;
  }
  return {
    coins: Math.floor(coins),
    cultivation: Math.floor(cultivation),
    ore: Math.floor(ore),
  };
}

/**
 * v3 save -> v4 save.
 * - version 3: converted version:4 object (input untouched)
 * - version 4: deep clone (idempotent)
 * - anything else: returned as-is
 */
export function migrateV3(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  if (raw.version === 4) return clone(raw);
  if (raw.version !== 3) return raw;

  const out = clone(raw);
  const g = out.growth && typeof out.growth === "object" ? out.growth : {};
  const q =
    out.progression && typeof out.progression === "object"
      ? out.progression
      : {};

  // Top level: spirit-vein cores, pills and claimed achievements are dropped.
  delete out.essence;
  delete out.potions;
  delete out.claimed;

  // Items: convert gear sets, then clear setId/refined.
  out.inventory = (Array.isArray(out.inventory) ? out.inventory : []).map(
    migrateItem,
  );
  out.vault = (Array.isArray(out.vault) ? out.vault : []).map(migrateItem);

  // Stars: cleared stages get at least one star.
  const stars = out.stars && typeof out.stars === "object" ? out.stars : {};
  for (const id of Array.isArray(out.completed) ? out.completed : [])
    if (!(Number(stars[id]) >= 1)) stars[id] = 1;
  out.stars = stars;

  // Pets: kept and clamped.
  const { pets, pet } = migratePets(raw, out);
  // Mind method cleared; talent slots granted per realm (all null), max 7.
  const realm = Math.max(0, Math.min(REALM_MAX, int(out.realm)));
  out.growth = {
    pets,
    pet,
    talents: Array.from({ length: Math.min(TALENT_SLOTS, realm) }, () => null),
    talentResets: int(g.resets),
    storyClaims: Array.isArray(g.storyClaims) ? g.storyClaims : [],
  };

  // Meta systems: only the sword tower survives.
  out.progression = {
    tower: {
      best: int(q.tower?.best),
      claimed: Array.isArray(q.tower?.claimed) ? q.tower.claimed : [],
      dailyBonusDay: -1,
    },
  };

  // Farming: drop budget / prepaid fields.
  migrateFarming(out);

  // Conversion: removed-system spend + leftovers -> coins and cultivation.
  const gain = yieldOf(deletedInvestments(raw), materialBalances(raw));
  out.coins = int(out.coins) + gain.coins;
  out.cultivation = int(out.cultivation) + gain.cultivation;
  out.ore = int(out.ore) + gain.ore;

  out.version = 4;
  return out;
}
