import { growthUnlocked } from "./growth.js";

export const BOON_KILL_STEP = 28;
export const BOON_KILL_GROWTH = 10;
export const BOON_ELITE_KILLS = 8;
export const BOON_MAX_OFFERS = 5;
export const BOON_OFFER_COOLDOWN = 22;

export function boonThreshold(run) {
  const n = Math.max(0, (run?.offers || 0) + (run?.queue || 0));
  return BOON_KILL_STEP + n * BOON_KILL_GROWTH;
}

export const BOONS = Object.freeze([
  { id: "sw_split", cls: "sword", name: "分岚倍增", desc: "分岚斩额外追加 2 道贯穿剑气", max: 3, part: 1 },
  { id: "sw_orbit", cls: "sword", name: "回星扩阵", desc: "回星剑阵范围扩大、飞剑加密且威能提升", max: 3, part: 2 },
  { id: "sw_shatter", cls: "sword", name: "剑影分裂", desc: "剑气命中时迸发追踪小飞剑", max: 3 },
  { id: "sw_meteor", cls: "sword", name: "天剑引落", desc: "暴击时有几率免费降下一柄天隙巨剑", max: 3 },
  { id: "sw_echo", cls: "sword", name: "剑气回响", desc: "职业法诀施展后短暂延迟重现一次", max: 2 },
  { id: "sw_burst", cls: "sword", name: "碎甲剑爆", desc: "斩杀妖物引爆翡翠剑气震荡四周", max: 3 },
  { id: "th_chain", cls: "thunder", name: "九霄连弹", desc: "惊雷引额外跃击 4 次并可反复弹射首领", max: 3, part: 1 },
  { id: "th_storm", cls: "thunder", name: "雷域天罚", desc: "紫霄雷域扩大并高频劈落追踪雷柱", max: 3, part: 2 },
  { id: "th_judge", cls: "thunder", name: "天劫加倍", desc: "九霄天劫追加 4 道落雷并扩大范围", max: 3 },
  { id: "th_echo", cls: "thunder", name: "雷弧余震", desc: "职业法诀施展后短暂延迟再落雷光", max: 2 },
  { id: "th_shock", cls: "thunder", name: "感电殉爆", desc: "妖物倒下时引爆紫电冲击波及周围", max: 3 },
  { id: "th_charge", cls: "thunder", name: "紫电充能", desc: "法诀冷却大幅缩短，施法返还体力", max: 3 },
  { id: "sp_flame", cls: "spear", name: "破军焰径", desc: "穿云势贯穿距离延长且威能暴涨", max: 3, part: 1 },
  { id: "sp_spin", cls: "spear", name: "旋风聚妖", desc: "镇岳回旋牵引周围妖物并加厚护体", max: 3, part: 2 },
  { id: "sp_dragon", cls: "spear", name: "双龙折返", desc: "游龙破阵追加 2 道炽焰龙形枪芒", max: 3 },
  { id: "sp_fury", cls: "spear", name: "护体狂枪", desc: "护体护盾存在时攻速与伤害大幅提高", max: 3 },
  { id: "sp_pierce", cls: "spear", name: "长虹穿阵", desc: "普攻挥出远程穿透枪芒横扫群妖", max: 3 },
  { id: "sp_blast", cls: "spear", name: "烈焰破阵", desc: "斩杀妖物引爆赤金烈焰冲击四周", max: 3 },
  { id: "cm_crit", cls: null, name: "破境锐锋", desc: "本局暴击率 +14% 且暴击伤害大幅提升", max: 3 },
  { id: "cm_pet", cls: null, name: "灵宠狂化", desc: "上阵灵宠冷却减半且伤害翻倍（已携灵宠才入池）", max: 2, requires: "pet" },
  { id: "cm_artifact", cls: null, name: "法宝共鸣", desc: "本命法宝冷却大幅缩短且范围扩大（已装备法宝才入池）", max: 2, requires: "artifact" },
  { id: "cm_intent", cls: null, name: "剑意涌泉", desc: "无双剑意积攒翻倍，爆发持续时间延长", max: 3 },
]);

const BOON_MAP = Object.freeze(Object.fromEntries(BOONS.map((b) => [b.id, b])));

export const FUSIONS = Object.freeze({
  sword: { id: "wanjian", name: "万剑归宗", parts: ["sw_split", "sw_orbit"] },
  thunder: { id: "leiyu", name: "九霄神雷狱", parts: ["th_chain", "th_storm"] },
  spear: { id: "fentian", name: "焚天龙枪", parts: ["sp_flame", "sp_spin"] },
});

export function newRunBoons() {
  return { ranks: {}, kills: 0, offers: 0, queue: 0, fusion: null };
}

export function cleanRunBoons(raw, classId) {
  const out = newRunBoons();
  if (!raw || typeof raw !== "object") return out;
  for (const [id, rank] of Object.entries(raw.ranks || {})) {
    const b = BOON_MAP[id];
    if (!b) continue;
    const r = Math.max(0, Math.min(b.max, Math.floor(Number(rank) || 0)));
    if (r > 0) out.ranks[id] = r;
  }
  out.kills = Math.max(0, Math.floor(Number(raw.kills) || 0));
  out.offers = Math.max(0, Math.min(BOON_MAX_OFFERS, Math.floor(Number(raw.offers) || 0)));
  out.queue = Math.max(0, Math.floor(Number(raw.queue) || 0));
  const f = FUSIONS[classId];
  if (f && raw.fusion?.id === f.id && f.parts.every((p) => (out.ranks[p] || 0) > 0))
    out.fusion = { id: f.id, name: f.name };
  return out;
}

export function boonPool(run, profile) {
  const cls = profile.classId;
  return BOONS.filter((b) => {
    if (b.cls && b.cls !== cls) return false;
    if ((run.ranks[b.id] || 0) >= b.max) return false;
    if (b.requires === "pet") {
      if (!growthUnlocked(profile, "pets")) return false;
      if (!profile.growth?.pets?.[profile.growth?.pet]) return false;
    }
    if (b.requires === "artifact") {
      if (!growthUnlocked(profile, "artifacts")) return false;
      if (!profile.growth?.artifacts?.[profile.growth?.artifact]) return false;
    }
    return true;
  });
}

export function drawOffer(run, profile, random = Math.random) {
  const pool = boonPool(run, profile);
  if (!pool.length) return [];
  const fusion = FUSIONS[profile.classId];
  const held = new Set(Object.keys(run.ranks || {}).filter((id) => run.ranks[id] > 0));
  const weights = pool.map((b) => {
    if (!fusion || run.fusion) return 1;
    const idx = fusion.parts.indexOf(b.id);
    if (idx < 0) return 1;
    const partner = fusion.parts[1 - idx];
    return held.has(partner) && !held.has(b.id) ? 3.5 : 1;
  });
  const picks = [];
  const avail = pool.map((b, i) => ({ b, w: weights[i] }));
  const take = (cands) => {
    if (!cands.length) return null;
    const total = cands.reduce((s, c) => s + c.w, 0);
    let roll = random() * total;
    for (const c of cands) {
      roll -= c.w;
      if (roll <= 0) return c;
    }
    return cands[cands.length - 1];
  };
  const classAvail = avail.filter((c) => c.b.cls === profile.classId);
  while (picks.length < 2 && classAvail.length >= 2 - picks.length) {
    const c = take(classAvail);
    if (!c) break;
    picks.push(c.b);
    avail.splice(avail.indexOf(c), 1);
    classAvail.splice(classAvail.indexOf(c), 1);
  }
  while (picks.length < 3 && avail.length) {
    const c = take(avail);
    picks.push(c.b);
    avail.splice(avail.indexOf(c), 1);
  }
  return picks.map((b) => {
    const fusionReady =
      !!fusion &&
      !run.fusion &&
      fusion.parts.includes(b.id) &&
      fusion.parts.every(
        (p) => p === b.id || (run.ranks[p] || 0) > 0,
      );
    return { id: b.id, rank: (run.ranks[b.id] || 0) + 1, fusionReady };
  });
}

export function noteKill(run, enemy) {
  if (!run || run.offers + run.queue >= BOON_MAX_OFFERS) return false;
  if (enemy?.boss) {
    run.queue++;
    return true;
  }
  run.kills += enemy?.elite ? BOON_ELITE_KILLS : 1;
  const need = boonThreshold(run);
  if (run.kills >= need) {
    run.kills -= need;
    run.queue++;
    return true;
  }
  return false;
}

export function noteStage(run) {
  if (!run || run.offers + run.queue >= BOON_MAX_OFFERS) return false;
  run.queue++;
  return true;
}

export function pickBoon(run, id, classId) {
  const b = BOON_MAP[id];
  if (!b || !run) return { fusion: null };
  run.ranks[id] = Math.min(b.max, (run.ranks[id] || 0) + 1);
  run.offers++;
  const f = FUSIONS[classId || b.cls];
  if (
    f &&
    !run.fusion &&
    f.parts.every((p) => (run.ranks[p] || 0) > 0)
  ) {
    run.fusion = { id: f.id, name: f.name };
    return { fusion: f };
  }
  return { fusion: null };
}

const ECHO = [0, 0.4, 0.65];
const PET_CD = [1, 0.5, 0.4];
const PET_DMG = [1, 2, 2.4];

export function boonEffects(run) {
  const r = (id) => run?.ranks?.[id] || 0;
  const cls = run?.fusion?.id
    ? Object.keys(FUSIONS).find((k) => FUSIONS[k].id === run.fusion.id)
    : null;
  const killBlastFor = (rank, color) =>
    rank ? { r: 80 + 15 * rank, damage: 0.45 * rank, color } : null;
  const kr = r("sw_burst") + r("th_shock") + r("sp_blast");
  const kc =
    r("sw_burst") ? "#9af0c4" : r("th_shock") ? "#d1b0ff" : "#ffb26b";
  const echo = Math.max(ECHO[r("sw_echo")] || 0, ECHO[r("th_echo")] || 0);
  return {
    cleaveExtra: r("sw_split") ? r("sw_split") + 1 : 0,
    orbitScale: 1 + 0.15 * r("sw_orbit"),
    orbitDamage: 1 + 0.2 * r("sw_orbit"),
    shardChance: 0.15 * r("sw_shatter"),
    meteorChance: 0.04 * r("sw_meteor"),
    echo,
    killBlast: kr ? killBlastFor(kr, kc) : null,
    chainExtra: r("th_chain") ? 4 + (r("th_chain") - 1) * 2 : 0,
    chainBossRepeat: r("th_chain") > 0,
    stormScale: 1 + 0.15 * r("th_storm"),
    stormBolts: r("th_storm"),
    judgeExtra: r("th_judge") ? 4 + (r("th_judge") - 1) * 2 : 0,
    judgeScale: 1 + 0.12 * r("th_judge"),
    skillCdMult: 1 - 0.12 * r("th_charge"),
    staminaRefund: 0.15 * r("th_charge"),
    thrustScale: 1 + 0.2 * r("sp_flame"),
    thrustDamage: 1 + 0.25 * r("sp_flame"),
    spinPull: r("sp_spin") > 0,
    spinPullRadius: r("sp_spin") * 1.4,
    spinShield: 1 + 0.3 * r("sp_spin"),
    dragonExtra: r("sp_dragon") ? r("sp_dragon") + 1 : 0,
    furyHaste: 0.15 * r("sp_fury"),
    furyDamage: 1 + 0.12 * r("sp_fury"),
    pierceShot: r("sp_pierce") ? 0.35 + 0.15 * r("sp_pierce") : 0,
    critBonus: r("cm_crit") ? 0.14 + 0.07 * (r("cm_crit") - 1) : 0,
    critMult: 1.75 + 0.25 * r("cm_crit"),
    petCdMult: PET_CD[r("cm_pet")] ?? 1,
    petDamage: PET_DMG[r("cm_pet")] ?? 1,
    artifactCdMult: 1 - 0.25 * r("cm_artifact"),
    burstGain: 1 + 0.4 * r("cm_intent"),
    burstExtra: 1.5 * r("cm_intent"),
    fusion: run?.fusion?.id ?? null,
    fusionCls: cls,
  };
}

export function boonInfo(id) {
  return BOON_MAP[id] || null;
}
