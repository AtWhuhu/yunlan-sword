import {
  SLOTS, cultivated, itemPower, forgeCost, forgeEquipment, mergeCandidates, mergeEquipment,
} from "./equipment.js";
import { breakthrough, characterStats, realmCost } from "./profile.js";

export const isUnderpowered = (power, stage) => power < stage.power;

export function equipBestItems(profile) {
  let changes = 0;
  for (const slot of SLOTS) {
    const current = profile.inventory.find((i) => i.uid === profile.equipped[slot]);
    if (cultivated(current)) continue;
    const best = profile.inventory
      .filter((i) => i.slot === slot && (!current?.setId || i.setId === current.setId))
      .sort((a, b) => itemPower(b) - itemPower(a))[0];
    if (best && (!current || itemPower(best) > itemPower(current))) {
      profile.equipped[slot] = best.uid;
      changes++;
    }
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
    if (cultivated(current) || (current?.setId && current.setId !== items[0].setId)) continue;
    const main = items[0],
      uids = [main, ...items.slice(1).filter((i) => !i.refined)].slice(0, 3).map((i) => i.uid);
    if (uids.length < 3) continue;
    const copy = previewProfile(profile), result = mergeEquipment(copy, uids);
    if (result.error) continue;
    copy.equipped[result.item.slot] = result.item.uid;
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
