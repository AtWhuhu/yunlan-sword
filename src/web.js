import { Game, W, H, REALMS } from "./engine.js";
import { View } from "./render.js";
import { AudioMixer } from "./audio.js";
import { createPortraitMotion } from "./portrait-motion.js";
import { cleanProfile } from "./profile.js";
import { bindImportPicker } from "./file-import.js";
const KEY = "yunlan-rpg-v3";
let saved = null,
  storageFailed = false;
try {
  saved = JSON.parse(localStorage.getItem(KEY) || "null");
} catch {
  storageFailed = true;
}
const game = new Game(saved),
  canvas = document.querySelector("#game"),
  assets = { error: false },
  sources = {
    actors: "cloudwake-actors.webp",
    heroes: "cloudwake-combat-heroes.webp",
    props: "cloudwake-props.webp",
    bosses: "bosses.png",
    terrain: "cloudwake-ground.webp",
    cloudwakeRooms: "cloudwake-rooms.webp",
    cloudwakeGrowth: "cloudwake-growth.png",
    cloudwakeGrowthOutlines: "cloudwake-growth-outlines.png",
    cloudwakeGems: "cloudwake-gems.png",
    cloudwakeGemOutlines: "cloudwake-gem-outlines.png",
    cloudwakeSkills: "cloudwake-skills.webp",
    cloudwakeSkillOutlines: "cloudwake-skill-outlines.png",
    cloudwakeSpells: "cloudwake-spells.png",
    cloudwakeHub: "cloudwake-hub.webp",
    cloudwakeIcons: "cloudwake-icons.png",
    cloudwakeIconOutlines: "cloudwake-icon-outlines.png",
    cloudwakeHeroes: "cloudwake-heroes.webp",
  };
assets.retry = () => {
  assets.error = false;
  for (const [key, source] of Object.entries(sources)) {
    if (assets[key]?.width > 0) continue;
    const img = new Image();
    img.onerror = () => (assets.error = true);
    img.src = `./assets/${source}`;
    assets[key] = img;
  }
};
assets.retry();
assets.portraitMotion=createPortraitMotion(()=>document.createElement("canvas"));
const view = new View(canvas, game, assets),
  audio = new AudioMixer(
    () => new Audio(),
    () => game.profile?.settings || {},
  );
function resize() {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const mobile=window.innerWidth<=700,width=canvas.getBoundingClientRect().width||W;
  view.viewportHeight=mobile?Math.max(H,Math.min(1200,window.innerHeight/width*W)):H;
  game.viewportHeight=view.viewportHeight;
  canvas.width = W * ratio;
  canvas.height = view.viewportHeight * ratio;
  canvas.style.aspectRatio=`${W}/${view.viewportHeight}`;
  view.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}
resize();
window.addEventListener("resize", resize);
const point = (event) => {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - r.left) / r.width) * W,
    y: ((event.clientY - r.top) / r.height) * view.viewportHeight,
  };
};
canvas.addEventListener("pointerdown", (event) => {
  view.touch =
    event.pointerType === "touch" || matchMedia("(pointer: coarse)").matches;
  event.preventDefault();
  audio.unlock();
  audio.resume();
  canvas.focus({ preventScroll: true });
  canvas.setPointerCapture?.(event.pointerId);
  const p = point(event);
  view.pointerDown(event.pointerId, p.x, p.y);
});
canvas.addEventListener("pointermove", (event) => {
  const p = point(event);
  view.pointerMove(event.pointerId, p.x, p.y);
  canvas.style.cursor = view.hover ? "pointer" : "default";
});
canvas.addEventListener("pointerup",event=>view.pointerUp(event.pointerId));
for (const name of ["pointercancel", "lostpointercapture"])
  canvas.addEventListener(name, (event) => view.pointerCancel(event.pointerId));
canvas.addEventListener("contextmenu", (event) => event.preventDefault());
const codes = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "KeyQ",
  "KeyE",
  "KeyF",
  "KeyR",
  "KeyI",
  "KeyM",
  "KeyC",
  "KeyB",
  "KeyP",
  "KeyH",
  "Space",
  "Enter",
  "Escape",
  "Digit1",
  "Digit2",
  "Digit3",
]);
window.addEventListener("keydown", (event) => {
  if (
    event.ctrlKey || event.metaKey || event.altKey ||
    !codes.has(event.code) ||
    ["INPUT", "TEXTAREA"].includes(event.target.tagName)
  )
    return;
  event.preventDefault();
  audio.unlock();
  audio.resume();
  view.key(event.code, true);
});
window.addEventListener("keyup", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (codes.has(event.code)) {
    event.preventDefault();
    view.key(event.code, false);
  }
});
function persist() {
  if (!game.profile) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(game.toSave()));
  } catch {
    if (!storageFailed) game.notify("无法写入本机存档，请导出进度", "#ffba9e");
    storageFailed = true;
  }
}
function blur() {
  view.releaseInputs();
  if (game.mode === "playing" && !game.paused) game.pause();
  persist();
}
window.addEventListener("blur", blur);
window.addEventListener("pagehide", persist);
window.addEventListener("beforeunload", persist);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    blur();
    audio.suspend();
  } else audio.resume();
});
document.querySelectorAll("[data-guide]").forEach((el) =>
  el.addEventListener("click", () => {
    view.openHelp();
    canvas.focus({ preventScroll: true });
  }),
);
const saveFile = document.querySelector("#save-file");
const importPicker = bindImportPicker(canvas, saveFile, () => game.events);
saveFile.addEventListener("change", async () => {
  const file = saveFile.files?.[0];
  saveFile.value = "";
  if (!file) return;
  if (file.size > 1024 * 1024) {
    game.notify("存档文件过大，请选择有效存档");
    return;
  }
  try {
    const profile = cleanProfile(JSON.parse(await file.text()));
    if (!profile) throw Error();
    view.confirm(
      "导入存档",
      `以${REALMS[profile.realm]}境${profile.classId === "sword" ? "剑" : profile.classId === "thunder" ? "雷" : "枪"}修替换本机进度，确认前可先取消并导出当前存档。`,
      () => {
        game.loadProfile(profile);
        view.close();
        audio.scene("camp");
        game.notify("存档导入成功，点击继续历练");
      },
    );
  } catch {
    game.notify("无法识别这个存档文件", "#ffc49f");
  }
});
function exportSave() {
  const data = JSON.stringify(game.toSave(), null, 2),
    blob = new Blob([data], { type: "application/json" }),
    url = URL.createObjectURL(blob),
    link = document.createElement("a");
  link.href = url;
  link.download = "云岚剑记-修行存档.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  game.notify("存档已导出，请妥善保存");
}
let last = 0,
  uiClock = 0,
  lastAnnouncement = "";
const status = document.querySelector("#game-status"),
  set = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
function frame(now) {
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
  last = now;
  game.update(dt);
  view.draw();
  for (const event of game.events.splice(0)) {
    if (event.type === "save") persist();
    else if (event.type === "export") exportSave();
    else if (event.type === "import") importPicker.request();
    audio.event(event);
  }
  uiClock += dt;
  if (uiClock > 0.3) {
    uiClock = 0;
    const p = game.profile;
    set("live-kills", p?.stats.kills || 0);
    set("live-realm", REALMS[p?.realm || 0]);
    set("live-power", game.stats?.power || "—");
    set("live-clears", `${p?.completed.length || 0} / 48`);
    set("live-bag", `${p?.inventory.length || 0} / 120`);
    set(
      "live-state",
      game.mode === "home"
        ? "静候入山"
        : game.paused || view.panel
          ? "整装备战"
          : game.inCamp
            ? "山门小憩"
            : game.mode === "victory"
              ? "此境已清"
              : game.mode === "dead"
                ? "暂歇再战"
                : "正在历练",
    );
    const announcement =
      game.mode === "home"
        ? "云岚剑记，选择职业后踏入仙途"
        : `${game.cls.name}，${REALMS[p.realm]}境，武力${game.stats.power}，${game.objective().detail}`;
    if (announcement !== lastAnnouncement) {
      status.textContent = announcement;
      lastAnnouncement = announcement;
    }
  }
  requestAnimationFrame(frame);
}
if (storageFailed) game.notify("存档读取失败；可在补给中导入备份", "#ffc49f");
requestAnimationFrame(frame);
