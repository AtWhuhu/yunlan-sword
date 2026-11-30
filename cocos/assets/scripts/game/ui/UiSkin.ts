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
const chamfer = (u: number, v: number, cut: number, inset = 0) => {
  const x = Math.min(u, 1 - u), y = Math.min(v, 1 - v);
  return Math.max(inset - x, inset - y, cut + inset - x - y);
};
const cloud = (u: number, v: number) => {
  const x = Math.min(u, 1 - u), y = Math.min(v, 1 - v);
  const swirl = Math.abs(Math.hypot(x - .123, y - .112) - .038);
  const curl = Math.abs(Math.hypot(x - .151, y - .079) - .018);
  const tail = y > .084 && x < .184 ? Math.abs(y - .114) : 1;
  return x > .067 && y > .053 && (x < .158 || y < .119) ?
    1 - smooth(.004, .011, Math.min(swirl, curl, tail)) : 0;
};
const gold = (d: number, u: number, v: number, width: number) => {
  const p = d / width;
  if (p < .16) return [45, 26, 17, 255] as const;
  if (p > .86) return p < .94 ? [89, 46, 17, 255] as const : [253, 209, 112, 255] as const;
  const lit = Math.min(u, v) < Math.min(1 - u, 1 - v) ? .83 : .48;
  const polish = lit + .26 * Math.sin((p - .16) * 11) + .09 * Math.cos((u - v) * 22);
  return mix([128, 65, 23, 255], [255, 222, 135, 255],
    Math.max(0, Math.min(1, polish)));
};
const draftPlaque: Fill = (u, v) => {
  const d = chamfer(u, v, .24, .026);
  const edge = hex('#a36231');
  const face = mix(hex('#ffe5a5'), hex('#d69b51'), smooth(.12, .96, v));
  const out = -d < .10 ? mix(gold(-d, u, v, .10), edge, .06) : mix(face, edge, cloud(u, v) * .65);
  return [out[0], out[1], out[2], Math.round(255 * (1 - smooth(-.014, .008, d)))];
};
const foilLight = hex('#fff6c4'), foilMid = hex('#f8d56e'), foilShade = hex('#d8a427');
const metallicEdge = (v: number) => mix(foilLight, foilShade, smooth(.38, .97, v) * .73);
const faceRamp = (top: string, mid: string, bottom: string): Fill => {
  const t = hex(top), m = hex(mid), b = hex(bottom);
  return (_, v) => v < .36 ? mix(t, m, smooth(.15, .36, v)) : mix(m, b, smooth(.42, 1, v));
};
const chrome = (face: Fill, width: number, glow = 0, corner = .58): Fill => (u, v) => {
  const d = chamfer(u, v, .12, .035);
  const inside = 1 - smooth(-.009, .008, d);
  if (d > .008) return [255, 220, 113, glow * (1 - smooth(.008, .033, d))];
  const rim = 1 - smooth(width - .006, width + .009, -d);
  const innerGlow = (1 - smooth(width + .003, width + .05, -d)) * .54;
  let c = mix(face(u, v), foilLight, innerGlow);
  c = mix(c, metallicEdge(v), Math.max(rim, cloud(u, v) * corner));
  return [c[0], c[1], c[2], 255 * inside + glow * (1 - inside)];
};
const polishedGold: Fill = (u, v) => {
  const face = v < .26 ? mix(foilMid, hex('#fffbed'), smooth(.05, .24, v)) :
    mix(hex('#fffbed'), hex('#f1c050'), smooth(.26, .62, v));
  return mix(face, foilShade, smooth(.81, .95, v));
};
const plate = chrome(faceRamp('#fffff8', '#fffaf0', '#f7eed9'), .020, 0, .65);
const foil: Fill = (u, v) => {
  const d = chamfer(u, v, .15, .018);
  const inlay = cloud(u, v);
  const rim = 1 - smooth(.118, .13, -d);
  const out = mix(gold(-d, u, v, .125), [255, 228, 153, 255], inlay * .91);
  return [out[0], out[1], out[2], 255 * (1 - smooth(-.009, .008, d)) * Math.max(rim, inlay)];
};
const lacquer: Fill = (u, v) => {
  const d = chamfer(u, v, .15, .012);
  const grain = .5 + .5 * Math.sin(38 * (u + v) + 1.9 * Math.cos(36 * (u - v)));
  const c = mix([6, 14, 25, 255], [22, 49, 56, 255], (1 - v) * .66 + grain * .15);
  c[3] *= 1 - smooth(-.01, .006, d);
  return c;
};
const holoFace = (top: string, bottom: string, bevelLight: string, bevelDark: string): Fill => {
  const a = hex(top), b = hex(bottom), light = hex(bevelLight), dark = hex(bevelDark);
  return (u, v) => {
    const edge = -chamfer(u, v, .075, .012);
    const marble = .5 + .5 * Math.sin(34 * (u + v) + 2.4 * Math.cos(25 * (u - v)));
    const reflection = Math.max(0, 1 - Math.hypot(u - .5, (v - .10) * 1.25) / .7);
    let fill = mix(a, b, (v < .60 ? v / .60 : (1 - v) / .40) * .8 + marble * .14);
    fill = mix(fill, light, reflection * .20);
    if (edge < .048) fill = [...gold(edge, u, v, .048)];
    const inner = Math.min(u - .042, 1 - u - .042, v - .034, 1 - v - .034);
    if (inner > -.012 && inner < .016) {
      const lit = (u + v < 1) !== (inner > 0);
      fill = mix(fill, lit ? light : dark, .85);
    }
    fill[3] *= smooth(-.005, .008, edge);
    return fill;
  };
};
const recess: Fill = (u, v) => {
  const d = -chamfer(u, v, .105, .015);
  const glow = Math.max(0, 1 - Math.hypot((u - .5) * 1.8, (v - .52) * 1.55));
  const c = mix([4, 9, 18, 255], [34, 81, 80, 255], glow * smooth(.028, .21, d));
  const rim = 1 - smooth(.008, .019, Math.abs(d - .04));
  const out = mix(c, [123, 93, 55, 255], rim * .8);
  out[3] *= smooth(-.008, .008, d);
  return out;
};
const rays: Fill = (u, v) => {
  const x = 2 * u - 1, y = 2 * v - 1;
  const a = Math.atan2(y, x), r = Math.hypot(x, y);
  const beams = Math.pow(.5 + .5 * Math.cos(a * 11 + Math.sin(a * 5)), 3);
  return [244, 181, 89, 155 * (.31 + .69 * beams) * (1 - smooth(.05, .98, r))];
};
const circleBtn = (selected = false): Fill => (u, v) => {
  const r = Math.hypot(u - 0.5, v - 0.5) * 2;
  const inside = 1 - smooth(.94, 1, r);
  const face = selected ? polishedGold(u, v) : mix(hex('#fbfff7'), hex('#badcca'), smooth(.12, .95, v));
  const out = mix(face, metallicEdge(v), smooth(.81, .89, r));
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
  ['btnPrimary', 48, 48, chrome(polishedGold, .038, 73, .42)],
  ['btnSecondary', 48, 48, chrome(faceRamp('#fdfff8', '#eef8ed', '#d7ede1'), .022)],
  ['btnSelected', 48, 48, chrome(faceRamp('#fffff1', '#fff0aa', '#f5d46c'), .030, 59)],
  ['btnDisabled', 48, 48, chrome(faceRamp('#fcfcf6', '#efeee3', '#e5e5da'), .014, 0, .24)],
  ['draftPlaque', 48, 48, draftPlaque],
  ['ctaSweep', 32, 32, (u, v) => [255, 255, 242,
    180 * (1 - smooth(.06, .33, Math.abs(u - .65 + v * .30))) * smooth(0, .18, v) * (1 - smooth(.82, 1, v))]],
  ['foil', 96, 96, foil],
  ['lacquer', 96, 96, lacquer],
  ['recess', 64, 64, recess],
  ['draftRays', 96, 96, rays],
  ['holoJade', 96, 128, holoFace('#235f56', '#112e38', '#a4d3a4', '#1a2b28')],
  ['holoAmber', 96, 128, holoFace('#694421', '#2f2424', '#e8b978', '#382117')],
  ['holoViolet', 96, 128, holoFace('#5c4779', '#231c3e', '#d4aadf', '#291a35')],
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
    const d = chamfer(u, v, .17, .034) * 2;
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
    const inset = name.startsWith('holo') || ['recess', 'draftRays', 'ctaSweep', 'circleBtn', 'circleSelected'].includes(name) ? 0 :
      Math.min(name === 'lacquer' || name === 'foil' ? 28 : name === 'plate' ? 20 : 14, Math.floor(Math.min(w, h) * 0.3));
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
