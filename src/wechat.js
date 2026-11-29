import { Game, W, H } from "./engine.js";
import { View } from "./render.js";
import { AudioMixer } from "./audio.js";
import { createPortraitMotion } from "./portrait-motion.js";
import { cleanProfile } from "./profile.js";
const KEY = "yunlan-rpg-v3",
  canvas = wx.createCanvas(),
  info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(),
  dpr = Math.min(info.pixelRatio || 1, 2);
canvas.width = info.windowWidth * dpr;
canvas.height = info.windowHeight * dpr;
const scale = Math.min(info.windowWidth / W, info.windowHeight / H),
  ox = (info.windowWidth - W * scale) / 2,
  oy = 0;
let saved = null;
try {
  saved = wx.getStorageSync(KEY) || null;
} catch {}
const game = new Game(saved),
  assets = { error: false },
  sources = {
    actors: "characters/assets/cloudwake-actors.png",
    heroes: "characters/assets/cloudwake-combat-heroes.png",
    props: "world/assets/cloudwake-props.png",
    bosses: "characters/assets/bosses.png",
    terrain: "world/assets/cloudwake-ground.jpg",
    cloudwakeRooms: "world/assets/cloudwake-rooms.jpg",
    cloudwakeGrowth: "characters/assets/cloudwake-growth.png",
    cloudwakeGrowthOutlines: "characters/assets/cloudwake-growth-outlines.png",
    cloudwakeGems: "characters/assets/cloudwake-gems.png",
    cloudwakeGemOutlines: "characters/assets/cloudwake-gem-outlines.png",
    cloudwakeSkills: "world/assets/cloudwake-skills.png",
    cloudwakeSkillOutlines: "world/assets/cloudwake-skill-outlines.png",
    cloudwakeSpells: "world/assets/cloudwake-spells.png",
    cloudwakeHub: "world/assets/cloudwake-hub.jpg",
    cloudwakeIcons: "world/assets/cloudwake-icons.png",
    cloudwakeIconOutlines: "world/assets/cloudwake-icon-outlines.png",
    cloudwakeHeroes: "characters/assets/cloudwake-heroes.png",
  };
const loadedPackages = new Set();
assets.portraitMotion=createPortraitMotion(()=>wx.createOffscreenCanvas?.({type:"2d",width:384,height:768}));
try {
  assets.headingFont =
    wx.loadFont?.("typography/cloudwake-serif.ttf") || null;
} catch {
  // Platform Chinese fonts remain available on older WeChat runtimes.
}
function loadImages() {
  for (const [key, source] of Object.entries(sources)) {
    if (assets[key]?.width > 0) continue;
    const img = wx.createImage();
    img.onerror = () => (assets.error = true);
    img.src = source;
    assets[key] = img;
  }
}
assets.retry = () => {
  assets.error = false;
  if (!wx.loadSubpackage) {
    loadImages();
    return;
  }
  for (const name of ["characters", "world", "sound"]) {
    if (loadedPackages.has(name)) {
      if (loadedPackages.size === 3) loadImages();
      continue;
    }
    wx.loadSubpackage({
      name,
      success() {
        loadedPackages.add(name);
        if (loadedPackages.size === 3) loadImages();
      },
      fail() {
        assets.error = true;
      },
    });
  }
};
assets.retry();
const view = new View(canvas, game, assets),
  audio = new AudioMixer(
    wx.createInnerAudioContext ? () => wx.createInnerAudioContext() : null,
    () => game.profile?.settings || {},
    "sound/assets/",
  );
view.touch = true;
view.viewportHeight=info.windowHeight/scale;
// Header controls start at y=22; shift menus so they sit just under the native capsule.
const capsule=wx.getMenuButtonBoundingClientRect?.();
view.topPad=capsule?.bottom?Math.max(0,Math.min(view.viewportHeight-H,capsule.bottom/scale+4-22)):0;
game.viewportHeight=view.viewportHeight;
try {
  wx.setInnerAudioOption?.({ obeyMuteSwitch: true, mixWithOther: true });
} catch {}
const touchPoint = (t) => ({
  id: t.identifier ?? 0,
  x: (t.clientX - ox) / scale,
  y: (t.clientY - oy) / scale,
});
wx.onTouchStart((event) => {
  audio.unlock();
  audio.resume();
  for (const t of event.changedTouches || event.touches) {
    const p = touchPoint(t);
    view.pointerDown(p.id, p.x, p.y);
  }
});
wx.onTouchMove((event) => {
  for (const t of event.changedTouches || event.touches) {
    const p = touchPoint(t);
    view.pointerMove(p.id, p.x, p.y);
  }
});
const endTouches = (event) => {
  for (const t of event.changedTouches || []) view.pointerUp(t.identifier ?? 0);
};
wx.onTouchEnd(endTouches);
wx.onTouchCancel?.(event=>{for(const t of event.changedTouches||[])view.pointerCancel(t.identifier??0);});
function persist() {
  if (!game.profile) return;
  try {
    wx.setStorageSync(KEY, game.toSave());
  } catch {
    game.notify("本机存档写入失败，请导出备份");
  }
}
wx.onHide(() => {
  view.releaseInputs();
  if (game.mode === "playing" && !game.paused) game.pause();
  persist();
  audio.suspend();
});
wx.onShow?.(() => audio.resume());
let last = 0;
function frame(now) {
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
  last = now;
  game.update(dt);
  const c = view.ctx;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = "#0c2924";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
  view.draw();
  for (const event of game.events.splice(0)) {
    if (event.type === "save") persist();
    if (event.type === "export")
      wx.setClipboardData?.({
        data: JSON.stringify(game.toSave()),
        success: () => game.notify("存档已复制，可粘贴到安全位置备份"),
      });
    if (event.type === "import")
      wx.getClipboardData?.({
        success: ({ data }) => {
          try {
            const profile = cleanProfile(JSON.parse(data));
            if (!profile) throw Error();
            view.confirm(
              "导入剪贴板存档",
              "确认替换本机进度？可先取消并导出备份。",
              () => {
                game.loadProfile(profile);
                view.close();
              },
            );
          } catch {
            game.notify("剪贴板中没有有效存档");
          }
        },
      });
    audio.event(event);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
