import { Texture2D, SpriteFrame, Rect } from 'cc';

// Primitive shapes as textures, generated once at startup into a single
// atlas. Every soft edge, ring, bar, gradient and VFX shape in the
// battlefield is a tinted Sprite sub-frame of this one texture — all of them
// batch into a single draw call per material.
type Fill = (u: number, v: number) => [number, number, number, number];
interface AtlasEntry { x: number; y: number; w: number; h: number; fill: Fill; }

const smooth = (a: number, b: number, t: number) => {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

function polyOutline(sides: number): Fill {
  return (u, v) => {
    const dx = (u - 0.5) * 2, dy = (v - 0.5) * 2;
    const a = Math.atan2(dy, dx) + Math.PI / 2; // vertex at top
    const seg = Math.PI * 2 / sides;
    const d = Math.cos(((a % seg) + seg) % seg - seg / 2) * Math.hypot(dx, dy);
    // ~3% band — legacy strokes these outlines at 1.8-2.2px.
    const border = smooth(0.90, 0.94, d) * (1 - smooth(0.965, 0.995, d));
    return [255, 255, 255, Math.round(255 * Math.min(1, border * 1.6))];
  };
}

const SHAPES: [string, number, number, Fill][] = [
  ['px', 1, 1, () => [255, 255, 255, 255]],
  ['disc', 128, 128, (u, v) => {
    const r = Math.hypot(u - 0.5, v - 0.5) * 2;
    return [255, 255, 255, Math.round(255 * (1 - smooth(0.94, 1.0, r)))];
  }],
  ['soft', 128, 128, (u, v) => {
    const r2 = ((u - 0.5) ** 2 + (v - 0.5) ** 2) * 4;
    const falloff = (0.63 * Math.exp(-r2 * 3.6) + 0.37 * Math.exp(-r2 * 18))
      * (1 - smooth(0.55, 1.0, r2));
    return [255, 255, 255, Math.round(255 * Math.min(1, falloff))];
  }],
  ['ring', 256, 256, (u, v) => {
    const r = Math.hypot(u - 0.5, v - 0.5) * 2;
    const edge = smooth(0.93, 0.97, r) * (1 - smooth(0.99, 1.0, r));
    return [255, 255, 255, Math.round(255 * Math.min(1, edge * 1.25))];
  }],
  // Drop pillar: legacy trapezoid — narrow top (half/3) → full half at base,
  // vertical alpha 0→0.47→0.9.
  ['beam', 16, 64, (u, v) => {
    const halfW = 0.5 * (0.33 + 0.67 * v);
    const side = smooth(halfW + 0.08, halfW, Math.abs(u - 0.5));
    const a = smooth(0.05, 0.5, v) * (1 - smooth(0.92, 1, v) * 0.12);
    return [255, 255, 255, Math.round(255 * side * a)];
  }],
  ['mist', 128, 16, (u) => [255, 255, 255, Math.round(255 * smooth(0, 0.45, u))]],
  ['fog', 256, 256, (u, v) => {
    const r = Math.hypot(u - 0.5, v - 0.5) * 2;
    return [255, 255, 255, Math.round(255 * smooth(0.34, 1.05, r))];
  }],
  ['ray', 64, 16, (u, v) => {
    const cap = Math.min(u, 1 - u) * 2;
    const across = 1 - Math.abs(v - 0.5) * 2;
    return [255, 255, 255, Math.round(255 * Math.min(1, smooth(0, 0.55, Math.min(cap, across)) * 1.15))];
  }],
  ['crescent', 256, 256, (u, v) => {
    const dx = u - 0.5, dy = v - 0.5, r = Math.hypot(dx, dy) * 2;
    const a = Math.atan2(dy, dx);
    const arc = 1 - smooth(0.86, 1.0, Math.abs(a));
    const band = smooth(0.44, 0.62, r) * (1 - smooth(0.94, 1.0, r));
    return [255, 255, 255, Math.round(255 * Math.min(1, arc * band * 1.2))];
  }],
  ['flare', 128, 128, (u, v) => {
    const dx = (u - 0.5) * 2, dy = (v - 0.5) * 2, r = Math.hypot(dx, dy);
    const a = Math.abs(Math.atan2(dy, dx));
    const spike = Math.max(0, 1 - Math.min(a, Math.abs(a - Math.PI / 2), Math.abs(a - Math.PI),
      Math.abs(a - Math.PI * 1.5)) / (0.24 + r * 0.55));
    const core = Math.exp(-r * r * 9);
    return [255, 255, 255, Math.round(255 * Math.min(1, spike * (1 - smooth(0.5, 1, r)) + core))];
  }],
  ['poly3', 256, 256, polyOutline(3)],
  ['poly4', 256, 256, polyOutline(4)],
  ['star6', 256, 256, polyOutline(6)],
  ['star8', 256, 256, polyOutline(8)],
  ['beamTrap', 64, 256, (u, v) => {
    const half = 0.5 - v * 0.32;
    const side = smooth(half + 0.06, half, Math.abs(u - 0.5));
    const fade = 1 - v * 0.55;
    return [255, 255, 255, Math.round(255 * side * fade)];
  }],
  ['cone', 128, 64, (u, v) => {
    const half = (1 - u) * 0.5;
    const inside = Math.abs(v - 0.5) <= half ? 1 : smooth(half + 0.04, half, Math.abs(v - 0.5));
    return [255, 255, 255, Math.round(255 * inside * (1 - u * 0.25))];
  }],
  ['bolt', 96, 24, (u, v) => {
    // Legacy trail gradient: transparent tail → bright head (alpha 0→0.53→0.87).
    const head = Math.pow(smooth(0, 1, u), 2.4) * (1 - smooth(0.97, 1, u));
    const across = 1 - Math.abs(v - 0.5) * 2;
    return [255, 255, 255, Math.round(255 * head * smooth(0, 0.6, across))];
  }],
];

export interface ShapeEntry { frame: SpriteFrame }
export type Textures = Record<string, ShapeEntry> & { atlas: Texture2D };
export function createTextures(): Textures {
  const W = 1024, H = 1024;
  const pixels = new Uint8Array(W * H * 4);
  const out: Record<string, ShapeEntry> = {};
  const texture = new Texture2D();
  texture.reset({ width: W, height: H, format: Texture2D.PixelFormat.RGBA8888 });
  // Shelf pack: sort by height desc, advance y by the shelf height.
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
    out[name] = { frame };
    x += w; shelf = Math.max(shelf, h);
  }
  texture.uploadData(pixels);
  atlasState = { texture, pixels, ringX: 0 };
  (out as any).atlas = texture;
  return out as Textures;
}

// Pixel-accurate ring strokes: legacy draws fixed px widths, so the annulus
// band must scale with the sprite. Buckets are baked into the shared atlas
// lazily (reserve RING_SHELF_Y..H), falling back to standalone textures only
// when the shelf is full. Re-uploads the full atlas per new bucket — rare.
let atlasState: { texture: Texture2D; pixels: Uint8Array; ringX: number } | null = null;
const ringBuckets = new Map<number, SpriteFrame>();
export function ringFrame(strokePx: number, diameterPx: number) {
  const frac = Math.max(0.01, Math.min(0.5, strokePx / diameterPx));
  // Coarse buckets keep the atlas shelf small: ≤16 slots of 128² fit the
  // free band (y 768..1024 → 8 per row × 2 rows) before standalone fallback.
  const bucket = Math.round(frac * 20) / 20;
  let f = ringBuckets.get(bucket);
  if (f) return f;
  const band = Math.min(0.45, bucket * 2);
  const w = 128;
  const bake = (put: (px: number, py: number, a: number) => void) => {
    for (let py = 0; py < w; py++) for (let px = 0; px < w; px++) {
      const r = Math.hypot(px / (w - 1) - 0.5, py / (w - 1) - 0.5) * 2;
      const edge = smooth(1 - band - 0.04, 1 - band, r) * (1 - smooth(0.99, 1.0, r));
      put(px, py, Math.round(255 * Math.min(1, edge * 1.4)));
    }
  };
  f = new SpriteFrame();
  const A = atlasState;
  if (A && A.ringX < 16) {
    const ox = (A.ringX % 8) * w, oy = 768 + Math.floor(A.ringX / 8) * w;
    bake((px, py, a) => {
      const i = ((oy + py) * 1024 + ox + px) * 4;
      A.pixels[i] = A.pixels[i + 1] = A.pixels[i + 2] = 255;
      A.pixels[i + 3] = a;
    });
    A.texture.uploadData(A.pixels);
    f.texture = A.texture;
    f.rect = new Rect(ox, oy, w, w);
    A.ringX++;
  } else {
    const pixels = new Uint8Array(w * w * 4);
    bake((px, py, a) => { const i = (py * w + px) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = 255; pixels[i + 3] = a; });
    const texture = new Texture2D();
    texture.reset({ width: w, height: w, format: Texture2D.PixelFormat.RGBA8888 });
    texture.uploadData(pixels);
    f.texture = texture;
  }
  f.packable = false;
  ringBuckets.set(bucket, f);
  return f;
}
