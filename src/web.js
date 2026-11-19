import { Game, W, H, RELICS, REALMS } from "./engine.js";
import { View } from "./render.js";
const KEY = "yunlan-sword-slice-v1";
let saved = {};
try {
  saved = JSON.parse(localStorage.getItem(KEY) || "{}");
} catch {}
const game = new Game(saved),
  canvas = document.querySelector("#game"),
  assets = { arena: new Image(), actors: new Image(), error: false };
for (const [key, source] of [
  ["arena", "arena.webp"],
  ["actors", "actors.png"],
]) {
  assets[key].onerror = () => {
    assets.error = true;
  };
  assets[key].src = `./assets/${source}`;
}
const view = new View(canvas, game, assets),
  status = document.querySelector("#game-status");
let ctxAudio,
  lastTone = 0;
function audio() {
  if (!ctxAudio) {
    try {
      ctxAudio = new (window.AudioContext || window.webkitAudioContext)();
    } catch {}
  }
  if (ctxAudio?.state === "suspended") ctxAudio.resume();
}
function tone(event) {
  if (!game.save.sound || !ctxAudio) return;
  const now = ctxAudio.currentTime;
  if (event === "kill" && now - lastTone < 0.12) return;
  if (
    ![
      "slash",
      "kill",
      "cast",
      "equip",
      "refine",
      "thunder",
      "bosskill",
    ].includes(event)
  )
    return;
  lastTone = now;
  const o = ctxAudio.createOscillator(),
    g = ctxAudio.createGain();
  o.connect(g);
  g.connect(ctxAudio.destination);
  o.type = event === "slash" ? "triangle" : "sine";
  let f = {
    slash: 430,
    kill: 840,
    cast: 180,
    equip: 740,
    refine: 570,
    thunder: 240,
    bosskill: 240,
  }[event];
  o.frequency.setValueAtTime(f, now);
  o.frequency.exponentialRampToValueAtTime(
    event === "cast" ? 750 : f * 0.6,
    now + 0.14,
  );
  g.gain.setValueAtTime(event === "cast" ? 0.07 : 0.015, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
  o.start(now);
  o.stop(now + 0.2);
}
function resize() {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = W * ratio;
  canvas.height = H * ratio;
  view.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}
resize();
window.addEventListener("resize", resize);
const point = (e) => {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) / r.width) * W,
    y: ((e.clientY - r.top) / r.height) * H,
  };
};
canvas.addEventListener("pointerdown", (e) => {
  audio();
  const p = point(e);
  view.click(p.x, p.y);
  canvas.focus({ preventScroll: true });
});
// A sustained touch is a game gesture, not a request to save the canvas image.
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointermove", (e) => {
  const p = point(e),
    hit = view.hit(p.x, p.y);
  view.hover = hit?.id || "";
  canvas.style.cursor = hit && !hit.disabled ? "pointer" : "default";
});
canvas.addEventListener("keydown", (e) => {
  if (["Space", "Enter", "KeyP", "Escape", "Digit1", "Digit2"].includes(e.code))
    e.preventDefault();
  audio();
  if (view.help) {
    if (e.code === "Escape" || e.code === "Enter") view.closeHelp();
    return;
  }
  if (e.code === "Space") game.cast();
  if (
    e.code === "Enter" &&
    view.ready() &&
    ["home", "result"].includes(game.mode)
  )
    game.start();
  if (e.code === "KeyP" || e.code === "Escape") game.pause();
  if (game.mode === "loot" && e.code === "Digit1") game.takeLoot(true);
  if (game.mode === "loot" && e.code === "Digit2") game.takeLoot(false);
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && game.mode === "playing") game.pause();
});
document.querySelectorAll("[data-guide]").forEach((el) =>
  el.addEventListener("click", () => {
    view.openHelp();
    canvas.focus({ preventScroll: true });
    canvas.scrollIntoView({ behavior: "smooth", block: "center" });
  }),
);
document.querySelectorAll("[data-start]").forEach((el) =>
  el.addEventListener("click", () => {
    audio();
    if (!view.ready()) return;
    game.start();
    canvas.focus();
    canvas.scrollIntoView({ behavior: "smooth", block: "center" });
  }),
);
const gearList = document.querySelector("#relic-list");
RELICS.forEach((r, i) => {
  const el = document.createElement("article");
  el.className = "relic-entry";
  el.style.setProperty("--relic", r.color);
  el.innerHTML = `<span class="relic-icon">${["剑", "雷", "匣"][i]}</span><div><strong>${r.name}</strong><p>${r.effect}</p></div><span class="relic-index">0${i + 1}</span>`;
  gearList.append(el);
});
let last = 0,
  uiClock = 0,
  previousMode = "";
function frame(now) {
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
  last = now;
  game.tick(dt);
  view.draw();
  for (const ev of game.events.splice(0)) {
    if (ev === "save") {
      try {
        localStorage.setItem(KEY, JSON.stringify(game.save));
      } catch {}
    }
    tone(ev);
  }
  uiClock += dt;
  if (uiClock > 0.2 || previousMode !== game.mode) {
    uiClock = 0;
    previousMode = game.mode;
    document.querySelector("#live-kills").textContent = game.kills;
    document.querySelector("#live-realm").textContent = REALMS[game.realm];
    document.querySelector("#live-relics").textContent =
      `${game.equipment.length} / 3`;
    document.querySelector("#best").textContent = game.save.best || "—";
    document.querySelector("#live-state").textContent = {
      home: "静候入山",
      playing: "正在历练",
      loot: "机缘已至",
      paused: "暂歇片刻",
      result: "历练结束",
    }[game.mode];
    status.textContent =
      game.mode === "home"
        ? "山门静候，点击入山试剑开始历练"
        : game.mode === "loot"
          ? `获得${game.pending.name}，按 1 佩戴，按 2 炼化`
          : game.mode === "result"
            ? `历练结束，斩妖${game.kills}只，破境${game.castCount}次`
            : `${Math.floor(game.elapsed)}息，斩妖${game.kills}只，剑意${Math.floor(game.energy)}，${REALMS[game.realm]}境`;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
