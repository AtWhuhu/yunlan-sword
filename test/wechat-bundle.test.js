import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import vm from "node:vm";
test("WeChat bundle boots with asset subpackages, multitouch and local saving without DOM globals", async () => {
  const code = await readFile(
      new URL("../wechat/game.js", import.meta.url),
      "utf8",
    ),
    texts = [],
    images = [],
    packages = [],
    saves = [],
    handlers = {};
  const gradient = { addColorStop() {} },
    ctx = new Proxy(
      {
        globalAlpha: 1,
        measureText: (s) => ({ width: String(s).length * 7 }),
        fillText: (s) => texts.push(String(s)),
      },
      {
        get: (obj, key) =>
          key in obj
            ? obj[key]
            : String(key).startsWith("create")
              ? () => gradient
              : () => {},
        set: (obj, key, value) => ((obj[key] = value), true),
      },
    );
  let nextFrame,
    now = 0;
  vm.runInNewContext(code, {
    wx: {
      createCanvas: () => ({ getContext: () => ctx }),
      getWindowInfo: () => ({
        windowWidth: 390,
        windowHeight: 844,
        pixelRatio: 3,
      }),
      getStorageSync: () => null,
      setStorageSync(key, value) {
        saves.push({ key, value: JSON.parse(JSON.stringify(value)) });
      },
      loadSubpackage({ name, success }) {
        packages.push(name);
        success();
      },
      createImage() {
        const img = { width: 1024, height: 1024 };
        images.push(img);
        return img;
      },
      createInnerAudioContext: () => ({ play() {}, pause() {}, seek() {} }),
      onTouchStart: (fn) => (handlers.start = fn),
      onTouchMove: (fn) => (handlers.move = fn),
      onTouchEnd: (fn) => (handlers.end = fn),
      onTouchCancel: (fn) => (handlers.cancel = fn),
      onHide: (fn) => (handlers.hide = fn),
      onShow: (fn) => (handlers.show = fn),
    },
    requestAnimationFrame: (fn) => (nextFrame = fn),
  });
  const frame = (count = 1) => {
    for (let i = 0; i < count; i++) {
      now += 50;
      nextFrame(now);
    }
  };
  const scale = 390 / 432,
    vh=844/scale,
    offsetY = 0,
    point = (identifier, x, y) => ({
      identifier,
      clientX: x * scale,
      clientY: y * scale + offsetY,
    });
  const battlePoint=(identifier,x,y)=>({identifier,clientX:x*scale,clientY:y*scale});
  frame();
  assert.ok(texts.includes("云岚剑记"));
  assert.deepEqual(packages, ["characters", "world", "sound"]);
  assert.equal(images.length, 17);
  assert.ok(images.some(i=>i.src.endsWith("characters/assets/cloudwake-gems.png")));
  assert.ok(images.some(i=>i.src.endsWith("world/assets/cloudwake-spells.png")));
  assert.ok(images.some(i=>i.src.endsWith("world/assets/cloudwake-skills.png")));
  assert.ok(images.some(i=>i.src.endsWith("world/assets/cloudwake-skill-outlines.png")));
  for (const name of [
    "cloudwake-hub.jpg",
    "cloudwake-ground.jpg",
    "cloudwake-rooms.jpg",
    "cloudwake-icons.png",
    "cloudwake-icon-outlines.png",
    "cloudwake-growth.png",
    "cloudwake-growth-outlines.png",
    "cloudwake-heroes.png",
  ])
    assert.ok(images.some((i) => i.src.endsWith(name)));
  assert.ok(images.every((i) => i.src.includes("/assets/")));
  handlers.start({ changedTouches: [point(2, 216, 710)] });
  frame();
  assert.ok(texts.some((s) => /^武力 \d+$/.test(s)));
  assert.ok(!texts.some((s) => /Q ·|E ·|空格 ·/.test(s)));
  assert.ok(saves.some((s) => s.key === "yunlan-rpg-v3"));
  const startX = saves.at(-1).value.checkpoint.player.x;
  handlers.start({ changedTouches: [battlePoint(1, 60, 413)] });
  handlers.move({ changedTouches: [battlePoint(2, 180, 413)] });
  frame();
  assert.equal(saves.at(-1).value.movementHintSeen, false);
  handlers.move({ changedTouches: [battlePoint(1, 65, 413)] });
  frame();
  assert.equal(saves.at(-1).value.movementHintSeen, true);
  assert.ok(saves.at(-1).value.checkpoint.player.x > startX + 8);
  handlers.move({ changedTouches: [battlePoint(1, 101, 413)] });
  frame(20);
  handlers.start({changedTouches:[battlePoint(3,220,vh-46)]});
  handlers.end({changedTouches:[battlePoint(3,220,vh-46)]});frame();
  handlers.start({ changedTouches: [battlePoint(2, 58, vh-146)] });
  handlers.end({ changedTouches: [battlePoint(2, 58, vh-146)] });
  frame(20);
  handlers.cancel({ changedTouches: [point(1, 101, 413)] });
  handlers.hide();
  frame();
  assert.ok(texts.includes("暂歇片刻"));
  const checkpoint = saves.at(-1).value.checkpoint;
  assert.ok(
    checkpoint.player.x > 90,
    "held touch movement continues despite another skill touch",
  );
  assert.ok(checkpoint.player.stamina < 100, "the skill spent real stamina");
});
test("WeChat main bundle and generated asset packages stay within size budgets", async () => {
  const config = JSON.parse(
    await readFile(new URL("../wechat/game.json", import.meta.url), "utf8"),
  );
  assert.equal(config.subpackages.length, 3);
  const main = await stat(new URL("../wechat/game.js", import.meta.url));
  assert.ok(main.size < 4 * 1024 * 1024);
  let total = main.size;
  for (const p of config.subpackages) {
    const root = new URL(`../wechat/${p.root}assets/`, import.meta.url);
    let bytes = 0;
    for (const file of await readdir(root))
      bytes += (await stat(new URL(file, root))).size;
    total += bytes;
  }
  assert.ok(total < 8 * 1024 * 1024, `expected compact WeChat package < 8 MiB, got ${(total / 1024 / 1024).toFixed(2)} MiB`);
});
test("WeChat upload assets use whitelisted PNG/JPG/TTF formats, not browser WebP/WOFF2", async () => {
  const source = await readFile(new URL("../src/wechat.js", import.meta.url), "utf8");
  const images = [...source.matchAll(/"((?:characters|world)\/assets\/[^"]+)"/g)].map(m => m[1]);
  assert.equal(images.length, 17);
  for (const path of images) {
    assert.match(path, /\.(png|jpg)$/);
    assert.ok((await stat(new URL(`../wechat/${path}`, import.meta.url))).size > 0);
  }
  const font = await readFile(new URL("../wechat/typography/cloudwake-serif.ttf", import.meta.url));
  assert.deepEqual([...font.subarray(0, 4)], [0, 1, 0, 0], "actual TrueType, not renamed WOFF2/CFF");
  assert.ok(!(await readdir(new URL("../wechat/typography/", import.meta.url))).some(name => name.endsWith(".woff2")));
});
