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
const gradFill = (c0: string, c1: string, diag = true): Fill => {
  const a = hex(c0), b = hex(c1);
  return rrFill(0, (u, v) => mix(a, b, diag ? (u + v) / 2 : v));
};
const btn = (top: string, bottom: string, border: string, cut = false): Fill => {
  const t = hex(top), b = hex(bottom), bd = hex(border);
  const r = 8 / 48;
  return (u, v) => {
    const d = cut
      ? Math.max(0.12 - u - v * 0.12, u + v * 0.12 - 1, -v, v - 1) * 2
      : rrDist(u, v, r);
    const inside = 1 - smooth(-0.02, 0.02, d);
    const col = mix(t, b, v);
    const line = 1 - smooth(0.028, 0.055, Math.abs(d));
    const out = mix(col, bd, Math.min(1, line * (bd[3] / 255) * 2.2));
    return [out[0], out[1], out[2], Math.round(Math.max(col[3], line * bd[3]) * inside)];
  };
};
const PLATE_TOP = hex('#fff9eaff'), PLATE_BOT = hex('#f6e9cfff'),
  PLATE_BORD = hex('#c09a6266'), PLATE_HI = hex('#ffffff77');
const plate: Fill = (u, v) => {
  const r = 15 / 96, d = rrDist(u, v, r);
  const inside = 1 - smooth(-0.015, 0.015, d);
  const col = mix(PLATE_TOP, PLATE_BOT, (u + v) / 2);
  const line = 1 - smooth(0.02, 0.05, Math.abs(d));
  const hi = (1 - smooth(0.02, 0.045, Math.abs(v - 0.5 / 96))) * (smooth(0, r, u) * (1 - smooth(1 - r, 1, u)));
  let out = mix(col, PLATE_HI, Math.min(1, hi * (PLATE_HI[3] / 255) * 1.6));
  out = mix(out, PLATE_BORD, Math.min(1, line * (PLATE_BORD[3] / 255) * 2.4));
  return [out[0], out[1], out[2], Math.round(Math.max(col[3], line * PLATE_BORD[3], hi * PLATE_HI[3]) * inside)];
};
const circleBtn: Fill = (u, v) => {
  const r = Math.hypot(u - 0.5, v - 0.5) * 2;
  const inside = 1 - smooth(0.96, 1.0, r);
  const col = mix(hex('#fff9ebf8'), hex('#eddbb8f8'), r);
  const line = smooth(0.86, 0.94, r) * (1 - smooth(0.97, 1.0, r));
  const bd = hex('#b78d5566');
  const out = mix(col, bd, Math.min(1, line * (bd[3] / 255) * 1.6));
  return [out[0], out[1], out[2], Math.round(Math.max(col[3], line * bd[3]) * inside)];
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
  ['btnPrimary', 48, 48, btn('#f6bb60', '#e9a13f', '#ae6a2866', true)],
  ['btnSecondary', 48, 48, btn('#fff9ea', '#f5e8cd', '#ba945b55')],
  ['btnSelected', 48, 48, btn('#f4d095', '#e8af65', '#a96d3155')],
  ['btnDisabled', 48, 48, btn('#f1e7d3', '#e9dcc4', '#ab95764d')],
  ['circleBtn', 64, 64, circleBtn],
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
    const r = 8 / 64, d = rrDist(u, v, r);
    const inside = 1 - smooth(-0.02, 0.02, d);
    const edge = 1 - smooth(0.035, 0.08, Math.abs(d));
    const u2 = u * 64, v2 = v * 64;
    const inner = (u2 >= 3 && u2 <= 61 && v2 >= 3 && v2 <= 61) ? 0.16 : 0;
    const top = (v2 < 1.2 && u2 > 10 && u2 < 54) ? 0.75 : 0;
    const a = Math.max(0.24 * inside, 0.75 * edge, inner, top);
    return [255, 255, 255, Math.round(255 * Math.min(1, a))];
  }],
  ['spark', 16, 16, (u, v) => {
    const dx = (u - 0.5) * 2, dy = (v - 0.5) * 2;
    const arm = Math.min(Math.abs(dx), Math.abs(dy));
    return [255, 255, 255, Math.round(255 * Math.min(1, (1 - smooth(0.02, 0.5, arm)) * (1 - smooth(0.55, 1, Math.hypot(dx, dy))) * 1.3))];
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
  const sorted = [...SHAPES].sort((a, b) => b[2] - a[2]);
  for (const [name, w, h, fill] of sorted) {
    if (x + w > W) { x = 0; y += shelf; shelf = 0; }
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const [r, g, b, a] = fill(px / (w - 1), py / (h - 1));
      const i = ((y + py) * W + x + px) * 4;
      pixels[i] = r; pixels[i + 1] = g; pixels[i + 2] = b; pixels[i + 3] = a;
    }
    const frame = new SpriteFrame();
    frame.texture = texture;
    frame.rect = new Rect(x, y, w, h);
    frame.packable = false;
    // 9-slice insets: keep the rounded corner / border region fixed.
    const inset = Math.min(14, Math.floor(Math.min(w, h) * 0.3));
    frame.insetTop = inset; frame.insetBottom = inset;
    frame.insetLeft = inset; frame.insetRight = inset;
    out[name] = { frame };
    x += w; shelf = Math.max(shelf, h);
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
    if (state.x + w > W) { state.x = 0; state.y += state.shelf; state.shelf = 0; }
    const cols = stops.map(([p, c]) => [p, hex(c)] as [number, [number, number, number, number]]);
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const t = dir === 'r' ? Math.hypot(px / (w - 1) - 0.5, py / (h - 1) - 0.5) * 2 : py / (h - 1);
      let col: [number, number, number, number] = cols[0][1];
      for (let i = 0; i < cols.length - 1; i++)
        if (t >= cols[i][0] && t <= cols[i + 1][0])
          col = mix(cols[i][1], cols[i + 1][1], (t - cols[i][0]) / Math.max(1e-6, cols[i + 1][0] - cols[i][0]));
      if (t > cols[cols.length - 1][0]) col = cols[cols.length - 1][1];
      const i4 = ((state.y + py) * W + state.x + px) * 4;
      pixels[i4] = col[0]; pixels[i4 + 1] = col[1]; pixels[i4 + 2] = col[2]; pixels[i4 + 3] = col[3];
    }
    texture.uploadData(pixels);
    f = new SpriteFrame();
    f.texture = texture; f.rect = new Rect(state.x, state.y, w, h); f.packable = false;
    grads.set(key, f);
    state.x += w; state.shelf = Math.max(state.shelf, h);
    return f;
  };
  return out as UiSkin;
}
export { hex as uiHex };
