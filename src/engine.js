import { distance, unproject } from "./space.js";
export const W = 432,
  H = 800;
export const RELICS = [
  {
    id: "split",
    name: "流岚剑穗",
    rarity: "上品",
    type: "剑诀",
    color: "#559e8f",
    effect: "单道剑气 → 三路贯穿",
    desc: "每次出剑额外释放两道分岚剑气，扫荡上下两翼。",
    icon: "sword",
  },
  {
    id: "thunder",
    name: "鸣霄雷珏",
    rarity: "极品",
    type: "雷法",
    color: "#9b82b5",
    effect: "御剑出招 → 雷光追击",
    desc: "每次出剑引出一束雷光，在最多五只妖灵间跳跃。",
    icon: "thunder",
  },
  {
    id: "return",
    name: "归潮剑匣",
    rarity: "极品",
    type: "剑诀",
    color: "#698eaf",
    effect: "飞剑过境 → 回斩追击",
    desc: "剑气到达远处后折返，再次收割沿途的妖灵。",
    icon: "sword",
  },
];
export const REALMS = ["炼气", "筑基", "结丹", "元婴", "化神"];
export function cleanSave(v) {
  v = v && typeof v === "object" ? v : {};
  const num = (n, max) =>
    Number.isFinite(n) ? Math.min(max, Math.max(0, Math.floor(n))) : 0;
  return {
    best: num(v.best, 99999),
    runs: num(v.runs, 99999),
    total: num(v.total, 9999999),
    sound: v.sound !== false,
    shake: v.shake !== false,
  };
}
export class Game {
  constructor(save = {}, random = Math.random) {
    this.save = cleanSave(save);
    this.random = random;
    this.mode = "home";
    this.time = 0;
    this.events = [];
    this.reset();
    this.mode = "home";
  }
  reset() {
    Object.assign(this, {
      elapsed: 0,
      hp: 100,
      kills: 0,
      combo: 0,
      bestCombo: 0,
      comboTimer: 0,
      energy: 0,
      realm: 0,
      enemies: [],
      waves: [],
      particles: [],
      texts: [],
      effects: [],
      drops: [],
      equipment: [],
      lootIndex: 0,
      pending: null,
      refined: 0,
      attackClock: 0.18,
      spawnClock: 0.7,
      id: 0,
      shot: 0,
      damage: 0,
      shake: 0,
      flash: 0,
      hitstop: 0,
      banner: "青崖境 · 妖气初起",
      bannerTime: 2.8,
      bossSpawned: false,
      bossSlain: false,
      settled: false,
      focus: null,
      focusTime: 0,
      slashes: 0,
      castCount: 0,
      damageBonus: 0,
      scroll: 0,
      facing: Math.PI / 4,
      attackAnim: 0,
      corpses: [],
    });
  }
  emit(type) {
    this.events.push(type);
    if (this.events.length > 80) this.events.shift();
  }
  start() {
    this.reset();
    this.mode = "playing";
    for (let i = 0; i < 12; i++) this.spawn(false, true);
    this.emit("start");
  }
  spawn(boss = false, initial = false) {
    const tough = !boss && this.elapsed > 28 && this.random() < 0.12,
      hp = boss ? 1000 : tough ? 65 : 22 + Math.floor(this.elapsed / 20) * 7,
      angle = boss ? -Math.PI / 2 : this.random() * Math.PI * 2,
      radius = initial ? 125 + this.random() * 110 : 270 + this.random() * 70;
    this.enemies.push({
      id: ++this.id,
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      r: boss ? 39 : tough ? 23 : 14 + this.random() * 5,
      hp,
      maxHP: hp,
      speed: boss ? 24 : tough ? 21 : 22 + this.random() * 14,
      skin: this.random() < 0.36 ? 5 : 4,
      phase: this.random() * 6.28,
      boss,
      tough,
      dead: false,
      flash: 0,
      attack: 1,
      age: initial ? 1 : 0,
    });
  }
  has(id) {
    return this.equipment.includes(id);
  }
  burst(x, y, r, color = "#8ac8b4", count = 10) {
    this.effects.push({ type: "ring", x, y, r, life: 0.4, max: 0.4, color });
    for (let i = 0; i < count; i++) {
      const a = this.random() * 6.28,
        s = 35 + this.random() * 130;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.35 + this.random() * 0.3,
        max: 0.65,
        color,
        size: 2 + this.random() * 4,
      });
    }
  }
  hurt(e, n, kind = "sword") {
    if (e.dead) return;
    e.hp -= n;
    e.flash = 0.11;
    this.damage += n;
    if (e.boss || this.random() < 0.2)
      this.texts.push({
        x: e.x,
        y: e.y - 16,
        text: Math.round(n),
        color: kind === "thunder" ? "#e3c1ff" : "#fff0bb",
        life: 0.55,
        size: e.boss ? 20 : 15,
      });
    if (e.hp <= 0) {
      e.dead = true;
      this.corpses.push({ ...e, life: 0.32, max: 0.32 });
      this.kills++;
      this.combo++;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.comboTimer = 2.5;
      this.energy = Math.min(100, this.energy + (e.boss ? 15 : 1.45));
      this.burst(
        e.x,
        e.y,
        e.r + 5,
        e.boss ? "#d7a25c" : "#7e9e9d",
        e.boss ? 35 : 5,
      );
      this.emit(e.boss ? "bosskill" : "kill");
      if (this.random() < 0.35)
        this.drops.push({
          x: e.x,
          y: e.y,
          life: 1.1,
          color: this.random() < 0.16 ? "#d7ac69" : "#8ac7b3",
          size: 3 + this.random() * 3,
        });
      if (e.boss) {
        this.bossSlain = true;
        this.banner = "墨魇已斩 · 继续横扫";
        this.bannerTime = 3;
        this.energy = 100;
        this.shake = 0.45;
      }
    }
  }
  attack() {
    const targets = this.enemies.filter((e) => !e.dead);
    if (!targets.length) return;
    const target =
        this.focus && this.focusTime > 0
          ? this.focus
          : targets.reduce((a, b) => (distance(a) < distance(b) ? a : b)),
      baseAngle = Math.atan2(target.y, target.x),
      angles = this.has("split")
        ? [baseAngle - 0.24, baseAngle, baseAngle + 0.24]
        : [baseAngle];
    for (const angle of angles)
      this.waves.push({
        id: ++this.id,
        x: 0,
        y: 0,
        distance: 0,
        angle,
        speed: 470,
        life: 1.75,
        returning: false,
        hits: new Set(),
        radius: this.has("split") ? 64 : 86,
        damage: (35 + this.realm * 9) * (1 + this.damageBonus),
      });
    this.effects.push({
      type: "slash",
      x: 0,
      y: 0,
      angle: baseAngle,
      life: 0.26,
      max: 0.26,
      color: "#82c6b1",
    });
    this.slashes++;
    this.shot++;
    this.facing = baseAngle;
    this.attackAnim = 0.3;
    this.emit("slash");
    if (this.has("thunder")) {
      let from = { x: 0, y: 0 };
      for (const e of [...targets]
        .sort((a, b) => distance(a) - distance(b))
        .slice(0, 5)) {
        this.effects.push({
          type: "lightning",
          a: { x: from.x, y: from.y },
          b: { x: e.x, y: e.y },
          life: 0.25,
          max: 0.25,
          color: "#b099cf",
        });
        this.hurt(e, 29 + this.realm * 5, "thunder");
        from = e;
      }
      this.emit("thunder");
    }
  }
  takeLoot(equip) {
    if (this.mode !== "loot" || !this.pending) return false;
    if (equip) {
      this.equipment.push(this.pending.id);
      this.banner = `${this.pending.name} · 已佩戴`;
      this.emit("equip");
    } else {
      this.refined++;
      this.energy = Math.min(100, this.energy + 48);
      this.damageBonus += 0.18;
      this.banner = "炼化入体 · 剑意 +48";
      this.emit("refine");
    }
    this.bannerTime = 2.7;
    this.pending = null;
    this.mode = "playing";
    return true;
  }
  cast() {
    if (this.mode !== "playing" || this.energy < 100) return false;
    this.energy = 0;
    this.realm = Math.min(REALMS.length - 1, this.realm + 1);
    this.castCount++;
    this.effects.push({
      type: "ultimate",
      x: 0,
      y: 0,
      life: 1,
      max: 1,
      color: "#e0b16c",
    });
    for (const e of this.enemies) this.hurt(e, 210 + this.realm * 40, "burst");
    this.shake = this.save.shake ? 0.55 : 0;
    this.flash = 0.2;
    this.hitstop = 0.09;
    this.banner = `破境 · ${REALMS[this.realm]}`;
    this.bannerTime = 2.2;
    this.hp = Math.min(100, this.hp + 18);
    this.emit("cast");
    return true;
  }
  finish() {
    if (this.settled) return;
    this.settled = true;
    this.mode = "result";
    this.save.runs++;
    this.save.total += this.kills;
    this.save.best = Math.max(this.save.best, this.kills);
    this.emit("save");
  }
  pause() {
    if (this.mode === "playing") {
      this.mode = "paused";
      return true;
    }
    if (this.mode === "paused") {
      this.mode = "playing";
      return true;
    }
    return false;
  }
  focusAt(x, y) {
    if (this.mode === "playing" && y > 145 && y < 660) {
      this.focus = unproject(x, y);
      this.focusTime = 2;
      this.effects.push({
        type: "focus",
        x: this.focus.x,
        y: this.focus.y,
        r: 25,
        life: 0.5,
        max: 0.5,
        color: "#b18e62",
      });
    }
  }
  tick(delta) {
    const dt = Math.min(0.05, Math.max(0, delta));
    this.time += dt;
    if (this.mode !== "playing") return;
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      return;
    }
    this.elapsed += dt;
    this.scroll += dt * 15;
    this.bannerTime = Math.max(0, this.bannerTime - dt);
    this.shake = Math.max(0, this.shake - dt);
    this.flash = Math.max(0, this.flash - dt);
    this.focusTime -= dt;
    this.attackAnim = Math.max(0, this.attackAnim - dt);
    for (const e of this.corpses) e.life -= dt;
    this.corpses = this.corpses.filter((e) => e.life > 0).slice(-70);
    this.energy = Math.min(100, this.energy + dt * 1.8);
    this.comboTimer -= dt;
    if (this.comboTimer < 0) this.combo = 0;
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0).slice(-250);
    for (const t of this.texts) {
      t.life -= dt;
      t.y -= dt * 25;
    }
    this.texts = this.texts.filter((t) => t.life > 0).slice(-40);
    for (const f of this.effects) f.life -= dt;
    this.effects = this.effects.filter((f) => f.life > 0).slice(-60);
    for (const d of this.drops) {
      d.life -= dt;
      const t = Math.max(0, 1 - d.life / 0.8);
      d.x -= d.x * dt * (2 + t * 7);
      d.y -= d.y * dt * (2 + t * 7);
    }
    this.drops = this.drops.filter((d) => d.life > 0).slice(-100);
    this.spawnClock -= dt;
    if (this.spawnClock <= 0 && this.elapsed < 59) {
      for (let i = 0, n = 8 + Math.floor(this.elapsed / 13); i < n; i++)
        this.spawn();
      this.spawnClock = Math.max(0.7, 1.2 - this.elapsed * 0.005);
    }
    if (this.elapsed >= 44 && !this.bossSpawned) {
      this.bossSpawned = true;
      this.spawn(true);
      this.banner = "墨魇现身 · 破境可斩群妖";
      this.bannerTime = 3;
      this.emit("boss");
    }
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.flash = Math.max(0, e.flash - dt);
      e.phase += dt * 3;
      e.age += dt;
      const range = distance(e);
      if (range > (e.boss ? 57 : 29)) {
        e.x -= (e.x / range) * e.speed * dt;
        e.y -= (e.y / range) * e.speed * dt;
      } else {
        e.attack -= dt;
        if (e.attack <= 0) {
          this.hp = Math.max(0, this.hp - (e.boss ? 12 : e.tough ? 4 : 2));
          e.attack = 1.4;
          this.shake = this.save.shake ? 0.12 : 0;
          this.emit("hit");
        }
      }
    }
    this.attackClock -= dt;
    if (this.attackClock <= 0) {
      this.attack();
      this.attackClock = 0.48 - Math.min(0.13, this.realm * 0.035);
    }
    for (const s of this.waves) {
      s.life -= dt;
      s.x += Math.cos(s.angle) * s.speed * dt;
      s.y += Math.sin(s.angle) * s.speed * dt;
      s.distance += s.speed * dt;
      if (s.distance > 370 && this.has("return") && !s.returning) {
        s.returning = true;
        s.speed = -440;
        s.hits = new Set();
        s.life = 1.3;
      }
      for (const e of this.enemies)
        if (
          !e.dead &&
          !s.hits.has(e.id) &&
          Math.abs(
            (e.x - s.x) * Math.cos(s.angle) + (e.y - s.y) * Math.sin(s.angle),
          ) <
            e.r + 27 &&
          Math.abs(
            -(e.x - s.x) * Math.sin(s.angle) + (e.y - s.y) * Math.cos(s.angle),
          ) <
            s.radius + e.r
        ) {
          s.hits.add(e.id);
          this.hurt(e, s.damage);
        }
    }
    this.waves = this.waves.filter((s) => s.life > 0 && s.distance > -45);
    this.enemies = this.enemies.filter((e) => !e.dead);
    if (this.hp <= 0 || this.elapsed >= 60) {
      this.elapsed = Math.min(60, this.elapsed);
      this.finish();
      return;
    }
    const at = [8, 22, 37][this.lootIndex];
    if (at && this.elapsed >= at) {
      this.pending = RELICS[this.lootIndex++];
      this.mode = "loot";
      this.emit("loot");
    }
  }
}
