// Small common mixer: HTMLAudio and WeChat InnerAudioContext share this interface.
export class AudioMixer {
  constructor(create, settings, prefix = "./assets/") {
    this.create = create;
    this.settings = settings;
    this.prefix = prefix;
    this.track = "camp";
    this.playingTrack = "";
    this.music = null;
    this.pool = new Map();
    this.last = new Map();
    this.unlocked = false;
    this.hidden = false;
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
  suspend() {
    this.hidden = true;
    this.music?.pause();
    for (const audio of this.pool.values()) audio.pause();
  }
  resume() {
    this.hidden = false;
    this.sync();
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
    const key = {
      swing: "swing",
      impact: "impact",
      crunch: "crunch",
      packClear: "pack-clear",
      skill: Number.isInteger(event.index) ? "combo" : "skill",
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
    }[event.type];
    if (!key) return;
    const now = Date.now(),
      gap = key === "impact" ? 65 : key === "swing" ? 180 : key === "crunch" ? 95 : key === "pack-clear" ? 220 : 90;
    if (now - (this.last.get(key) || 0) < gap) return;
    this.last.set(key, now);
    const poolKey = `${key}:${key === "impact" ? Math.floor(now / 65) % 3 : 0}`;
    if (!this.pool.has(poolKey)) {
      const audio = this.create();
      audio.src = `${this.prefix}sfx-${key}.mp3`;
      audio.loop = false;
      audio.volume = key === "swing" ? 0.16 : key === "evolve" ? .55 : key === "upgrade" ? .42 : key === "combo" || key === "skill" ? 0.45 : 0.35;
      this.pool.set(poolKey, audio);
    }
    const audio = this.pool.get(poolKey);
    if (key === "crunch") audio.volume = Math.min(0.42, 0.19 + 0.03 * event.count);
    try {
      if (audio.seek) audio.seek(0);
      else audio.currentTime = 0;
    } catch {}
    this.safePlay(audio);
  }
}
