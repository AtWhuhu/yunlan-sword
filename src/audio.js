// 通用轻量混音器：Web HTMLAudio 与微信小游戏 InnerAudioContext 共用同一接口
export class AudioMixer {
  constructor(create, settings, prefix = "./assets/", clock = {}) {
    this.create = create;
    this.settings = settings;
    this.prefix = prefix;
    this.now = clock.now || (() => Date.now());
    this.schedule = clock.schedule || ((fn, ms) => setTimeout(fn, ms));
    this.cancel = clock.cancel || ((id) => clearTimeout(id));
    this.track = "camp";
    this.playingTrack = "";
    this.music = null;
    this.pool = new Map();
    this.last = new Map();
    this.unlocked = false;
    this.hidden = false;
    this.screamCursor = 0;
    this.screamNextAt = 0;
    this.screamTimers = new Set();
    this.lastScreamVariant = -1;
  }
  safePlay(audio) {
    try {
      const result = audio.play();
      if (result?.catch) result.catch(() => {});
    } catch {}
  }
  unlock() {
    this.unlocked = true;
    this.sync();
  }
  scene(track) {
    this.track = track;
    this.sync();
  }
  sync() {
    if (!this.create || !this.unlocked || this.hidden) return;
    const settings = this.settings();
    if (settings.music === false) {
      this.music?.pause();
      return;
    }
    if (!this.music) {
      this.music = this.create();
      this.music.loop = true;
      this.music.volume = 0.31;
    }
    if (this.playingTrack !== this.track) {
      this.music.pause();
      this.music.src = `${this.prefix}music-${this.track}.mp3`;
      this.playingTrack = this.track;
    }
    this.safePlay(this.music);
  }
  clearScreams() {
    for (const id of this.screamTimers) this.cancel(id);
    this.screamTimers.clear();
    this.screamNextAt = 0;
  }
  suspend() {
    this.hidden = true;
    this.clearScreams();
    this.music?.pause();
    for (const audio of this.pool.values()) audio.pause();
  }
  resume() {
    this.hidden = false;
    this.sync();
  }
  playScream(key, volume, poolSlots = 2) {
    if (!this.create || !this.unlocked || this.hidden || this.settings().sound === false)
      return;
    const slot = poolSlots > 1 ? this.screamCursor % poolSlots : 0;
    const poolKey = `${key}:${slot}`;
    if (!this.pool.has(poolKey)) {
      const audio = this.create();
      audio.src = `${this.prefix}sfx-${key}.mp3`;
      audio.loop = false;
      this.pool.set(poolKey, audio);
    }
    const audio = this.pool.get(poolKey);
    audio.volume = volume;
    try {
      if (audio.seek) audio.seek(0);
      else audio.currentTime = 0;
    } catch {}
    this.safePlay(audio);
  }
  handleEnemyDie(event) {
    if (!this.create || !this.unlocked || this.hidden || this.settings().sound === false)
      return;
    const now = this.now();
    if (event.boss || event.elite) {
      if (!event.boss && now - (this.last.get("die-boss") || 0) < 150) return;
      this.last.set("die-boss", now);
      this.screamCursor++;
      this.playScream("die-boss", event.boss ? 0.56 : 0.42, 2);
      return;
    }
    // Cycle through 5 bubble-pop/cloud-poof variants without repeating back-to-back.
    let variant = (this.screamCursor + (event.skin || 0)) % 5;
    if (variant === this.lastScreamVariant) variant = (variant + 1) % 5;
    this.lastScreamVariant = variant;
    this.screamCursor++;
    const key = `die-${variant + 1}`;
    const stagger = 48 + ((this.screamCursor * 23) % 36);
    if (now >= this.screamNextAt) {
      this.screamNextAt = now + stagger;
      this.playScream(key, 0.42, 2);
      return;
    }
    const delay = this.screamNextAt - now;
    if (delay > 360) return;
    this.screamNextAt += stagger;
    const vol = Math.max(0.24, 0.42 - Math.floor(delay / 85) * 0.04);
    let timerId = null;
    timerId = this.schedule(() => {
      this.screamTimers.delete(timerId);
      this.playScream(key, vol, 2);
    }, delay);
    this.screamTimers.add(timerId);
  }
  event(event) {
    if (event.type === "scene") {
      this.scene(event.music);
      return;
    }
    if (event.type === "settings") {
      this.sync();
      return;
    }
    if (
      !this.create ||
      !this.unlocked ||
      this.hidden ||
      this.settings().sound === false
    )
      return;
    if (event.type === "enemyDie") {
      this.handleEnemyDie(event);
      return;
    }
    const key = {
      swing: "swing",
      impact: event.crit ? "crit" : "impact",
      crunch: "crunch",
      packClear: "pack-clear",
      skill: Number.isInteger(event.index) ? "combo" : "skill",
      cast: "skill",
      upgrade: "upgrade",
      evolve: "evolve",
      loot: "loot",
      hurt: "hurt",
      craft: "craft",
      equip: "craft",
      victory: "victory",
      bossDown: "victory",
      heal: "heal",
      dodge: "dodge",
      parry: "parry",
      unleash: "breakthrough",
      fusion: "breakthrough",
      breakthrough: "breakthrough",
      boonOffer: "card",
      boonPick: "card",
      salvage: "coin",
      coin: "coin",
      gem: "gem",
      reward: "reward",
      enemyCast: "warn",
      defeat: "defeat",
      uiClick: "click",
      uiTab: "tab",
      uiPanel: "panel",
      uiError: "error",
    }[event.type];
    if (!key) return;
    const now = this.now(),
      gap = {
        impact: 55, crit: 65, swing: 170, crunch: 85, "pack-clear": 220,
        click: 45, tab: 60, panel: 80, error: 140, warn: 450,
        parry: 120, breakthrough: 200, reward: 160, defeat: 300,
      }[key] ?? 90;
    if (now - (this.last.get(key) || 0) < gap) return;
    this.last.set(key, now);
    const poolSlots = key === "impact" ? 3 : key === "crit" ? 2 : 1;
    const poolKey = `${key}:${poolSlots > 1 ? Math.floor(now / gap) % poolSlots : 0}`;
    if (!this.pool.has(poolKey)) {
      const audio = this.create();
      audio.src = `${this.prefix}sfx-${key}.mp3`;
      audio.loop = false;
      audio.volume = {
        swing: 0.18, click: 0.22, tab: 0.24, panel: 0.26, error: 0.28, warn: 0.28,
        coin: 0.34, gem: 0.40, impact: 0.42, crit: 0.48, card: 0.42, upgrade: 0.42, defeat: 0.44,
        combo: 0.45, skill: 0.45, reward: 0.46, parry: 0.48, evolve: 0.55, breakthrough: 0.55,
      }[key] ?? 0.36;
      this.pool.set(poolKey, audio);
    }
    const audio = this.pool.get(poolKey);
    if (key === "crunch") audio.volume = Math.min(0.48, 0.24 + 0.03 * event.count);
    try {
      if (audio.seek) audio.seek(0);
      else audio.currentTime = 0;
    } catch {}
    this.safePlay(audio);
  }
}
