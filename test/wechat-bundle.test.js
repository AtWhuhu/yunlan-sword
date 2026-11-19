import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

test("built WeChat entry boots, accepts touches and pauses without browser globals", async () => {
  const code = await readFile(
    new URL("../wechat/game.js", import.meta.url),
    "utf8",
  );
  // No window, document, Image or localStorage in this runtime.
  let nextFrame,
    touchStart,
    onHide,
    now = 0;
  const text = [];
  const gradient = { addColorStop() {} };
  const ctx = new Proxy(
    {},
    {
      get: (obj, key) =>
        key in obj
          ? obj[key]
          : key.startsWith("create")
            ? () => gradient
            : key === "fillText"
              ? (value) => {
                  text.push(value);
                }
              : () => {},
      set: (obj, key, value) => ((obj[key] = value), true),
    },
  );
  vm.runInNewContext(code, {
    wx: {
      createCanvas: () => ({ getContext: () => ctx }),
      getWindowInfo: () => ({
        windowWidth: 390,
        windowHeight: 844,
        pixelRatio: 3,
      }),
      getStorageSync: () => ({ best: 7 }),
      setStorageSync() {},
      createImage: () => ({ width: 1024, height: 640 }),
      onTouchStart(fn) {
        touchStart = fn;
      },
      onHide(fn) {
        onHide = fn;
      },
    },
    requestAnimationFrame(fn) {
      nextFrame = fn;
    },
  });
  function frame() {
    now += 16.67;
    nextFrame(now);
  }
  frame();
  assert.ok(text.includes("云岚剑记"));
  assert.equal(typeof touchStart, "function");
  // Apply the same portrait letterboxing as a 390 x 844 device.
  const scale = 390 / 432,
    offsetY = (844 - 800 * scale) / 2;
  touchStart({
    touches: [{ clientX: 216 * scale, clientY: 680 * scale + offsetY }],
  });
  frame();
  assert.ok(text.includes("气血"), "mapped touch started a battle");
  onHide();
  frame();
  assert.ok(text.includes("暂歇片刻"), "backgrounding paused the battle");
});
