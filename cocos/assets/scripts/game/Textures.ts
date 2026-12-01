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
const mix = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t));
const mixRGB = (c1: [number, number, number], c2: [number, number, number], t: number): [number, number, number] => [
  Math.round(mix(c1[0], c2[0], t)),
  Math.round(mix(c1[1], c2[1], t)),
  Math.round(mix(c1[2], c2[2], t)),
];

function swordCrescentFill(
  rim: [number, number, number],
  deep: [number, number, number],
  mid: [number, number, number],
  core: [number, number, number],
): Fill {
  return (u, v) => {
    const dx = (u - 0.5) * 2, dy = (v - 0.5) * 2;
    const rOut = Math.hypot(dx, dy);
    const a = Math.atan2(dy, dx);
    // Sleek, calligraphic razor crescent: pinched wide at the leading nose,
    // sweeping cleanly into whisper-thin ribbon horns with flowing energy wisps.
    const wisp = Math.sin(a * 14) * 0.018 + Math.sin(a * 25 + 1.1) * 0.012;
    const rIn = Math.hypot(dx + 0.42, dy * 1.03);
    const outerMask = 1 - smooth(0.91, 0.955, rOut);
    const innerCut = smooth(0.76 + wisp, 0.85 + wisp, rIn);
    const tipFade = 1 - smooth(1.48, 1.98, Math.abs(a));
    const alpha = outerMask * innerCut * tipFade;
    if (alpha <= 0.005) return [0, 0, 0, 0];
    const bandWidth = Math.max(0.06, 0.93 - Math.max(0, 0.80 - 0.42 * Math.cos(a)));
    const depth = Math.max(0, Math.min(1, (0.93 - rOut) / bandWidth));
    const streak = 0.5 + 0.5 * Math.sin(a * 28 + depth * 12);
    let rgb: [number, number, number];
    if (rOut > 0.895) {
      rgb = mixRGB(core, rim, smooth(0.895, 0.935, rOut));
    } else if (depth < 0.34) {
      rgb = mixRGB(core, mid, smooth(0.10, 0.34, depth));
    } else {
      rgb = mixRGB(mid, deep, smooth(0.34, 0.92, depth) * (0.72 + 0.28 * streak));
    }
    // Soft inner trailing feather instead of a heavy dark inner outline
    const alphaSoft = alpha * (0.55 + 0.45 * (1 - smooth(0.55, 1.0, depth)));
    return [rgb[0], rgb[1], rgb[2], Math.round(255 * Math.min(1, alphaSoft * 1.2))];
  };
}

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
  // Fluffy Q-style Xianxia cloud puff with soft cream-shaded body and crisp outline
  ['cloudPuff', 128, 128, (u, v) => {
    const x = (u - 0.5) * 2, y = (v - 0.5) * 2;
    const lobes = [
      [0.0, -0.14, 0.56],
      [-0.42, 0.08, 0.44],
      [0.42, 0.08, 0.44],
      [0.0, 0.22, 0.48],
    ];
    let d = 9;
    for (const [cx, cy, rad] of lobes) {
      const ld = Math.hypot(x - cx, y - cy) - rad;
      if (ld < d) d = ld;
    }
    const alpha = 1 - smooth(-0.04, 0.09, d);
    if (alpha <= 0.005) return [255, 255, 255, 0];
    // Warm ivory top fading gently to soft cloud-gray underside + subtle rim
    const shade = Math.max(0, Math.min(1, (y + 0.65) * 0.62));
    const rim = smooth(-0.14, 0.02, d);
    const r = Math.round(255 - shade * 18 - rim * 22);
    const g = Math.round(253 - shade * 20 - rim * 24);
    const b = Math.round(248 - shade * 14 - rim * 18);
    return [r, g, b, Math.round(255 * alpha)];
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
  // --- High-contrast multi-hue VFX sprites for bright-arena rendering ---
  ['swordArc', 256, 256, swordCrescentFill(
    [10, 42, 86], [24, 96, 214], [18, 224, 255], [248, 255, 255],
  )],
  ['flameArc', 256, 256, swordCrescentFill(
    [122, 16, 4], [228, 44, 8], [255, 138, 20], [255, 246, 188],
  )],
  ['swordTrail', 128, 48, (u, v) => {
    // Three flowing silk-like sword-qi ribbons + trailing luminous motes (NOT a rigid V-cone).
    const tail = Math.pow(smooth(0.02, 0.88, u), 1.25) * (1 - smooth(0.92, 1.0, u));
    const dv = v - 0.5;
    const wave = Math.sin(u * 10.5) * 0.055 * (1 - u * 0.5);
    const coreBand = Math.exp(-Math.pow((dv - wave * 0.5) / (0.04 + 0.065 * u), 2));
    const upperRibbon = Math.exp(-Math.pow((dv - (0.13 + 0.14 * u) + wave) / 0.045, 2)) * 0.78;
    const lowerRibbon = Math.exp(-Math.pow((dv + (0.13 + 0.14 * u) + wave) / 0.045, 2)) * 0.78;
    // Sparkling qi motes scattered in the wake
    const mote1 = Math.exp(-((u - 0.32) ** 2 * 140 + (dv - 0.16) ** 2 * 220)) * 0.9;
    const mote2 = Math.exp(-((u - 0.56) ** 2 * 140 + (dv + 0.19) ** 2 * 220)) * 0.9;
    const mote3 = Math.exp(-((u - 0.20) ** 2 * 160 + (dv + 0.06) ** 2 * 260)) * 0.7;
    const energy = Math.min(1, (coreBand + upperRibbon + lowerRibbon) * tail + mote1 + mote2 + mote3);
    if (energy <= 0.015) return [0, 0, 0, 0];
    let rgb: [number, number, number];
    if (coreBand * tail > 0.55 || mote1 + mote2 > 0.5) rgb = [244, 255, 255];
    else if (energy > 0.38) rgb = mixRGB([26, 224, 255], [220, 252, 255], smooth(0.38, 0.85, energy));
    else rgb = mixRGB([14, 96, 198], [26, 212, 248], smooth(0.05, 0.38, energy));
    return [rgb[0], rgb[1], rgb[2], Math.round(255 * Math.min(1, energy * 0.92))];
  }],
  ['impactSlash', 192, 192, (u, v) => {
    const dx = (u - 0.5) * 2, dy = (v - 0.5) * 2;
    const r = Math.hypot(dx, dy);
    if (r > 0.98) return [0, 0, 0, 0];
    // Razor-sharp calligraphic X-cross sword cuts + blazing core + crisp flying spark motes
    const c1 = Math.abs(dx * 0.86 + dy * 0.51);
    const l1 = Math.abs(-dx * 0.51 + dy * 0.86);
    const slash1 = (1 - smooth(0.02, 0.075 * (1 - l1 * 0.72), c1)) * (1 - smooth(0.75, 0.96, l1));
    const c2 = Math.abs(dx * 0.42 - dy * 0.91);
    const l2 = Math.abs(dx * 0.91 + dy * 0.42);
    const slash2 = (1 - smooth(0.018, 0.058 * (1 - l2 * 0.75), c2)) * (1 - smooth(0.58, 0.82, l2)) * 0.88;
    const core = Math.exp(-r * r * 14);
    // Crisp diamond spark motes around the hit
    const a = Math.atan2(dy, dx);
    const sparkWave = Math.pow(Math.max(0, Math.cos(a * 6 + 0.5)), 16);
    const sparks = sparkWave * smooth(0.45, 0.56, r) * (1 - smooth(0.68, 0.84, r)) * 0.9;
    const mask = Math.min(1, Math.max(slash1, slash2, core, sparks));
    if (mask <= 0.01) return [0, 0, 0, 0];
    let rgb: [number, number, number];
    if (core > 0.45 || mask > 0.82) rgb = [255, 255, 248];
    else if (sparks > 0.35) rgb = [255, 224, 108];
    else rgb = mixRGB([22, 178, 245], [255, 240, 160], smooth(0.25, 0.75, mask));
    return [rgb[0], rgb[1], rgb[2], Math.round(255 * Math.min(1, mask * 1.15))];
  }],
  ['runeSeal', 256, 256, (u, v) => {
    const dx = (u - 0.5) * 2, dy = (v - 0.5) * 2;
    const r = Math.hypot(dx, dy);
    if (r > 0.99) return [0, 0, 0, 0];
    const a = Math.atan2(dy, dx);
    // Crisp double sacred formation rings
    const outerRing = smooth(0.90, 0.918, r) * (1 - smooth(0.952, 0.97, r));
    const innerRing = smooth(0.72, 0.735, r) * (1 - smooth(0.755, 0.77, r));
    const coreRing = smooth(0.24, 0.255, r) * (1 - smooth(0.275, 0.29, r));
    // 8 delicate Bagua-style double rune dashes between outer & inner rings
    const tickAng = Math.abs(Math.sin(a * 4));
    const ticks = (1 - smooth(0.04, 0.085, tickAng)) * smooth(0.77, 0.79, r) * (1 - smooth(0.89, 0.905, r));
    // Inner 8-pointed sword-array star (two rotated squares)
    const sq1 = Math.max(Math.abs(dx), Math.abs(dy));
    const sq2 = Math.max(Math.abs(dx * 0.707 + dy * 0.707), Math.abs(-dx * 0.707 + dy * 0.707));
    const star1 = smooth(0.50, 0.515, sq1) * (1 - smooth(0.535, 0.55, sq1));
    const star2 = smooth(0.50, 0.515, sq2) * (1 - smooth(0.535, 0.55, sq2));
    const fill = (1 - smooth(0.84, 0.95, r)) * 0.08 + Math.exp(-r * r * 10) * 0.22;
    const line = Math.min(1, outerRing + innerRing * 0.85 + coreRing * 0.75 + ticks * 0.85 + (star1 + star2) * 0.72);
    const alpha = Math.min(1, Math.max(fill, line));
    if (alpha <= 0.005) return [0, 0, 0, 0];
    let rgb: [number, number, number];
    if (r > 0.946) rgb = [164, 88, 14];
    else if (line > 0.45) rgb = mixRGB([236, 174, 42], [255, 250, 210], smooth(0.50, 0.95, line));
    else rgb = [242, 206, 98];
    return [rgb[0], rgb[1], rgb[2], Math.round(255 * alpha)];
  }],
  ['skyPillar', 128, 256, (u, v) => {
    const du = Math.abs(u - 0.5) * 2;
    // Tapered celestial sword-light lance: razor-sharp core + diagonal spiraling wind ribbons
    const coreW = 0.24 + 0.16 * Math.pow(v, 1.4);
    const auraW = 0.58 + 0.36 * Math.pow(v, 1.8);
    const coreMask = 1 - smooth(coreW * 0.55, coreW, du);
    const auraMask = (1 - smooth(auraW * 0.5, auraW, du)) * 0.55;
    const spiral = Math.pow(0.5 + 0.5 * Math.sin((u - 0.5) * 14 + v * 16), 4) * (1 - smooth(auraW * 0.75, auraW, du)) * 0.65;
    const topFade = smooth(0.0, 0.22, v);
    const botFade = 1 - smooth(0.92, 1.0, v) * 0.3;
    const energy = Math.min(1, (coreMask + auraMask + spiral) * topFade * botFade);
    if (energy <= 0.01) return [0, 0, 0, 0];
    let rgb: [number, number, number];
    if (coreMask > 0.55) rgb = [255, 255, 246];
    else if (spiral > 0.30) rgb = [255, 232, 134];
    else rgb = mixRGB([26, 216, 255], [14, 72, 152], smooth(0.15, 0.92, du / Math.max(0.08, auraW)));
    return [rgb[0], rgb[1], rgb[2], Math.round(255 * Math.min(1, energy * 1.08))];
  }],
  ['craterBurst', 256, 256, (u, v) => {
    const dx = (u - 0.5) * 2, dy = (v - 0.5) * 2;
    const r = Math.hypot(dx, dy);
    if (r > 0.99) return [0, 0, 0, 0];
    const a = Math.atan2(dy, dx);
    // Crisp shattering shockwave ring + 12 sharp radial sword-qi lances bursting outward
    const ring = smooth(0.80, 0.84, r) * (1 - smooth(0.91, 0.95, r));
    const innerRing = smooth(0.54, 0.57, r) * (1 - smooth(0.61, 0.64, r)) * 0.65;
    const spikeWave = Math.pow(Math.abs(Math.cos(a * 6 + 0.25)), 9);
    const spikes = (1 - smooth(0.18 + spikeWave * 0.76, 0.24 + spikeWave * 0.78, r)) * smooth(0.14, 0.26, r) * spikeWave;
    const center = Math.exp(-r * r * 14) * 0.95;
    const alpha = Math.min(1, Math.max(ring, innerRing, spikes * 0.95, center));
    if (alpha <= 0.008) return [0, 0, 0, 0];
    let rgb: [number, number, number];
    if (r > 0.90) rgb = [14, 72, 138];
    else if (center > 0.45 || (ring > 0.65 && r > 0.84 && r < 0.885)) rgb = [255, 253, 236];
    else rgb = mixRGB([255, 214, 82], [28, 226, 255], smooth(0.28, 0.80, r));
    return [rgb[0], rgb[1], rgb[2], Math.round(255 * alpha)];
  }],
  ['flameRing', 256, 256, (u, v) => {
    const dx = (u - 0.5) * 2, dy = (v - 0.5) * 2;
    const r = Math.hypot(dx, dy);
    const a = Math.atan2(dy, dx);
    // Flowing spirit-fire ring: organic swirling flame tongues licking outward,
    // airy warm interior, blazing incandescent gold-white core ribbon, floating ember sparks.
    const swirl = Math.sin(a * 9 + r * 11) * 0.026 + Math.sin(a * 17 - r * 9 + 1.2) * 0.015;
    const rr = r + swirl;
    if (rr > 0.995) return [0, 0, 0, 0];
    const outer = 1 - smooth(0.92, 0.985, rr);
    // Airy, light translucent inner heat haze so hero & stone ground stay crystal clear
    const fill = (0.06 + 0.18 * Math.pow(Math.min(1, rr / 0.84), 2.6)) * (1 - smooth(0.84, 0.93, rr));
    // Multi-layered flowing fire ribbon band
    const flameBand = smooth(0.76, 0.84, rr) * outer;
    const hotCore = smooth(0.81, 0.845, rr) * (1 - smooth(0.865, 0.90, rr));
    // Scattered floating ember motes just outside the flame edge
    const emberWave = Math.pow(Math.max(0, Math.sin(a * 15 + 0.4)), 18);
    const embers = emberWave * smooth(0.90, 0.93, r) * (1 - smooth(0.96, 0.99, r)) * 0.95;
    const alpha = Math.min(1, Math.max(fill * outer, flameBand * 0.95, embers));
    if (alpha <= 0.008) return [0, 0, 0, 0];
    let rgb: [number, number, number];
    if (embers > 0.4) rgb = [255, 224, 96];
    else if (hotCore > 0.45) rgb = mixRGB([255, 248, 200], [255, 194, 52], 1 - hotCore);
    else if (rr > 0.895) rgb = mixRGB([224, 38, 8], [146, 18, 6], smooth(0.895, 0.965, rr));
    else if (rr > 0.80) rgb = mixRGB([255, 146, 26], [238, 52, 12], smooth(0.80, 0.90, rr));
    else rgb = [255, 148, 42];
    return [rgb[0], rgb[1], rgb[2], Math.round(255 * alpha)];
  }],
  // --- 锐利粒子形状（用于按职业与事件分流的 Cocos ParticleSystem2D 爆发） ---
  ['sparkNeedle', 64, 64, (u, v) => {
    const dx = Math.abs(u - 0.5) * 2, dy = Math.abs(v - 0.5) * 2;
    const len = 1 - smooth(0.45, 0.96, dx);
    const wid = 1 - smooth(0.05, 0.24 * (1 - dx * 0.72), dy);
    const core = Math.exp(-(dx * dx * 8 + dy * dy * 48));
    const a = Math.min(1, len * wid * 1.2 + core * 0.9);
    return [255, 255, 255, Math.round(255 * a)];
  }],
  ['diamondStar', 64, 64, (u, v) => {
    const dx = Math.abs(u - 0.5) * 2, dy = Math.abs(v - 0.5) * 2;
    const r = Math.hypot(dx, dy);
    const cross = Math.max(
      (1 - smooth(0.04, 0.16, dx)) * (1 - smooth(0.55, 0.96, dy)),
      (1 - smooth(0.04, 0.16, dy)) * (1 - smooth(0.55, 0.96, dx)),
    );
    const diamond = 1 - smooth(0.32, 0.44, dx + dy);
    const a = Math.min(1, Math.max(cross, diamond) * (1 - smooth(0.85, 1.0, r)));
    return [255, 255, 255, Math.round(255 * a)];
  }],
  ['arcBolt', 64, 64, (u, v) => {
    const zig = Math.sin(u * Math.PI * 3.5) * 0.13 + Math.sin(u * Math.PI * 7.0) * 0.05;
    const d = Math.abs((v - 0.5) - zig);
    const cap = Math.min(smooth(0.02, 0.18, u), 1 - smooth(0.82, 0.98, u));
    const band = (1 - smooth(0.03, 0.13, d)) * cap;
    return [255, 255, 255, Math.round(255 * Math.min(1, band * 1.25))];
  }],
  ['smokePuff', 64, 64, (u, v) => {
    const dx = (u - 0.5) * 2, dy = (v - 0.5) * 2;
    const b1 = Math.exp(-(dx * dx + dy * dy) * 3.2);
    const b2 = Math.exp(-((dx - 0.24) ** 2 + (dy + 0.18) ** 2) * 5.2) * 0.72;
    const b3 = Math.exp(-((dx + 0.24) ** 2 + (dy + 0.14) ** 2) * 5.6) * 0.70;
    const b4 = Math.exp(-(dx * dx + (dy - 0.25) ** 2) * 5.4) * 0.65;
    const r = Math.hypot(dx, dy);
    const a = Math.min(1, (b1 + b2 + b3 + b4) * 0.72 * (1 - smooth(0.68, 0.98, r)));
    return [255, 255, 255, Math.round(255 * a)];
  }],
];

export interface ShapeEntry { frame: SpriteFrame }
export type Textures = Record<string, ShapeEntry> & { atlas: Texture2D };
export function createTextures(): Textures {
  const W = 1024, H = 2048;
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
  // free band (y 1792..2048 → 8 per row × 2 rows) before standalone fallback.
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
    const ox = (A.ringX % 8) * w, oy = 1792 + Math.floor(A.ringX / 8) * w;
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
