import { Game, W, H } from "./engine.js";
import { View } from "./render.js";
const canvas = wx.createCanvas(),
  info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(),
  dpr = Math.min(info.pixelRatio || 1, 2);
canvas.width = info.windowWidth * dpr;
canvas.height = info.windowHeight * dpr;
const scale = Math.min(info.windowWidth / W, info.windowHeight / H),
  ox = (info.windowWidth - W * scale) / 2,
  oy = (info.windowHeight - H * scale) / 2;
let save = {};
try {
  save = wx.getStorageSync("yunlan-sword-slice-v1") || {};
} catch {}
const game = new Game(save),
  assets = { arena: wx.createImage(), actors: wx.createImage(), error: false };
for (const [key, source] of [
  ["arena", "arena.jpg"],
  ["actors", "actors.png"],
]) {
  assets[key].onerror = () => {
    assets.error = true;
  };
  assets[key].src = `assets/${source}`;
}
const view = new View(canvas, game, assets);
wx.onTouchStart((e) => {
  const t = e.touches[0];
  if (t) view.click((t.clientX - ox) / scale, (t.clientY - oy) / scale);
});
wx.onHide(() => {
  if (game.mode === "playing") game.pause();
});
let last = 0;
function frame(now) {
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
  last = now;
  game.tick(dt);
  const c = view.ctx;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = "#e8eee3";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
  view.draw();
  for (const ev of game.events.splice(0))
    if (ev === "save")
      try {
        wx.setStorageSync("yunlan-sword-slice-v1", game.save);
      } catch {}
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
