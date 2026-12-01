import { Node, Sprite, Label, UITransform, Color, Layers, Font,
  Material, EffectAsset, gfx, Texture2D, ParticleSystem2D, director } from 'cc';
import { Textures, ringFrame } from '../Textures';
import { frameFor } from '../Frames';
import { rgba } from '../transform.js';
import { describeFx, burstTriggers, BURST_MAX } from '../fx.js';

const FLOW_SHAPES = new Set(['swordTrail', 'skyPillar', 'flameRing', 'runeSeal']);

// Native retained-mode world FX: every prim emitted by game/fx.js maps to a
// pooled Sprite inside a per-texture group parent, so each texture+material
// combination stays contiguous and batches into a handful of draw calls.
// No Graphics, no per-frame geometry — only transforms, colors and frames.

function toColor(value: any, alpha = 1): Color {
  try {
    const [r, g, b, a] = rgba(typeof value === 'string' ? value : '#ffffff');
    return new Color(r, g, b, Math.round(a * alpha));
  } catch { return new Color(255, 255, 255, Math.round(255 * alpha)); }
}
function ui(node: Node, w: number, h: number) {
  const t = node.getComponent(UITransform) || node.addComponent(UITransform);
  t.setContentSize(Math.max(1, w), Math.max(1, h));
}

interface Group { parent: Node; sprites: Sprite[]; used: number; }

export class FxLayer {
  node: Node;
  addMat: Material | null = null;
  flowAlphaMat: Material | null = null;
  flowAddMat: Material | null = null;
  private groups = new Map<string, Group>();
  private texts: { node: Node; bg: Sprite; border: Sprite; shadow: Label; main: Label; last: string }[] = [];
  private textUsed = 0;
  livePrims = 0;
  lastPrims: any[] = [];
  burstsOn = true;
  private bursts: ParticleSystem2D[] = [];
  private textBgs!: Group;
  private textLabs!: Group;
  private prev: any = { effects: new Set(), enemies: new Map(), drops: new Map(), bossHp: new Map() };

  constructor(parent: Node, private assets: any, private textures: Textures,
    private font: Font | null, private textParent?: Node, vfxFlow?: EffectAsset) {
    this.node = new Node('vfx');
    this.node.layer = Layers.Enum.UI_2D;
    this.node.addComponent(UITransform);
    this.node.parent = parent;
    // Shared additive material cloned from the builtin sprite material once;
    // every additive prim sprite points at this same Material so they batch.
    const probe = new Node('mat-probe');
    probe.layer = Layers.Enum.UI_2D;
    const probeSprite = probe.addComponent(Sprite);
    const base = probeSprite.sharedMaterial;
    if (base) {
      const m = new Material();
      m.copy(base);
      m.overridePipelineStates({ blendState: { targets: [{
        blend: true, blendSrc: gfx.BlendFactor.SRC_ALPHA, blendDst: gfx.BlendFactor.ONE,
        blendSrcAlpha: gfx.BlendFactor.ONE, blendDstAlpha: gfx.BlendFactor.ONE_MINUS_SRC_ALPHA,
      }] } });
      this.addMat = m;
    }
    probe.destroy();
    if (vfxFlow) {
      for (const [tech, field] of [[0, 'flowAlphaMat'], [1, 'flowAddMat']] as const) {
        const mat = new Material();
        mat.initialize({ effectAsset: vfxFlow, technique: tech });
        if (mat.passes[0]?.tryCompile()) (this as any)[field] = mat;
        else mat.destroy();
      }
    }
    // 确定性渲染层序：地面贴花/阵法 -> 地面流光 -> 脚底灵阵 -> 常规实体 -> 流光透明层 -> 飞剑 -> 边框环 -> 加法高亮 -> 流光加法层
    for (const key of ['ground', 'ground-flow', 'atlas-plain:vfxAura', 'plain', 'flow-alpha', 'atlas-plain:cloudwakeIcons', 'ringW', 'vfx', 'flow-add'])
      this.group(key);
  }

  private group(key: string): Group {
    let g = this.groups.get(key);
    if (!g) {
      const parent = new Node('fx-' + key);
      parent.layer = Layers.Enum.UI_2D;
      parent.addComponent(UITransform);
      parent.parent = this.node;
      g = { parent, sprites: [], used: 0 };
      this.groups.set(key, g);
    }
    return g;
  }

  private frame(p: any, lowQuality = false): { frame: any; additive: boolean; key: string; mat?: Material | null } | null {
    if (p.tex === 'atlas' && p.frame) {
      const img = this.assets[p.frame.image];
      if (!img?.width) return null;
      const cell = p.frame.sw ?? img.width / (p.frame.cols || 1);
      const sh = p.frame.sh ?? cell;
      const f = frameFor(img, (p.frame.index % (p.frame.cols || 1)) * cell,
        Math.floor(p.frame.index / (p.frame.cols || 1)) * sh, cell, sh);
      const additive = !p.plain;
      return { frame: f, additive, key: (additive ? 'atlas:' : 'atlas-plain:') + p.frame.image };
    }
    if (p.tex === 'ringW')
      return { frame: ringFrame(p.width || 2, p.w), additive: false, key: 'ringW' };
    const t = (this.textures as any)[p.tex];
    if (!t) return null;
    if (!lowQuality && FLOW_SHAPES.has(p.tex)) {
      if (p.layer === 'ground' && this.flowAlphaMat)
        return { frame: t.frame, additive: false, key: 'ground-flow', mat: this.flowAlphaMat };
      if (p.plain && this.flowAlphaMat)
        return { frame: t.frame, additive: false, key: 'flow-alpha', mat: this.flowAlphaMat };
      if (!p.plain && this.flowAddMat)
        return { frame: t.frame, additive: true, key: 'flow-add', mat: this.flowAddMat };
    }
    // All generated shapes live in one atlas: additive prims share the
    // 'vfx' batch (1 draw call), plain prims batch per material too.
    if (p.layer === 'ground') return { frame: t.frame, additive: false, key: 'ground' };
    return { frame: t.frame, additive: !p.plain, key: p.plain ? 'plain' : 'vfx' };
  }

  sync(g: any, pos: (x: number, y: number, z?: number) => { x: number; y: number },
    GROUND: any, QUALITY: any[], brightArena = false, lowQuality = false) {
    for (const gr of this.groups.values()) gr.used = 0;
    this.textUsed = 0;
    const tierOf = () => g.profile?.inventory?.find((i: any) =>
      i.uid === g.profile?.equipped?.weapon)?.tier ?? 0;
    const fx = describeFx(g, pos, GROUND, QUALITY, tierOf, 432, brightArena);
    this.lastPrims = fx.prims;
    let live = 0;
    for (const p of fx.prims) {
      const resolved = this.frame(p, lowQuality);
      if (!resolved) continue;
      const gr = this.group(resolved.key);
      let s = gr.sprites[gr.used];
      if (!s) {
        const n = new Node('p');
        n.layer = Layers.Enum.UI_2D;
        n.addComponent(UITransform);
        n.parent = gr.parent;
        s = n.addComponent(Sprite);
        s.sizeMode = Sprite.SizeMode.CUSTOM;
        gr.sprites.push(s);
      }
      const targetMat = resolved.mat ?? (resolved.additive ? this.addMat : null);
      if (s.customMaterial !== targetMat) s.customMaterial = targetMat;
      gr.used++; live++;
      s.spriteFrame = resolved.frame;
      s.node.active = true;
      ui(s.node, p.w, p.h);
      s.node.setPosition(p.x, -p.y, 0);
      s.node.angle = p.rot ? -p.rot * 180 / Math.PI : 0;
      (s as any).flipX = !!p.frame?.flip;
      s.color = toColor(p.color, p.alpha);
    }
    for (const gr of this.groups.values())
      for (let i = gr.used; i < gr.sprites.length; i++) gr.sprites[i].node.active = false;
    this.livePrims = live;
    // Pooled damage/heal/skill text. Two sub-layers keep the batcher happy:
    // every pill bg/border sprite is adjacent (one px-texture batch), and all
    // CHAR labels share one font atlas (one batch) — ~3 drawcalls total
    // instead of ~3 per entry.
    if (!this.textBgs) {
      // Badge/texts render above icons/bars/labels (legacy draws g.texts
      // last in the world pass) — host them in the dedicated top layer.
      const host = this.textParent ?? this.node;
      for (const [key, ref] of [['text-bgs', 'textBgs'], ['text-labs', 'textLabs']] as const) {
        const n = new Node(key);
        n.layer = Layers.Enum.UI_2D;
        n.addComponent(UITransform);
        n.parent = host;
        (this as any)[ref] = { parent: n, sprites: [], used: 0 };
      }
    }
    for (const t of fx.texts) {
      let v = this.texts[this.textUsed];
      if (!v) {
        const mk = (parent: Node, name: string) => {
          const n = new Node(name);
          n.layer = Layers.Enum.UI_2D;
          n.addComponent(UITransform);
          n.parent = parent;
          return n;
        };
        const bg = mk(this.textBgs.parent, 'bg').addComponent(Sprite);
        bg.spriteFrame = this.textures.px.frame;
        const border = mk(this.textBgs.parent, 'bd').addComponent(Sprite);
        border.spriteFrame = this.textures.px.frame;
        const shadow = this.makeLabel(mk(this.textLabs.parent, 'sh'), 'sh');
        const main = this.makeLabel(mk(this.textLabs.parent, 'm'), 'm');
        v = { node: main.node, bg, border, shadow, main, last: '' };
        this.texts.push(v);
      }
      this.textUsed++;
      const text = String(t.text);
      // One label per text: outline replaces the offset shadow copy so the
      // batch sees half the label draw items.
      v.shadow.node.active = false;
      v.main.enableOutline = true;
      const damage = brightArena && t.channel === 'damage';
      const isCrit = text.startsWith('暴');
      v.main.outlineColor = toColor(isCrit ? '#3a0e06' : damage ? '#3b1218' : '#0b1520', damage || isCrit ? 1 : .82);
      v.main.outlineWidth = isCrit ? 2.6 : damage ? 2.2 : 1.6;
      v.main.node.active = true;
      v.main.node.setPosition(t.x, -t.y, 0);
      const sc = t.scale ?? 1;
      v.main.node.setScale(sc, sc, 1);
      v.main.fontSize = t.size;
      v.main.lineHeight = t.size + 2;
      if (v.last !== text + t.size) v.main.string = text;
      v.main.color = toColor(t.color, t.alpha);
      v.last = text + t.size;
      if (t.channel === 'skill' && t.pill) {
        // Legacy pill: colored border 2px behind the dark body.
        v.border.node.active = true;
        ui(v.border.node, t.pill.w + 2, t.pill.h + 2);
        v.border.node.setPosition(t.x, -t.y, -0.1);
        v.border.color = toColor(t.pill.border, t.alpha);
        v.bg.node.active = true;
        ui(v.bg.node, t.pill.w, t.pill.h);
        v.bg.node.setPosition(t.x, -t.y, 0);
        v.bg.color = toColor(t.pill.fill, t.alpha);
      } else {
        v.bg.node.active = false;
        v.border.node.active = false;
      }
      v.main.isBold = !!t.bold;
    }
    for (let i = this.textUsed; i < this.texts.length; i++) {
      const v = this.texts[i];
      v.shadow.node.active = false; v.main.node.active = false;
      v.bg.node.active = false; v.border.node.active = false;
    }
    this.syncBursts(g, pos);
  }

  // Event-driven ParticleSystem2D bursts — Cocos-native enhancement layer.
  // Pure state-diff triggers from game/fx.js; pooled, ≤ BURST_MAX live.
  private syncBursts(g: any, pos: any) {
    if (!this.burstsOn) { this.prev = burstTriggers(this.prev, g, pos).next;
      for (const ps of this.bursts) ps.node.active = false; return; }
    const { bursts, next } = burstTriggers(this.prev, g, pos);
    this.prev = next;
    const palette: Record<string, string[]> = {
      sword: ['#40f4ff', '#8fffd0', '#ffffff'],
      thunder: ['#d9b5ff', '#a770ff', '#ffffff'],
      spear: ['#ffcf66', '#ff7b24', '#ffffff'],
    };
    const colors = palette[g.profile?.classId || 'sword'] || palette.sword;
    const sizes: Record<string, [number, number]> = {
      land: [34, 6], kill: [28, 4.8], killElite: [46, 6.5], killBoss: [72, 8.5],
      bossPhase: [78, 9], pickup: [22, 3.8], crit: [26, 4.2], salvage: [24, 4],
      parry: [36, 5.2],
    };
    for (const b of bursts) {
      let ps = this.bursts.find(p => !p.node.active) ?? null;
      if (!ps) {
        if (this.bursts.length >= BURST_MAX) {
          ps = this.bursts[0]; // recycle oldest
        } else {
          const n = new Node('burst');
          n.layer = Layers.Enum.UI_2D;
          n.addComponent(UITransform);
          n.parent = this.node;
          ps = n.addComponent(ParticleSystem2D);
          ps.customMaterial = this.addMat;
          ps.spriteFrame = this.textures.flare.frame;
          ps.playOnLoad = false;
          ps.duration = 0.55;
          ps.emissionRate = 0;
          ps.life = 0.42; ps.lifeVar = 0.18;
          ps.speed = 185; ps.speedVar = 90;
          ps.gravity = new (ps.gravity.constructor as any)(0, 80);
          ps.angle = 90; ps.angleVar = 180;
          ps.startColor = new Color(255, 255, 255, 255);
          ps.endColor = new Color(255, 255, 255, 0);
          this.bursts.push(ps);
        }
      }
      const [total, size] = sizes[b.preset] || sizes.kill;
      const c = toColor(b.preset === 'pickup' ? '#ffe9a8' : b.preset === 'salvage' ? '#f2c96b' : b.preset === 'parry' ? '#f2ecff' : b.preset === 'crit' ? '#ffd966' : colors[0]);
      // 按事件类型与职业分流锐利粒子贴图
      if (b.preset === 'crit' || b.preset === 'parry' || b.preset === 'bossPhase' || b.preset === 'killBoss') {
        ps.spriteFrame = (this.textures as any).diamondStar?.frame || this.textures.flare.frame;
      } else if (b.preset === 'land') {
        ps.spriteFrame = (this.textures as any).smokePuff?.frame || this.textures.soft.frame;
      } else if (b.preset === 'kill' || b.preset === 'killElite') {
        ps.spriteFrame = b.cls === 'thunder'
          ? ((this.textures as any).arcBolt?.frame || this.textures.flare.frame)
          : b.cls === 'spear'
            ? ((this.textures as any).smokePuff?.frame || this.textures.soft.frame)
            : ((this.textures as any).sparkNeedle?.frame || this.textures.flare.frame);
      } else if (b.preset === 'pickup' || b.preset === 'salvage') {
        ps.spriteFrame = this.textures.flare.frame;
      } else {
        ps.spriteFrame = this.textures.soft.frame;
      }
      ps.totalParticles = total;
      ps.startSize = size * 6.5; ps.startSizeVar = size * 2.4;
      ps.endSize = size * 0.8;
      ps.startColor = new Color(c.r, c.g, c.b, 255);
      ps.endColor = new Color(c.r, c.g, c.b, 0);
      ps.node.setPosition(b.x, -b.y, 0);
      ps.node.active = true;
      ps.resetSystem();
    }
  }

  private makeLabel(parent: Node, name: string): Label {
    const n = new Node(name);
    n.layer = Layers.Enum.UI_2D;
    n.addComponent(UITransform);
    n.parent = parent;
    const l = n.addComponent(Label);
    l.cacheMode = Label.CacheMode.CHAR;
    l.horizontalAlign = Label.HorizontalAlign.CENTER;
    l.verticalAlign = Label.VerticalAlign.CENTER;
    if (this.font) l.font = this.font;
    return l;
  }
}
