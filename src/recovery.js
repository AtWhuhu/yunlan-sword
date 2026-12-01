import {
  SLOTS, equipItem, forgeCost, gemFits, itemPower, socketLimit, forgeEquipment, mergeCandidates, mergeEquipment,
  previewEquip,
} from "./equipment.js";
import { canEquipItem, forgeCap } from "./progression-caps.js";
import { breakthrough, characterStats, realmCost } from "./profile.js";

// 强化与灵晶会在换装时自动继承，且新装备必须满足当前修仙境界方可佩戴；
// 套装部位只替换同套系，以免损失套装特质。
const swappable = (profile, item) => {
  const current = profile.inventory.find((i) => i.uid === profile.equipped[item.slot]);
  return (
    item !== current &&
    canEquipItem(profile, item) &&
    (!current?.setId || item.setId === current.setId)
  );
};
function equipSingles(profile) {
  let changes = 0;
  for (const slot of SLOTS) {
    let best = null,
      bestPower = characterStats(profile).power;
    for (const item of profile.inventory) {
      if (item.slot !== slot || !swappable(profile, item)) continue;
      const power = characterStats(previewEquip(profile, item)).power;
      if (power > bestPower) {
        best = item;
        bestPower = power;
      }
    }
    if (best) {
      equipItem(profile, best);
      changes++;
    }
  }
  return changes;
}
// Two pieces of one set can reach a set bonus that neither reaches alone.
function equipSetPair(profile) {
  const bySlot = new Map();
  for (const item of profile.inventory) {
    if (!item.setId || !swappable(profile, item)) continue;
    const key = `${item.setId}:${item.slot}`;
    bySlot.set(key, [...(bySlot.get(key) || []), item]);
  }
  const groups = Array.from(bySlot.values(), (items) =>
    items.sort((a, b) => itemPower(b) - itemPower(a)).slice(0, 3),
  );
  let best = null,
    bestPower = characterStats(profile).power;
  for (let i = 0; i < groups.length; i++)
    for (let j = i + 1; j < groups.length; j++) {
      if (groups[i][0].setId !== groups[j][0].setId) continue;
      for (const a of groups[i])
        for (const b of groups[j]) {
          const power = characterStats(previewEquip(previewEquip(profile, a), b)).power;
          if (power > bestPower) {
            best = [a, b];
            bestPower = power;
          }
        }
    }
  if (!best) return 0;
  for (const item of best) equipItem(profile, item);
  return 2;
}
const GEM_GROUPS = [["ruby", "moon"], ["jade", "amber"]];

// Refills every worn socket from the pouch plus the gems already worn. Gem stats are
// flat, but resonance pays at 3 and 6 of a type, so each socket group (attack parts,
// armor parts) tries every count split of its two types with their best ranks.
// Displaced gems go back to the pouch; nothing changes unless power rises.
export function socketBestGems(profile) {
  const worn = SLOTS.map((slot) => profile.inventory.find((i) => i.uid === profile.equipped[slot]))
    .filter(Boolean);
  const before = characterStats(profile).power,
    original = worn.map((item) => item.gems),
    pool = { ...profile.gems };
  for (const item of worn) for (const key of item.gems) pool[key] = (pool[key] || 0) + 1;
  const ranked = (type) => Object.keys(pool)
    .filter((key) => key.split(":")[0] === type && pool[key] > 0)
    .sort((a, b) => b.split(":")[1] - a.split(":")[1])
    .flatMap((key) => Array(pool[key]).fill(key));
  const groups = GEM_GROUPS.map(([a, b]) => {
    const items = worn.filter((item) => gemFits(item, `${a}:1`));
    return { items, lists: [ranked(a), ranked(b)], cap: items.reduce((n, i) => n + socketLimit(i), 0) };
  });
  const place = (group, a, b) => {
    const gems = [...group.lists[0].slice(0, a), ...group.lists[1].slice(0, b)];
    for (const item of group.items) item.gems = gems.splice(0, socketLimit(item));
  };
  for (const group of groups) place(group, 0, 0);
  for (let pass = 0; pass < 2; pass++)
    for (const group of groups) {
      let best = [0, 0],
        bestPower = -Infinity;
      for (let a = 0; a <= Math.min(group.cap, group.lists[0].length); a++)
        for (let b = 0; b <= Math.min(group.cap - a, group.lists[1].length); b++) {
          place(group, a, b);
          const power = characterStats(profile).rawPower;
          if (power > bestPower) [best, bestPower] = [[a, b], power];
        }
      place(group, ...best);
    }
  const same = (a, b) => [...a].sort().join() === [...b].sort().join();
  const changes = worn.filter((item, i) => !same(item.gems, original[i])).length;
  if (!changes || characterStats(profile).power <= before) {
    worn.forEach((item, i) => (item.gems = original[i]));
    return 0;
  }
  for (const item of worn) for (const key of item.gems) pool[key]--;
  profile.gems = pool;
  return changes;
}

export function equipBestItems(profile) {
  let changes = equipSingles(profile);
  for (let round = 0; round < 3; round++) {
    const pair = equipSetPair(profile);
    if (!pair) break;
    changes += pair + equipSingles(profile);
  }
  return changes;
}

function previewProfile(profile) {
  return {
    ...profile,
    equipped: { ...profile.equipped },
    stats: { ...profile.stats },
    gems: { ...profile.gems },
    inventory: profile.inventory.map((item) => ({ ...item })),
  };
}

export function recoveryOptions(profile, power = characterStats(profile).power) {
  const gain = (copy) => characterStats(copy).power - power;
  let forge = { gain: 0 };
  const fCap = forgeCap(profile);
  for (const uid of Object.values(profile.equipped)) {
    const copy = previewProfile(profile);
    const item = copy.inventory.find((candidate) => candidate.uid === uid);
    if (!item || item.forge >= fCap) continue;
    const cost = forgeCost(item);
    if (forgeEquipment(copy, uid).error) continue;
    const delta = gain(copy);
    if (delta > forge.gain) forge = { uid, gain: delta, cost };
  }
  let merge = { gain: 0 };
  for (const { items } of mergeCandidates(profile)) {
    const current = profile.inventory.find((i) => i.uid === profile.equipped[items[0].slot]);
    if ((current?.setId && current.setId !== items[0].setId)) continue;
    const main = items[0],
      uids = [main, ...items.slice(1).filter((i) => !i.refined)].slice(0, 3).map((i) => i.uid);
    if (uids.length < 3) continue;
    const copy = previewProfile(profile), result = mergeEquipment(copy, uids);
    if (result.error) continue;
    if (canEquipItem(copy, result.item)) equipItem(copy, result.item);
    const delta = gain(copy);
    if (delta > merge.gain) merge = { uids, gain: delta, cost: profile.coins - copy.coins };
  }
  const realm = previewProfile(profile), gear = previewProfile(profile);
  const result = breakthrough(realm);
  const equips = equipBestItems(gear);
  return {
    forge,
    merge,
    breakthrough: { gain: result.error ? 0 : gain(realm), cost: realmCost(profile) },
    equip: { gain: equips ? gain(gear) : 0 },
  };
}
