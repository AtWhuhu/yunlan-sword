import {
  SLOTS, equipItem, forgeCost, itemPower, forgeEquipment, mergeCandidates, mergeEquipment,
  previewEquip,
} from "./equipment.js";
import { breakthrough, characterStats, realmCost } from "./profile.js";

// Forge levels and gems carry over to the new piece, so a stronger base always
// wins. A worn set piece is only replaced by the same set, since set effects are
// not all counted in power.
const swappable = (profile, item) => {
  const current = profile.inventory.find((i) => i.uid === profile.equipped[item.slot]);
  return item !== current && (!current?.setId || item.setId === current.setId);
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
  for (const uid of Object.values(profile.equipped)) {
    const copy = previewProfile(profile);
    const item = copy.inventory.find((candidate) => candidate.uid === uid);
    if (!item || item.forge >= 12) continue;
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
    equipItem(copy, result.item);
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
