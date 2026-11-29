// Original layered mist. Separate drifts, rather than animating UI or stretching
// a character portrait, keep the scene alive without making text move.
export function drawAtmosphere(v, quiet = false) {
  const c = v.ctx,
    t = v.game.visualTime || 0;
  c.save();
  const layers = [
    { y: 214, speed: 3.4, alpha: quiet ? 0.025 : 0.1, w: 480, h: 95 },
    { y: 382, speed: -6.2, alpha: quiet ? 0.025 : 0.14, w: 550, h: 66 },
    { y: 500, speed: 9.5, alpha: quiet ? 0.02 : 0.13, w: 620, h: 88 },
  ];
  for (let j = 0; j < layers.length; j++) {
    const l = layers[j],
      x = ((t * l.speed + l.w * 3) % (l.w + 432)) - l.w;
    for (const dx of [x, x + l.w + 432]) {
      const y = l.y + Math.sin(t * 0.17 + j) * 7;
      const bank = c.createLinearGradient(0, y - l.h / 2, 0, y + l.h / 2);
      bank.addColorStop(0, "rgba(214,210,238,0)");
      bank.addColorStop(0.45, `rgba(222,219,242,${l.alpha})`);
      bank.addColorStop(1, "rgba(214,210,238,0)");
      c.fillStyle = bank;
      c.beginPath();
      c.moveTo(dx, y);
      c.bezierCurveTo(
        dx + l.w * 0.16,
        y - l.h,
        dx + l.w * 0.29,
        y - l.h * 0.35,
        dx + l.w * 0.45,
        y - l.h * 0.25,
      );
      c.bezierCurveTo(
        dx + l.w * 0.67,
        y - l.h * 0.75,
        dx + l.w * 0.79,
        y + l.h * 0.3,
        dx + l.w,
        y,
      );
      c.bezierCurveTo(
        dx + l.w * 0.77,
        y + l.h * 0.6,
        dx + l.w * 0.26,
        y + l.h * 0.7,
        dx,
        y,
      );
      c.fill();
    }
  }
  c.restore();
}

export function drawHubBackdrop(v, shade = true) {
  const c = v.ctx,
    img = v.assets.cloudwakeHub,
    t = v.game.visualTime || 0,
    off = v.contentOffset ? v.contentOffset() : 0,
    vh = (v.viewportHeight || 800) - off;
  v.rect(0, -off, 432, vh + off, 0, "#434465");
  if (img?.width) {
    const scale = Math.max(452 / img.width, (vh + off + 20) / img.height);
    const w = img.width * scale,
      h = img.height * scale;
    c.drawImage(
      img,
      (432 - w) / 2 + Math.sin(t * 0.09) * 5,
      (vh - off - h) / 2 + Math.sin(t * 0.07) * 3,
      w,
      h,
    );
  }
  drawAtmosphere(v, !shade);
  if (shade) {
    const top = c.createLinearGradient(0, -off, 0, 196);
    top.addColorStop(0, "#111a35dc");
    top.addColorStop(1, "#18203900");
    c.fillStyle = top;
    c.fillRect(0, -off, 432, 196 + off);
    const bottom = c.createLinearGradient(0, 459, 0, vh);
    bottom.addColorStop(0, "#17203b00");
    bottom.addColorStop(1, "#151d35");
    c.fillStyle = bottom;
    c.fillRect(0, 459, 432, vh - 459);
  }
}
