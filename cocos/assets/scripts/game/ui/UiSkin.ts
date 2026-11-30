import { Texture2D, SpriteFrame, Rect } from 'cc';

// Baked-once UI skin atlas (512², separate from the VFX atlas): rounded-rect
// fills/strokes (9-slice), gradient plate, four button styles, circle button,
// HUD top shade, dock gradient, arrow. All flat UI sprites share this texture
// and therefore batch; per-element colour comes from Sprite.color (tint).
type Fill = (u: number, v: number) => [number, number, number, number];
const smooth = (a: number, b: number, t: number) => {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};
const hex = (c: string): [number, number, number, number] => {
  const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(c);
  if (!m) return [255, 255, 255, 255];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, m[2] ? parseInt(m[2], 16) : 255];
};
const mix = (a: readonly number[], b: readonly number[], t: number): [number, number, number, number] =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
// Rounded-rect distance: negative inside.
const rrDist = (u: number, v: number, r: number) => {
  const qx = Math.abs(u - 0.5) * 2 - (1 - r * 2), qy = Math.abs(v - 0.5) * 2 - (1 - r * 2);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r * 2;
};
const rrFill = (r: number, c: Fill | [number, number, number, number]): Fill => (u, v) => {
  const d = rrDist(u, v, r);
  const a = 1 - smooth(-0.02, 0.02, d);
  const col: [number, number, number, number] = typeof c === 'function' ? (c(u, v) as [number, number, number, number]) : c;
  return [col[0], col[1], col[2], Math.round(col[3] * a)];
};
const rrLine = (r: number, c: [number, number, number, number], w = 0.028): Fill => (u, v) => {
  const d = Math.abs(rrDist(u, v, r));
  return [c[0], c[1], c[2], Math.round(c[3] * (1 - smooth(w * 0.55, w, d)))];
};
const cel = (top: string, shadow: string, size: number, band = 0): Fill => {
  const ink = hex('#302b43'), face = hex(top), low = hex(shadow);
  const strokeIn = -4.2 / size, strokeMid = -2.8 / size, edgeIn = -1.6 / size, edgeOut = -0.3 / size;
  return (u, v) => {
    const d = rrDist(u, v, 6 / size);
    const fill = band > 0 && v > 1 - band / size ? low : face;
    const c = mix(fill, ink, smooth(strokeIn, strokeMid, d));
    c[3] *= 1 - smooth(edgeIn, edgeOut, d);
    return c;
  };
};
const plate = cel('#fff1cf', '#ebd1a0', 96, 6);
const circleBtn = (selected = false): Fill => (u, v) => {
  const r = Math.hypot(u - 0.5, v - 0.5) * 2;
  const inside = 1 - smooth(0.965, 1.0, r);
  // True curved 3D crescent bevel strictly flush with the bottom arc of the circle (no flat horizontal cut).
  const rInner = Math.hypot(u - 0.5, (v + 0.06) - 0.5) * 2;
  const crescent = smooth(0.88, 0.92, rInner) * smooth(0.50, 0.62, v);
  const face = mix(
    hex(selected ? '#ffc85f' : '#e4f0da'),
    hex(selected ? '#e18a3e' : '#b2c8b4'),
    crescent,
  );
  const out = mix(face, hex('#302b43'), smooth(0.895, 0.935, r));
  return [out[0], out[1], out[2], 255 * inside];
};
const SHAPES: [string, number, number, Fill][] = [
  ['solid', 2, 2, () => [255, 255, 255, 255]],
  ['rr', 64, 64, rrFill(0.19, [255, 255, 255, 255])],
  ['rrLine', 64, 64, rrLine(0.19, [255, 255, 255, 255], 0.03)],
  ['rrSm', 32, 32, rrFill(0.16, [255, 255, 255, 255])],
  ['rrSmLine', 32, 32, rrLine(0.16, [255, 255, 255, 255], 0.05)],
  ['pill', 64, 32, rrFill(0.5, [255, 255, 255, 255])],
  ['pillLine', 64, 32, rrLine(0.5, [255, 255, 255, 255], 0.045)],
  ['plate', 96, 96, plate],
  ['btnPrimary', 48, 48, cel('#ffc85f', '#e18a3e', 48)],
  ['btnSecondary', 48, 48, cel('#e0edd6', '#a1b9a4', 48)],
  ['btnSelected', 48, 48, cel('#f38b77', '#c95e58', 48)],
  ['btnDisabled', 48, 48, cel('#e3ddcf', '#c6bcab', 48)],
  ['btnLip', 48, 48, cel('#a1b9a4', '#a1b9a4', 48, 0)],
  ['btnGoldLip', 48, 48, cel('#e18a3e', '#e18a3e', 48, 0)],
  ['btnCoralLip', 48, 48, cel('#c95e58', '#c95e58', 48, 0)],
  ['cardBack', 64, 64, cel('#55677c', '#3c495f', 64)],
  ['cardJade', 64, 64, cel('#aed9b9', '#729d8c', 64)],
  ['cardAmber', 64, 64, cel('#ffc85f', '#e18a3e', 64)],
  ['cardViolet', 64, 64, cel('#d8c7ef', '#aa90cd', 64)],
  ['circleBtn', 64, 64, circleBtn()],
  ['circleSelected', 64, 64, circleBtn(true)],
  ['circle', 64, 64, (u, v) => [255, 255, 255, Math.round(255 * (1 - smooth(0.94, 1.0, Math.hypot(u - 0.5, v - 0.5) * 2)))]],
  ['circleLine', 64, 64, (u, v) => {
    const r = Math.hypot(u - 0.5, v - 0.5) * 2;
    return [255, 255, 255, Math.round(255 * (smooth(0.9, 0.95, r) * (1 - smooth(0.98, 1.0, r)) * 1.3))];
  }],
  // Donut band for radial-filled progress rings (~5px at 64px).
  ['ring', 64, 64, (u, v) => {
    const r = Math.hypot(u - 0.5, v - 0.5) * 2;
    return [255, 255, 255, Math.round(255 * Math.min(1, smooth(0.76, 0.82, r) * (1 - smooth(0.94, 0.99, r)) * 1.4))];
  }],
  ['shade', 8, 128, (u, v) => [255, 255, 255, Math.round(255 * (1 - smooth(0, 1, v)))]],
  ['arrow', 16, 12, (u, v) => {
    // Legacy pointer triangle: tip at right, notched tail.
    const tip = u, w = tip < 0.5 ? 1 : (1 - tip) * 2;
    const notch = u > 0.55 ? 0 : smooth(0.1, 0.42, Math.abs(v - 0.5) * 2 + u * 0.35);
    const inside = tip * w;
    return [255, 255, 255, Math.round(255 * Math.min(1, smooth(0.1, 0.6, u * (1 - Math.abs(v - 0.5) * 2 * (0.55 + (1 - u) * 0.45))) * 1.4))];
  }],
  // Composite inventory-cell frame: outer fill (low a) + edge line + inner
  // inset + top hairline, all as one white-alpha pattern tinted per quality.
  ['cell', 64, 64, (u, v) => {
    const d = rrDist(u, v, .07) * 2;
    const inside = 1 - smooth(-0.02, 0.02, d);
    const edge = 1 - smooth(0.035, 0.08, Math.abs(d));
    const u2 = u * 64, v2 = v * 64;
    const inner = (u2 >= 3 && u2 <= 61 && v2 >= 3 && v2 <= 61) ? 0.16 : 0;
    const top = (v2 < 1.2 && u2 > 10 && u2 < 54) ? 0.75 : 0;
    const a = Math.max(0.24 * inside, 0.75 * edge, inner, top);
    return [255, 255, 255, Math.round(255 * Math.min(1, a))];
  }],
  ['spark', 16, 16, (u, v) => {
    const x = Math.abs(u - .5) * 2, y = Math.abs(v - .5) * 2;
    return [255, 255, 255, 255 * (1 - smooth(.76, 1, Math.min(x + y * 3, y + x * 3)))];
  }],
];
export interface UiSkinEntry { frame: SpriteFrame }
export type UiSkin = Record<string, any> & { atlas: Texture2D;
  gradient: (dir: string, stops: [number, string][]) => SpriteFrame };
export function createUiSkin(): UiSkin {
  const W = 512, H = 512;
  const pixels = new Uint8Array(W * H * 4);
  const out: Record<string, UiSkinEntry> = {};
  const texture = new Texture2D();
  texture.reset({ width: W, height: H, format: Texture2D.PixelFormat.RGBA8888 });
  let x = 0, y = 0, shelf = 0;
  const pad = 2;
  const sorted = [...SHAPES].sort((a, b) => b[2] - a[2]);
  for (const [name, w, h, fill] of sorted) {
    if (x + w + pad > W) { x = 0; y += shelf; shelf = 0; }
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const [r, g, b, a] = fill(px / (w - 1), py / (h - 1));
      const i = ((y + py) * W + x + px) * 4;
      pixels[i] = r; pixels[i + 1] = g; pixels[i + 2] = b; pixels[i + 3] = a;
    }
    const frame = new SpriteFrame();
    frame.texture = texture;
    // Inset 1px inside solid's 4x4 white texels so bilinear filtering never
    // samples transparent/dark atlas padding when stretched full-screen.
    frame.rect = name === 'solid' ? new Rect(x + 1, y + 1, w - 2, h - 2) : new Rect(x, y, w, h);
    frame.packable = false;
    // 9-slice insets: keep the rounded corner / border region fixed.
    const inset = name === 'circleBtn' || name === 'circleSelected' || name === 'solid' ? 0 :
      Math.min(name === 'plate' ? 20 : 14, Math.floor(Math.min(w, h) * 0.3));
    frame.insetTop = inset; frame.insetBottom = inset;
    frame.insetLeft = inset; frame.insetRight = inset;
    out[name] = { frame };
    x += w + pad; shelf = Math.max(shelf, h + pad);
  }
  texture.uploadData(pixels);
  (out as any).atlas = texture;
  // Gradients bake lazily into the SAME atlas (free shelf space) so gradient
  // fills batch with every other skin sprite instead of switching textures.
  const state = { x, y, shelf };
  const grads = new Map<string, SpriteFrame>();
  (out as any).gradient = (dir: string, stops: [number, string][]): SpriteFrame => {
    const key = dir + '|' + stops.map((s) => s.join(':')).join(',');
    let f = grads.get(key);
    if (f) return f;
    const w = dir === 'r' ? 64 : 8, h = dir === 'r' ? 64 : 64;
    if (state.x + w + 2 > W) { state.x = 0; state.y += state.shelf; state.shelf = 0; }
    const cols = stops.map(([p, c]) => [p, hex(c)] as [number, [number, number, number, number]]);
    for (let py = -1; py <= h; py++) for (let px = -1; px <= w; px++) {
      const u = Math.max(0, Math.min(1, px / (w - 1)));
      const v = Math.max(0, Math.min(1, py / (h - 1)));
      const t = dir === 'r' ? Math.hypot(u - 0.5, v - 0.5) * 2 : v;
      let col: [number, number, number, number] = cols[0][1];
      for (let i = 0; i < cols.length - 1; i++)
        if (t >= cols[i][0] && t <= cols[i + 1][0])
          col = mix(cols[i][1], cols[i + 1][1], (t - cols[i][0]) / Math.max(1e-6, cols[i + 1][0] - cols[i][0]));
      if (t > cols[cols.length - 1][0]) col = cols[cols.length - 1][1];
      const i4 = ((state.y + py + 1) * W + state.x + px + 1) * 4;
      pixels[i4] = col[0]; pixels[i4 + 1] = col[1]; pixels[i4 + 2] = col[2]; pixels[i4 + 3] = col[3];
    }
    texture.uploadData(pixels);
    f = new SpriteFrame();
    f.texture = texture; f.rect = new Rect(state.x + 1, state.y + 1, w, h); f.packable = false;
    if (dir !== 'r') f.insetLeft = f.insetRight = 2;
    grads.set(key, f);
    state.x += w + 2; state.shelf = Math.max(state.shelf, h + 2);
    return f;
  };
  return out as UiSkin;
}
export { hex as uiHex };
