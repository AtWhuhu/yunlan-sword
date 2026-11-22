export const SAVE_KEY='yunlan-rpg-v3';
export function readSave(storage,wx=null) {
  const value=storage.getItem(SAVE_KEY)??wx?.getStorageSync?.(SAVE_KEY);
  if(value==null||value==='')return null;
  return typeof value==='string'?JSON.parse(value):value;
}
export function writeSave(storage,profile) {
  if(profile)storage.setItem(SAVE_KEY,JSON.stringify(profile));
}
