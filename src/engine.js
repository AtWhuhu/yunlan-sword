import { W, H, CLASSES, REALMS, REGIONS, STAGES, RUN_LIMIT } from "./content.js";
import { bossUnlocked, BOSS_STAR_GATE, starFlags, countStars, recordStars } from "./stars.js";
import { confineCamera, GROUND } from "./space.js";
import { celebrateUpgrade } from "./upgrade-effects.js";
import { placeSkillSeal } from "./skill-seals.js";
import {
  enemyVitality, equipmentDropChance, farmingDropChance, normalEnemyDamage,
  BOSS_TECHNIQUES, BOSS_EQUIPMENT_DROPS,
} from "./combat-balance.js";
import { equipBestItems, socketBestGems } from "./recovery.js";
import { initAwareness, awarenessIntent, awarenessRanges, provokeEnemy } from "./aggro.js";
import { claimStory as performStory, storyReady } from "./story.js";
import {
  farmingQuote,
  beginFarming,
  receiveFarmItem,
  finishFarming,
  settleOffline,
  earnFarmCoins,
  awardFarmKillYield,
  trackFarmYield,
} from "./farming.js";
import { updateFarming } from "./farming-combat.js";
import { withProgression } from "./progression.js";
import {
  newChallenge,
  cleanChallenge,
  claimChallenge,
  challengeName,
  recordChallengeStart,
} from "./trials.js";
import { updateChallenge } from "./trials-combat.js";
import { grow as performGrowth, growthBonuses } from "./growth.js";
// P2 契约 3.3：首通赠宠由 growth.js 提供；p2-meta 未就位前容错为空。
import * as growthModule from "./growth.js";
const grantStagePet =
  typeof growthModule.grantStagePet === "function"
    ? growthModule.grantStagePet
    : null;
// P2 契约：成就奖励并入首通表 FIRST_CLEAR_BONUS（content.js，p2-meta）。
import * as contentModule from "./content.js";
const FIRST_CLEAR_BONUS = contentModule.FIRST_CLEAR_BONUS || {};
import {
  BOONS,
  BOON_OFFER_COOLDOWN,
  newRunBoons,
  cleanRunBoons,
  drawOffer,
  noteKill,
  ensureBoonFloor,
  pickBoon,
  boonEffects,
  boonInfo,
} from "./boons.js";
import {
  BURST_MAX,
  BURST_GAIN,
  BURST_HIT_THROTTLE,
  BURST_DURATION,
  BURST_BUFF,
  PARRY_INVINCIBLE,
  PARRY_COOLDOWN,
  UNLEASH_RADIUS,
  UNLEASH_DAMAGE,
  newBurstState,
  burstActive,
  gainBurst,
  parryThreat,
} from "./burst.js";
import {
  updateGrowthCombat,
  growthHit,
  growthKill,
  processDeathBursts,
} from "./growth-combat.js";
import {
  SLOTS,
  GEM_TYPES,
  QUALITY,
  itemPower,
  makeItem,
  makeStarterWeapon,
  cultivated,
  equipped,
  planSocket,
  forgeEquipment,
  mergeEquipment,
  socketEquipment,
  socketedGems,
  equipItem,
  previewEquip,
  unsocketEquipment,
  mergeGem,
  salvageEquipment,
  quickMergeEquipment,
  bulkSalvageEquipment,
} from "./equipment.js";
import {
  newProfile,
  cleanProfile,
  characterStats,
  breakthrough,
  trainSkill,
} from "./profile.js";
import {
  stageDropTierCap,
  regionGearTierCap,
  gemRankCap,
  canEquipItem,
  equipRequirementError,
} from "./progression-caps.js";
import {
  WORLD_VERSION,
  makeWorld,
  moveBody,
  unstuckBody,
  range,
  clamp,
  canStand,
  pathTo,
  terrainAt,
} from "./world.js";
export { W, H, REALMS, CLASSES, STAGES, REGIONS };
// 单局三段时间线：前锋 0-25 秒、精英 25-60 秒、收尾 60 秒后。
export const RUN_PHASES = Object.freeze([
  { id: "vanguard", from: 0 },
  { id: "elite", from: 25 },
  { id: "finale", from: 60 },
]);
export const phaseAt = (clock) =>
  clock >= RUN_PHASES[2].from ? "finale" : clock >= RUN_PHASES[1].from ? "elite" : "vanguard";
export const BOSS_ARRIVAL = 60;
export const BOSS_INTRO = 2;
// 精英登场时刻（秒）；收尾段的精英潮从 FINALE_ELITE_START 起每 FINALE_ELITE_GAP 秒一只。
export const ELITE_SCHEDULE = Object.freeze({ clear: [28, 41, 53], hold: [28, 41, 53], boss: [30, 46] });
export const FINALE_ELITE_START = 62, FINALE_ELITE_GAP = 9;
export const FAIL_KEEP = 0.5;
export const CLEAR_PACE = 60, CLEAR_PACK_GAP = 3.5;
export const BAG_LIMIT = 120;

// P2 契约 3.4 破境质变：realm 达到指定层级即激活，id 以实现为准并登记契约第四节。
// spawn_burst 筑基击杀爆体（growthKill）、golden_core 结丹灵弹（updateGrowthCombat）、
// avatar_extra 元婴无双分身（cast）、free_boon 化神开局玉简（enter）、
// insight_four 洞虚四选一（boons.js boonOfferSize）、fusion_amp 合道神通（fireSkill）、
// storm_longer 渡劫无双延时（unleash）。
export const REALM_MUTATIONS = Object.freeze([
  { realm: 1, id: "spawn_burst", name: "筑基 · 爆体" },
  { realm: 2, id: "golden_core", name: "结丹 · 金丹" },
  { realm: 3, id: "avatar_extra", name: "元婴 · 分身" },
  { realm: 4, id: "free_boon", name: "化神 · 玉简" },
  { realm: 5, id: "insight_four", name: "洞虚 · 悟道" },
  { realm: 6, id: "fusion_amp", name: "合道 · 神通" },
  { realm: 7, id: "storm_longer", name: "渡劫 · 无双" },
]);
export function realmMutations(realm) {
  const r = Math.max(0, realm | 0);
  return REALM_MUTATIONS.filter((m) => m.realm <= r).map((m) => m.id);
}
const TAU = Math.PI * 2;
const finite = (value, fallback = 0) =>
  Number.isFinite(value) ? value : fallback;
const newLoot = () => ({
  coins: 0,
  ore: 0,
  cultivation: 0,
  items: [],
  salvaged: { coins: 0, ore: 0 },
  kept: 1,
});
export class Game {
  constructor(saved = null, random = Math.random) {
    this.random = random;
    this.profile = cleanProfile(saved);
    this.mode = "home";
    this.selectedClass = this.profile?.classId || "sword";
    this.events = [];
    this.notices = [];
    this.visualTime = 0;
    this.camera = { x: 0, y: 920 };
    this.move = { x: 0, y: 0 };
    this.uiPaused = false;
    this.paused = false;
    this.farmRun = null;
    this.autoCastGap = 0;
    this.autoHuntClock = 0;
    this.allowAutoHunt = true;
    this.manualMoveGrace = 0;
    if (this.profile) this.refreshStats();
  }
  get cls() {
    return CLASSES.find(
      (c) => c.id === (this.profile?.classId || this.selectedClass),
    );
  }
  get stage() {
    return STAGES[this.stageId || 0];
  }
  get region() {
    return REGIONS[this.stage.region];
  }
  // 正常历练局：不含宗门休整、挂机猎场与试炼。
  get isRun() {
    return !!(this.mission && this.world && !this.inCamp && !this.mission.farm && !this.mission.challenge);
  }
  get active() {
    return (
      this.mode === "playing" && !this.paused && !this.uiPaused && !this.boonOffer
    );
  }
  emit(type, data = {}) {
    this.events.push({ type, ...data });
  }
  notify(text, color = "#eee1b8") {
    if (this.notices.some((n) => n.text === text && n.life > 0)) return;
    this.notices.unshift({ text, color, life: 3.3 });
    this.notices.length = Math.min(2, this.notices.length);
  }
  refreshStats(heal = false) {
    const old = this.stats?.hp || 0;
    this.stats = characterStats(this.profile);
    this.growth = withProgression(this.profile, growthBonuses(this.profile));
    if (this.player) {
      this.player.hp =
        this.mode === "dead"
          ? 0
          : heal
            ? this.stats.hp
            : clamp(
                this.player.hp + Math.max(0, this.stats.hp - old),
                1,
                this.stats.hp,
              );
      this.player.stamina = Math.min(this.stats.stamina, this.player.stamina);
    }
  }
  loadProfile(raw) {
    const profile = cleanProfile(raw);
    if (!profile) return false;
    // Import may follow a native file picker / clipboard app switch. Those
    // pause the old session; no transient combat state belongs to the new save.
    this.profile = profile;
    this.selectedClass = profile.classId;
    this.mode = "home";
    this.paused = false;
    this.uiPaused = false;
    this.move = { x: 0, y: 0 };
    this.moveTarget = null;
    this.world = null;
    this.player = null;
    this.mission = null;
    this.farmRun = null;
    this.farmStopReason = null;
    this.events = [];
    this.notices = [];
    this.refreshStats();
    this.saveNow();
    return true;
  }
  start() {
    if (!this.profile)
      this.profile = newProfile(this.selectedClass, this.random);
    this.refreshStats();
    const pending = this.profile.farming.pending;
    if (pending?.kind === "offline") {
      const report = settleOffline(this.profile);
      this.notify(
        `离线巡猎已结算 · 斩妖${report.kills} · 灵石+${report.earned}`,
      );
    }
    if (pending?.kind === "online") {
      this.farmRun = pending;
      this.enter(pending.stageId, { farming: true, freeEntry: true });
      this.mission.farm = true;
      this.mission.finished = false;
      this.stopFarming("刷新中断 · 未用预算已返还");
      return;
    }
    // 局内不存中途进度：读档后回宗门；全新角色直接进入第一关。
    const fresh = !this.profile.checkpoint && !this.profile.completed.length;
    this.enter(Math.min(this.profile.unlocked, this.profile.stage || 0), {
      camp: !fresh,
      freeEntry: true,
    });
  }
  ensureBattlefield() {
    if (this.mode === "home" && this.profile && !this.world) this.start();
    return !!(this.world && this.player && this.mission);
  }
  enter(
    stageId,
    {
      camp = false,
      farming = false,
      freeEntry = false,
      challenge = null,
    } = {},
  ) {
    if (
      challenge &&
      (!cleanChallenge(challenge, this.profile) || camp || farming)
    )
      return false;
    if (
      !this.profile ||
      !Number.isInteger(stageId) ||
      stageId < 0 ||
      stageId >= STAGES.length
    )
      return false;
    const earnedNext =
      this.mission?.finished &&
      !this.mission.farm &&
      !this.mission.challenge &&
      stageId <= Math.min(47, this.stageId + 1);
    if (stageId > this.profile.unlocked && !earnedNext) return false;
    const target = STAGES[stageId];
    if (
      !camp && !farming && !challenge &&
      target.type === "boss" &&
      !this.profile.completed.includes(stageId) &&
      !bossUnlocked(this.profile, target.region)
    ) {
      this.notify(`本境累计 ${BOSS_STAR_GATE} 星方可挑战首领`, "#ffc4a2");
      return false;
    }
    if (this.farmRun && !farming && !this.stopFarming("切换历练", false))
      return false;
    if (!camp && !farming && this.profile.farming.pending?.kind === "offline") {
      const report = settleOffline(this.profile);
      this.notify(`出发前已结算巡猎 · 斩妖${report.kills}`);
    }
    if (
      this.world &&
      this.mission?.farm &&
      !this.farmRun &&
      this.drops.some((d) => d.kind === "item")
    ) {
      this.notify("先整理并收取猎场遗留灵器，再离开");
      return false;
    }
    // Every exit path settles the battlefield before replacing it: a won run is
    // claimed in full, an abandoned run keeps half of the uncollected drops.
    if (this.world && this.mission?.finished) this.claimVictory();
    else if (this.isRun && !this.mission.failed) this.settleDrops(FAIL_KEEP);
    this.stageId = stageId;
    this.profile.stage = stageId;
    this.world = makeWorld(stageId, camp);
    this.moveRoute = [];
    this.stuckClock = 0;
    this.inCamp = camp;
    this.mode = "playing";
    this.paused = false;
    this.uiPaused = false;
    this.move = { x: 0, y: 0 };
    this.moveTarget = null;
    this.enemies = [];
    this.gatherClock = 0;
    this.lavaClock = 0;
    this.projectiles = [];
    this.drops = [];
    this.gearOffer = null;
    this.effects = [];
    this.areas = [];
    this.hazards = [];
    this.texts = [];
    this.particles = [];
    this.corpses = [];
    this.entityId = 0;
    this.spawnClock = 0.6;
    this.affixClock = 5;
    this.entryGrace = 1.2;
    this.petActor = null;
    this.petClock = 1.2;
    this.coreClock = 0;
    this.growthChainClock = 0;
    this.growthHealClock = 0;
    this.deathBursts = [];
    this.pendingEchoes = [];
    this.activeWaves = [];
    this.enemyNavBudget = { remaining: 32 };
    this.attackClock = 0.2;
    this.autoSaveClock = 0;
    this.combo = 0;
    this.comboClock = 0;
    this.maxCombo = 0;
    this.recentKills = [];
    this.packVacuum = 0;
    this.frameDamage = null;
    this.frameDeaths = 0;
    this.shake = 0;
    this.flash = 0;
    this.unleashFlash = 0;
    this.hitstop = 0;
    this.combatTimer = 0;
    this.hasEngaged = false;
    this.bossSpawned = false;
    this.cooldowns = [0, 0, 0];
    this.autoCastGap = 0;
    this.autoHuntClock = 0;
    this.manualMoveGrace = 0;
    this.autoMoveActive = false;
    this.dodgeCooldown = 0;
    this.dodgeCharges = 2;
    this.dodgeRecharge = 0;
    this.basicCount = 0;
    this.traitClock = 0;
    this.attackAnim = 0;
    this.castVisual = null;
    this.facing = -Math.PI / 2;
    this.lastAttackKind = "";
    const run = !camp && !farming && !challenge;
    this.mission = {
      farm: farming,
      kills: 0,
      elites: 0,
      time: 0,
      clock: 0,
      limit: RUN_LIMIT,
      phase: "vanguard",
      progress: 0,
      finished: false,
      failed: false,
      failReason: null,
      downed: false,
      stars: 0,
      starFlags: null,
      claimed: false,
      rewarded: false,
      bossIntro: null,
      loot: run ? newLoot() : null,
    };
    this.runPlan = run ? { elite: 0, finaleElite: FINALE_ELITE_START } : null;
    this.runBoons = run ? newRunBoons() : null;
    // 化神质变 free_boon：开局即持一道本职业玉简。
    if (run && this.runBoons && (this.profile.realm || 0) >= 4) {
      const starter = BOONS.find((b) => b.cls === this.profile.classId);
      if (starter) {
        pickBoon(this.runBoons, starter.id, this.profile.classId);
        this.runBoons.offers = Math.max(0, this.runBoons.offers - 1);
      }
    }
    this.burstState = run ? newBurstState() : null;
    this.boonFx = boonEffects(this.runBoons);
    this.boonOffer = null;
    this.boonCooldown = 8;
    this.fusionBanner = null;
    this.meteorCd = 0;
    if (challenge) {
      this.world.props = [];
      this.mission.challenge = challenge;
      recordChallengeStart(this.profile, challenge);
      this.trialHazardClock = 8;
    }
    this.player = {
      ...this.world.layout.spawn,
      hp: this.stats.hp,
      stamina: this.stats.stamina,
      invincible: 1,
      dodge: 0,
      dashX: 0,
      dashY: 0,
      shield: 0,
      step: 0,
    };
    if (challenge) {
      this.player.x = 0;
      this.player.y = 0;
    }
    this.lastPackPlayerPos = { x: this.player.x, y: this.player.y };
    this.camera = { x: this.player.x, y: this.player.y };
    confineCamera(this.camera,this.world.layout,this.viewportHeight||H,this.player);
    this.notify(
      camp
        ? "云岚宗 · 整装后从历练页出发"
        : challenge
          ? `${challengeName(challenge)} · 击鼓后三波`
          : this.stage.opener
            ? `${this.region.name} · ${this.stage.opener.stageName}（${this.stage.opener.ruleName}）`
            : `${this.region.name} · ${this.stage.name} · ${this.stage.hazardName}`,
      this.stage.opener?.color || "#eee1b8",
    );
    const music = this.inCamp
      ? "camp"
      : this.mission.challenge
        ? "battle"
        : this.region.music;
    this.emit("scene", { music });
    this.saveNow();
    return true;
  }
  checkpoint() {
    if (!this.world) return this.profile?.checkpoint || null;
    // 局内不再存中途进度：只记住所在关卡，读档后回宗门。
    return { worldVersion: WORLD_VERSION, stageId: this.stageId, camp: true };
  }
  toSave() {
    if (!this.profile) return null;
    this.profile.checkpoint = this.checkpoint();
    this.profile.savedAt = Date.now();
    return this.profile;
  }
  saveNow() {
    if (this.profile) {
      this.toSave();
      this.emit("save");
      this.autoSaveClock = 0;
    }
  }
  home() {
    this.saveNow();
    this.mode = "home";
    this.paused = false;
    this.uiPaused = false;
    this.emit("scene", { music: "camp" });
  }
  pause() {
    if (this.mode === "playing") {
      this.paused = !this.paused;
      this.move = { x: 0, y: 0 };
      this.saveNow();
    }
  }
  setMove(x, y) {
    const n = Math.max(1, Math.hypot(x, y));
    this.move = { x: x / n, y: y / n };
    if (x || y) {
      this.moveTarget = null;
      this.moveRoute = [];
      this.autoMoveActive = false;
      this.manualMoveGrace = 0.65;
    }
  }
  moveTo(x, y, automatic = false) {
    if (this.active) {
      this.autoMoveActive = automatic;
      if (!automatic) this.manualMoveGrace = 1.2;
      this.moveTarget = {
        x: clamp(
          x,
          -this.world.layout.width / 2 + 25,
          this.world.layout.width / 2 - 25,
        ),
        y: clamp(
          y,
          -this.world.layout.height / 2 + 25,
          this.world.layout.height / 2 - 25,
        ),
      };
      this.moveRoute = pathTo(this.world, this.player, this.moveTarget);
      if (!canStand(this.world, x, y))
        this.moveTarget = this.moveRoute.at(-1) || null;
    }
  }
  spawn(options = {}) {
    if (this.mission?.farm && !this.farmRun) return null;
    if (this.enemies.length >= 90) return null;
    const boss = !!options.boss,
      elite =
        !!options.elite ||
        !!(this.farmRun && this.farmRun.kills >= this.farmRun.eliteAt),
      s = this.stageId,
      region = this.stage.region,
      peaceful =
        options.peaceful ||
        (options.x === undefined && options.y === undefined);
    const angle = this.random() * TAU,
      radius = options.pack ? 255 + this.random() * 45 : 320 + this.random() * 130;
    const hp = enemyVitality(this.stage,{boss,elite,trial:!!this.mission.challenge});
    const safeRadius = options.pack ? 190 : 285;
    const skin =
      options.skin ??
      Math.floor(this.random() * (this.mission.time > 12 ? 4 : 3));
    const e = {
      id: ++this.entityId,
      x: clamp(
        options.x ?? this.player.x + Math.cos(angle) * radius,
        -this.world.layout.width / 2 + 25,
        this.world.layout.width / 2 - 25,
      ),
      y: clamp(
        options.y ?? this.player.y + Math.sin(angle) * radius,
        -this.world.layout.height / 2 + 25,
        this.world.layout.height / 2 - 25,
      ),
      hp,
      maxHP: hp,
      boss,
      elite,
      skin,
      radius: boss ? 46 : elite ? 27 : 18,
      speed: boss
        ? 50 + region * 3
        : elite
          ? 69
          : 79 + this.random() * 30 + region * 4,
      damage: boss
        ? (65 + s * 8) * (1 + region * 0.55)
        : elite
          ? (25 + s * 4) * (1 + region * 0.3)
          : normalEnemyDamage(this.stage, !!this.mission.challenge),
      cooldown: 0.8 + this.random(),
      windup: 0,
      flash: 0,
      slow: 0,
      phase: 1,
      abilityClock: boss ? 2.5 : elite ? 4 : 2 + this.random(),
      guardFor: options.guardFor || null,
      arena: this.isRun,
      trial: !!this.mission.challenge,
    };
    const clearSpawn = (x, y) => {
      if (!canStand(this.world, x, y)) return false;
      if (!peaceful) return true;
      if (Math.hypot(x - this.player.x, y - this.player.y) < safeRadius) return false;
      if (region !== 0) return true;
      const { width, height } = this.world.layout;
      const minGap = options.rush ? 36 : 54;
      return Math.abs(x) <= width / 2 - 56 && Math.abs(y) <= height / 2 - 70 &&
        !this.enemies.some(other => other.hp > 0 && Math.hypot(x - other.x, (y - other.y) * .78) < minGap);
    };
    if (!clearSpawn(e.x, e.y)) {
      const desired = { x: e.x, y: e.y };
      let found = false;
      for (let i = 0; i < 40; i++) {
        const a = i * 2.4,
          d = 30 + i * 12;
        const x = desired.x + Math.cos(a) * d,
          y = desired.y + Math.sin(a) * d;
        if (clearSpawn(x, y)) {
          e.x = x;
          e.y = y;
          found = true;
          break;
        }
      }
      if (!found) {
        if (peaceful) return null;
        e.x = this.player.x;
        e.y = this.player.y - 65;
      }
    }
    if (this.farmRun && elite && this.farmRun.kills >= this.farmRun.eliteAt)
      this.farmRun.eliteAt += 24;
    initAwareness(e);
    if (options.rush) {
      e.home = { x: this.player.x, y: this.player.y };
      provokeEnemy(e);
      e.alert = 0;
    }
    this.enemies.push(e);
    return e;
  }
  spawnPack(count, options = {}) {
    const rush = !!options.rush;
    const clusters = Math.max(
      1,
      Math.min(count, options.clusters ?? (count >= 24 ? 4 : count >= 14 ? 3 : count >= 8 ? 2 : 1)),
    );
    const moving = Math.hypot(this.move.x, this.move.y) > 0.1 || !!this.moveTarget;
    const base = moving ? this.facing : this.random() * TAU;
    const maxX = Math.max(120, this.world.layout.width / 2 - 140);
    const maxY = Math.max(120, this.world.layout.height / 2 - 160);
    for (let c = 0; c < clusters; c++) {
      const n = Math.floor(count / clusters) + (c < count % clusters ? 1 : 0);
      const dir =
        clusters === 1
          ? base + (this.random() - 0.5) * 0.9
          : rush
            ? base + (c * TAU) / clusters + (this.random() - 0.5) * 0.55
            : base + ((c + 0.5) / clusters - 0.5) * 2.7 + (this.random() - 0.5) * 0.38;
      const dist = rush
        ? 350 + this.random() * 140
        : 360 + this.random() * 190;
      const cx = clamp(this.player.x + Math.cos(dir) * dist, -maxX, maxX);
      const cy = clamp(this.player.y + Math.sin(dir) * dist, -maxY, maxY);
      for (let k = 0; k < n; k++) {
        const a = (k * TAU) / Math.max(1, n) + this.random() * 0.55;
        const r = n <= 1 ? 0 : 42 + (k % 3) * 28 + this.random() * 34;
        this.spawn({
          x: cx + Math.cos(a) * r,
          y: cy + Math.sin(a) * r,
          peaceful: true,
          pack: true,
          rush,
        });
      }
    }
  }
  nearest(max = 450, point = this.player) {
    let best = null,
      dist = max, priority = -1;
    for (const e of this.enemies)
      if (e.hp > 0 && e.aggro !== "return") {
        if(e.boss && this.enemies.some(g=>g.hp>0&&g.guardFor===e.id))continue;
        const d = range(e, point);
        const rank=e.guardFor?1:0;
        if (d < max && (rank>priority || (rank===priority && d<dist))) {
          best = e;
          dist = d;
          priority=rank;
        }
      }
    return best;
  }
  get swordIntent() {
    return Math.min(1, this.combo / 16);
  }
  aim() {
    const e = this.nearest(460);
    return e
      ? Math.atan2(e.y - this.player.y, e.x - this.player.x)
      : this.facing;
  }
  burst(x, y, color, count = 9, force = 1) {
    for (let i = 0; i < count && this.particles.length < 450; i++) {
      const a = this.random() * TAU,
        speed = (35 + this.random() * 110) * force;
      this.particles.push({
        x,
        y,
        z: 15 + this.random() * 15,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        vz: 30 + this.random() * 90,
        life: 0.3 + this.random() * 0.35,
        max: 0.65,
        color,
        size: 1.5 + this.random() * 2.5,
      });
    }
  }
  effect(type, x, y, options = {}) {
    const item = {
      type,
      x,
      y,
      life: 0.45,
      max: 0.45,
      color: this.cls.color,
      ...options,
    };
    this.effects.push(item);
    return item;
  }
  // Throttle normal mob killBurst concurrency and spacing; elites and bosses always trigger.
  emitKillBurst(e) {
    if (this.effects.length >= 75) return;
    if (!e.boss && !e.elite) {
      let count = 0;
      for (const f of this.effects) {
        if (f.type === "killBurst" && !f.elite) {
          count++;
          if (Math.hypot(f.x - e.x, f.y - e.y) < 40) return;
        }
      }
      if (count >= 3) return;
    }
    this.effect("killBurst", e.x, e.y, {
      r: e.boss ? 115 : e.elite ? 70 : 30,
      elite: !!(e.elite || e.boss),
      color: e.boss ? "#ffdf9d" : this.cls.color,
      life: e.boss ? 0.44 : e.elite ? 0.34 : 0.30,
      max: e.boss ? 0.44 : e.elite ? 0.34 : 0.30,
    });
  }
  floating(text, x, y, color = "#fff5d0", large = false, channel = null, priority = 0) {
    const dx=(this.random()-.5)*20;
    if(channel==="skill") {
      if(this.texts.some(t=>t.channel==="skill"&&t.life>.65&&t.priority>priority))return;
      this.texts=this.texts.filter(t=>t.channel!=="skill");
    }
    this.texts.push({
      text: String(text),
      x,
      y,
      z: 40,
      life: 0.9,
      max: 0.9,
      color,
      large,
      dx,channel,priority,
    });
  }
  recordDamage(enemy, damage, crit) {
    const f = this.frameDamage ??= { damage: 0, count: 0, x: 0, y: 0, crit: false, hits: [] };
    f.damage += damage;
    f.count++;
    f.x += enemy.x;
    f.y += enemy.y;
    f.crit ||= crit;
    f.enemyId = enemy.id;
    if (f.hits.length < 3)
      f.hits.push({ x: enemy.x, y: enemy.y, damage, crit, enemyId: enemy.id });
  }
  finishCombatFeedback() {
    const f = this.frameDamage;
    if (f) {
      if (f.count > 1) {
        for (const h of f.hits) {
          const jx = (this.random() - 0.5) * 26;
          const jy = (this.random() - 0.5) * 16;
          this.floating(`${h.crit ? "暴 " : ""}${h.damage}`, h.x + jx, h.y + jy,
            h.crit ? "#ffdb8f" : "#f8f0d2", false, "damage");
        }
      }
      const large = f.count > 1 || f.crit;
      this.floating(`${f.crit ? "暴 " : ""}${f.damage}`, f.x / f.count, f.y / f.count - (f.count > 1 ? 14 : 0),
        large ? "#ffdb8f" : "#f8f0d2", large, "damage");
      if (f.count === 1) this.texts.at(-1).enemyId = f.enemyId;
      this.frameDamage = null;
    }
    if (this.frameDeaths) {
      if (this.frameDeaths >= 3)
        this.shake = Math.max(this.shake, Math.min(0.26, 0.12 + this.frameDeaths * 0.02));
      this.emit("crunch", { count: this.frameDeaths });
      this.frameDeaths = 0;
    }
  }
  shoot(angle, options = {}) {
    this.projectiles.push({
      id: ++this.entityId,
      x: this.player.x,
      y: this.player.y - 8,
      angle,
      speed: 650,
      life: 0.72,
      damage: this.stats.atk,
      width: 17,
      kind: this.profile.classId === "thunder" ? "orb" : "sword",
      owner: "hero",
      hits: [],
      pierce: 4,
      ...options,
    });
  }
  autoAttack() {
    const trait = this.profile.inventory.find(
      (i) => i.uid === this.profile.equipped.weapon,
    )?.trait;
    const target = this.nearest(
      trait === "pierce" ? 360 : this.profile.classId === "spear" ? 180 : 265,
    );
    if (!target) return;
    if (this.entryGrace > 0 && target.aggro !== "chase") return;
    this.basicCount++;
    const angle = Math.atan2(
      target.y - this.player.y,
      target.x - this.player.x,
    );
    this.facing = angle;
    this.attackAnim = 0.28;
    this.lastAttackKind = "basic";
    if (this.profile.classId === "spear") {
      this.effect("slash", this.player.x, this.player.y, {
        angle,
        r: 156,
        life: 0.24,
        max: 0.24,
      });
      this.lineDamage(this.player, angle, 180, 35 * (1 + this.swordIntent * 0.2), this.stats.atk * 0.85);
      if (trait === "pierce")
        this.shoot(angle, {
          kind: "wave",
          pierce: 5,
          life: 0.72,
          speed: 500,
          damage: this.stats.atk * 0.55,
          width: 24,
        });
      if (this.boonFx.pierceShot)
        this.shoot(angle, {
          kind: "wave",
          pierce: 8,
          life: 0.85,
          speed: 560,
          damage: this.stats.atk * this.boonFx.pierceShot,
          width: 22,
        });
    } else
      this.shoot(angle, {
        damage: this.stats.atk * 0.7,
        kind: this.profile.classId === "thunder" ? "orb" : "sword",
        width: this.profile.classId === "thunder" ? 19 : 20,
        pierce: trait === "pierce" ? (this.profile.classId === "thunder" ? 4 : 5) : 1,
        life: trait === "pierce" ? 0.95 : 0.65,
        speed: this.profile.classId === "thunder" ? 500 : 580,
      });
    if (trait === "echo" && this.basicCount % 3 === 0) {
      this.areas.push({
        kind: "spin",
        x: target.x,
        y: target.y,
        r: 120 * (1 + this.swordIntent * 0.2),
        life: 0.45,
        max: 0.45,
        clock: 0.3,
        damage: this.stats.atk * 0.8,
        once: true,
      });
      this.effect("seal", target.x, target.y, {
        r: 115,
        life: 0.45,
        max: 0.45,
      });
    }
    this.emit("swing", { style: this.profile.classId });
  }
  lineDamage(origin, angle, length, width, damage, options = {}, back = 25) {
    const { mark = false, forceCrit = false } =
      typeof options === "boolean" ? { mark: options } : options;
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    for (const e of this.enemies) {
      const x = e.x - origin.x,
        y = e.y - origin.y,
        forward = x * dx + y * dy,
        side = Math.abs(x * dy - y * dx);
      if (forward > -back && forward < length && side < width + e.radius)
        this.hitEnemy(e, damage, { angle, mark, forceCrit });
    }
  }
  radialDamage(x, y, r, damage, slow = 0, secondary = false, mark = false) {
    for (const e of this.enemies)
      if (range(e, { x, y }) < r + e.radius) {
        this.hitEnemy(e, damage, { secondary, mark });
        e.slow = Math.max(e.slow, slow);
      }
  }
  chooseBoon(index) {
    const offer = this.boonOffer;
    if (!offer || !this.runBoons) return false;
    const choice = offer.choices[index];
    if (!choice) return false;
    const info = boonInfo(choice.id);
    const { fusion } = pickBoon(
      this.runBoons,
      choice.id,
      this.profile.classId,
    );
    this.boonFx = boonEffects(this.runBoons);
    this.boonOffer = null;
    this.boonCooldown = BOON_OFFER_COOLDOWN;
    if (info)
      this.floating(
        `玉简 · ${info.name}`,
        this.player.x,
        this.player.y,
        info.cls ? "#ffe9b0" : "#f2c96b",
        true,
      );
    if (fusion) {
      this.notify(`合道 · ${fusion.name}`, "#ffd98a");
      this.emit("fusion", { id: fusion.id });
      this.fusionBanner = { name: fusion.name, life: 2.2 };
    } else {
      this.emit("boonPick");
    }
    return true;
  }
  cast(index, { automatic = false } = {}) {
    if (!this.active || ![0, 1, 2].includes(index)) return false;
    const level = this.profile.skillLevels[this.profile.classId][index],
      skill = this.cls.skills[index];
    if (!level) {
      this.notify("前往修行，先领悟这道法诀");
      return false;
    }
    if (this.cooldowns[index] > 0) return false;
    if (this.player.stamina < skill.cost) {
      this.notify("体力不足，稍作游走即可恢复");
      return false;
    }
    const damage = this.stats.atk * skill.factor * (1 + (level - 1) * 0.25),
      p = this.player,
      angle = this.aim(),
      target = this.nearest(450) || {
        x: p.x + Math.cos(angle) * 160,
        y: p.y + Math.sin(angle) * 160,
      };
    this.player.stamina -= skill.cost;
    if (this.boonFx.staminaRefund)
      this.player.stamina += skill.cost * this.boonFx.staminaRefund;
    this.cooldowns[index] =
      skill.cd *
      (1 - this.stats.haste * 0.3) *
      (1 - this.stats.skillHaste) *
      this.boonFx.skillCdMult;
    this.attackAnim = 0.55;
    this.facing = angle;
    this.lastAttackKind = "skill";
    // Auto casts already show on the dock; only manual casts get the name banner.
    if (!automatic) this.floating(skill.name, p.x, p.y, this.cls.color, true,"skill",index);
    this.emit("skill", { style: this.profile.classId, index });
    this.shake = 0.13;
    const seals = this.profile.skillSeals[this.profile.classId][index];
    const payload = {
      id: skill.id, index, level, angle, damage,
      target: { x: target.x, y: target.y, id: target.id },
      spread: 1 + this.swordIntent * 0.2 + (seals.includes("reach") ? 0.26 : 0),
      split: seals.includes("split"), relay: seals.includes("relay"), mark: seals.includes("shatter"),
    };
    this.fireSkill(payload, automatic);
    // 元婴质变 avatar_extra：无双期间分身随行，法诀额外释放一次。
    if ((this.profile.realm || 0) >= 3 && (this.burstState?.active || 0) > 0)
      this.pendingEchoes.push({ ...payload, damage: damage * 0.6, delay: 0.22 });
    const echoMult = Math.max(
      seals.includes("echo") ? 0.5 : 0,
      this.boonFx.echo,
    );
    if (echoMult > 0)
      this.pendingEchoes.push({ ...payload, damage: damage * echoMult, delay: 0.46 });
    return true;
  }
  fireSkill({id, index, level, angle, damage, target, spread, split, relay, mark}, automatic, echo = false) {
    const p = this.player;
    // 合道质变 fusion_amp：合道神通伤害 +30%。
    const fusionAmp = (this.profile.realm || 0) >= 6 ? 1.3 : 1;
    const effectCounts = [this.projectiles.length, this.areas.length, this.effects.length];
    if (id === "cleave") {
      const angles = split ? [-0.68, -0.41, -0.14, 0.14, 0.41, 0.68] : [-0.56, -0.28, 0, 0.28, 0.56];
      const outer = Math.max(...angles.map(Math.abs)) + 0.33;
      for (let k = 0; k < this.boonFx.cleaveExtra; k++)
        angles.push((k % 2 ? -1 : 1) * (outer + 0.33 * Math.floor(k / 2)));
      for (const a of angles)
        this.shoot(angle + a, {
          damage,
          width: 22 * spread,
          skill: id,
          redirects: 1,
          mark,
          shard: true,
          speed: 520,
          life: 0.95,
          pierce: 18,
          boosted: true,
        });
      if (this.boonFx.fusion === "wanjian" && !echo) {
        const targets = this.enemies
          .filter((e) => e.hp > 0 && e.aggro !== "return")
          .sort((a, b) => range(a, p) - range(b, p))
          .slice(0, 6);
        for (let i = 0; i < 6; i++) {
          const t = targets[i];
          const a = t
            ? Math.atan2(t.y - p.y, t.x - p.x)
            : angle + (i - 2.5) * 0.28;
          this.shoot(a, {
            damage: damage * 0.6 * fusionAmp,
            width: 20,
            kind: "sword",
            skill: id,
            speed: 540,
            life: 1.05,
            pierce: 3,
            boosted: true,
            targetId: t?.id,
          });
        }
      }
    }
    if (id === "orbit")
      this.areas.push({
        kind: "orbit",
        x: p.x,
        y: p.y,
        r: 140 * spread * this.boonFx.orbitScale,
        life: (echo ? 2 : 7) + (this.boonFx.fusion === "wanjian" ? 3 * fusionAmp : 0),
        max: (echo ? 2 : 7) + (this.boonFx.fusion === "wanjian" ? 3 * fusionAmp : 0),
        clock: 0.08,
        hitCd: {},
        phase: this.visualTime * 4.8,
        prevAngle: this.visualTime * 4.8,
        damage: damage * this.boonFx.orbitDamage,
        mark,
        follow: true,
      });
    if (id === "meteor") {
      const { width, height } = this.world.layout;
      const cx = clamp(target.x, -width / 2 + 80, width / 2 - 80);
      const cy = clamp(target.y, -height / 2 + 80, height / 2 - 80);
      const offsets = [
        [0, 0],
        [-115, -75],
        [115, -75],
        [-115, 75],
        [115, 75],
      ];
      const landings = [];
      for (const [ox, oy] of offsets) {
        const x = cx + ox, y = cy + oy;
        if (Math.abs(x) < width / 2 && Math.abs(y) < height / 2)
          landings.push({ x, y });
      }
      for (const [i, landing] of landings.entries())
        this.areas.push({
          kind: "meteor",
          ...landing,
          r: 128 * spread,
          life: 1.05 + i * 0.14,
          max: 1.05 + i * 0.14,
          clock: 0.45 + i * 0.14,
          damage: damage * (i ? 0.72 : 1),
          mark,
          once: true,
        });
    }
    if (id === "chain") {
      this.activeWaves.push({
        kind: "chain",
        fromX: p.x,
        fromY: p.y,
        fromId: null,
        remaining: 8 + Number(relay) + this.boonFx.chainExtra,
        jumped: 0,
        hit: new Set(),
        delay: 0.045,
        interval: 0.065,
        firstRange: 380 * spread,
        hopRange: 220 * spread,
        damage,
        mark,
        tier: Math.min(5, level),
      });
    }
    if (id === "storm")
      this.areas.push({
        kind: "storm",
        x: clamp(target.x, this.camera.x - 110, this.camera.x + 110),
        y: clamp(target.y, this.camera.y - 210, this.camera.y + 210),
        r: 240 * spread * this.boonFx.stormScale,
        life: echo ? 2 : 6,
        max: echo ? 2 : 6,
        clock: 0.26,
        damage: damage * .73,
        mark,
      });
    if (id === "judgment") {
      const pool = this.enemies.filter((e) => e.hp > 0 && e.aggro !== "return" && range(e, p) <= 400 * spread);
      for (let i = 0; i < 9 + this.boonFx.judgeExtra; i++) {
        const next = pool.length
          ? pool[Math.floor(this.random() * pool.length)]
          : { x: target.x + (this.random() - 0.5) * 140, y: target.y + (this.random() - 0.5) * 140 };
        this.areas.push({
          kind: "judgment",
          x: next.x,
          y: next.y,
          r: 85 * spread * this.boonFx.judgeScale,
          life: 0.65 + i * 0.13,
          max: 0.65 + i * 0.13,
          clock: 0.28 + i * 0.13,
          damage,
          mark,
          once: true,
        });
      }
    }
    if (id === "thrust") {
      const start = { x: p.x, y: p.y };
      const r = 310 * spread * this.boonFx.thrustScale, width = 46 * spread, back = 25;
      const fx = this.effect("thrust", start.x, start.y, {
        angle, r, curLen: 32, width, back, life: 0.4, max: 0.4,
      });
      this.activeWaves.push({
        kind: "thrust",
        x: start.x,
        y: start.y,
        angle,
        r,
        curLen: 32,
        speed: r / 0.24,
        width,
        back,
        life: 0.34,
        damage: damage * this.boonFx.thrustDamage,
        mark,
        hits: [],
        fx,
      });
      if (!automatic) for (let i = 0; i < 9; i++)
        moveBody(this.world, p, Math.cos(angle) * 20, Math.sin(angle) * 20);
      if (!echo) p.invincible = 0.45;
    }
    if (id === "spin") {
      const r = 250 * spread;
      const fx = this.effect("spin", p.x, p.y, { r, curR: 28, skill: id, life: 0.8, max: 0.8 });
      this.activeWaves.push({
        kind: "spin",
        x: p.x,
        y: p.y,
        r,
        curR: 28,
        speed: r / 0.34,
        life: 0.42,
        damage,
        slow: 1.5,
        mark,
        hits: [],
        fx,
      });
      if (!echo) p.shield = Math.max(p.shield, this.stats.hp * 0.17 * this.boonFx.spinShield);
      if (this.boonFx.spinPull) {
        const pullR = r * 1.4;
        for (const e of this.enemies) {
          if (e.hp <= 0 || e.aggro === "return") continue;
          const d = range(e, p);
          if (d > pullR || d < 1) continue;
          const step = Math.min(60, d);
          moveBody(
            this.world,
            e,
            ((p.x - e.x) / d) * step,
            ((p.y - e.y) / d) * step,
          );
        }
      }
      if (this.boonFx.fusion === "fentian" && !echo) {
        for (let i = 0; i < 3; i++)
          this.shoot(angle + (i * TAU) / 3, {
            damage: damage * fusionAmp,
            kind: "dragon",
            skill: id,
            width: 32 * spread,
            mark,
            life: 1.15,
            speed: 500,
            pierce: 40,
            boosted: true,
          });
        this.areas.push({
          kind: "orbit",
          x: p.x,
          y: p.y,
          r: 120 * spread,
          life: 4,
          max: 4,
          clock: 0.08,
          hitCd: {},
          phase: this.visualTime * 4.8,
          prevAngle: this.visualTime * 4.8,
          damage: damage * 0.4 * fusionAmp,
          mark,
          follow: true,
        });
      }
    }
    if (id === "dragon") {
      const angles = split ? [-0.55, -0.33, -0.11, 0.11, 0.33, 0.55] : [-0.44, -0.22, 0, 0.22, 0.44];
      for (let k = 0; k < this.boonFx.dragonExtra; k++)
        angles.push((k % 2 ? -1 : 1) * (0.42 + 0.22 * Math.floor(k / 2)));
      for (const a of angles)
        this.shoot(angle + a, {
          damage,
          kind: "dragon",
          skill: id,
          targetId: a === 0 ? target.id : undefined,
          width: 32 * spread,
          mark,
          life: 1.2,
          speed: 500,
          pierce: 40,
          boosted: true,
        });
    }
    if (!echo && (!this.castVisual || this.visualTime-this.castVisual.at>.18 || index>=this.castVisual.index)) {
      for(const f of this.effects)if(f.type==="castEcho")f.life=0;
      this.effect("castEcho", p.x, p.y, { style:this.profile.classId, hero:this.cls.hero,
        index, spell:id, tx:target.x, ty:target.y, angle, life:1.05, max:1.05 });
      this.castVisual={at:this.visualTime,index,angle};
      const sparkColor = this.profile.classId === "thunder" ? "#dec4ff" : this.profile.classId === "spear" ? "#ffdba3" : "#ccffe2";
      this.burst(p.x, p.y, sparkColor, 6 + index * 3, 1.05 + index * 0.15);
    }
    this.colourCast(effectCounts,Math.min(5,level));
  }
  updateSkillEchoes(dt) {
    this.pendingEchoes = this.pendingEchoes.filter(echo => {
      echo.delay -= dt;
      if (echo.delay > 0) return true;
      this.fireSkill(echo, true, true);
      return false;
    });
  }
  colourCast(counts,tier) {
    [this.projectiles,this.areas,this.effects].forEach((list,i)=>{
      for(let j=counts[i];j<list.length;j++)list[j].tier=tier;
    });
  }
  autoSkills() {
    if(!this.active || this.inCamp || !this.profile.settings.autoSkills)return;
    if(this.cooldowns.every(c=>c<=0))this.autoCastGap=0;
    if((this.autoCastGap||0)<=0) {
      for(let i=0;i<3;i++) {
        const sk=this.cls.skills[i],radius={orbit:210,spin:220,thrust:300,storm:320}[sk.id]||380,
          target=this.nearest(radius);
        if(!target || (this.entryGrace>0 && target.aggro!=="chase"))continue;
        if(this.profile.skillLevels[this.profile.classId][i]>0 && this.cooldowns[i]<=0 && this.player.stamina>=sk.cost) {
          if(this.cast(i,{automatic:true})) {
            this.autoCastGap=1.15;
            break;
          }
        }
      }
    }
  }
  autoHunt(dt) {
    this.manualMoveGrace = Math.max(0, (this.manualMoveGrace || 0) - dt);
    if (
      !this.active ||
      this.inCamp ||
      this.farmRun ||
      this.mission?.finished ||
      !this.allowAutoHunt ||
      !this.profile?.settings?.autoHunt
    )
      return;
    if (Math.hypot(this.move.x, this.move.y) > 0.05 || this.manualMoveGrace > 0)
      return;
    this.autoHuntClock = (this.autoHuntClock || 0) - dt;
    if (this.autoHuntClock > 0) return;
    this.autoHuntClock = 0.28;
    const p = this.player;
    const stopAutoMove = () => {
      if (this.autoMoveActive) {
        this.moveTarget = null;
        this.moveRoute = [];
        this.autoMoveActive = false;
      }
    };
    const engage =
      this.profile.classId === "spear"
        ? 115
        : this.profile.classId === "thunder"
          ? 225
          : 175;
    // Step clear of telegraphed or active enemy circular hazards first.
    const danger = this.hazards
      .filter((h) => h.kind !== "charge" && range(h, p) < h.r + 14)
      .sort((a, b) => range(a, p) - range(b, p))[0];
    if (danger) {
      const base = Math.atan2(p.y - danger.y, p.x - danger.x);
      for (const offset of [0, 0.7, -0.7, 1.4, -1.4, Math.PI]) {
        const a = base + offset,
          sx = danger.x + Math.cos(a) * (danger.r + 32),
          sy = danger.y + Math.sin(a) * (danger.r + 32);
        if (canStand(this.world, sx, sy)) {
          this.moveTo(sx, sy, true);
          return;
        }
      }
    }
    // 场内直接走向最近的敌人；首领护阵使优先。
    const guard = this.enemies
      .filter((e) => e.hp > 0 && e.guardFor && e.aggro !== "return")
      .sort((a, b) => range(a, p) - range(b, p))[0];
    const enemy = guard || this.nearest(Infinity);
    if (!enemy) return stopAutoMove();
    const dist = range(p, enemy);
    if (dist <= engage) return stopAutoMove();
    const stopAt = Math.max(40, engage * 0.72),
      ratio = Math.max(0, (dist - stopAt) / dist),
      tx = p.x + (enemy.x - p.x) * ratio,
      ty = p.y + (enemy.y - p.y) * ratio;
    if (canStand(this.world, tx, ty)) this.moveTo(tx, ty, true);
    else this.moveTo(enemy.x, enemy.y, true);
  }
  dodge() {
    if (!this.active || this.dodgeCooldown > 0) return false;
    if (this.dodgeCharges <= 0) {
      this.notify("闪避正在蓄力");
      return false;
    }
    const moving = Math.hypot(this.move.x, this.move.y) > 0.1,
      angle = moving
        ? Math.atan2(this.move.y, this.move.x)
        : this.moveTarget
          ? Math.atan2(
              this.moveTarget.y - this.player.y,
              this.moveTarget.x - this.player.x,
            )
          : this.facing;
    this.dodgeCharges--;
    this.player.invincible = 0.42;
    this.player.dodge = 0.25;
    this.player.dashX = Math.cos(angle);
    this.player.dashY = Math.sin(angle);
    this.dodgeCooldown = 0.8;
    if (this.growth?.ward)
      this.player.shield = Math.max(
        this.player.shield,
        this.stats.hp * this.growth.ward,
      );
    this.effect("dash", this.player.x, this.player.y, {
      angle,
      life: 0.4,
      max: 0.4,
    });
    this.emit("dodge");
    this.tryParry();
    return true;
  }
  // 凌波破招: a dodge inside a threat window refunds burst gauge, extends
  // invincibility, and counterattacks the nearest enemy with a forced crit.
  tryParry() {
    const b = this.burstState;
    if (!b || b.parryClock > 0) return false;
    if (!parryThreat(this.player, this.hazards, this.projectiles, this.enemies))
      return false;
    b.parryClock = PARRY_COOLDOWN;
    this.player.invincible = Math.max(
      this.player.invincible,
      PARRY_INVINCIBLE,
    );
    gainBurst(b, BURST_GAIN.parry * this.boonFx.burstGain);
    this.floating("凌波破招", this.player.x, this.player.y, "#f2ecff", true);
    this.effect("parry", this.player.x, this.player.y, {
      r: 96,
      life: 0.38,
      max: 0.38,
      color: "#e8f8ff",
    });
    this.emit("parry");
    const cls = this.profile.classId;
    if (cls === "thunder") {
      for (const t of this.enemies
        .filter((e) => e.hp > 0 && e.aggro !== "return")
        .sort((a, b) => range(a, this.player) - range(b, this.player))
        .slice(0, 3)) {
        this.effect("lightning", this.player.x, this.player.y, {
          tx: t.x,
          ty: t.y,
          life: 0.22,
          max: 0.22,
        });
        this.hitEnemy(t, this.stats.atk * 1.8, { forceCrit: true });
      }
    } else {
      const t = this.nearest(420);
      if (!t) return true;
      const angle = Math.atan2(
        t.y - this.player.y,
        t.x - this.player.x,
      );
      if (cls === "spear") {
        this.effect("thrust", this.player.x, this.player.y, {
          angle,
          r: 260,
          width: 30,
          back: 25,
          life: 0.3,
          max: 0.3,
        });
        this.lineDamage(this.player, angle, 260, 30, this.stats.atk * 2.4, {
          forceCrit: true,
        });
      } else
        this.shoot(angle, {
          kind: "sword",
          damage: this.stats.atk * 2.2,
          pierce: 6,
          speed: 760,
          life: 0.8,
          forceCrit: true,
        });
    }
    return true;
  }
  unleash() {
    const b = this.burstState;
    if (
      !b ||
      !this.active ||
      this.inCamp ||
      this.farmRun ||
      b.active > 0 ||
      b.gauge < BURST_MAX
    )
      return false;
    b.gauge = 0;
    // 渡劫质变 storm_longer：无双持续 +2 秒。
    b.active =
      BURST_DURATION +
      this.boonFx.burstExtra +
      ((this.profile.realm || 0) >= 7 ? 2 : 0);
    this.hitstop = Math.max(this.hitstop, 0.26);
    this.shake = Math.max(this.shake, 0.55);
    this.unleashFlash = 0.52;
    const style = this.profile.classId || "sword";
    const p = this.player;
    this.effect("unleash", p.x, p.y, {
      r: UNLEASH_RADIUS,
      style,
      life: 0.92,
      max: 0.92,
    });
    // Full-screen wipe: clear normal enemies in UNLEASH_RADIUS with forced crits and blast elites/bosses.
    const baseDmg = this.stats.atk * UNLEASH_DAMAGE;
    for (const e of [...this.enemies]) {
      if (e.hp <= 0 || e.aggro === "return") continue;
      if (range(e, p) < UNLEASH_RADIUS + (e.radius || 0)) {
        const dmg = !e.boss && !e.elite ? Math.max(baseDmg, e.maxHP * 1.15) : baseDmg;
        this.hitEnemy(e, dmg, {
          angle: Math.atan2(e.y - p.y, e.x - p.x),
          forceCrit: true,
        });
      }
    }
    // Class-specific multi-strike ultimate spectacle across the viewport.
    const strikeCount = style === "spear" ? 8 : 10;
    for (let i = 0; i < strikeCount; i++) {
      const a = (i * TAU) / strikeCount + (i % 2 ? 0.16 : -0.08);
      const dist = i < 4 ? 145 : 295;
      const sx = p.x + Math.cos(a) * dist;
      const sy = p.y + Math.sin(a) * dist * 1.15;
      this.effect("unleashStrike", sx, sy, {
        angle: a,
        style,
        r: i < 4 ? 115 : 138,
        delay: (i % 4) * 0.05,
        life: 0.72 + (i % 4) * 0.06,
        max: 0.72 + (i % 4) * 0.06,
      });
    }
    this.burst(p.x, p.y, this.cls.color, 36, 2.2);
    for (const s of this.projectiles)
      if (s.owner === "enemy" && range(s, p) < UNLEASH_RADIUS)
        s.life = 0;
    this.hazards = this.hazards.filter(
      (h) => !(h.delay > 0 && range(h, p) < UNLEASH_RADIUS),
    );
    this.packVacuum = Math.max(this.packVacuum, 1.6);
    this.collectNearby(true);
    const title = style === "thunder" ? "九霄天劫 · 无双" : style === "spear" ? "焚天龙焰 · 无双" : "万剑归宗 · 无双";
    this.floating(title, p.x, p.y, "#ffd98a", true, "skill", 9);
    this.emit("unleash");
    return true;
  }
  alertPack(e) {
    const nearby = this.enemies.filter(other => other.hp > 0 && other.aggro === "idle"
      && range(other.home, this.player) < Math.min(460, awarenessRanges(other).leash));
    const alarm = [e];
    for (const source of alarm)
      for (let i = nearby.length - 1; i >= 0; i--)
        if (range(nearby[i], source) < 220) {
          const [other] = nearby.splice(i, 1);
          provokeEnemy(other);
          alarm.push(other);
        }
  }
  hitEnemy(e, raw, { angle = null, secondary = false, mark = false, shard = false, forceCrit = false } = {}) {
    if (e.hp <= 0) return;
    if (e.aggro === "return") return;
    const idle = e.aggro === "idle";
    provokeEnemy(e);
    if (idle) this.alertPack(e);
    // The boss's second-phase guards are an objective, not extra health to ignore.
    if (
      e.boss &&
      this.enemies.some((guard) => guard.hp > 0 && guard.guardFor === e.id)
    ) {
      if (!e.wardFlash || this.visualTime - e.wardFlash > 1) {
        this.floating("护阵 · 先斩护阵使", e.x, e.y, "#cbb5f2");
        e.wardFlash = this.visualTime;
      }
      return;
    }
    const burstOn = burstActive(this.burstState);
    const crit =
      forceCrit ||
      this.random() <
        this.stats.crit + this.boonFx.critBonus + (burstOn ? BURST_BUFF.crit : 0);
    let damage = Math.max(
      1,
      Math.round(
        raw *
          (crit ? this.boonFx.critMult : 1) *
          (burstOn ? BURST_BUFF.damage : 1) *
          (this.player.shield > 0 ? this.boonFx.furyDamage : 1) *
          (0.94 + this.random() * 0.12),
      ),
    );
    if (e.boss && e.phase === 1)
      damage = Math.min(damage, Math.max(0, e.hp - e.maxHP * 0.48));
    if (mark && damage > 0) e.sealMarked = true;
    e.hp -= damage;
    e.flash = 0.16;
    e.hitPop = crit ? 0.22 : 0.16;
    this.combatTimer = 5;
    this.hasEngaged = true;
    const hitAngle = angle ?? Math.atan2(e.y - this.player.y, e.x - this.player.x);
    e.lastHitAngle = hitAngle;
    if (!e.boss) {
      const push = e.elite ? 4 : 11;
      const x = e.x + Math.cos(hitAngle) * push,
        y = e.y + Math.sin(hitAngle) * push;
      if (canStand(this.world, x, y)) {
        e.x = x;
        e.y = y;
      }
      const impulse = e.elite ? 95 : crit ? 275 : 195;
      e.kbX = (e.kbX || 0) * 0.35 + Math.cos(hitAngle) * impulse;
      e.kbY = (e.kbY || 0) * 0.35 + Math.sin(hitAngle) * impulse;
    }
    this.recordDamage(e, damage, crit);
    if (this.burstState && this.burstState.hitClock <= 0) {
      gainBurst(this.burstState, BURST_GAIN.hit * this.boonFx.burstGain);
      this.burstState.hitClock = BURST_HIT_THROTTLE;
    }
    this.burst(e.x, e.y, crit ? "#ffd791" : this.cls.color, crit ? 11 : 6, crit ? 1.35 : 1);
    if (!(secondary && !crit) && this.effects.length < 70) {
      let hitSlashCount = 0;
      let crowded = false;
      for (const f of this.effects) {
        if (f.type === "hitSlash") {
          hitSlashCount++;
          if (!crit && Math.hypot(f.x - e.x, f.y - e.y) < 60) crowded = true;
        }
      }
      if (hitSlashCount < 2 && !crowded)
        this.effect("hitSlash", e.x, e.y, {
          angle: hitAngle,
          r: crit ? 38 : 26,
          crit,
          color: crit ? "#ffd97d" : this.cls.color,
          life: crit ? 0.2 : 0.15,
          max: crit ? 0.2 : 0.15,
        });
    }
    if (this.stats.leech)
      this.player.hp = Math.min(
        this.stats.hp,
        this.player.hp +
          Math.min(damage * this.stats.leech, this.stats.hp * 0.012),
      );
    if (crit) {
      this.hitstop = Math.max(this.hitstop, 0.03);
    }
    this.emit("impact", { crit });
    if (shard && this.random() < this.boonFx.shardChance) {
      const t = this.enemies
        .filter((n) => n.hp > 0 && n.id !== e.id && n.aggro !== "return")
        .sort((a, b) => range(a, e) - range(b, e))[0];
      if (t)
        this.shoot(Math.atan2(t.y - e.y, t.x - e.x), {
          x: e.x,
          y: e.y,
          kind: "sword",
          skill: "cleave",
          damage: this.stats.atk * 0.35,
          speed: 720,
          life: 0.8,
          pierce: 1,
          width: 18,
        });
    }
    if (crit && this.random() < this.boonFx.meteorChance && this.meteorCd <= 0) {
      this.meteorCd = 1.5;
      this.areas.push({
        kind: "meteor",
        x: e.x,
        y: e.y,
        r: 105,
        life: 1.1,
        max: 1.1,
        clock: 0.65,
        damage: this.stats.atk * 1.2,
        once: true,
      });
    }
    growthHit(this, e, damage, crit, secondary);
    if (e.hp <= 0 && !e.defeated) this.kill(e);
  }
  hurt(amount, point = this.player) {
    if (this.mode !== "playing" || this.player.invincible > 0 || this.inCamp)
      return;
    let damage = Math.max(
      1,
      Math.round(amount * (0.35 + (0.65 * 100) / (100 + this.stats.def * 1.2))),
    );
    if (this.player.shield) {
      const absorbed = Math.min(damage, this.player.shield);
      this.player.shield -= absorbed;
      damage -= absorbed;
    }
    this.player.hp -= damage;
    this.player.invincible = 0.22;
    this.flash = 0.12;
    this.shake = 0.17;
    this.combatTimer = 5;
    if (damage)
      this.floating(
        `−${Number(damage.toFixed(1))}`,
        point.x,
        point.y,
        "#ffa59a",
        true,
      );
    this.emit("hurt");
    if (this.player.hp <= 0) {
      this.player.hp = 0;
      this.profile.stats.deaths++;
      if (this.isRun) return this.failRun("downed");
      this.mode = "dead";
      this.emit("defeat");
      this.notify("暂归山门，已拾取物品全部保留");
      this.saveNow();
    }
  }
  // 失败结算：时限已到或气血归零，未吸取的掉落保留一半，不扣除已得之物。
  failRun(reason) {
    const m = this.mission;
    if (!this.isRun || m.finished || m.failed) return false;
    m.failed = true;
    m.failReason = reason;
    if (reason === "downed") m.downed = true;
    m.stars = 0;
    m.starFlags = [false, false, false];
    this.mode = "dead";
    this.settleDrops(FAIL_KEEP);
    this.emit("defeat");
    this.notify(
      reason === "timeout"
        ? "时限已到 · 掉落保留一半"
        : "气血耗尽 · 掉落保留一半",
      "#ffc4a2",
    );
    this.saveNow();
    return true;
  }
  // 吸取全场掉落；ratio < 1 时只保留一半（顶装与开局武器必定保留）。
  settleDrops(ratio = 1) {
    if (this.mission?.loot) this.mission.loot.kept = ratio;
    if (ratio >= 1) return this.collectNearby(true);
    const keep = [], resources = new Map(), items = [];
    for (const d of this.drops) {
      if (d.kind === "item") {
        if (d.starterWeapon || d.guaranteedTop) keep.push(d);
        else items.push(d);
      } else {
        const key = `${d.kind}:${d.key || ""}`;
        const sum = resources.get(key) || { ...d, amount: 0 };
        sum.amount += d.amount;
        resources.set(key, sum);
      }
    }
    items.sort((a, b) => b.item.tier - a.item.tier || b.item.level - a.item.level);
    keep.push(...items.slice(0, Math.ceil(items.length * ratio)));
    for (const sum of resources.values()) {
      sum.amount = Math.floor(sum.amount * ratio);
      if (sum.amount > 0) keep.push(sum);
    }
    this.drops = keep;
    this.collectNearby(true);
    this.drops = [];
  }
  kill(e) {
    if (e.defeated) return;
    e.defeated = true;
    e.hp = 0;
    this.emit("enemyDie", {
      boss: !!e.boss,
      elite: !!e.elite,
      skin: e.skin ?? 0,
      id: e.id,
    });
    if (!e.boss && !e.elite) {
      this.frameDeaths++;
      const now = this.visualTime;
      this.recentKills = this.recentKills.filter(t => now - t <= 1.5);
      this.recentKills.push(now);
      if (this.recentKills.length >= 8) {
        this.recentKills.length = 0;
        this.hitstop = Math.max(this.hitstop, 0.06);
        this.packVacuum = 0.75;
        this.emit("packClear");
        this.effect("seal", e.x, e.y, { r: 105, color: "#ffe0a2" });
      }
    }
    this.combo++;
    this.comboClock = 2;
    this.maxCombo = Math.max(this.combo, this.maxCombo);
    growthKill(this, e);
    if (this.runBoons) noteKill(this.runBoons, e);
    if (this.burstState)
      gainBurst(
        this.burstState,
        (e.elite || e.boss ? BURST_GAIN.elite : BURST_GAIN.kill) *
          this.boonFx.burstGain,
      );
    if (this.boonFx.killBlast) {
      const kb = this.boonFx.killBlast;
      let blasts = 0;
      for (const f of this.effects) if (f.killBlast) blasts++;
      if (blasts < 2)
        this.effect("seal", e.x, e.y, {
          r: kb.r,
          life: 0.42,
          max: 0.42,
          color: kb.color,
          killBlast: true,
        });
      this.burst(e.x, e.y, kb.color, 6, 1.1);
      this.radialDamage(e.x, e.y, kb.r, this.stats.atk * kb.damage, 0, true);
    }
    this.profile.stats.kills++;
    const trait = this.profile.inventory.find(
      (i) => i.uid === this.profile.equipped.weapon,
    )?.trait;
    if (trait === "chase" && this.traitClock <= 0) {
      this.traitClock = 1;
      for (const target of this.enemies
        .filter((n) => n.hp > 0 && n.id !== e.id && range(e, n) < 420)
        .sort((a, b) => range(e, a) - range(e, b))
        .slice(0, 2))
        this.shoot(Math.atan2(target.y - e.y, target.x - e.x), {
          x: e.x,
          y: e.y,
          kind: "sword",
          speed: 650,
          life: 1,
          damage: this.stats.atk * 0.65,
          pierce: 1,
          targetId: target.id,
        });
    }
    this.mission.kills++;
    if (this.mission.challenge) {
      if (e.elite) {
        this.profile.stats.eliteKills++;
        this.mission.elites++;
      }
      if (e.boss) {
        this.profile.stats.bossKills++;
        this.emit("bossDown");
        this.shake = 0.5;
      }
      const ka = e.lastHitAngle ?? Math.atan2(e.y - this.player.y, e.x - this.player.x);
      const kspd = e.boss ? 45 : e.elite ? 130 : 210 + this.random() * 80;
      this.corpses.push({
        ...e,
        life: 0.48,
        max: 0.48,
        vx: Math.cos(ka) * kspd,
        vy: Math.sin(ka) * kspd,
        z: 6,
        vz: e.boss ? 80 : 145 + this.random() * 65,
      });
      this.emitKillBurst(e);
      this.burst(
        e.x,
        e.y,
        e.boss ? "#ffdf9d" : "#9dd3b9",
        e.boss ? 55 : e.elite ? 24 : 15,
        e.boss ? 2.2 : 1.35,
      );
      return;
    }
    if (this.farmRun) {
      earnFarmCoins(
        this.profile,
        1 + Math.floor(this.random() * 3) + this.stage.region,
      );
      awardFarmKillYield(this.profile, this.farmRun, e);
    } else {
      const coins =
        1 + Math.floor(this.random() * 2) + Math.floor(this.stage.region / 2);
      const cultivation = e.boss ? 180 : e.elite ? 20 : 1;
      this.profile.coins += coins;
      this.profile.cultivation += cultivation;
      if (this.mission.loot) {
        this.mission.loot.coins += coins;
        this.mission.loot.cultivation += cultivation;
      }
    }
    if (e.elite) {
      this.profile.stats.eliteKills++;
      this.mission.elites++;
      this.shake = Math.max(this.shake, 0.24);
      this.hitstop = Math.max(this.hitstop, 0.045);
    }
    if (e.boss) {
      this.profile.stats.bossKills++;
      this.mission.progress = 1;
      this.emit("bossDown");
      this.shake = 0.5;
    }
    const ka = e.lastHitAngle ?? Math.atan2(e.y - this.player.y, e.x - this.player.x);
    const kspd = e.boss ? 45 : e.elite ? 130 : 210 + this.random() * 80;
    this.corpses.push({
      ...e,
      life: 0.48,
      max: 0.48,
      vx: Math.cos(ka) * kspd,
      vy: Math.sin(ka) * kspd,
      z: 6,
      vz: e.boss ? 80 : 145 + this.random() * 65,
    });
    this.emitKillBurst(e);
    this.burst(
      e.x,
      e.y,
      e.boss ? "#ffdf9d" : "#9dd3b9",
      e.boss ? 55 : e.elite ? 24 : 15,
      e.boss ? 2.2 : 1.35,
    );
    const roll = this.random();
    const starterWeapon =
      this.stageId === 0 &&
      !this.inCamp &&
      !this.mission.farm &&
      this.profile.starterWeaponPending &&
      this.mission.kills === 3;
    if (starterWeapon) {
      this.drop(e.x, e.y, "item", {
        item: makeStarterWeapon(this.profile, this.random),
        starterWeapon,
      });
    } else {
      const farming = this.mission.farm || this.farmRun;
      if (e.boss && !farming) {
        // 地图终关首领必掉当前阶段最顶品质随机部位装备，并附加一件常规首领掉落
        const topItem = makeItem(this.profile, this.random, this.stageId, {
          boss: true,
          guaranteedTop: true,
        });
        this.drop(e.x, e.y, "item", { item: topItem, guaranteedTop: true });
        if (BOSS_EQUIPMENT_DROPS > 1) {
          this.drop(e.x + 24, e.y - 12, "item", {
            item: makeItem(this.profile, this.random, this.stageId, { boss: true }),
          });
        }
      } else {
        const chance = farming ? farmingDropChance(e) : equipmentDropChance(e);
        if (roll < chance) {
          const item = makeItem(this.profile, this.random, this.stageId, {
            boss: e.boss || e.elite,
          });
          this.drop(e.x, e.y, "item", { item });
        }
      }
    }
    if (e.elite || this.random() < 0.17)
      this.drop(e.x + 16, e.y + 10, "ore", { amount: e.elite ? 3 : 1 });
    if (e.boss || this.random() < 0.025) {
      const type = Object.keys(GEM_TYPES)[Math.floor(this.random() * 4)];
      const rank = Math.min(
        gemRankCap(this.profile),
        1 + (e.boss ? Math.min(3, Math.floor(this.stage.region / 2)) : 0),
      );
      this.drop(e.x - 15, e.y, "gem", {
        key: `${type}:${rank}`,
        amount: 1,
      });
    }
  }
  drop(x, y, kind, options = {}) {
    if (this.drops.length >= 160) {
      const resource = this.drops.find((d) => d.kind !== "item");
      if (resource) this.pickup(resource);
    }
    this.drops.push({
      id: ++this.entityId,
      x,
      y,
      kind,
      age: 0,
      amount: 1,
      ...options,
    });
  }
  // 走进行囊；行囊满时自动分解为玄铁与灵石（首领顶装与开局武器先寄存宝库）。
  storeItem(item, { keep = false, x = this.player?.x || 0, y = this.player?.y || 0 } = {}) {
    const p = this.profile;
    if (p.inventory.length < BAG_LIMIT) {
      p.inventory.push(item);
      return "bag";
    }
    if (keep && p.vault.length < 600) {
      p.vault.push(item);
      return "vault";
    }
    this.salvageItem(item, x, y);
    return "salvage";
  }
  salvageItem(item, x, y) {
    const p = this.profile,
      ore = 2 + item.tier * 3,
      coins = 7 + item.level * 2;
    p.ore += ore;
    p.coins += coins;
    if (this.mission?.loot) {
      this.mission.loot.salvaged.ore += ore;
      this.mission.loot.salvaged.coins += coins;
    }
    this.floating(`+玄铁${ore} +灵石${coins}`, x, y, "#f2c96b");
    this.emit("salvage", { x, y });
  }
  pickup(drop) {
    if (!this.drops.includes(drop)) return false;
    const p = this.profile,
      loot = this.mission?.loot;
    if (drop.kind === "item") {
      if (this.farmRun) {
        const sold = this.farmRun.sold;
        if (!receiveFarmItem(p, this.farmRun, drop.item)) {
          this.farmStopReason = "行囊与宝库已满";
          return false;
        }
        this.floating(
          this.farmRun.sold > sold ? "自动售出 · 灵石返还" : drop.item.name,
          drop.x,
          drop.y,
          "#bad1a6",
        );
        this.emit("loot", { tier: drop.item.tier });
        this.drops.splice(this.drops.indexOf(drop), 1);
        return true;
      }
      const item = drop.item,
        automatic =
          !this.mission.farm &&
          !drop.starterWeapon &&
          !drop.guaranteedTop &&
          item.tier < p.settings.salvageFloor &&
          !cultivated(item) &&
          !equipped(p, item.uid) &&
          !item.setId;
      const where = automatic
        ? (this.salvageItem(item, drop.x, drop.y), "salvage")
        : this.storeItem(item, { x: drop.x, y: drop.y, keep: !!(drop.guaranteedTop || drop.starterWeapon) });
      if (where !== "salvage") {
        if (drop.starterWeapon) p.starterWeaponPending = false;
        if (loot) loot.items.push({ name: item.name, tier: item.tier, slot: item.slot });
        if (where === "vault") {
          if (!this.vaultNotice || this.visualTime - this.vaultNotice > 6) {
            this.notify("满包灵器已寄存宝库 · 行囊中可取出");
            this.vaultNotice = this.visualTime;
          }
        } else {
          const gain = this.equipmentGain(item);
          const offer = this.quickEquipOffer();
          if (!this.inCamp && gain > 0 && (!offer || gain >= offer.gain))
            this.gearOffer = { uid: item.uid, until: this.visualTime + 8 };
          else if (drop.guaranteedTop)
            this.notify(`首领顶装 · ${item.name}`, QUALITY[item.tier].color);
          else if (item.tier >= 2 || gain > 0)
            this.notify(
              `${QUALITY[item.tier].name} · ${item.name}${gain > 0 ? `  ↑武力 +${gain}` : ""}`,
              QUALITY[item.tier].color,
            );
          this.floating(
            drop.guaranteedTop ? `首领顶装 · ${item.name}` : item.name,
            drop.x,
            drop.y,
            QUALITY[item.tier].color,
          );
        }
      }
      p.stats.loot++;
      this.emit("loot", { tier: item.tier });
    } else if (drop.kind === "ore") {
      p.ore += drop.amount;
      if (loot) loot.ore += drop.amount;
    } else if (drop.kind === "gem") {
      p.gems[drop.key] = (p.gems[drop.key] || 0) + drop.amount;
      this.notify(`获得 ${GEM_TYPES[drop.key.split(":")[0]]?.name || "灵晶"}`);
    }
    if (this.farmRun) {
      const key = drop.kind === "gem" ? "gems" : drop.kind;
      trackFarmYield(this.farmRun, key, drop.amount);
    }
    this.drops.splice(this.drops.indexOf(drop), 1);
    return true;
  }
  collectNearby(all = false) {
    for (const d of [...this.drops])
      if ((all || d.age > 0.25) && (all || range(d, this.player) < 105))
        this.pickup(d);
  }
  gather() {
    if (!this.active) return;
    this.gatherClock = 3;
    this.notify("聚宝引 · 附近掉落向你汇聚");
  }
  takeVault(uid = null) {
    const p = this.profile,
      count = 120 - p.inventory.length;
    if (!count) {
      this.notify("行囊已满，先批量分解或合成");
      return false;
    }
    const items = p.vault
        .filter((i) => !uid || i.uid === uid)
        .sort((a, b) => itemPower(b) - itemPower(a))
        .slice(0, count),
      ids = new Set(items.map((i) => i.uid));
    p.inventory.push(...items);
    p.vault = p.vault.filter((i) => !ids.has(i.uid));
    this.notify("已从宝库取出 " + items.length + " 件灵器");
    this.saveNow();
    return items.length > 0;
  }
  bulkSalvage(maxTier, source = "bag") {
    const p = this.profile,
      scope = source === "vault" ? { ...p, inventory: p.vault } : p;
    const result = bulkSalvageEquipment(scope, maxTier, true);
    if (source === "vault") {
      p.vault = scope.inventory;
      p.ore = scope.ore;
      p.coins = scope.coins;
    }
    if (result.count) {
      this.refreshStats();
      this.notify(
        `已分解${result.count}件 · 玄铁+${result.ore} · 灵石+${result.coins}`,
      );
      this.saveNow();
    }
    return result;
  }
  quickMerge() {
    const before=this.stats.power;
    const result = quickMergeEquipment(this.profile, true);
    this.refreshStats();
    if(result.count)celebrateUpgrade(this,"quickMerge",[],result,before);
    else this.upgradeFx=null;
    this.saveNow();
    this.notify(
      result.count
        ? `完成 ${result.count} 次合成 · 消耗 ${result.cost} 灵石`
        : "没有可安全合成的三件套，或灵石不足",
    );
    return result;
  }
  grow(action, id) {
    this.upgradeFx=null;
    const before=this.stats.power;
    const result = performGrowth(this.profile, action, id);
    if (!result.error) {
      this.refreshStats();
      if(!celebrateUpgrade(this,action,[id],result,before,"growth"))this.emit("craft");
      this.saveNow();
    } else this.emit("uiError");
    this.notify(result.error || `养成已更新 · 武力 ${this.stats.power}`);
    return result;
  }
  // P2：beginTrial 只接问剑塔，kind 固定 tower。
  beginTrial(kind, id) {
    const c = newChallenge(this.profile, kind === "tower" ? kind : "tower", id);
    if (c.error) {
      this.notify(c.error);
      return c;
    }
    if (!this.ensureBattlefield()) return { error: "请先进入角色" };
    c.returnStage = this.mission?.challenge?.returnStage ?? this.stageId;
    if (!this.enter(0, { freeEntry: true, challenge: c }))
      return { error: "先收取当前战场的遗留灵器" };
    return { ok: true };
  }
  claimStory(id) {
    const before = this.stats.power;
    const result = performStory(this.profile, id);
    if (!result.error) {
      this.refreshStats();
      celebrateUpgrade(this, "story", [id], result, before, "story");
      this.saveNow();
    } else this.emit("uiError");
    this.notify(result.error || "主线奖励已领取 · 云岚行记可随时回看");
    return result;
  }
  previewSocket(uid, key) {
    const plan = planSocket(this.profile, uid, key);
    if (plan.error) return plan;
    const { item, replace } = plan;
    const next = { ...item, gems: socketedGems(item, key, replace) };
    const profile = {
      ...this.profile,
      inventory: this.profile.inventory.map((i) => i.uid === uid ? next : i),
    };
    return {
      before: characterStats(this.profile).power,
      after: characterStats(profile).power,
      itemBefore: itemPower(item),
      itemAfter: itemPower(next),
      replaced: replace >= 0 ? item.gems[replace] : null,
    };
  }
  transact(action, ...args) {
    this.upgradeFx=null;
    const equipMerged = action === "mergeAndEquip";
    if (equipMerged) action = "merge";
    const actions = {
      forge: forgeEquipment,
      merge: mergeEquipment,
      socket: socketEquipment,
      unsocket: unsocketEquipment,
      gemMerge: mergeGem,
      salvage: salvageEquipment,
      breakthrough,
      train: trainSkill,
      skillSeal: placeSkillSeal,
    };
    if (!actions[action] || !this.profile) return { error: "操作无效" };
    const before = this.stats.power,
      result = actions[action](this.profile, ...args);
    if (result.error) {
      this.notify(result.error, "#ffc4a2");
      this.emit("uiError");
    } else {
      if (equipMerged && canEquipItem(this.profile, result.item))
        equipItem(this.profile, result.item);
      this.refreshStats(action === "breakthrough");
      if(!celebrateUpgrade(this,action,args,result,before))
        this.emit(action === "salvage" ? "salvage" : action === "unsocket" ? "gem" : "craft");
      this.notify(
        action === "breakthrough"
          ? `破境成功 · ${REALMS[this.profile.realm]}${this.profile.realm === 1 ? " · 领悟爆体" : ""}`
          : `已完成${this.stats.power > before ? ` · 武力 +${this.stats.power - before}` : ""}`,
      );
      this.saveNow();
    }
    return result;
  }
  equip(uid) {
    const item = this.profile.inventory.find((i) => i.uid === uid);
    if (!item) return false;
    const err = equipRequirementError(this.profile, item);
    if (err) {
      this.notify(err, "#ffc4a2");
      this.emit("uiError");
      return false;
    }
    const before = this.stats.power;
    const moved = equipItem(this.profile, item);
    this.refreshStats();
    this.notify(
      `已佩戴 ${item.name}${moved ? " · 强化与灵晶已继承" : ""} · 武力 ${this.stats.power >= before ? "+" : ""}${this.stats.power - before}`,
    );
    this.emit("equip");
    this.saveNow();
    return true;
  }
  wornInSlot(slot) {
    return this.profile.inventory.find((i) => i.uid === this.profile.equipped[slot]);
  }
  equipmentGain(item) {
    const p = this.profile;
    if (p.equipped[item.slot] === item.uid || !canEquipItem(p, item)) return 0;
    return characterStats(previewEquip(p, item)).power - this.stats.power;
  }
  quickEquipOffer() {
    if (!this.gearOffer || this.visualTime >= this.gearOffer.until) return null;
    const item = this.profile.inventory.find((i) => i.uid === this.gearOffer.uid);
    const gain = item ? this.equipmentGain(item) : 0;
    return gain > 0 ? { item, gain } : null;
  }
  quickEquip(uid) {
    if (!this.active || this.inCamp || this.quickEquipOffer()?.item.uid !== uid)
      return false;
    this.gearOffer = null;
    return this.equip(uid);
  }
  equipBest() {
    const before = this.stats.power;
    const changes = equipBestItems(this.profile);
    this.refreshStats();
    this.notify(
      changes
        ? `一键穿戴 · 武力 +${this.stats.power - before}`
        : "已无更强装备 · 套装部位只换同套系",
    );
    if (changes) this.emit("equip");
    this.saveNow();
    return changes;
  }
  socketBest() {
    const before = this.stats.power;
    const changes = socketBestGems(this.profile);
    this.refreshStats();
    this.notify(changes ? `一键镶嵌 · 武力 +${this.stats.power - before}` : "灵晶已是最优");
    if (changes) {
      celebrateUpgrade(this, "socketBest", [], { ok: true }, before);
      this.saveNow();
    }
    return changes;
  }
  changeClass(id) {
    if (!CLASSES.some((c) => c.id === id)) return false;
    if (!this.inCamp) {
      this.notify("转修请先返回历练");
      return false;
    }
    this.profile.classId = id;
    this.selectedClass = id;
    this.cooldowns = [0, 0, 0];
    this.refreshStats(true);
    this.emit("equip");
    this.notify(`已转修${this.cls.name}，各职业法诀进度独立保留`);
    this.saveNow();
    return true;
  }
  claimVictory() {
    if (!this.mission.finished || this.mission.claimed) return false;
    if (this.mission.challenge) {
      const result = claimChallenge(this.profile, this.mission.challenge);
      if (result.error) {
        this.notify(result.error);
        return false;
      }
      // 每 5 层首通加掉一件本境顶品装备。
      if (result.ok && result.fresh && result.rewards?.gear) {
        const floor = this.mission.challenge.id;
        const gear = makeItem(this.profile, this.random, floor - 1, {
          guaranteedTop: true,
          boss: true,
        });
        this.storeItem(gear, { keep: true });
        this.floating(`塔宝 · ${gear.name}`, this.player.x, this.player.y, "#ffe9b0", true);
      }
      this.mission.claimed = true;
      this.refreshStats();
      this.saveNow();
      return true;
    }
    const p = this.profile,
      m = this.mission,
      first = !p.completed.includes(this.stageId),
      reward = this.stage;
    m.firstClear = first;
    const wasStoryReady = storyReady(p);
    this.settleDrops(1);
    if (!m.starFlags) this.scoreStars();
    recordStars(p, this.stageId, m.stars);
    const coins = Math.round(reward.coins * (first ? 1 : 0.45)),
      ore = Math.round(reward.ore * (first ? 1 : 0.5)),
      xp = Math.round(reward.xp * (first ? 1 : 0.5));
    p.coins += coins;
    p.ore += ore;
    p.cultivation += xp;
    if (m.loot) {
      m.loot.coins += coins;
      m.loot.ore += ore;
      m.loot.cultivation += xp;
    }
    if (first) {
      p.completed.push(this.stageId);
      p.unlocked = Math.min(47, Math.max(p.unlocked, this.stageId + 1));
      p.stats.clears = p.completed.length;
      // P2 契约：成就奖励并入首通表 FIRST_CLEAR_BONUS。
      const bonus = FIRST_CLEAR_BONUS[this.stageId];
      if (bonus) {
        p.coins += bonus.coins || 0;
        p.ore += bonus.ore || 0;
        for (const [key, n] of Object.entries(bonus.gems || {}))
          p.gems[key] = (p.gems[key] || 0) + n;
      }
      // P2 contract 3.3: milestone first clears grant pets (stage 2/15/31)
      if (grantStagePet) {
        const petId = grantStagePet(p, this.stageId);
        if (petId) this.notify("灵宠已入手 · 可在灵宠阁查看", "#ffe9b0");
      }
      const cap = stageDropTierCap(p, this.stageId);
      const gift = makeItem(
        p,
        this.random,
        this.stageId,
        this.stage.type === "boss"
          ? { boss: true, guaranteedTop: true, tier: cap }
          : {
              tier: Math.min(cap, Math.max(1, regionGearTierCap(this.stage.region) - 1)),
              slot:
                this.stage.index % 2 === 0
                  ? "weapon"
                  : SLOTS[(this.stage.index + 1) % SLOTS.length],
            },
      );
      if (this.storeItem(gift, { keep: true }) !== "salvage" && m.loot)
        m.loot.items.push({ name: gift.name, tier: gift.tier, slot: gift.slot });
      if (this.stage.type === "boss") {
        const gRank = Math.min(gemRankCap(p), 1 + Math.floor(this.stage.region / 2));
        p.gems[`ruby:${gRank}`] = (p.gems[`ruby:${gRank}`] || 0) + 1;
      }
    }
    m.claimed = true;
    if (!wasStoryReady && storyReady(p))
      this.notify("主线已推进 · 秘境图可打开云岚行记领奖");
    this.refreshStats();
    this.saveNow();
    return true;
  }
  scoreStars() {
    const m = this.mission;
    m.starFlags = starFlags({
      type: this.stage.type,
      clock: m.clock ?? m.time,
      hpRatio: this.player && this.stats ? this.player.hp / this.stats.hp : 1,
      downed: m.downed,
      won: m.finished,
    });
    m.stars = countStars(m.starFlags);
    return m.stars;
  }
  nextStage() {
    if (this.mission?.challenge) {
      const c = this.mission.challenge;
      this.claimVictory();
      return c.kind === "tower" && this.mission.claimed
        ? this.beginTrial("tower", Math.min(30, c.id + 1)).ok === true
        : false;
    }
    this.claimVictory();
    return this.enter(Math.min(47, this.stageId + 1));
  }
  returnCamp() {
    if (!this.ensureBattlefield()) return false;
    if (this.farmRun) return this.stopFarming("归宗结束");
    if (this.mission?.farm) this.collectNearby(true);
    return this.enter(
      this.mission?.challenge?.returnStage ?? this.profile.stage ?? 0,
      { camp: true },
    );
  }
  objective() {
    if (this.mission?.challenge) {
      const c = this.mission.challenge;
      return {
        title: challengeName(c),
        detail: c.finished
          ? c.rewarded
            ? "试炼已清 · 材料已领取"
            : "重修已清 · 不重复产出材料"
          : c.wave
            ? `第${c.wave}/3波 · 余${this.enemies.filter((e) => e.hp > 0).length}名 · 斩尽开下一波`
            : `击鼓倒计时 ${Math.ceil(c.clock)}息 · 三波试炼`,
        ratio: c.finished ? 1 : Math.max(0, c.wave - 1) / 3,
        target: c.finished ? null : this.nearest(Infinity),
      };
    }
    if (this.mission?.farm) {
      const run = this.farmRun;
      return {
        title: run ? "云游猎场 · 在线挂机" : "猎场已停 · 先收取遗留灵器",
        detail: run
          ? `斩妖${run.kills} · 灵石+${run.earned}`
          : "整理行囊或宝库后归宗；不会丢弃已获装备",
        ratio: run ? run.elapsed / run.seconds : 1,
        target: run ? this.nearest(Infinity) : null,
      };
    }
    if (this.inCamp)
      return {
        title: "云岚宗",
        detail: "点选宗门建筑进入各处功能",
        ratio: 0,
        target: null,
      };
    const m = this.mission,
      s = this.stage,
      clock = m.clock || 0,
      base = {
        timeLeft: Math.max(0, m.limit - clock),
        phase: m.phase,
        target: s.target,
      };
    if (m.finished)
      return {
        ...base,
        title: "此境已清 · 奖励已入囊",
        detail: `${"★".repeat(m.stars || 0)}${"☆".repeat(3 - (m.stars || 0))} · 用时 ${Math.ceil(clock)} 息`,
        ratio: 1,
      };
    if (m.failed)
      return {
        ...base,
        title: m.failReason === "timeout" ? "时限已到" : "气血耗尽",
        detail: "掉落保留一半 · 提升后再战",
        ratio: 0,
      };
    const focus = this.nearest(Infinity);
    if (s.type === "hold")
      return {
        ...base,
        title: `坚守 · ${s.name}`,
        detail: `坚守 ${Math.floor(clock)} / ${s.target} 息 · 斩妖 ${m.kills}`,
        ratio: clamp(clock / s.target, 0, 1),
        focus,
      };
    if (s.type === "boss") {
      const boss = this.enemies.find((e) => e.boss && e.hp > 0),
        guards = boss ? this.enemies.filter((e) => e.hp > 0 && e.guardFor === boss.id) : [];
      return {
        ...base,
        title: boss ? this.region.boss : s.name,
        detail: boss
          ? guards.length
            ? `先斩护阵使 · 尚有 ${guards.length} 名`
            : this.region.bossTip
          : `${this.region.boss}将于 ${Math.max(0, Math.ceil(BOSS_ARRIVAL - clock))} 息后现身`,
        ratio: boss ? 1 - boss.hp / boss.maxHP : 0,
        focus: guards[0] || boss || focus,
        guards,
      };
    }
    return {
      ...base,
      title: `清妖 · ${s.name}`,
      detail: `斩妖 ${Math.min(m.kills, s.target)} / ${s.target}`,
      ratio: clamp(m.kills / s.target, 0, 1),
      focus,
    };
  }
  completeMission() {
    if (this.mission.finished || this.mission.failed || this.inCamp) return;
    this.mission.finished = true;
    this.scoreStars();
    this.mode = "victory";
    this.claimVictory();
    this.emit("victory");
    this.notify(`历练完成 · ${"★".repeat(this.mission.stars)} · 掉落已吸取`);
    this.saveNow();
  }
  updateMission(dt) {
    if (this.mission.challenge) {
      updateChallenge(this, dt);
      return;
    }
    if (this.mission.farm) {
      if (this.farmRun) this.mission.time += dt;
      return;
    }
    if (this.inCamp || this.mission.finished || this.mission.failed) return;
    const s = this.stage,
      m = this.mission;
    m.time += dt;
    m.clock = m.time;
    m.phase = phaseAt(m.clock);
    // 单局保底两次悟道：25 秒与 60 秒节点补发。
    if (m.clock >= RUN_PHASES[1].from) ensureBoonFloor(this.runBoons, 1);
    if (m.clock >= RUN_PHASES[2].from) ensureBoonFloor(this.runBoons, 2);
    if (s.type === "boss" && !this.bossSpawned) {
      if (!m.bossIntro && m.clock >= BOSS_ARRIVAL - BOSS_INTRO) {
        m.bossIntro = { name: this.region.boss, at: m.clock };
        this.emit("bossIntro", { name: this.region.boss });
        this.notify(`${this.region.boss} 即将现身`, "#ffd0a6");
      }
      if (m.clock >= BOSS_ARRIVAL) this.spawnBoss();
    }
    if (
      (s.type === "clear" && m.kills >= s.target) ||
      (s.type === "hold" && m.clock >= s.target) ||
      (s.type === "boss" && m.progress >= 1)
    ) {
      this.completeMission();
      return;
    }
    if (m.clock >= m.limit) this.failRun("timeout");
  }
  spawnBoss() {
    const l = this.world.layout,
      p = this.player,
      y = p.y > 0 ? -l.height / 2 + 260 : l.height / 2 - 260;
    const boss = this.spawn({ boss: true, x: 0, y });
    if (!boss) return null;
    this.bossSpawned = true;
    provokeEnemy(boss);
    this.notify(`${this.region.boss} · 红圈为敌方攻击预警`, "#ffd0a6");
    this.emit("scene", { music: "boss" });
    return boss;
  }
  // 从战场边缘刷出一群追击妖灵。
  spawnEdgePack(count, { elite = false } = {}) {
    const l = this.world.layout,
      p = this.player,
      hx = l.width / 2 - 70,
      hy = l.height / 2 - 70;
    let point = null;
    for (let i = 0; i < 8 && !point; i++) {
      const t = this.random() * 2 * (hx + hy) * 2;
      const q =
        t < 2 * hx ? { x: -hx + t, y: -hy }
        : t < 2 * hx + 2 * hy ? { x: hx, y: -hy + (t - 2 * hx) }
        : t < 4 * hx + 2 * hy ? { x: hx - (t - 2 * hx - 2 * hy), y: hy }
        : { x: -hx, y: hy - (t - 4 * hx - 2 * hy) };
      if (range(q, p) >= 330 || i === 7) point = q;
    }
    const spawned = [];
    for (let k = 0; k < count; k++) {
      const a = (k * TAU) / Math.max(1, count) + this.random() * 0.55,
        r = count <= 1 ? 0 : 36 + (k % 3) * 26 + this.random() * 28;
      const e = this.spawn({
        x: clamp(point.x + Math.cos(a) * r, -hx, hx),
        y: clamp(point.y + Math.sin(a) * r, -hy, hy),
        peaceful: true,
        pack: true,
        rush: true,
        elite: elite && k === 0,
      });
      if (e) spawned.push(e);
    }
    return spawned;
  }
  // 按时间线刷怪：前锋普通妖群，精英段按表登场 2-3 只精英，收尾段精英潮或首领。
  updateRunSpawns(dt) {
    const m = this.mission,
      s = this.stage,
      plan = this.runPlan,
      region = s.region;
    if (!plan || m.finished || m.failed) return;
    const schedule = ELITE_SCHEDULE[s.type] || [];
    while (plan.elite < schedule.length && m.clock >= schedule[plan.elite]) {
      plan.elite++;
      this.spawnEdgePack(3, { elite: true });
      this.notify("精英妖灵登场 · 留意预警红圈", "#ffd0a6");
    }
    if (s.type !== "boss" && m.clock >= plan.finaleElite) {
      plan.finaleElite += FINALE_ELITE_GAP;
      this.spawnEdgePack(2, { elite: true });
    }
    if (this.spawnClock > 0) return;
    const live = this.enemies.reduce((n, e) => n + (e.hp > 0 ? 1 : 0), 0),
      hold = s.type === "hold",
      boss = s.type === "boss" && this.bossSpawned,
      cap = (hold ? 30 : 24) + region * 2,
      size = boss
        ? 4
        : m.phase === "vanguard"
          ? 7 + Math.floor(region / 2)
          : m.phase === "elite"
            ? 6 + Math.floor(region / 2)
            : 8 + Math.floor(region / 2);
    if (s.type === "clear") {
      // 清妖关按时供怪：累计补给约在 CLEAR_PACE 秒时够满目标数，收尾段加快。
      const rate = Math.max(0.5, (s.target - 9) / CLEAR_PACE) * (m.phase === "finale" ? 1.3 : m.phase === "elite" ? 0.9 : 1);
      this.spawnClock = CLEAR_PACK_GAP;
      const n = Math.max(2, Math.round(rate * CLEAR_PACK_GAP + (plan.carry || 0)));
      plan.carry = rate * CLEAR_PACK_GAP + (plan.carry || 0) - n;
      if (live < cap) this.spawnEdgePack(Math.min(cap - live, m.clock < 1 ? n + 4 : n));
      return;
    }
    this.spawnClock = boss ? 4.5 : m.phase === "finale" ? 1.9 : hold ? 2.2 : 2.5;
    if (live < cap) this.spawnEdgePack(Math.min(cap - live, Math.round(size * (hold ? 1.25 : 1))));
  }
  // 地脉词缀：每关挂本境词缀，定时在角色附近落下预警。
  updateAffix(dt) {
    const m = this.mission;
    if (m.finished || m.failed) return;
    this.affixClock -= dt;
    if (this.affixClock > 0) return;
    this.affixClock = m.phase === "finale" ? 5.5 : 7.5;
    const p = this.player,
      s = this.stage,
      damage = normalEnemyDamage(s) * 0.8,
      tag = { affix: s.hazard },
      l = this.world.layout,
      shoot = (x, y, angle, kind) =>
        this.projectiles.push({
          id: ++this.entityId, x, y, angle, speed: 190, life: 4,
          owner: "enemy", kind, width: 14, damage,
          delay: 0.9, originalDelay: 0.9, ...tag,
        });
    this.emit("enemyCast");
    if (s.hazard === "quake")
      for (let i = 0; i < 3; i++)
        this.hazard(p.x + (i - 1) * 85, p.y + (i % 2 ? -50 : 40), 72, 1.3 + i * 0.15, damage * 1.2, "circle", 0.4, tag);
    else if (s.hazard === "poison")
      this.hazard(p.x, p.y, 85, 1.4, damage * 0.6, "poison", 4, tag);
    else if (s.hazard === "frost") {
      this.hazard(p.x, p.y, 66, 1.3, damage, "frost", 1.8, tag);
      const ox = clamp(p.x + (this.random() - 0.5) * 400, -l.width / 2 + 40, l.width / 2 - 40),
        oy = p.y > 0 ? p.y - 420 : p.y + 420,
        a = Math.atan2(p.y - oy, p.x - ox);
      for (let i = 0; i < 5; i++) shoot(ox, oy, a + (i - 2) * 0.22, "ice");
    } else if (s.hazard === "fire") {
      for (const vent of l.pools || [])
        this.hazard(vent.x, vent.y, (l.poolRadius || 100) + 40, 1.2, damage * 1.1, "fire", 2.4, tag);
      this.hazard(p.x, p.y, 70, 1.4, damage * 1.1, "fire", 2.2, tag);
    } else if (s.hazard === "feather") {
      const a0 = this.random() * TAU,
        cx = p.x + Math.cos(a0) * 240,
        cy = p.y + Math.sin(a0) * 240;
      for (let i = 0; i < 12; i++) shoot(cx, cy, (i * TAU) / 12, "feather");
    } else this.hazard(p.x, p.y, 150, 1.3, damage * 0.7, "vortex", 4, tag);
  }
  hazard(
    x,
    y,
    r,
    delay,
    damage,
    kind = "circle",
    duration = 0.4,
    options = {},
  ) {
    this.hazards.push({
      x,
      y,
      r,
      delay,
      originalDelay: delay,
      damage,
      kind,
      life: duration,
      clock: 0,
      ...options,
    });
  }
  bossAbility(e) {
    const p = this.player,
      region = this.stage.region,
      phase = e.phase,
      warning = e.boss ? { bossId: e.id, warning: BOSS_TECHNIQUES[region] } : {};
    this.emit("enemyCast");
    e.windup = 0.8;
    if (region === 0) {
      for (let i = 0; i < (phase === 2 ? 5 : 3); i++)
        this.hazard(
          p.x + (i - 1) * 70,
          p.y + (i % 2) * 55,
          78,
          0.95 + i * 0.12,
          e.damage * 1.4,
          "circle", 0.4, warning,
        );
    }
    if (region === 1) {
      for (let i = 0; i < 4; i++)
        this.hazard(
          p.x + Math.cos((i * TAU) / 4) * 85,
          p.y + Math.sin((i * TAU) / 4) * 85,
          73,
          1.2,
          e.damage * 0.65,
          "poison",
          5,
          warning,
        );
    }
    if (region === 2 || region === 4) {
      const n = region === 4 ? 14 : 7,
        a = Math.atan2(p.y - e.y, p.x - e.x);
      for (let i = 0; i < n; i++) {
        const angle =
          region === 4 ? (i * TAU) / n + this.visualTime : a + (i - 3) * 0.19;
        this.projectiles.push({
          id: ++this.entityId,
          x: e.x,
          y: e.y,
          angle,
          speed: 135 + phase * 18,
          life: 5,
          owner: "enemy",
          kind: region === 4 ? "feather" : "ice",
          width: 15,
          damage: e.damage,
          ...(e.boss ? { ...warning, delay: e.windup, originalDelay: e.windup } : {}),
        });
      }
    }
    if (region === 3) {
      const a = Math.atan2(p.y - e.y, p.x - e.x);
      this.hazard(e.x, e.y, 500, 0.9, e.damage * 1.8, "charge", 0.35, {
        ...warning,
        angle: a,
      });
      for (let i = 0; i < 3; i++)
        this.hazard(p.x + (i - 1) * 115, p.y, 60, 1.7, e.damage, "fire", 3, warning);
    }
    if (region === 5) {
      this.hazard(p.x, p.y, 190, 1.1, e.damage * 0.8, "vortex", 5, warning);
      for (let i = 0; i < 8; i++)
        this.projectiles.push({
          id: ++this.entityId,
          x: e.x,
          y: e.y,
          angle: (i * TAU) / 8,
          speed: 165,
          life: 4,
          owner: "enemy",
          kind: "ice",
          width: 16,
          damage: e.damage,
          ...(e.boss ? { ...warning, delay: e.windup, originalDelay: e.windup } : {}),
        });
    }
    if (phase === 2)
      for (let i = 0; i < 2; i++)
        this.spawn({ x: e.x + (i ? 80 : -80), y: e.y + 75 });
  }
  advanceEnemy(e, angle, speed, dt, target = this.player) {
    let heading = angle;
    if (
      !canStand(
        this.world,
        e.x + Math.cos(angle) * 65,
        e.y + Math.sin(angle) * 65,
      )
    ) {
      e.navClock = (e.navClock || 0) - dt;
      if (e.navClock <= 0 && this.enemyNavBudget.remaining > 0) {
        e.route = pathTo(this.world, e, target, this.enemyNavBudget);
        e.navClock = e.route.length ? 0.8 : 0.12 + (e.id % 5) * 0.025;
      }
      while (e.route?.length && range(e, e.route[0]) < 26) e.route.shift();
      if (e.route?.length)
        heading = Math.atan2(e.route[0].y - e.y, e.route[0].x - e.x);
    }
    moveBody(
      this.world,
      e,
      Math.cos(heading) * speed * dt,
      Math.sin(heading) * speed * dt,
    );
  }
  updateEnemies(dt, navBudget = { remaining: 32 }) {
    this.enemyNavBudget = navBudget;
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      e.flash = Math.max(0, e.flash - dt);
      e.hitPop = Math.max(0, (e.hitPop || 0) - dt);
      e.slow = Math.max(0, e.slow - dt);
      e.windup = Math.max(0, e.windup - dt);
      if (e.kbX || e.kbY) {
        moveBody(this.world, e, (e.kbX || 0) * dt, (e.kbY || 0) * dt);
        const drag = Math.pow(0.015, dt);
        e.kbX = Math.abs((e.kbX || 0) * drag) < 4 ? 0 : e.kbX * drag;
        e.kbY = Math.abs((e.kbY || 0) * drag) < 4 ? 0 : e.kbY * drag;
      }
      const post =
        e.guardFor &&
        this.enemies.find((boss) => boss.id === e.guardFor && boss.hp > 0);
      const intent = awarenessIntent(
        e,
        this.player,
        dt,
        this.visualTime,
        this.entryGrace,
        post,
      );
      if (intent.kind === "reset") {
        e.hp = e.maxHP;
        e.sealMarked = false;
        e.cooldown = 1;
        e.abilityClock = e.boss ? 2.5 : 4;
        if (e.boss && e.phase === 2) {
          e.phase = 1;
          for (const guard of this.enemies)
            if (guard.guardFor === e.id) guard.hp = 0;
        }
        continue;
      }
      if (intent.kind !== "chase") {
        e.aimShot = null;
        if (range(e, intent.target) > 12) {
          const angle = Math.atan2(
            intent.target.y - e.y,
            intent.target.x - e.x,
          );
          e.facing = angle;
          this.advanceEnemy(
            e,
            angle,
            intent.kind === "return"
              ? Math.max(140, e.speed * 1.5)
              : e.speed * 0.28,
            dt,
            intent.target,
          );
        }
        continue;
      }
      if (intent.awoke) {
        this.alertPack(e);
        e.cooldown = Math.max(0.8, e.cooldown);
        e.abilityClock = Math.max(e.boss ? 2.2 : 1.2, e.abilityClock);
      }
      e.cooldown -= dt;
      e.abilityClock -= dt;
      if (e.boss && e.hp < e.maxHP * 0.5 && e.phase === 1) {
        e.phase = 2;
        for (const side of [-1, 1])
          this.spawn({
            elite: true,
            x: e.x + side * 145,
            y: e.y + 130,
            guardFor: e.id,
          });
        this.notify("首领结起护阵 · 先斩两名护阵使", "#ffb692");
        this.effect("enrage", e.x, e.y, {
          r: 130,
          color: "#ffbf80",
          life: 1.2,
          max: 1.2,
        });
      }
      if (e.boss && e.abilityClock <= 0) {
        e.abilityClock = e.phase === 2 ? 3.4 : 4.4;
        this.bossAbility(e);
      }
      if (e.elite && e.abilityClock <= 0) {
        e.abilityClock = this.stage.region === 2 ? 3.6 : 4.8;
        this.bossAbility(e);
      }
      const dist = Math.max(1, range(e, this.player)),
        angle = Math.atan2(this.player.y - e.y, this.player.x - e.x);
      e.facing = angle;
      if (e.aimShot) {
        e.aimShot.delay -= dt;
        if (e.aimShot.delay <= 0) {
          this.projectiles.push({
            id: ++this.entityId,
            x: e.x,
            y: e.y,
            angle: e.aimShot.angle,
            speed: 205,
            life: 2.7,
            owner: "enemy",
            kind: "orb",
            width: 13,
            damage: e.damage * 1.8,
          });
          e.aimShot = null;
        }
      }
      if (e.skin === 3 && !e.boss && !e.elite && dist < 400) {
        if (e.abilityClock <= 0) {
          e.abilityClock = 3;
          e.windup = 0.85;
          e.aimShot = { angle, delay: 0.85 };
        }
        if (dist > 235) {
          this.advanceEnemy(e, angle, e.speed, dt);
        }
      } else if (dist > e.radius + 18 && e.windup <= 0) {
        const speed = e.speed * (e.slow > 0 ? 0.45 : 1);
        this.advanceEnemy(e, angle, speed, dt);
      } else if (dist <= e.radius + 27 && e.cooldown <= 0 && e.windup <= 0) {
        e.cooldown = e.boss ? 1.1 : 1.55;
        e.windup = e.boss ? 0.55 : 0.3;
        this.hazard(
          e.x + Math.cos(angle) * 24,
          e.y + Math.sin(angle) * 24,
          e.boss ? 76 : 43,
          e.windup,
          e.damage,
          "circle", 0.4, e.boss ? { bossId: e.id, warning: "近身横扫" } : {},
        );
      }
      // Soft body-to-body collision keeps enemies physically tangible instead of clipping through the hero.
      const hd = range(e, this.player);
      const minHeroGap = (e.radius || 18) + 12;
      if (hd < minHeroGap) {
        const ang = hd > 0.5 ? Math.atan2(e.y - this.player.y, e.x - this.player.x) : this.facing;
        const push = (minHeroGap - hd) * Math.min(1, dt * 12);
        moveBody(this.world, e, Math.cos(ang) * push, Math.sin(ang) * push);
      }
      // A light separation keeps a crowd readable without expensive world physics.
      if (this.stage.region === 0) continue;
      for (const other of this.enemies)
        if (
          other.id < e.id &&
          other.hp > 0 &&
          Math.abs(other.x - e.x) < 28 &&
          Math.abs(other.y - e.y) < 28
        ) {
          const d = Math.max(1, range(e, other));
          if (d < 25) {
            const f = (25 - d) * dt * 1.8;
            moveBody(
              this.world,
              e,
              ((e.x - other.x) / d) * f,
              ((e.y - other.y) / d) * f,
            );
          }
        }
    }
    if (this.stage.region === 0) this.separateCourtyardEnemies(dt);
    this.enemies = this.enemies.filter(
      (e) =>
        e.hp > 0 &&
        (e.trial ||
          e.arena ||
          e.boss ||
          e.elite ||
          e.guardFor ||
          range(e, this.player) < 1050),
    );
  }
  separateCourtyardEnemies(dt) {
    const enemies = this.enemies;
    for (let i = 0; i < enemies.length; i++) {
      const a = enemies[i];
      if (a.hp <= 0) continue;
      for (let j = i + 1; j < enemies.length; j++) {
        const b = enemies[j];
        if (b.hp <= 0 || (a.aggro !== "chase" && b.aggro !== "chase")) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const gap = 10 + (a.radius ?? 18) + (b.radius ?? 18);
        if (Math.abs(dx) >= gap || Math.abs(dy) * .78 >= gap) continue;
        const distance = Math.hypot(dx, dy * .78);
        if (distance >= gap) continue;
        const step = Math.min(98, (gap - distance) * 5) * dt * .5;
        const x = distance > .01 ? dx / distance * step : step;
        const y = distance > .01 ? dy / distance * step : 0;
        if (!a.boss && a.windup <= 0) moveBody(this.world, a, -x, -y);
        if (!b.boss && b.windup <= 0) moveBody(this.world, b, x, y);
      }
    }
  }
  updateProjectiles(dt) {
    const angleSwept = (theta, a0, a1, pad = 0.24) => {
      const mid = (a0 + a1) * 0.5;
      const half = Math.abs(a1 - a0) * 0.5 + pad;
      const diff = ((((theta - mid) % TAU) + TAU + Math.PI) % TAU) - Math.PI;
      return Math.abs(diff) <= half;
    };
    const emitContact = (x, y, angle, r, tier, color) => {
      const contacts = [];
      let crowded = false;
      for (let ci = 0; ci < this.effects.length; ci++) {
        const f = this.effects[ci];
        if (f.type === "skillContact") {
          contacts.push(ci);
          if (f.life > 0.16 && Math.hypot(f.x - x, f.y - y) < 55) crowded = true;
        }
      }
      if (!crowded) {
        if (contacts.length >= 2) this.effects.splice(contacts[0], 1);
        this.effect("skillContact", x, y, {
          angle, r, tier, color, life: 0.22, max: 0.22,
        });
      }
    };
    for (const shot of this.projectiles) {
      if (shot.delay > 0) {
        shot.delay -= dt;
        if (shot.delay > 0) continue;
      }
      shot.life -= dt;
      if (shot.targetId) {
        const target = this.enemies.find(
          (e) => e.id === shot.targetId && e.hp > 0,
        );
        if (target)
          shot.angle = Math.atan2(target.y - shot.y, target.x - shot.x);
      }
      const from = { x: shot.x, y: shot.y };
      shot.x += Math.cos(shot.angle) * shot.speed * dt;
      shot.y += Math.sin(shot.angle) * shot.speed * dt;
      if (shot.owner === "enemy") {
        if (range(shot, this.player) < shot.width + 14) {
          this.hurt(shot.damage);
          shot.life = 0;
        }
        continue;
      }
      const vx = shot.x - from.x,
        vy = shot.y - from.y,
        vLenSq = vx * vx + vy * vy || 1;
      const touched = [];
      for (const e of this.enemies) {
        if (e.hp <= 0 || shot.hits.includes(e.id)) continue;
        const t = clamp(
          ((e.x - from.x) * vx + (e.y - from.y) * vy) / vLenSq,
          0,
          1,
        );
        if (
          Math.hypot(e.x - from.x - vx * t, e.y - from.y - vy * t) <
          e.radius + shot.width
        ) {
          touched.push({ e, t });
        }
      }
      touched.sort((a, b) => a.t - b.t);
      for (const { e, t } of touched) {
        if (e.hp <= 0 || shot.hits.includes(e.id)) continue;
        const { x, y, hp } = e;
        this.hitEnemy(e, shot.damage, { angle: shot.angle, mark: shot.mark, shard: shot.shard, forceCrit: shot.forceCrit });
        if (shot.skill && e.hp < hp) {
          emitContact(
            x,
            y,
            shot.angle,
            shot.width,
            shot.tier,
            shot.kind === "dragon" ? "#ffb26b" : "#9af0c4",
          );
        }
        shot.hits.push(e.id);
        if (shot.redirects > 0 && shot.hits.length < shot.pierce) {
          const next = this.enemies
            .filter(n => n.hp > 0 && !shot.hits.includes(n.id) && n.aggro !== "return" &&
              range(n, e) > 55 && range(n, e) < 270)
            .sort((a, b) => range(a, e) - range(b, e))[0];
          if (next) {
            shot.redirects--;
            shot.x = from.x + vx * t;
            shot.y = from.y + vy * t;
            shot.angle = Math.atan2(next.y - shot.y, next.x - shot.x);
            break;
          }
        }
        if (shot.kind === "orb" && shot.boosted) {
          const next = this.enemies.find(
            (n) => n.hp > 0 && n.id !== e.id && range(n, e) < 160,
          );
          if (next) {
            this.effect("lightning", e.x, e.y, {
              tx: next.x,
              ty: next.y,
              life: 0.22,
              max: 0.22,
              chain: true,
            });
            this.hitEnemy(next, shot.damage * 0.6);
          }
        }
        if (shot.hits.length >= shot.pierce) {
          shot.life = 0;
          break;
        }
      }
    }
    this.projectiles = this.projectiles.filter((s) => s.life > 0);
    this._angleSwept = angleSwept;
    this._emitContact = emitContact;
  }
  updateWaves(dt) {
    if (!this.activeWaves || !this.activeWaves.length) return;
    const nextWaves = [];
    for (const w of this.activeWaves) {
      if (w.kind === "thrust") {
        w.life -= dt;
        w.curLen = Math.min(w.r, w.curLen + w.speed * dt);
        if (w.fx) w.fx.curLen = w.curLen;
        const dx = Math.cos(w.angle), dy = Math.sin(w.angle);
        const touched = [];
        for (const e of this.enemies) {
          if (e.hp <= 0 || w.hits.includes(e.id)) continue;
          const x = e.x - w.x, y = e.y - w.y;
          const forward = x * dx + y * dy;
          const side = Math.abs(x * dy - y * dx);
          if (forward > -w.back && forward <= w.curLen && side < w.width + e.radius) {
            touched.push({ e, forward });
          }
        }
        touched.sort((a, b) => a.forward - b.forward);
        for (const { e } of touched) {
          w.hits.push(e.id);
          this.hitEnemy(e, w.damage, { angle: w.angle, mark: w.mark });
        }
        if (w.life > 0) nextWaves.push(w);
        continue;
      }
      if (w.kind === "spin") {
        w.life -= dt;
        w.curR = Math.min(w.r, w.curR + w.speed * dt);
        if (w.fx) w.fx.curR = w.curR;
        const touched = [];
        for (const e of this.enemies) {
          if (e.hp <= 0 || w.hits.includes(e.id)) continue;
          const d = range(e, w);
          if (d <= w.curR + e.radius) touched.push({ e, d });
        }
        touched.sort((a, b) => a.d - b.d);
        for (const { e } of touched) {
          w.hits.push(e.id);
          this.hitEnemy(e, w.damage, { mark: w.mark });
          if (w.slow) e.slow = Math.max(e.slow, w.slow);
        }
        if (w.life > 0) nextWaves.push(w);
        continue;
      }
      if (w.kind === "chain") {
        w.delay -= dt;
        if (w.delay <= 0 && w.remaining > 0) {
          const from = { x: w.fromX, y: w.fromY };
          const maxDist = w.jumped === 0 ? w.firstRange : w.hopRange;
          const next = this.enemies
            .filter(
              (e) =>
                e.hp > 0 &&
                e.aggro !== "return" &&
                e.id !== w.fromId &&
                (!w.hit.has(e.id) || (this.boonFx.chainBossRepeat && e.boss)) &&
                range(e, from) < maxDist,
            )
            .sort((a, b) => range(a, from) - range(b, from))[0];
          if (!next) continue;
          this.effect("lightning", from.x, from.y, {
            tx: next.x,
            ty: next.y,
            life: 0.42,
            max: 0.42,
            tier: w.tier,
            chain: w.jumped > 0,
          });
          this.hitEnemy(next, w.damage, { mark: w.mark });
          next.slow = Math.max(next.slow, 2);
          if (!next.boss) w.hit.add(next.id);
          w.fromX = next.x;
          w.fromY = next.y;
          w.fromId = next.id;
          w.jumped++;
          w.remaining--;
          w.delay = w.interval;
        }
        if (w.remaining > 0) nextWaves.push(w);
      }
    }
    this.activeWaves = nextWaves;
  }
  updateAreas(dt) {
    const angleSwept = this._angleSwept || ((theta, a0, a1, pad = 0.24) => {
      const mid = (a0 + a1) * 0.5;
      const half = Math.abs(a1 - a0) * 0.5 + pad;
      const diff = ((((theta - mid) % TAU) + TAU + Math.PI) % TAU) - Math.PI;
      return Math.abs(diff) <= half;
    });
    for (const a of this.areas) {
      a.life -= dt;
      a.clock -= dt;
      if (a.follow) {
        a.x = this.player.x;
        a.y = this.player.y;
      }
      if (a.kind === "orbit") {
        const hitCd = a.hitCd || (a.hitCd = {});
        for (const id of Object.keys(hitCd)) {
          hitCd[id] -= dt;
          if (hitCd[id] <= 0) delete hitCd[id];
        }
        const a0 = a.phase ?? a.prevAngle ?? this.visualTime * 4.8;
        const a1 = a0 + dt * 4.8;
        a.prevAngle = a0;
        a.phase = a1;
        if (a.clock <= 0 && !a.done) {
          for (const e of this.enemies) {
            if (e.hp <= 0 || hitCd[e.id] > 0) continue;
            const d = range(e, a);
            if (d > a.r + e.radius) continue;
            const theta = Math.atan2(e.y - a.y, e.x - a.x);
            let touched = d < 32;
            if (!touched) {
              for (let i = 0; i < 8; i++) {
                const off = (i * TAU) / 8;
                if (angleSwept(theta, a0 + off, a1 + off, 0.24)) {
                  touched = true;
                  break;
                }
              }
            }
            if (touched) {
              hitCd[e.id] = 0.45;
              const prevHp = e.hp;
              this.hitEnemy(e, a.damage, { mark: a.mark });
              if (this._emitContact && e.hp < prevHp) {
                this._emitContact(e.x, e.y, theta + Math.PI / 2, 22, a.tier, "#9af0c4");
              }
            }
          }
        }
        continue;
      }
      if (a.expand) {
        if (a.clock <= 0 && !a.done) {
          a.curR = Math.min(a.r, (a.curR ?? 28) + (a.r / 0.24) * dt);
          const hits = a.hits || (a.hits = []);
          for (const e of this.enemies) {
            if (e.hp <= 0 || hits.includes(e.id)) continue;
            if (range(e, a) <= a.curR + e.radius) {
              hits.push(e.id);
              this.hitEnemy(e, a.damage, { mark: a.mark });
            }
          }
          if (a.curR >= a.r) {
            a.done = true;
            this.burst(a.x, a.y, "#ccffe2", 8, 1.15);
            this.emit("impact", { crit: false });
          }
        }
        continue;
      }
      const fusionAmp = (this.profile.realm || 0) >= 6 ? 1.3 : 1;
      if (a.kind === "storm" && this.boonFx.fusion === "leiyu") {
        a.fusionClock = (a.fusionClock ?? 0.2) - dt;
        if (a.fusionClock <= 0) {
          a.fusionClock = 0.45;
          const inside = this.enemies
            .filter((e) => e.hp > 0 && e.aggro !== "return" && range(e, a) < a.r * 1.3)
            .sort((x, y) => range(x, a) - range(y, a));
          const t = inside[Math.floor(this.random() * inside.length)];
          if (t) {
            this.areas.push({
              kind: "judgment",
              x: t.x,
              y: t.y,
              r: 85,
              life: 0.6,
              max: 0.6,
              clock: 0.22,
              damage: a.damage * 0.8 * fusionAmp,
              mark: a.mark,
              once: true,
            });
            for (const n of inside.filter((e) => e !== t).slice(0, 2)) {
              this.effect("lightning", t.x, t.y, {
                tx: n.x,
                ty: n.y,
                life: 0.35,
                max: 0.35,
                chain: true,
              });
              this.hitEnemy(n, a.damage * 0.5 * fusionAmp, { mark: a.mark });
            }
          }
        }
      }
      if (a.clock <= 0 && !a.done) {
        this.radialDamage(a.x, a.y, a.r, a.damage, a.kind === "storm" ? 1 : 0, false, a.mark);
        a.clock = a.kind === "orbit" ? 0.52 : 0.65;
        if (a.kind === "storm" && this.boonFx.stormBolts > 0) {
          const inside = this.enemies
            .filter((e) => e.hp > 0 && e.aggro !== "return" && range(e, a) < a.r)
            .sort((x, y) => range(x, a) - range(y, a))
            .slice(0, this.boonFx.stormBolts);
          for (const e of inside) {
            this.effect("lightning", e.x, e.y - 220, {
              tx: e.x,
              ty: e.y,
              life: 0.32,
              max: 0.32,
              chain: true,
            });
            this.hitEnemy(e, a.damage * 0.6, { mark: a.mark });
          }
        }
        if (a.once) {
          a.done = true;
          this.effect(a.kind, a.x, a.y, { r: a.r, life: 0.55, max: 0.55 });
          this.burst(a.x, a.y, a.kind === "judgment" ? "#dec4ff" : "#ccffe2", 10, 1.35);
          this.shake = 0.2;
          this.emit("impact", { crit: true });
        }
      }
    }
    this.areas = this.areas.filter((a) => a.life > 0);
    for (const h of this.hazards) {
      h.delay -= dt;
      if (h.delay > 0) continue;
      h.life -= dt;
      h.clock -= dt;
      let inside;
      if (h.kind === "charge") {
        const x = this.player.x - h.x,
          y = this.player.y - h.y,
          forward = x * Math.cos(h.angle) + y * Math.sin(h.angle),
          side = Math.abs(x * Math.sin(h.angle) - y * Math.cos(h.angle));
        inside = forward > -15 && forward < h.r && side < 52;
      } else inside = range(h, this.player) < h.r;
      if (h.kind === "vortex" && inside && this.player.dodge <= 0) {
        const d = Math.max(1, range(h, this.player));
        moveBody(
          this.world,
          this.player,
          ((h.x - this.player.x) / d) * dt * 42,
          ((h.y - this.player.y) / d) * dt * 42,
        );
      }
      if (inside && h.clock <= 0) {
        this.hurt(h.damage);
        h.clock = 0.8;
      }
    }
    this.hazards = this.hazards.filter((h) => h.delay > 0 || h.life > 0);
  }
  update(dt) {
    dt = clamp(finite(dt), 0, 0.05);
    this.visualTime += dt;
    for (const n of this.notices) n.life -= dt;
    this.notices = this.notices.filter((n) => n.life > 0);
    if (this.fusionBanner) {
      this.fusionBanner.life -= dt;
      if (this.fusionBanner.life <= 0 && this.fusionBanner.name !== this.runBoons?.fusion?.name)
        this.fusionBanner = null;
      else if (this.fusionBanner.life <= 0) this.fusionBanner.life = 0;
    }
    if (
      !this.boonOffer &&
      this.runBoons?.queue > 0 &&
      (this.boonCooldown || 0) <= 0 &&
      !this.inCamp &&
      !this.farmRun &&
      this.mode === "playing"
    ) {
      this.runBoons.queue--;
      const choices = drawOffer(this.runBoons, this.profile, this.random);
      if (choices.length) {
        this.boonOffer = { choices };
        this.emit("boonOffer");
      }
    }
    const pending = this.profile?.farming.pending;
    if (
      this.mode !== "home" &&
      pending?.kind === "offline" &&
      Date.now() - pending.startAt >= pending.seconds * 1000
    ) this.settleFarming();
    if (!this.active) {
      this.shake = 0;
      return;
    }
    if (this.boonCooldown > 0) this.boonCooldown = Math.max(0, this.boonCooldown - dt);
    if (this.farmRun && !updateFarming(this, dt)) return;
    this.profile.played += dt;
    this.autoSaveClock += dt;
    if (this.autoSaveClock >= 5) this.saveNow();
    this.shake = Math.max(0, this.shake - dt);
    this.flash = Math.max(0, this.flash - dt);
    this.unleashFlash = Math.max(0, (this.unleashFlash || 0) - dt);
    this.attackAnim = Math.max(0, this.attackAnim - dt);
    this.combatTimer = Math.max(0, this.combatTimer - dt);
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      return;
    }
    const p = this.player;
    this.entryGrace = Math.max(0, this.entryGrace - dt);
    this.enemyNavBudget = { remaining: 32 };
    updateGrowthCombat(this, dt);
    p.invincible = Math.max(0, p.invincible - dt);
    p.dodge = Math.max(0, p.dodge - dt);
    const burstOn = burstActive(this.burstState);
    if (this.burstState) {
      const b = this.burstState;
      b.hitClock = Math.max(0, b.hitClock - dt);
      b.parryClock = Math.max(0, b.parryClock - dt);
      if (b.active > 0) {
        b.active -= dt;
        if (b.active <= 0) {
          b.active = 0;
          this.emit("unleashEnd");
        }
      }
      if (
        b.active <= 0 &&
        b.gauge >= BURST_MAX &&
        this.allowAutoHunt &&
        this.profile?.settings?.autoHunt &&
        this.nearest(300)
      )
        this.unleash();
    }
    p.stamina = Math.min(
      this.stats.stamina,
      p.stamina + dt * this.stats.regen * (burstOn ? BURST_BUFF.regen : 1),
    );
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    this.traitClock = Math.max(0, this.traitClock - dt);
    if (this.dodgeCharges < 2) {
      this.dodgeRecharge += dt;
      if (this.dodgeRecharge >= 4.5) {
        this.dodgeCharges++;
        this.dodgeRecharge = 0;
      }
    } else this.dodgeRecharge = 0;
    this.cooldowns = this.cooldowns.map((c) =>
      Math.max(0, c - dt * (burstOn ? BURST_BUFF.cdRate : 1)),
    );
    this.meteorCd = Math.max(0, (this.meteorCd || 0) - dt);
    this.autoCastGap = Math.max(0, (this.autoCastGap || 0) - dt);
    this.autoHunt(dt);
    let mx = this.move.x,
      my = this.move.y;
    if (!mx && !my && this.moveTarget) {
      while (this.moveRoute?.length && range(p, this.moveRoute[0]) < 22)
        this.moveRoute.shift();
      const dest = this.moveRoute?.[0] || this.moveTarget;
      const dist = range(p, dest);
      if (dist > 9) {
        mx = (dest.x - p.x) / dist;
        my = (dest.y - p.y) / dist;
      } else {
        this.moveTarget = null;
        this.autoMoveActive = false;
      }
    }
    if (p.dodge > 0) {
      mx = p.dashX;
      my = p.dashY;
    }
    const moving = Math.hypot(mx, my) > 0.05;
    const ground = terrainAt(this.world, p.x, p.y, this.mission.time);
    const groundSpeed = ground === "water" ? 0.6 : ground === "ice" ? 1.18 : 1;
    if (moving) {
      const before = { x: p.x, y: p.y };
      moveBody(
        this.world,
        p,
        mx * dt * (p.dodge > 0 ? 660 : this.stats.speed * groundSpeed),
        my * dt * (p.dodge > 0 ? 660 : this.stats.speed * groundSpeed),
      );
      this.stuckClock = range(before, p) < 0.1 ? this.stuckClock + dt : 0;
      if (this.stuckClock > 0.7) {
        if (unstuckBody(this.world, p)) {
          this.moveTarget = null;
          this.moveRoute = [];
          this.notify("已从狭窄地形脱困");
        }
        this.stuckClock = 0;
      }
      p.step += dt * 9;
      if (this.attackAnim <= 0) this.facing = Math.atan2(my, mx);
    }
    this.camera.x += (p.x - this.camera.x) * Math.min(1, dt * 8);
    this.camera.y += (p.y - this.camera.y) * Math.min(1, dt * 8);
    confineCamera(this.camera,this.world.layout,this.viewportHeight||H,this.player);
    if (this.inCamp) {
      p.hp = Math.min(this.stats.hp, p.hp + this.stats.hp * dt * 0.12);
      return;
    }
    if (ground === "lava") {
      this.lavaClock = (this.lavaClock || 0) - dt;
      if (this.lavaClock <= 0) {
        this.hurt(28 + this.stageId * 5);
        this.lavaClock = 1.2;
      }
    }
    if (!this.inCamp && (this.combatTimer > 0 || this.mission.kills > 0 || moving || this.autoMoveActive || this.attackAnim > 0))
      this.hasEngaged = true;
    this.autoSkills();
    this.updateSkillEchoes(dt);
    this.attackClock -= dt;
    if (this.attackClock <= 0) {
      this.attackClock =
        (0.58 * (1 - this.stats.haste)) /
        (1 + this.swordIntent * 0.32) /
        (1 + (this.player.shield > 0 ? this.boonFx.furyHaste : 0)) /
        (1 + (burstOn ? BURST_BUFF.haste : 0));
      this.autoAttack();
    }
    this.spawnClock -= dt;
    if (this.isRun) {
      this.updateAffix(dt);
      this.updateRunSpawns(dt);
    } else if (this.farmRun && this.spawnClock <= 0) {
      const live = this.enemies.reduce((n, e) => n + (e.hp > 0 ? 1 : 0), 0);
      this.spawnClock = 3.2;
      if (live < 30) this.spawnPack(10 + this.stage.region, { rush: true });
    }
    this.updateEnemies(dt, this.enemyNavBudget);
    this.updateProjectiles(dt);
    this.updateWaves(dt);
    this.updateAreas(dt);
    processDeathBursts(this, dt);
    this.finishCombatFeedback();
    this.updateMission(dt);
    this.gatherClock = Math.max(0, (this.gatherClock || 0) - dt);
    this.packVacuum = Math.max(0, this.packVacuum - dt);
    for (const d of this.drops) d.age += dt;
    // 历练局里光柱留在地上，局末或无双时才吸取；猎场仍走近拾取。
    if (!this.isRun) {
      for (const d of this.drops) {
        if (
          (!this.profile.settings.pickup && !this.gatherClock && !this.packVacuum) ||
          d.age < 0.25 ||
          (d.kind === "item" && this.profile.inventory.length >= BAG_LIMIT)
        )
          continue;
        const dist = range(d, p);
        if (dist > 0 && dist < (this.gatherClock ? 520 : this.packVacuum ? 440 : d.kind === "item" ? 230 : 360)) {
          const step = Math.min(dist, dt * ((this.packVacuum ? 830 : 310) + d.age * 12));
          d.x += ((p.x - d.x) / dist) * step;
          d.y += ((p.y - d.y) / dist) * step;
        }
      }
      if (this.profile.settings.pickup || this.gatherClock || this.packVacuum) this.collectNearby();
    }
    for (const e of this.effects) e.life -= dt;
    this.effects = this.effects.filter((e) => e.life > 0);
    for (const a of this.corpses) {
      a.life -= dt;
      if (a.vx || a.vy) {
        a.x += (a.vx || 0) * dt;
        a.y += (a.vy || 0) * dt;
        const drag = Math.pow(0.05, dt);
        a.vx *= drag;
        a.vy *= drag;
      }
      if (a.vz !== undefined) {
        a.z = (a.z || 0) + a.vz * dt;
        a.vz -= 460 * dt;
        if (a.z < 0) {
          a.z = 0;
          a.vz = Math.abs(a.vz) * 0.28;
        }
      }
    }
    this.corpses = this.corpses.filter((a) => a.life > 0);
    for (const t of this.texts) {
      if (t.enemyId) {
        const enemy = this.enemies.find((e) => e.id === t.enemyId && e.hp > 0);
        if (enemy) {
          t.x = enemy.x;
          t.y = enemy.y;
        } else t.life = Math.min(t.life, 0.25);
      }
      t.life -= dt;
      t.z += dt * 27;
      t.x += t.dx * dt;
    }
    this.texts = this.texts.filter((t) => t.life > 0).slice(-60);
    for (const a of this.particles) {
      a.life -= dt;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.z += a.vz * dt;
      a.vz -= dt * 260;
    }
    this.particles = this.particles.filter((a) => a.life > 0).slice(-450);
    this.comboClock -= dt;
    if (this.comboClock <= 0 && this.combo > 0) {
      this.combo = Math.max(0, Math.min(16, this.combo) - 4);
      this.comboClock = 0.22;
    }
    if (this.farmRun && (this.mode === "dead" || this.farmStopReason))
      this.stopFarming(this.farmStopReason || "阵亡停止");
  }
  startFarming(options = {}) {
    if (!this.profile) return { error: "请先进入角色" };
    if (!["online", "offline"].includes(options.kind || "online"))
      return { error: "未知巡猎方式" };
    const quote = farmingQuote(this.profile, this.stats, options);
    if (quote.error) return { error: quote.error };
    if (!this.ensureBattlefield()) return { error: "请先进入角色" };
    this.collectNearby(true);
    if (this.drops.some((d) => d.kind === "item"))
      return { error: "先收取当前地图遗留装备" };
    if (!this.returnCamp()) return { error: "请先返回历练" };
    const result = beginFarming(this.profile, this.stats, options);
    if (result.error) return result;
    if (result.run.kind === "online") {
      this.farmRun = result.run;
      this.farmStopReason = null;
      this.farmBrain = 0;
      if (!this.enter(result.run.stageId, { farming: true })) {
        finishFarming(this.profile, "入境失败");
        this.farmRun = null;
        return { error: "未能进入猎场" };
      }
    }
    if (this.profile.farming.last) this.profile.farming.last.unread = false;
    this.notify("巡猎免费开始 · 灵石入账无需预算");
    this.saveNow();
    return result;
  }
  stopFarming(reason = "主动停止", leave = true) {
    if (!this.farmRun) return false;
    this.collectNearby(true);
    const report = finishFarming(this.profile, reason);
    this.farmRun = null;
    this.farmStopReason = null;
    this.enemies = [];
    this.projectiles = [];
    this.areas = [];
    this.activeWaves = [];
    this.hazards = [];
    this.moveTarget = null;
    this.moveRoute = [];
    this.setMove(0, 0);
    this.notify(
      `${reason} · 斩妖${report.kills} · 灵石+${report.earned}`,
    );
    if (report.earned > 0) this.emit("coin");
    // 行囊与宝库都满时，余下的灵器自动分解，不再滞留地面。
    for (const d of this.drops.filter((d) => d.kind === "item")) {
      this.storeItem(d.item, { keep: true, x: d.x, y: d.y });
      this.drops.splice(this.drops.indexOf(d), 1);
    }
    if (leave) this.enter(this.profile.stage || 0, { camp: true });
    this.saveNow();
    return true;
  }
  settleFarming() {
    const report = settleOffline(this.profile);
    if (report) {
      this.emit("coin");
      this.notify(
        `${report.reason} · 斩妖${report.kills} · 灵石+${report.earned}`,
      );
      this.saveNow();
    }
    return report;
  }
}
