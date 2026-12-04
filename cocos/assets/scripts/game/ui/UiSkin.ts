import { Texture2D, SpriteFrame, Rect } from 'cc';
import { UI_KIT_LAYOUT } from './UiKitLayout';

// Baked-once UI skin atlas (1024^2, separate from the VFX atlas): rounded-rect
// fills/strokes (9-slice), celadon-jade & gilded scroll plaques, silk parchment
// cards, recessed tab rails, resource pills, carved gem wells, seal rings, and
// refined button styles. All flat UI sprites share this single texture so
// batching stays tight with zero extra draw calls.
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
// Rounded-rect signed distance: negative inside.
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

// Refined beveled surface with vertical gradient, soft top specular sheen, and
// warm metallic/bronze border (replaces heavy cartoon black outlines).
const xianxiaBtn = (
  topHex: string, botHex: string, borderHex: string, innerHiHex: string,
  size: number, radiusPx = 8, borderPx = 1.6,
): Fill => {
  const top = hex(topHex), bot = hex(botHex), edge = hex(borderHex), hi = hex(innerHiHex);
  const r = radiusPx / size;
  const bw = (borderPx * 2) / size;
  const aa = 1.8 / size;
  return (u, v) => {
    const d = rrDist(u, v, r);
    const alpha = 1 - smooth(-aa, aa, d);
    if (alpha <= 0.001) return [0, 0, 0, 0];
    let c = mix(top, bot, smooth(0.08, 0.94, v));
    // Crisp top bevel highlight inside the rim
    const topGlint = (1 - smooth(0.04, 0.24, v)) * (1 - smooth(-bw * 2.2, -bw, d));
    c = mix(c, hi, topGlint * (hi[3] / 255));
    // Refined hairline inner border glow just inside the outer stroke
    const innerRim = smooth(-bw - aa * 2.4, -bw - aa * 0.8, d) * (1 - smooth(-bw * 0.9, -bw * 0.3, d));
    c = mix(c, hi, innerRim * 0.35);
    // Warm metallic outer border
    const stroke = smooth(-bw - aa * 0.6, -bw + aa * 0.5, d);
    c = mix(c, edge, stroke);
    return [Math.round(c[0]), Math.round(c[1]), Math.round(c[2]), Math.round(255 * alpha)];
  };
};

// Flat shadow lip strictly flush beneath raised buttons.
const xianxiaLip = (fillHex: string, borderHex: string, size: number, radiusPx = 8): Fill => {
  const fill = hex(fillHex), edge = hex(borderHex);
  const r = radiusPx / size, bw = 3.0 / size, aa = 1.8 / size;
  return (u, v) => {
    const d = rrDist(u, v, r);
    const alpha = 1 - smooth(-aa, aa, d);
    const c = mix(fill, edge, smooth(-bw, -bw + aa, d));
    return [Math.round(c[0]), Math.round(c[1]), Math.round(c[2]), Math.round(255 * alpha)];
  };
};

// Warm silk-parchment scroll card with antique-gold outer frame, soft inner
// hairline frame, and delicate corner diamond-scroll accents.
const scrollPlate = (size: number): Fill => {
  const top = hex('#fcf7ea'), bot = hex('#f2e6cb'), lowLip = hex('#e4d2ad');
  const goldEdge = hex('#b89256'), innerGold = hex('#dcc28c'), hi = hex('#fffdf6');
  const r = 9 / size, aa = 1.6 / size, bw = 2.8 / size;
  return (u, v) => {
    const d = rrDist(u, v, r);
    const alpha = 1 - smooth(-aa, aa, d);
    if (alpha <= 0.001) return [0, 0, 0, 0];
    let c = mix(top, bot, smooth(0.05, 0.92, v));
    // Subtle warm parchment shadow band along the bottom edge
    if (v > 0.91) c = mix(c, lowLip, smooth(0.91, 0.98, v) * 0.65);
    // Top silk sheen
    if (v < 0.14) c = mix(c, hi, (1 - v / 0.14) * 0.55);
    // Delicate inset double hairline border
    const px = Math.min(u, 1 - u) * size, py = Math.min(v, 1 - v) * size;
    const insetD = Math.min(px, py);
    const innerLine = (1 - smooth(0.4, 1.3, Math.abs(insetD - 5.2))) * (1 - smooth(-bw * 1.4, -bw, d));
    // Corner accent diamond dots at (8, 8) inside each corner
    const cx = Math.abs(px - 7.5), cy = Math.abs(py - 7.5);
    const cornerDot = 1 - smooth(1.6, 2.5, cx + cy);
    c = mix(c, innerGold, Math.max(innerLine * 0.58, cornerDot * 0.72));
    // Refined outer antique-gold border
    const stroke = smooth(-bw - aa * 0.5, -bw + aa * 0.5, d);
    c = mix(c, goldEdge, stroke);
    return [Math.round(c[0]), Math.round(c[1]), Math.round(c[2]), Math.round(255 * alpha)];
  };
};

// True pixel-space rounded-rect signed distance (negative inside) so
// non-square 9-slice textures keep crisp circular corners and straight edges.
const rrDistPx = (u: number, v: number, w: number, h: number, rad: number) => {
  const px = Math.abs(u - 0.5) * w - (w * 0.5 - rad);
  const py = Math.abs(v - 0.5) * h - (h * 0.5 - rad);
  return Math.hypot(Math.max(px, 0), Math.max(py, 0)) + Math.min(Math.max(px, py), 0) - rad;
};

// Deep celadon-jade plaque with burnished antique-gold double border and
// subtle chamfered corner brackets (for PanelShell header, Sect crest, HUD).
const jadePlaqueFill = (w: number, h: number): Fill => {
  const top = hex('#256961'), bot = hex('#184843'), hi = hex('#3d8f84');
  const gold = hex('#e2b85f'), goldDark = hex('#9c7128'), innerGold = hex('#f7dc92');
  const r = 9, aa = 0.9, bw = 2.0;
  return (u, v) => {
    const d = rrDistPx(u, v, w, h, r);
    const alpha = 1 - smooth(-aa, aa, d);
    if (alpha <= 0.001) return [0, 0, 0, 0];
    let c = mix(top, bot, smooth(0.08, 0.92, v));
    // Subtle jade center luster
    const rad = Math.hypot((u - 0.5) * 1.1, (v - 0.32) * 1.4);
    c = mix(c, hi, (1 - smooth(0, 0.72, rad)) * 0.32);
    // Inner antique-gold filigree border + L-shaped corner brackets
    const px = Math.min(u, 1 - u) * w, py = Math.min(v, 1 - v) * h;
    const minE = Math.min(px, py);
    const innerLine = (1 - smooth(0.35, 1.15, Math.abs(minE - 5.2))) * smooth(3.5, 4.5, Math.max(px, py));
    const bracket = ((px < 13 && Math.abs(py - 5.2) < 1.25) || (py < 13 && Math.abs(px - 5.2) < 1.25))
      && px > 3.8 && py > 3.8 ? 1 : 0;
    const cornerGem = 1 - smooth(1.6, 2.5, Math.abs(px - 8.2) + Math.abs(py - 8.2));
    c = mix(c, innerGold, Math.max(innerLine * 0.42, bracket * 0.78, cornerGem * 0.85));
    // Beveled outer gold frame
    const outerStroke = smooth(-bw - aa * 0.6, -bw + aa * 0.4, d);
    const outerRim = mix(gold, goldDark, smooth(0.35, 0.95, v));
    c = mix(c, outerRim, outerStroke);
    return [Math.round(c[0]), Math.round(c[1]), Math.round(c[2]), Math.round(255 * alpha)];
  };
};

// Deep celadon-jade bottom navigation dock with burnished antique-gold top rim.
const jadeDockFill = (size: number): Fill => {
  const top = hex('#215c55'), bot = hex('#143c38'), rim = hex('#e2b85f'), rimHi = hex('#fae4a4');
  return (_u, v) => {
    const py = v * size;
    if (py < 2.2) return [rimHi[0], rimHi[1], rimHi[2], 255];
    if (py < 4.2) return [rim[0], rim[1], rim[2], 255];
    const c = mix(top, bot, smooth(0.08, 0.95, v));
    return [Math.round(c[0]), Math.round(c[1]), Math.round(c[2]), 255];
  };
};

// Sculpted recessed warm silk-parchment segmented tab rail with crisp circular endcaps.
const tabRailFill = (w: number, h: number): Fill => {
  const top = hex('#e4d3ae'), bot = hex('#efe2c5'), border = hex('#c4a164'), inner = hex('#d4be92');
  const r = h * 0.48, aa = 0.9, bw = 1.4;
  return (u, v) => {
    const d = rrDistPx(u, v, w, h, r);
    const alpha = 1 - smooth(-aa, aa, d);
    if (alpha <= 0.001) return [0, 0, 0, 0];
    let c = mix(top, bot, smooth(0.15, 0.85, v));
    const innerTop = (1 - smooth(0.05, 0.34, v)) * (1 - smooth(-bw * 2.5, -bw, d));
    c = mix(c, inner, innerTop * 0.55);
    c = mix(c, border, smooth(-bw - aa * 0.5, -bw + aa * 0.5, d));
    return [Math.round(c[0]), Math.round(c[1]), Math.round(c[2]), Math.round(255 * alpha)];
  };
};

// Sculpted frosted silk-gold resource capsule pill with circular stadium endcaps.
const resPillFill = (w: number, h: number): Fill => {
  const top = hex('#fbf5e6'), bot = hex('#eee0bd'), border = hex('#c7a05e'), hi = hex('#ffffff');
  const r = h * 0.48, aa = 0.9, bw = 1.5;
  return (u, v) => {
    const d = rrDistPx(u, v, w, h, r);
    const alpha = 1 - smooth(-aa, aa, d);
    if (alpha <= 0.001) return [0, 0, 0, 0];
    let c = mix(top, bot, smooth(0.12, 0.92, v));
    const glint = (1 - smooth(0.05, 0.36, v)) * (1 - smooth(-bw * 2.5, -bw, d));
    c = mix(c, hi, glint * 0.55);
    c = mix(c, border, smooth(-bw - aa * 0.5, -bw + aa * 0.5, d));
    return [Math.round(c[0]), Math.round(c[1]), Math.round(c[2]), Math.round(244 * alpha)];
  };
};

// Sculpted circular jade-gold / imperial-gold medallion button.
const circleBtn = (selected = false): Fill => (u, v) => {
  const r = Math.hypot(u - 0.5, v - 0.5) * 2;
  const inside = 1 - smooth(0.95, 1.0, r);
  if (inside <= 0.001) return [0, 0, 0, 0];
  const rInner = Math.hypot(u - 0.5, (v + 0.05) - 0.5) * 2;
  const crescent = smooth(0.84, 0.91, rInner) * smooth(0.46, 0.62, v);
  let face = mix(
    hex(selected ? '#ffd466' : '#286e65'),
    hex(selected ? '#d88824' : '#184540'),
    Math.min(1, smooth(0.08, 0.92, v) * 0.72 + crescent * 0.5),
  );
  // Subtle upper curved highlight
  const topSheen = (1 - smooth(0.08, 0.42, v)) * (1 - smooth(0.68, 0.85, r));
  face = mix(face, hex(selected ? '#fff7d6' : '#65b8aa'), topSheen * 0.34);
  // Inner hairline gold ring + outer antique-gold / bronze bevel ring
  const innerRing = smooth(0.79, 0.83, r) * (1 - smooth(0.84, 0.88, r));
  face = mix(face, hex(selected ? '#fff2bc' : '#f2d382'), innerRing * 0.65);
  const outerRing = smooth(0.875, 0.915, r);
  const rim = mix(hex(selected ? '#9c5d19' : '#e4bc62'), hex(selected ? '#6e3d0c' : '#a87c32'), smooth(0.2, 0.9, v));
  const out = mix(face, rim, outerRing);
  return [Math.round(out[0]), Math.round(out[1]), Math.round(out[2]), Math.round(255 * inside)];
};

// Carved bronze-jade circular gem-socket well pedestal.
const gemWellFill: Fill = (u, v) => {
  const r = Math.hypot(u - 0.5, v - 0.5) * 2;
  const inside = 1 - smooth(0.95, 1.0, r);
  if (inside <= 0.001) return [0, 0, 0, 0];
  // Outer jade-bronze bezel, antique gold ring, recessed warm stone basin
  let c = mix(hex('#e3d7be'), hex('#f4ebd8'), smooth(0.15, 0.9, v));
  // Subtle top-inner recess shadow inside the basin
  const innerShad = smooth(0.54, 0.74, r) * (1 - smooth(0.45, 0.85, v));
  c = mix(c, hex('#b6a586'), innerShad * 0.55);
  // Gold inner ring
  const goldIn = smooth(0.72, 0.76, r) * (1 - smooth(0.80, 0.84, r));
  c = mix(c, hex('#d9af5c'), goldIn);
  // Jade bezel band
  const jadeBand = smooth(0.79, 0.83, r) * (1 - smooth(0.92, 0.95, r));
  c = mix(c, mix(hex('#3c7d72'), hex('#21524b'), v), jadeBand);
  // Outer bronze-gold rim
  const outerRim = smooth(0.91, 0.95, r);
  c = mix(c, hex('#9e7b3f'), outerRim);
  return [Math.round(c[0]), Math.round(c[1]), Math.round(c[2]), Math.round(255 * inside)];
};

// Traditional cinnabar seal double-ring stamp.
const sealRingFill: Fill = (u, v) => {
  const r = Math.hypot(u - 0.5, v - 0.5) * 2;
  const outer = smooth(0.84, 0.88, r) * (1 - smooth(0.94, 0.98, r));
  const inner = smooth(0.72, 0.75, r) * (1 - smooth(0.78, 0.81, r));
  const wash = (1 - smooth(0.72, 0.76, r)) * 0.09;
  const a = Math.min(1, Math.max(outer * 0.9, inner * 0.6, wash));
  return [201, 70, 46, Math.round(255 * a)];
};

// Polished cinnabar notification dot with crisp warm-ivory halo ring.
const dotBadgeFill: Fill = (u, v) => {
  const r = Math.hypot(u - 0.5, v - 0.5) * 2;
  const inside = 1 - smooth(0.92, 1.0, r);
  if (inside <= 0.001) return [0, 0, 0, 0];
  let c = mix(hex('#e3573d'), hex('#b73520'), smooth(0.15, 0.88, v));
  // Tiny upper-left specular glint
  const spec = 1 - smooth(0.12, 0.34, Math.hypot(u - 0.36, v - 0.34) * 2);
  c = mix(c, hex('#ffcfc2'), spec * 0.55);
  // Crisp warm-ivory halo ring
  const halo = smooth(0.72, 0.80, r);
  c = mix(c, hex('#fff8e8'), halo);
  return [Math.round(c[0]), Math.round(c[1]), Math.round(c[2]), Math.round(255 * inside)];
};

const SHAPES: [string, number, number, Fill][] = [
  ['solid', 4, 4, () => [255, 255, 255, 255]],
  ['rr', 64, 64, rrFill(0.19, [255, 255, 255, 255])],
  ['rrLine', 64, 64, rrLine(0.19, [255, 255, 255, 255], 0.026)],
  ['rrSm', 32, 32, rrFill(0.18, [255, 255, 255, 255])],
  ['rrSmLine', 32, 32, rrLine(0.18, [255, 255, 255, 255], 0.044)],
  ['pill', 64, 32, rrFill(0.5, [255, 255, 255, 255])],
  ['pillLine', 64, 32, rrLine(0.5, [255, 255, 255, 255], 0.04)],
  ['plate', 96, 96, scrollPlate(96)],
  ['jadePlaque', 96, 64, jadePlaqueFill(96, 64)],
  ['jadeCard', 64, 64, xianxiaBtn('#2b7369', '#1c524c', '#e2b85f', '#72c2b488', 64, 9, 1.7)],
  ['jadeDock', 64, 64, jadeDockFill(64)],
  ['tabRail', 64, 36, tabRailFill(64, 36)],
  ['resPill', 64, 32, resPillFill(64, 32)],
  ['gemWell', 64, 64, gemWellFill],
  ['sealRing', 64, 64, sealRingFill],
  ['dot', 24, 24, dotBadgeFill],
  ['btnPrimary', 48, 48, xianxiaBtn('#ffd66b', '#e09128', '#8c551a', '#fff6cfcc', 48, 8, 1.5)],
  ['btnSecondary', 48, 48, xianxiaBtn('#f7f4e9', '#e3eadf', '#899f8f', '#ffffffcc', 48, 8, 1.4)],
  ['btnSelected', 48, 48, xianxiaBtn('#2a7268', '#1b504a', '#e2b85f', '#6bc0b277', 48, 8, 1.6)],
  ['btnDisabled', 48, 48, xianxiaBtn('#e7e0ce', '#d6ccb4', '#b4a58b', '#f8f3e866', 48, 8, 1.3)],
  ['btnLip', 48, 48, xianxiaLip('#97ae9f', '#728b7c', 48, 8)],
  ['btnGoldLip', 48, 48, xianxiaLip('#a6641d', '#7a4510', 48, 8)],
  ['btnCoralLip', 48, 48, xianxiaLip('#143e39', '#b88e42', 48, 8)],
  ['cardBack', 64, 64, xianxiaBtn('#235c56', '#153a37', '#d8ae58', '#68b6aa55', 64, 9, 1.8)],
  ['cardJade', 64, 64, xianxiaBtn('#b7e0c6', '#79ad98', '#3c6e60', '#eefcf299', 64, 9, 1.8)],
  ['cardAmber', 64, 64, xianxiaBtn('#ffd56b', '#df912a', '#8c551a', '#fff7d499', 64, 9, 1.8)],
  ['cardViolet', 64, 64, xianxiaBtn('#ddd0f5', '#ab92cf', '#6a548d', '#f7f1ff99', 64, 9, 1.8)],
  ['circleBtn', 64, 64, circleBtn(false)],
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
  ['shade', 8, 128, (_u, v) => [255, 255, 255, Math.round(255 * (1 - smooth(0, 1, v)))]],
  ['arrow', 16, 12, (u, v) => {
    return [255, 255, 255, Math.round(255 * Math.min(1, smooth(0.1, 0.6, u * (1 - Math.abs(v - 0.5) * 2 * (0.55 + (1 - u) * 0.45))) * 1.4))];
  }],
  // Composite inventory-cell frame: subtle luminous fill + crisp jewelry edge
  // + inner inset + top specular hairline, tinted per quality.
  ['cell', 64, 64, (u, v) => {
    const d = rrDist(u, v, .09) * 2;
    const inside = 1 - smooth(-0.02, 0.02, d);
    const edge = 1 - smooth(0.028, 0.068, Math.abs(d));
    const u2 = u * 64, v2 = v * 64;
    const inner = (u2 >= 3.5 && u2 <= 60.5 && v2 >= 3.5 && v2 <= 60.5) ? 0.14 : 0;
    const top = (v2 < 1.5 && u2 > 8 && u2 < 56) ? 0.82 : 0;
    const a = Math.max(0.22 * inside, 0.85 * edge, inner, top);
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
// Painted UI kit (assets/ui-kit.png via scripts/build_ui_kit.py): when the
// uiKit texture is loaded, its frames replace the procedural ones under the
// same keys, so every call site picks them up unchanged.
function applyUiKit(out: Record<string, UiSkinEntry>, kit: { texture: Texture2D } | undefined) {
  if (!kit?.texture) return;
  for (const [key, [x, y, w, h, l, t, r, b]] of Object.entries(UI_KIT_LAYOUT)) {
    const frame = new SpriteFrame();
    frame.texture = kit.texture;
    frame.rect = new Rect(x, y, w, h);
    frame.packable = false;
    frame.insetLeft = l; frame.insetTop = t; frame.insetRight = r; frame.insetBottom = b;
    out[key] = { frame };
  }
  (out as any).painted = true;
}
export function createUiSkin(assets?: any): UiSkin {
  const W = 1024, H = 512;
  const pixels = new Uint8Array(W * H * 4);
  const out: Record<string, UiSkinEntry> = {};
  const texture = new Texture2D();
  texture.reset({ width: W, height: H, format: Texture2D.PixelFormat.RGBA8888 });
  let x = 0, y = 0, shelf = 0;
  const pad = 2;
  const sorted = [...SHAPES].sort((a, b) => b[2] - a[2]);
  const NO_SLICE = new Set(['circleBtn', 'circleSelected', 'solid', 'circle', 'circleLine', 'ring', 'gemWell', 'sealRing', 'dot', 'arrow', 'spark', 'shade']);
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
    // 9-slice insets: keep rounded corners, filigree brackets, and stadium endcaps crisp.
    const isCapsule = name === 'tabRail' || name === 'resPill';
    const inset = NO_SLICE.has(name) ? 0 :
      name === 'jadeDock' ? 10 :
      Math.min(name === 'plate' || name === 'jadePlaque' ? 20 : 14, Math.floor(Math.min(w, h) * 0.34));
    frame.insetTop = isCapsule ? 10 : inset;
    frame.insetBottom = name === 'jadeDock' ? 4 : isCapsule ? 10 : inset;
    frame.insetLeft = isCapsule ? Math.ceil(h * 0.5) : inset;
    frame.insetRight = isCapsule ? Math.ceil(h * 0.5) : inset;
    out[name] = { frame };
    x += w + pad; shelf = Math.max(shelf, h + pad);
  }
  texture.uploadData(pixels);
  (out as any).atlas = texture;
  applyUiKit(out, assets?.uiKit);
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
