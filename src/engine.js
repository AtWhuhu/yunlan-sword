import { W, H, CLASSES, REALMS, REGIONS, STAGES } from "./content.js";
import {
  SLOTS,
  GEM_TYPES,
  QUALITY,
  itemPower,
  makeItem,
  forgeEquipment,
  mergeEquipment,
  socketEquipment,
  unsocketEquipment,
  mergeGem,
  salvageEquipment,
} from "./equipment.js";
import {
  newProfile,
  cleanProfile,
  characterStats,
  breakthrough,
  trainSkill,
  claimAchievement,
} from "./profile.js";
import {
  WORLD_LIMIT,
  ESCORT_ROUTE,
  makeWorld,
  moveBody,
  range,
  clamp,
} from "./world.js";
export { W, H, REALMS, CLASSES, STAGES, REGIONS };
const TAU = Math.PI * 2;
const finite = (value, fallback = 0) =>
  Number.isFinite(value) ? value : fallback;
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
    if (this.profile) this.stats = characterStats(this.profile);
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
  get active() {
    return this.mode === "playing" && !this.paused && !this.uiPaused;
  }
  emit(type, data = {}) {
    this.events.push({ type, ...data });
  }
  notify(text, color = "#eee1b8") {
    this.notices.unshift({ text, color, life: 3.3 });
    this.notices.length = Math.min(3, this.notices.length);
  }
  refreshStats(heal = false) {
    const old = this.stats?.hp || 0;
    this.stats = characterStats(this.profile);
    if (this.player) {
      this.player.hp = heal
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
    const checkpoint = this.profile.checkpoint;
    if (
      checkpoint &&
      Number.isInteger(checkpoint.stageId) &&
      checkpoint.stageId >= 0 &&
      checkpoint.stageId <= this.profile.unlocked
    )
      this.enter(checkpoint.stageId, { camp: !!checkpoint.camp, checkpoint });
    else this.enter(this.profile.stage || 0);
  }
  enter(stageId, { camp = false, checkpoint = null } = {}) {
    if (
      !this.profile ||
      !Number.isInteger(stageId) ||
      stageId < 0 ||
      stageId > this.profile.unlocked ||
      stageId >= STAGES.length
    )
      return false;
    this.stageId = stageId;
    this.profile.stage = stageId;
    this.world = makeWorld(stageId, camp);
    this.inCamp = camp;
    this.mode = "playing";
    this.paused = false;
    this.uiPaused = false;
    this.move = { x: 0, y: 0 };
    this.moveTarget = null;
    this.enemies = [];
    this.projectiles = [];
    this.drops = [];
    this.effects = [];
    this.areas = [];
    this.hazards = [];
    this.texts = [];
    this.particles = [];
    this.corpses = [];
    this.entityId = 0;
    this.spawnClock = 2;
    this.ambientClock = 14;
    this.attackClock = 0.2;
    this.autoSaveClock = 0;
    this.combo = 0;
    this.comboClock = 0;
    this.maxCombo = 0;
    this.shake = 0;
    this.flash = 0;
    this.hitstop = 0;
    this.combatTimer = 0;
    this.bossSpawned = false;
    this.cooldowns = [0, 0, 0];
    this.dodgeCooldown = 0;
    this.potionCooldown = 0;
    this.attackAnim = 0;
    this.facing = -Math.PI / 2;
    this.lastAttackKind = "";
    this.mission = {
      kills: 0,
      elites: 0,
      time: 0,
      progress: 0,
      finished: false,
      claimed: false,
      rewarded: false,
    };
    this.player = {
      x: 0,
      y: 920,
      hp: this.stats.hp,
      stamina: this.stats.stamina,
      invincible: 1,
      dodge: 0,
      dashX: 0,
      dashY: 0,
      shield: 0,
      step: 0,
    };
    if (checkpoint) this.restore(checkpoint);
    this.camera = { x: this.player.x, y: this.player.y };
    if (!camp && !checkpoint)
      for (let i = 0; i < 5; i++)
        this.spawn({
          x: (i - 2) * 49,
          y: 640 - Math.abs(i - 2) * 24,
          skin: i % 3,
        });
    if (!checkpoint)
      this.notify(
        camp
          ? "云岚宗 · 靠近灵泉可恢复气血"
          : `${this.region.name} · ${this.stage.name}`,
      );
    this.emit("scene", { music: camp ? "camp" : this.region.music });
    this.saveNow();
    return true;
  }
  restore(cp) {
    const p = cp.player || {};
    this.player.x = clamp(finite(p.x), -WORLD_LIMIT + 30, WORLD_LIMIT - 30);
    this.player.y = clamp(
      finite(p.y, 920),
      -WORLD_LIMIT + 30,
      WORLD_LIMIT - 30,
    );
    this.player.hp = clamp(finite(p.hp, this.stats.hp), 1, this.stats.hp);
    this.player.stamina = clamp(
      finite(p.stamina, this.stats.stamina),
      0,
      this.stats.stamina,
    );
    for (const key of ["kills", "elites", "time", "progress"])
      this.mission[key] = clamp(finite(cp.mission?.[key]), 0, 1e6);
    this.mission.finished = cp.mission?.finished === true;
    this.mission.claimed = cp.mission?.claimed === true;
    if (this.mission.finished && !this.mission.claimed) this.mode = "victory";
    for (const obj of this.world.objects) {
      const saved =
        Array.isArray(cp.objects) && cp.objects.find((o) => o?.id === obj.id);
      if (!saved) continue;
      obj.done = !!saved.done;
      obj.activated = !!saved.activated;
      obj.progress = clamp(finite(saved.progress), 0, 24);
      obj.waves = clamp(Math.floor(finite(saved.waves)), 0, 4);
      obj.waveClock = clamp(finite(saved.waveClock, 6), 0, 6);
      obj.channelClock = clamp(finite(saved.channelClock, 6), 0, 6);
      if (obj.type === "escort") {
        obj.x = clamp(finite(saved.x), -1200, 1200);
        obj.y = clamp(finite(saved.y, 730), -1200, 1200);
        obj.hp = clamp(finite(saved.hp, obj.maxHP), 1, obj.maxHP);
        obj.waypoint = clamp(
          Math.floor(finite(saved.waypoint)),
          0,
          ESCORT_ROUTE.length,
        );
      }
    }
    this.entityId = Math.max(0, Math.floor(finite(cp.entityId)));
    this.enemies = (Array.isArray(cp.enemies) ? cp.enemies : [])
      .slice(0, 90)
      .filter(
        (e) =>
          e &&
          [e.x, e.y, e.hp, e.maxHP, e.id].every(Number.isFinite) &&
          e.hp > 0,
      )
      .map((e) => ({
        ...e,
        x: clamp(e.x, -1280, 1280),
        y: clamp(e.y, -1280, 1280),
        hp: clamp(e.hp, 1, 1e7),
        maxHP: clamp(e.maxHP, 1, 1e7),
        flash: 0,
        windup: 0,
        cooldown: 1.5,
        abilityClock: 2.5,
        slow: 0,
      }));
    this.bossSpawned =
      this.enemies.some((e) => e.boss) ||
      this.world.objects.some((o) => o.type === "bossGate" && o.done);
    this.entityId = Math.max(this.entityId, ...this.enemies.map((e) => e.id));
    this.drops = (Array.isArray(cp.drops) ? cp.drops : [])
      .slice(0, 160)
      .filter(
        (d) =>
          d &&
          Number.isFinite(d.x) &&
          Number.isFinite(d.y) &&
          ["item", "ore", "gem", "potion", "essence"].includes(d.kind),
      )
      .flatMap((d) => {
        const drop = {
          ...d,
          x: clamp(d.x, -1280, 1280),
          y: clamp(d.y, -1280, 1280),
          age: Math.max(1, finite(d.age)),
          amount: clamp(Math.floor(finite(d.amount, 1)), 1, 100),
        };
        if (d.kind === "item") {
          const clean = cleanProfile({ ...this.profile, inventory: [d.item] });
          if (!clean.inventory.length) return [];
          drop.item = clean.inventory[0];
          this.profile.seq = Math.max(this.profile.seq, clean.seq);
        }
        if (d.kind === "gem" && !/^\w+:[1-5]$/.test(d.key || "")) return [];
        return [drop];
      });
  }
  checkpoint() {
    if (!this.world) return this.profile?.checkpoint || null;
    return {
      stageId: this.stageId,
      camp: this.inCamp,
      player: {
        x: this.player.x,
        y: this.player.y,
        hp: this.player.hp,
        stamina: this.player.stamina,
      },
      mission: { ...this.mission },
      objects: this.world.objects.map((o) => ({ ...o })),
      enemies: this.enemies.filter((e) => e.hp > 0).map((e) => ({ ...e })),
      drops: this.drops.map((d) => ({ ...d })),
      entityId: this.entityId,
    };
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
    if (x || y) this.moveTarget = null;
  }
  moveTo(x, y) {
    if (this.active)
      this.moveTarget = {
        x: clamp(x, -WORLD_LIMIT, WORLD_LIMIT),
        y: clamp(y, -WORLD_LIMIT, WORLD_LIMIT),
      };
  }
  spawn(options = {}) {
    if (this.enemies.length >= 90) return null;
    const boss = !!options.boss,
      elite = !!options.elite,
      s = this.stageId,
      region = this.stage.region;
    const angle = this.random() * TAU,
      radius = 320 + this.random() * 130;
    const hp = boss
      ? Math.round((5800 + s * 330) * (1 + region * 0.36) * 3.5)
      : Math.round((34 + s * 6) * (1 + region * 0.16) * (elite ? 11 : 1));
    const skin =
      options.skin ?? Math.floor(this.random() * (region > 1 ? 4 : 3));
    const e = {
      id: ++this.entityId,
      x: clamp(
        options.x ?? this.player.x + Math.cos(angle) * radius,
        -1200,
        1200,
      ),
      y: clamp(
        options.y ?? this.player.y + Math.sin(angle) * radius,
        -1200,
        1200,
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
          : 58 + this.random() * 24 + region * 3,
      damage: boss
        ? (100 + s * 32) * (1 + region * 0.25)
        : elite
          ? (25 + s * 4) * (1 + region * 0.3)
          : (8 + s * 0.65) * (1 + region * 0.5),
      cooldown: 0.8 + this.random(),
      windup: 0,
      flash: 0,
      slow: 0,
      phase: 1,
      abilityClock: boss ? 2.5 : elite ? 4 : 2 + this.random(),
      goalId: options.goalId || null,
    };
    this.enemies.push(e);
    return e;
  }
  nearest(max = 450, point = this.player) {
    let best = null,
      dist = max;
    for (const e of this.enemies)
      if (e.hp > 0) {
        const d = range(e, point);
        if (d < dist) {
          best = e;
          dist = d;
        }
      }
    return best;
  }
  aim() {
    const e = this.nearest(460);
    return e
      ? Math.atan2(e.y - this.player.y, e.x - this.player.x)
      : this.facing;
  }
  burst(x, y, color, count = 9, force = 1) {
    for (let i = 0; i < count; i++) {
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
    this.effects.push({
      type,
      x,
      y,
      life: 0.45,
      max: 0.45,
      color: this.cls.color,
      ...options,
    });
  }
  floating(text, x, y, color = "#fff5d0", large = false) {
    this.texts.push({
      text: String(text),
      x,
      y,
      z: 40,
      life: 0.9,
      max: 0.9,
      color,
      large,
      dx: (this.random() - 0.5) * 20,
    });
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
    const target = this.nearest(this.profile.classId === "spear" ? 240 : 420);
    if (!target) return;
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
      this.lineDamage(this.player, angle, 225, 41, this.stats.atk * 1.15);
    } else
      this.shoot(angle, {
        damage: this.stats.atk,
        kind: this.profile.classId === "thunder" ? "orb" : "sword",
        pierce: this.profile.classId === "thunder" ? 1 : 4,
        speed: this.profile.classId === "thunder" ? 480 : 680,
      });
    this.emit("swing", { style: this.profile.classId });
  }
  lineDamage(origin, angle, length, width, damage) {
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    for (const e of this.enemies) {
      const x = e.x - origin.x,
        y = e.y - origin.y,
        forward = x * dx + y * dy,
        side = Math.abs(x * dy - y * dx);
      if (forward > -25 && forward < length && side < width + e.radius)
        this.hitEnemy(e, damage, { angle });
    }
  }
  radialDamage(x, y, r, damage, slow = 0) {
    for (const e of this.enemies)
      if (range(e, { x, y }) < r + e.radius) {
        this.hitEnemy(e, damage);
        e.slow = Math.max(e.slow, slow);
      }
  }
  cast(index) {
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
    this.cooldowns[index] = skill.cd * (1 - this.stats.haste * 0.3);
    this.attackAnim = 0.55;
    this.facing = angle;
    this.lastAttackKind = "skill";
    this.floating(skill.name, p.x, p.y - 28, this.cls.color, true);
    this.emit("skill", { style: this.profile.classId, index });
    this.shake = 0.13;
    if (skill.id === "cleave")
      for (const a of [-0.33, 0, 0.33])
        this.shoot(angle + a, {
          damage,
          width: 29,
          speed: 780,
          life: 0.85,
          pierce: 18,
          boosted: true,
        });
    if (skill.id === "orbit")
      this.areas.push({
        kind: "orbit",
        x: p.x,
        y: p.y,
        r: 140,
        life: 7,
        max: 7,
        clock: 0,
        damage,
        follow: true,
      });
    if (skill.id === "meteor")
      for (let i = 0; i < 3; i++)
        this.areas.push({
          kind: "meteor",
          x: target.x + (i - 1) * 87,
          y: target.y + (i % 2) * 60,
          r: 105,
          life: 1.1 + i * 0.3,
          max: 1.1 + i * 0.3,
          clock: 0.65 + i * 0.3,
          damage,
          once: true,
        });
    if (skill.id === "chain") {
      let from = p;
      const hit = new Set();
      for (let i = 0; i < 8; i++) {
        const next = this.enemies
          .filter(
            (e) =>
              e.hp > 0 && !hit.has(e.id) && range(e, from) < (i ? 250 : 440),
          )
          .sort((a, b) => range(a, from) - range(b, from))[0];
        if (!next) break;
        this.effect("lightning", from.x, from.y, {
          tx: next.x,
          ty: next.y,
          life: 0.5,
          max: 0.5,
        });
        this.hitEnemy(next, damage);
        next.slow = 2;
        hit.add(next.id);
        from = next;
      }
    }
    if (skill.id === "storm")
      this.areas.push({
        kind: "storm",
        x: target.x,
        y: target.y,
        r: 170,
        life: 6,
        max: 6,
        clock: 0,
        damage,
      });
    if (skill.id === "judgment")
      for (let i = 0; i < 9; i++) {
        const next =
          this.enemies[
            Math.floor(this.random() * Math.max(1, this.enemies.length))
          ] || target;
        this.areas.push({
          kind: "judgment",
          x: next.x,
          y: next.y,
          r: 85,
          life: 0.6 + i * 0.14,
          max: 0.6 + i * 0.14,
          clock: 0.22 + i * 0.14,
          damage,
          once: true,
        });
      }
    if (skill.id === "thrust") {
      const start = { x: p.x, y: p.y };
      this.lineDamage(start, angle, 360, 58, damage);
      this.effect("thrust", p.x, p.y, { angle, r: 350, life: 0.4, max: 0.4 });
      for (let i = 0; i < 9; i++)
        moveBody(this.world, p, Math.cos(angle) * 20, Math.sin(angle) * 20);
      p.invincible = 0.45;
    }
    if (skill.id === "spin") {
      this.radialDamage(p.x, p.y, 205, damage, 1.5);
      this.effect("spin", p.x, p.y, { r: 210, life: 0.65, max: 0.65 });
      p.shield = Math.max(p.shield, this.stats.hp * 0.17);
    }
    if (skill.id === "dragon")
      for (let i = -1; i <= 1; i++)
        this.shoot(angle + i * 0.2, {
          damage,
          kind: "dragon",
          width: 48,
          life: 1.05,
          speed: 780,
          pierce: 40,
          boosted: true,
        });
    return true;
  }
  dodge() {
    if (!this.active || this.dodgeCooldown > 0) return false;
    if (this.player.stamina < 18) {
      this.notify("闪避需要 18 体力");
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
    this.player.stamina -= 18;
    this.player.invincible = 0.42;
    this.player.dodge = 0.25;
    this.player.dashX = Math.cos(angle);
    this.player.dashY = Math.sin(angle);
    this.dodgeCooldown = 1.3;
    this.effect("dash", this.player.x, this.player.y, {
      angle,
      life: 0.4,
      max: 0.4,
    });
    this.emit("dodge");
    return true;
  }
  usePotion() {
    if (!this.active || this.potionCooldown > 0) return false;
    if (!this.profile.potions) {
      this.notify("丹药用尽，宗门补给可购买");
      return false;
    }
    if (
      this.player.hp >= this.stats.hp &&
      this.player.stamina >= this.stats.stamina
    ) {
      this.notify("气血与体力已满");
      return false;
    }
    this.profile.potions--;
    this.player.hp = Math.min(
      this.stats.hp,
      this.player.hp + this.stats.hp * 0.48,
    );
    this.player.stamina = Math.min(
      this.stats.stamina,
      this.player.stamina + 25,
    );
    this.potionCooldown = 5;
    this.effect("heal", this.player.x, this.player.y, {
      color: "#a8f2ba",
      r: 80,
      life: 1,
      max: 1,
    });
    this.floating("回春", this.player.x, this.player.y, "#b7ffbd");
    this.emit("heal");
    this.saveNow();
    return true;
  }
  hitEnemy(e, raw, { angle = null } = {}) {
    if (e.hp <= 0) return;
    const crit = this.random() < this.stats.crit,
      damage = Math.max(
        1,
        Math.round(raw * (crit ? 1.75 : 1) * (0.94 + this.random() * 0.12)),
      );
    e.hp -= damage;
    e.flash = 0.13;
    this.combatTimer = 5;
    if (!e.boss) {
      const a = angle ?? Math.atan2(e.y - this.player.y, e.x - this.player.x);
      e.x += Math.cos(a) * (e.elite ? 3 : 9);
      e.y += Math.sin(a) * (e.elite ? 3 : 9);
    }
    this.floating(
      `${crit ? "暴 " : ""}${damage}`,
      e.x,
      e.y,
      crit ? "#ffdb8f" : "#f8f0d2",
      crit,
    );
    this.burst(e.x, e.y, crit ? "#ffd791" : this.cls.color, crit ? 7 : 4);
    if (this.stats.leech)
      this.player.hp = Math.min(
        this.stats.hp,
        this.player.hp + damage * this.stats.leech,
      );
    if (crit) {
      this.hitstop = 0.025;
      this.shake = Math.max(this.shake, 0.055);
    }
    this.emit("impact", { crit });
    if (e.hp <= 0) this.kill(e);
  }
  hurt(amount, point = this.player) {
    if (this.mode !== "playing" || this.player.invincible > 0 || this.inCamp)
      return;
    let damage = Math.max(
      1,
      Math.round((amount * 100) / (100 + this.stats.def * 2)),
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
    if (damage) this.floating(`−${damage}`, point.x, point.y, "#ffa59a", true);
    this.emit("hurt");
    if (this.player.hp <= 0) {
      this.player.hp = 0;
      this.profile.stats.deaths++;
      this.mode = "dead";
      this.notify("暂归山门，已拾取物品全部保留");
      this.saveNow();
    }
  }
  kill(e) {
    e.hp = 0;
    this.combo++;
    this.comboClock = 2;
    this.maxCombo = Math.max(this.combo, this.maxCombo);
    this.profile.stats.kills++;
    this.mission.kills++;
    this.profile.coins += 1 + Math.floor(this.random() * 3) + this.stage.region;
    this.profile.cultivation += e.boss ? 180 : e.elite ? 20 : 1;
    if (e.elite) {
      this.profile.stats.eliteKills++;
      this.mission.elites++;
      if (e.goalId) {
        const o = this.world.objects.find((o) => o.id === e.goalId);
        if (o?.type === "elite") o.done = true;
      }
    }
    if (e.boss) {
      this.profile.stats.bossKills++;
      this.drop(e.x, e.y, "essence", { amount: 2 + this.stage.region });
      this.mission.progress = 1;
      this.emit("bossDown");
      this.shake = 0.5;
    }
    this.corpses.push({ ...e, life: 0.42 });
    this.burst(
      e.x,
      e.y,
      e.boss ? "#ffdf9d" : "#9dd3b9",
      e.boss ? 45 : 10,
      e.boss ? 2 : 1,
    );
    const roll = this.random();
    if (e.boss || e.elite || roll < 0.145) {
      const item = makeItem(this.profile, this.random, this.stageId, {
        boss: e.boss || e.elite,
      });
      this.drop(e.x, e.y, "item", { item });
      if (e.boss)
        for (let i = 0; i < 2; i++)
          this.drop(e.x + (i * 2 - 1) * 40, e.y + 25, "item", {
            item: makeItem(this.profile, this.random, this.stageId, {
              boss: true,
            }),
          });
    }
    if (e.elite || this.random() < 0.17)
      this.drop(e.x + 16, e.y + 10, "ore", { amount: e.elite ? 3 : 1 });
    if (e.boss || this.random() < 0.025) {
      const type = Object.keys(GEM_TYPES)[Math.floor(this.random() * 4)];
      this.drop(e.x - 15, e.y, "gem", {
        key: `${type}:${1 + (e.boss ? Math.min(3, Math.floor(this.stage.region / 2)) : 0)}`,
        amount: 1,
      });
    }
    if (e.boss || this.random() < (e.elite ? 0.12 : 0.008))
      this.drop(e.x, e.y + 20, "potion", { amount: e.boss ? 2 : 1 });
    if (e.elite && this.random() < 0.4)
      this.drop(e.x - 20, e.y + 20, "essence", { amount: 1 });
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
  pickup(drop) {
    if (!this.drops.includes(drop)) return false;
    const p = this.profile;
    if (drop.kind === "item") {
      if (p.inventory.length >= 120) {
        if (!this.bagNotice || this.visualTime - this.bagNotice > 4) {
          this.notify("行囊已满，请分解或合成装备");
          this.bagNotice = this.visualTime;
        }
        return false;
      }
      p.inventory.push(drop.item);
      p.stats.loot++;
      const current = p.inventory.find(
        (i) => i.uid === p.equipped[drop.item.slot],
      );
      const better = !current || itemPower(drop.item) > itemPower(current);
      if (drop.item.tier >= 2 || better)
        this.notify(
          `${QUALITY[drop.item.tier].name} · ${drop.item.name}${better ? "  ↑可提升" : ""}`,
          QUALITY[drop.item.tier].color,
        );
      this.floating(
        drop.item.name,
        drop.x,
        drop.y,
        QUALITY[drop.item.tier].color,
      );
      this.emit("loot", { tier: drop.item.tier });
    } else if (drop.kind === "ore") p.ore += drop.amount;
    else if (drop.kind === "essence") {
      p.essence += drop.amount;
      this.notify(`灵脉核心 +${drop.amount}`);
    } else if (drop.kind === "potion") p.potions += drop.amount;
    else if (drop.kind === "gem") {
      p.gems[drop.key] = (p.gems[drop.key] || 0) + drop.amount;
      this.notify(`获得 ${GEM_TYPES[drop.key.split(":")[0]]?.name || "灵晶"}`);
    }
    this.drops.splice(this.drops.indexOf(drop), 1);
    return true;
  }
  collectNearby(all = false) {
    for (const d of [...this.drops])
      if (
        d.age > 0.25 &&
        (all || range(d, this.player) < (d.kind === "item" ? 68 : 95))
      )
        this.pickup(d);
  }
  transact(action, ...args) {
    const actions = {
      forge: forgeEquipment,
      merge: mergeEquipment,
      socket: socketEquipment,
      unsocket: unsocketEquipment,
      gemMerge: mergeGem,
      salvage: salvageEquipment,
      breakthrough,
      train: trainSkill,
      achievement: claimAchievement,
    };
    if (!actions[action] || !this.profile) return { error: "操作无效" };
    const before = this.stats.power,
      result = actions[action](this.profile, ...args);
    if (result.error) this.notify(result.error, "#ffc4a2");
    else {
      this.refreshStats(action === "breakthrough");
      this.emit("craft");
      this.notify(
        action === "breakthrough"
          ? `破境成功 · ${REALMS[this.profile.realm]}`
          : `已完成${this.stats.power > before ? ` · 武力 +${this.stats.power - before}` : ""}`,
      );
      this.saveNow();
    }
    return result;
  }
  equip(uid) {
    const item = this.profile.inventory.find((i) => i.uid === uid);
    if (!item) return false;
    const before = this.stats.power;
    this.profile.equipped[item.slot] = uid;
    this.refreshStats();
    this.notify(
      `已佩戴 ${item.name} · 武力 ${this.stats.power >= before ? "+" : ""}${this.stats.power - before}`,
    );
    this.emit("equip");
    this.saveNow();
    return true;
  }
  equipBest() {
    let changes = 0;
    const before = this.stats.power;
    for (const slot of SLOTS) {
      const best = this.profile.inventory
          .filter((i) => i.slot === slot)
          .sort((a, b) => itemPower(b) - itemPower(a))[0],
        current = this.profile.inventory.find(
          (i) => i.uid === this.profile.equipped[slot],
        );
      if (best && (!current || itemPower(best) > itemPower(current))) {
        this.profile.equipped[slot] = best.uid;
        changes++;
      }
    }
    this.refreshStats();
    this.notify(
      changes
        ? `一键穿戴 · 武力 +${this.stats.power - before}`
        : "当前已是最优穿戴",
    );
    this.saveNow();
    return changes;
  }
  changeClass(id) {
    if (!CLASSES.some((c) => c.id === id)) return false;
    if (!this.inCamp) {
      this.notify("转修请先返回宗门");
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
  buyPotion() {
    if (this.profile.coins < 80) {
      this.notify("三枚回春丹需要 80 灵石");
      return false;
    }
    this.profile.coins -= 80;
    this.profile.potions += 3;
    this.notify("购得回春丹 ×3");
    this.saveNow();
    return true;
  }
  claimVictory() {
    if (!this.mission.finished || this.mission.claimed) return false;
    const p = this.profile,
      first = !p.completed.includes(this.stageId),
      reward = this.stage;
    this.collectNearby(true);
    p.coins += Math.round(reward.coins * (first ? 1 : 0.45));
    p.ore += Math.round(reward.ore * (first ? 1 : 0.5));
    p.cultivation += Math.round(reward.xp * (first ? 1 : 0.5));
    if (first) {
      p.completed.push(this.stageId);
      p.unlocked = Math.min(47, Math.max(p.unlocked, this.stageId + 1));
      p.stats.clears = p.completed.length;
      const gift = makeItem(p, this.random, this.stageId, {
        tier:
          this.stage.type === "boss"
            ? Math.min(5, 2 + Math.floor(this.stage.region / 2))
            : Math.min(3, 1 + Math.floor(this.stage.region / 2)),
        slot:
          this.stage.index % 2 === 0
            ? "weapon"
            : SLOTS[(this.stage.index + 1) % SLOTS.length],
      });
      if (p.inventory.length < 120) p.inventory.push(gift);
      else this.drop(this.player.x, this.player.y, "item", { item: gift });
      if (this.stage.type === "boss") {
        p.essence += 2;
        p.gems[`ruby:${1 + Math.floor(this.stage.region / 2)}`] =
          (p.gems[`ruby:${1 + Math.floor(this.stage.region / 2)}`] || 0) + 1;
      }
    }
    this.mission.claimed = true;
    this.saveNow();
    return true;
  }
  nextStage() {
    this.claimVictory();
    this.collectNearby(true);
    if (
      this.drops.some((d) => d.kind === "item") &&
      this.profile.inventory.length >= 120
    ) {
      this.notify("行囊已满，先清理装备，再离开此境");
      return false;
    }
    return this.enter(Math.min(47, this.stageId + 1));
  }
  returnCamp() {
    if (this.mission?.finished) {
      this.claimVictory();
      this.collectNearby(true);
      if (
        this.drops.some((d) => d.kind === "item") &&
        this.profile.inventory.length >= 120
      ) {
        this.notify("请先整理行囊，遗留灵器还未收取");
        return false;
      }
    }
    return this.enter(this.profile.stage || 0, { camp: true });
  }
  objective() {
    if (this.inCamp)
      return {
        title: "云岚宗 · 整装再启",
        detail: "灵泉休息 · 工坊锻造 · 传送阵历练",
        ratio: 0,
        target: this.world.objects.find((o) => o.type === "portal"),
      };
    const m = this.mission,
      s = this.stage;
    if (m.finished)
      return {
        title: "此境已清 · 可领取历练奖励",
        detail: "打开历练捷报，或继续拾取遗留掉落",
        ratio: 1,
      };
    if (s.type === "hunt")
      return {
        title: "巡山除祟",
        detail: `斩妖 ${Math.min(m.kills, s.target)} / ${s.target} · 移动靠近光柱拾取装备`,
        ratio: m.kills / s.target,
      };
    if (s.type === "survive")
      return {
        title: "百妖围境",
        detail: `坚守 ${Math.floor(m.time)} / ${s.target} 息`,
        ratio: m.time / s.target,
      };
    if (s.type === "escort") {
      const o = this.world.objects[0];
      return {
        title: "护送灵舟",
        detail: `靠近灵舟护送 · 灵舟气血 ${Math.ceil((o.hp / o.maxHP) * 100)}%`,
        ratio: o.waypoint / ESCORT_ROUTE.length,
        target: o,
      };
    }
    if (s.type === "boss") {
      const boss = this.enemies.find((e) => e.boss);
      return {
        title: boss ? this.region.boss : "灵脉决战",
        detail: boss ? this.region.bossTip : "沿北方古道前行，寻找灵脉守卫",
        ratio: boss ? 1 - boss.hp / boss.maxHP : 0,
        target: boss || this.world.objects[0],
      };
    }
    const done = this.world.objects.filter((o) => o.done).length,
      target = this.world.objects
        .filter((o) => !o.done)
        .sort((a, b) => range(a, this.player) - range(b, this.player))[0];
    const verbs = {
      altar: "净化灵灯",
      cache: "开启古匣",
      elite: "斩除领主",
      rift: "封印裂隙",
    };
    return {
      title: verbs[s.type],
      detail: `${done} / ${s.target} 处 · ${s.type === "altar" ? "靠近灵灯驻守净化" : s.type === "elite" ? "按地图标记寻找领主" : "清除守卫后靠近目标"}`,
      ratio: done / s.target,
      target,
    };
  }
  completeMission() {
    if (this.mission.finished || this.inCamp) return;
    this.mission.finished = true;
    this.mode = "victory";
    this.emit("victory");
    this.notify("历练完成 · 装备与成长已保存");
    this.saveNow();
  }
  updateMission(dt) {
    if (this.inCamp || this.mission.finished) return;
    const s = this.stage,
      m = this.mission,
      p = this.player;
    m.time += dt;
    if (
      (s.type === "hunt" && m.kills >= s.target) ||
      (s.type === "survive" && m.time >= s.target) ||
      (s.type === "boss" && m.progress >= 1)
    ) {
      this.completeMission();
      return;
    }
    for (const o of this.world.objects) {
      if (o.done) continue;
      const d = range(p, o);
      if (o.type === "bossGate" && d < 320 && !this.bossSpawned) {
        o.done = true;
        this.bossSpawned = true;
        this.spawn({ boss: true, x: 0, y: -760 });
        this.notify(`${this.region.boss} · 红圈为敌方攻击预警`, "#ffd0a6");
        this.emit("scene", { music: "boss" });
      }
      if (
        ["cache", "rift", "elite"].includes(o.type) &&
        d < 320 &&
        !o.activated
      ) {
        o.activated = true;
        o.waves = 1;
        o.waveClock = 6;
        o.channelClock = 6;
        if (o.type === "elite")
          this.spawn({ elite: true, x: o.x, y: o.y - 50, goalId: o.id });
        else
          for (let i = 0; i < 4; i++)
            this.spawn({
              x: o.x + Math.cos((i * TAU) / 4) * 85,
              y: o.y + Math.sin((i * TAU) / 4) * 85,
              elite: o.type === "rift" && i === 0,
              goalId: o.id,
            });
      }
      if (o.type === "cache" && o.activated && o.waves < 4) {
        o.waveClock -= dt;
        if (o.waveClock <= 0) {
          o.waveClock = 6;
          o.waves++;
          for (let i = 0; i < 3; i++)
            this.spawn({
              x: o.x + (i - 1) * 80,
              y: o.y - 110,
              goalId: o.id,
              elite: o.waves === 4 && i === 1,
            });
        }
      }
      if (o.type === "altar" && d < 105) {
        const blocked =
          this.enemies.filter((e) => e.hp > 0 && range(e, o) < 100).length >= 3;
        if (!blocked) o.progress = Math.min(24, o.progress + dt);
        if (o.progress >= 24) {
          o.done = true;
          this.effect("seal", o.x, o.y, { r: 130, life: 1.5, max: 1.5 });
          this.notify("灵灯已净化，寻找下一盏");
          this.profile.cultivation += 25;
        }
      }
      if (
        ["cache", "rift"].includes(o.type) &&
        o.activated &&
        (o.type !== "cache" || o.waves >= 4) &&
        d < 88 &&
        !this.enemies.some((e) => e.hp > 0 && e.goalId === o.id)
      ) {
        o.progress += dt;
        if (o.type === "rift") {
          o.channelClock -= dt;
          if (o.channelClock <= 0) {
            o.channelClock = 6;
            for (let i = 0; i < 2; i++)
              this.spawn({
                x: o.x + (i ? 85 : -85),
                y: o.y - 90,
                goalId: o.id,
              });
          }
        }
        if (o.progress > (o.type === "rift" ? 16 : 1.5)) {
          o.done = true;
          this.profile.coins += 45 + this.stageId * 3;
          this.drop(o.x, o.y, "item", {
            item: makeItem(this.profile, this.random, this.stageId, {
              boss: true,
            }),
          });
          this.drop(o.x + 25, o.y, "ore", { amount: 4 });
          this.effect("seal", o.x, o.y, { r: 95, life: 1, max: 1 });
          this.notify(
            o.type === "cache" ? "古匣开启 · 走近光柱拾取" : "裂隙已封印",
          );
        }
      }
      if (o.type === "escort") {
        const route = ESCORT_ROUTE,
          dest = route[o.waypoint];
        if (dest && d < 195) {
          const dist = range(o, dest);
          if (dist < 10) o.waypoint++;
          else {
            o.x += ((dest.x - o.x) / dist) * dt * 59;
            o.y += ((dest.y - o.y) / dist) * dt * 59;
          }
        }
        for (const e of this.enemies)
          if (e.hp > 0 && range(e, o) < 45 && e.cooldown <= 0) {
            o.hp -= e.damage * 1.2;
            e.cooldown = 1.5;
            this.effect("hit", o.x, o.y, { color: "#ffb296", r: 30 });
          }
        if (o.hp <= 0) {
          this.mode = "dead";
          this.notify("灵舟失守，可整装后重试");
          this.saveNow();
        }
        if (o.waypoint >= route.length) {
          o.done = true;
          this.completeMission();
        }
      }
    }
    if (
      ["altar", "cache", "elite", "rift"].includes(s.type) &&
      this.world.objects.every((o) => o.done)
    )
      this.completeMission();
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
      phase = e.phase;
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
        });
      }
    }
    if (region === 3) {
      const a = Math.atan2(p.y - e.y, p.x - e.x);
      this.hazard(e.x, e.y, 500, 0.9, e.damage * 1.8, "charge", 0.35, {
        angle: a,
      });
      for (let i = 0; i < 3; i++)
        this.hazard(p.x + (i - 1) * 115, p.y, 60, 1.7, e.damage, "fire", 3);
    }
    if (region === 5) {
      this.hazard(p.x, p.y, 190, 1.1, e.damage * 0.8, "vortex", 5);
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
        });
    }
    if (phase === 2)
      for (let i = 0; i < 2; i++)
        this.spawn({ x: e.x + (i ? 80 : -80), y: e.y + 75 });
  }
  updateEnemies(dt) {
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      e.flash = Math.max(0, e.flash - dt);
      e.slow = Math.max(0, e.slow - dt);
      e.cooldown -= dt;
      e.abilityClock -= dt;
      e.windup = Math.max(0, e.windup - dt);
      if (e.boss && e.hp < e.maxHP * 0.5 && e.phase === 1) {
        e.phase = 2;
        this.notify(`${this.region.boss} · 灵力激荡`, "#ffb692");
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
        e.abilityClock = 4.2;
        this.hazard(this.player.x, this.player.y, 67, 1, e.damage * 1.5);
        e.windup = 0.65;
      }
      const dist = Math.max(1, range(e, this.player)),
        angle = Math.atan2(this.player.y - e.y, this.player.x - e.x);
      e.facing = angle;
      if (e.skin === 3 && !e.boss && !e.elite && dist < 340) {
        if (e.abilityClock <= 0) {
          e.abilityClock = 3.2;
          this.projectiles.push({
            id: ++this.entityId,
            x: e.x,
            y: e.y,
            angle,
            speed: 155,
            life: 3,
            owner: "enemy",
            kind: "orb",
            width: 12,
            damage: e.damage * 1.6,
          });
        }
        if (dist > 235) {
          e.x += Math.cos(angle) * e.speed * dt;
          e.y += Math.sin(angle) * e.speed * dt;
        }
      } else if (dist > e.radius + 18 && e.windup <= 0) {
        const speed = e.speed * (e.slow > 0 ? 0.45 : 1);
        e.x += Math.cos(angle) * speed * dt;
        e.y += Math.sin(angle) * speed * dt;
      } else if (dist <= e.radius + 27 && e.cooldown <= 0 && e.windup <= 0) {
        e.cooldown = e.boss ? 1.1 : 1.55;
        e.windup = 0.3;
        this.hazard(
          e.x + Math.cos(angle) * 24,
          e.y + Math.sin(angle) * 24,
          e.boss ? 76 : 43,
          0.3,
          e.damage,
        );
      }
      // A light separation keeps a crowd readable without expensive world physics.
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
            e.x += ((e.x - other.x) / d) * f;
            e.y += ((e.y - other.y) / d) * f;
          }
        }
    }
    this.enemies = this.enemies.filter((e) => e.hp > 0);
  }
  updateProjectiles(dt) {
    for (const shot of this.projectiles) {
      shot.life -= dt;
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
      for (const e of this.enemies) {
        if (e.hp <= 0 || shot.hits.includes(e.id)) continue;
        const vx = shot.x - from.x,
          vy = shot.y - from.y,
          t = clamp(
            ((e.x - from.x) * vx + (e.y - from.y) * vy) /
              (vx * vx + vy * vy || 1),
            0,
            1,
          );
        if (
          Math.hypot(e.x - from.x - vx * t, e.y - from.y - vy * t) <
          e.radius + shot.width
        ) {
          this.hitEnemy(e, shot.damage, { angle: shot.angle });
          shot.hits.push(e.id);
          if (shot.hits.length >= shot.pierce) {
            shot.life = 0;
            break;
          }
          if (shot.kind === "orb") {
            const next = this.enemies.find(
              (n) => n.hp > 0 && n.id !== e.id && range(n, e) < 160,
            );
            if (next) {
              this.effect("lightning", e.x, e.y, {
                tx: next.x,
                ty: next.y,
                life: 0.22,
                max: 0.22,
              });
              this.hitEnemy(next, shot.damage * 0.6);
            }
          }
        }
      }
    }
    this.projectiles = this.projectiles.filter((s) => s.life > 0);
  }
  updateAreas(dt) {
    for (const a of this.areas) {
      a.life -= dt;
      a.clock -= dt;
      if (a.follow) {
        a.x = this.player.x;
        a.y = this.player.y;
      }
      if (a.clock <= 0 && !a.done) {
        this.radialDamage(a.x, a.y, a.r, a.damage, a.kind === "storm" ? 1 : 0);
        a.clock = a.kind === "orbit" ? 0.52 : 0.65;
        if (a.once) {
          a.done = true;
          this.effect(a.kind, a.x, a.y, { r: a.r, life: 0.55, max: 0.55 });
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
    if (!this.active) return;
    this.profile.played += dt;
    this.autoSaveClock += dt;
    if (this.autoSaveClock >= 5) this.saveNow();
    this.shake = Math.max(0, this.shake - dt);
    this.flash = Math.max(0, this.flash - dt);
    this.attackAnim = Math.max(0, this.attackAnim - dt);
    this.combatTimer = Math.max(0, this.combatTimer - dt);
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      return;
    }
    const p = this.player;
    p.invincible = Math.max(0, p.invincible - dt);
    p.dodge = Math.max(0, p.dodge - dt);
    p.stamina = Math.min(this.stats.stamina, p.stamina + dt * this.stats.regen);
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    this.potionCooldown = Math.max(0, this.potionCooldown - dt);
    this.cooldowns = this.cooldowns.map((c) => Math.max(0, c - dt));
    let mx = this.move.x,
      my = this.move.y;
    if (!mx && !my && this.moveTarget) {
      const dist = range(p, this.moveTarget);
      if (dist > 9) {
        mx = (this.moveTarget.x - p.x) / dist;
        my = (this.moveTarget.y - p.y) / dist;
      } else this.moveTarget = null;
    }
    if (p.dodge > 0) {
      mx = p.dashX;
      my = p.dashY;
    }
    const moving = Math.hypot(mx, my) > 0.05;
    if (moving) {
      moveBody(
        this.world,
        p,
        mx * dt * (p.dodge > 0 ? 660 : this.stats.speed),
        my * dt * (p.dodge > 0 ? 660 : this.stats.speed),
      );
      p.step += dt * 9;
      if (this.attackAnim <= 0) this.facing = Math.atan2(my, mx);
    }
    this.camera.x += (p.x - this.camera.x) * Math.min(1, dt * 8);
    this.camera.y += (p.y - this.camera.y) * Math.min(1, dt * 8);
    if (this.inCamp) {
      p.hp = Math.min(this.stats.hp, p.hp + this.stats.hp * dt * 0.12);
      return;
    }
    this.attackClock -= dt;
    if (this.attackClock <= 0) {
      this.attackClock = 0.58 * (1 - this.stats.haste);
      this.autoAttack();
    }
    this.spawnClock -= dt;
    this.ambientClock -= dt;
    if (
      this.ambientClock <= 0 &&
      this.stage.region > 0 &&
      !this.mission.finished
    ) {
      this.ambientClock = 16;
      const kind = ["circle", "poison", "frost", "fire", "circle", "vortex"][
        this.stage.region
      ];
      this.hazard(p.x, p.y, 80, 1.8, 14 + this.stageId * 1.2, kind, 4);
    }
    if (
      this.spawnClock <= 0 &&
      this.enemies.length < 54 &&
      !this.mission.finished
    ) {
      this.spawnClock =
        this.stage.type === "boss" && this.bossSpawned
          ? 6
          : this.stage.type === "survive"
            ? 2.6
            : 3.1;
      const n =
        this.stage.type === "boss" && this.bossSpawned
          ? 2
          : 4 + Math.min(3, Math.floor(this.stage.region / 2));
      for (let i = 0; i < n; i++) this.spawn();
    }
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateAreas(dt);
    this.updateMission(dt);
    for (const d of this.drops) d.age += dt;
    if (this.profile.settings.pickup) this.collectNearby();
    for (const e of this.effects) e.life -= dt;
    this.effects = this.effects.filter((e) => e.life > 0);
    for (const a of this.corpses) a.life -= dt;
    this.corpses = this.corpses.filter((a) => a.life > 0);
    for (const t of this.texts) {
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
    if (this.comboClock <= 0) this.combo = 0;
  }
}
