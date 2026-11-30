import { Node, Sprite, Label, UITransform, Color, Layers, SpriteFrame, Font, Tween, tween } from 'cc';
import { frameFor } from '../Frames';
import { UiSkin, uiHex } from './UiSkin';
import { GEM_TYPES } from '../../../../../src/equipment.js';

// Shared widget primitives. Every widget creates its fixed node structure in
// the constructor and only writes changed properties afterwards.
export const col = (c: string, alpha = 1): Color => {
  const [r, g, b, a] = uiHex(c.length === 7 || c.length === 9 ? c : c + '');
  return new Color(r, g, b, Math.round(a * alpha));
};
const luminance = (r: number, g: number, b: number) => {
  const linear = (v: number) => v / 255 <= 0.04045 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4;
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
};
const paperInk = (c: string, alpha = 1) => {
  const ink = col(c, alpha);
  const ceiling = (luminance(246, 233, 207) + 0.05) / 4.5 - 0.05;
  while (luminance(ink.r, ink.g, ink.b) > ceiling)
    ink.set(Math.floor(ink.r * 0.9), Math.floor(ink.g * 0.9), Math.floor(ink.b * 0.9), ink.a);
  return ink;
};
const last = new WeakMap<object, any>();
const setIf = (obj: object, key: string, v: any, apply: (v: any) => void) => {
  const rec: any = last.get(obj) || {};
  if (rec[key] !== v) { rec[key] = v; last.set(obj, rec); apply(v); }
};
export class UiLabel {
  readonly node: Node; private l: Label;
  private ink: typeof col;
  constructor(parent: Node, opts: { size?: number; color?: string; align?: string; bold?: boolean; serif?: Font | null; sans?: Font | null; serifFlag?: boolean; onDark?: boolean } = {}) {
    this.ink = opts.onDark ? col : paperInk;
    this.node = new Node('label'); this.node.layer = Layers.Enum.UI_2D;
    const ut = this.node.addComponent(UITransform);
    this.l = this.node.addComponent(Label);
    this.l.string = '';
    this.l.cacheMode = Label.CacheMode.NONE;
    this.l.font = opts.serifFlag && opts.serif ? opts.serif : opts.sans || null;
    this.l.fontSize = opts.size || 13;
    this.l.isBold = !!opts.bold;
    this.l.color = this.ink(opts.color || '#423224');
    this.l.horizontalAlign = opts.align === 'center' ? Label.HorizontalAlign.CENTER : opts.align === 'right' ? Label.HorizontalAlign.RIGHT : Label.HorizontalAlign.LEFT;
    this.l.verticalAlign = Label.VerticalAlign.CENTER;
    ut.setContentSize(240, (opts.size || 13) * 1.6);
    ut.setAnchorPoint(opts.align === 'center' ? 0.5 : opts.align === 'right' ? 1 : 0, 0.5);
    this.node.parent = parent;
  }
  set(str: string, color?: string, alpha = 1) {
    setIf(this.l, 's', str, (v) => (this.l.string = v));
    if (color !== undefined) setIf(this.l, 'c', color + alpha, () => (this.l.color = this.ink(color, alpha)));
  }
  setSize(size: number) { if (this.l.fontSize !== size) this.l.fontSize = size; }
  setGilded(str: string) {
    this.l.enableOutline = true;
    this.l.outlineColor = col('#170e07');
    this.l.outlineWidth = 2;
    this.set(str, '#ffe8b6');
    this.l.updateRenderData(true);
    const data = this.l.renderData;
    if (!data || data.vertexCount !== 4) return;
    const vertices = data.chunk.vb, stride = data.floatStride;
    for (let i = 0; i < 4; i++) {
      const rgb = i < 2 ? [1, .71, .45] : [1, 1, 1];
      vertices.set(rgb, i * stride + 5);
    }
  }
  place(x: number, y: number) { this.node.setPosition(x, -y, 0); return this; }
}
export class UiSprite {
  readonly node: Node; readonly s: Sprite;
  constructor(parent: Node, frame: SpriteFrame, opts: { sliced?: boolean; color?: string | Color; name?: string } = {}) {
    this.node = new Node(opts.name || 'sprite'); this.node.layer = Layers.Enum.UI_2D;
    this.node.addComponent(UITransform);
    this.s = this.node.addComponent(Sprite);
    this.s.sizeMode = Sprite.SizeMode.CUSTOM;
    this.s.spriteFrame = frame;
    // Always SLICED: Cocos gives each assembler type its own buffer accessor,
    // so alternating SIMPLE/SLICED leaves break every 2D batch (measured:
    // forcing uniform type cut the bag panel from 46 to 13 draw calls).
    // Frames with zero cap insets stretch exactly like SIMPLE.
    this.s.type = Sprite.Type.SLICED;
    if (opts.color !== undefined) this.s.color = opts.color instanceof Color ? opts.color : col(opts.color);
    this.node.parent = parent;
  }
  tint(c: string, alpha = 1) { setIf(this.s, 'c', c + alpha, () => (this.s.color = col(c, alpha))); }
  place(x: number, y: number, w: number, h: number, ax = 0, ay = 1) {
    const ut = this.node.getComponent(UITransform)!;
    ut.setContentSize(Math.max(1, Math.abs(w)), Math.max(1, Math.abs(h)));
    ut.setAnchorPoint(ax, ay);
    this.node.setPosition(x, -y, 0);
  }
}
export class UiShade extends UiSprite {
  constructor(parent: Node, skin: UiSkin, color: string) {
    super(parent, skin.solid.frame, { color });
  }
  fit(height: number, offset = 0) {
    this.place(0, -offset, 432, height);
  }
}
// A 9-slice button with label, disabled/selected variants, optional red dot,
// and a hotspot registered on the UiState (input model dispatches the action, like legacy click).
export class UiButton {
  // Shared hotspot registry (the UiState) so world-input fallthrough knows a
  // tap landed on UI. Set once by BattleHud; also lets tests fire actions.
  static registry: { registerHotspot(b: any): void } | null = null;
  readonly node: Node;
  private bg: UiSprite; private label: UiLabel;
  private sweep: UiSprite | null = null;
  private press = { value: 1 };
  private idleScale = 1;
  private dot: UiSprite | null = null;
  private handler: (() => void) | null = null;
  disabled = false;
  private skinRef: UiSkin;
  // bgParent gets the skin sprite (contiguous with other skin sprites so the
  // batcher never sees an empty container between renderables); hitParent gets
  // the interactive container; labelParent gets the text.
  constructor(bgParent: Node, skin: UiSkin, fonts: { sans?: Font | null; serif?: Font | null },
    public id: string, public rect: { x: number; y: number; w: number; h: number },
    opts: { labelParent?: Node | null; hitParent?: Node | null; sweep?: boolean } = {}) {
    this.skinRef = skin;
    const hitParent = opts.hitParent || bgParent;
    this.node = new Node('btn-' + id); this.node.layer = Layers.Enum.UI_2D;
    const ut = this.node.addComponent(UITransform);
    ut.setContentSize(rect.w, rect.h);
    ut.setAnchorPoint(0.5, 0.5);
    this.node.setPosition(rect.x + rect.w / 2, -(rect.y + rect.h / 2), 0);
    this.bg = new UiSprite(bgParent, skin.btnSecondary.frame, { sliced: true, name: 'face-' + id });
    this.bg.place(rect.x + rect.w / 2, rect.y + rect.h / 2, rect.w, rect.h, .5, .5);
    if (opts.sweep) {
      this.sweep = new UiSprite(this.bg.node, skin.ctaSweep.frame, { name: 'cta-sweep' });
      this.sweep.node.active = false;
    }
    const lp = opts.labelParent || this.node;
    this.label = new UiLabel(lp, { align: 'center', sans: fonts.sans, serif: fonts.serif });
    this.label.place(opts.labelParent ? rect.x + rect.w / 2 : 0, opts.labelParent ? rect.y + rect.h / 2 : 0);
    this.node.parent = hitParent;
    (this as any).labelLayered = !!opts.labelParent;
    UiButton.registry?.registerHotspot({ id, ...rect,
      action: () => {
        if (this.disabled) return;
        Tween.stopAllByTarget(this.press);
        this.press.value = .955;
        this.bg.tint('#e1d4ab');
        this.applyScale();
        tween(this.press).delay(.07).to(.13, { value: 1 }, {
          easing: 'quadOut', onUpdate: () => this.applyScale(),
        }).call(() => this.bg.tint('#ffffff')).start();
        this.handler?.();
      }, owner: this.node });
  }
  onTap(fn: () => void) { this.handler = fn; return this; }
  private applyScale() {
    this.bg.node.setScale(this.idleScale * this.press.value, this.press.value, 1);
    this.label.node.setScale(this.press.value, this.press.value, 1);
  }
  breathe(time: number) {
    this.idleScale = 1 + Math.sin(time * 2.4) * .012;
    this.applyScale();
    if (!this.sweep) return;
    const phase = time % 4 / .85;
    this.sweep.node.active = phase < 1 && !this.disabled && this.press.value === 1;
    if (!this.sweep.node.active) return;
    const band = Math.min(82, this.rect.w * .28);
    this.sweep.place(12 + phase * (this.rect.w - band - 24) - this.rect.w / 2,
      -this.rect.h / 2 + 4, band, this.rect.h - 8);
    this.sweep.tint('#fffefa', Math.sin(phase * Math.PI) * .83);
  }
  setActive(v: boolean) {
    this.node.active = v; this.bg.node.active = v; this.label.node.active = v; if (this.dot) this.dot.node.active = v;
  }
  // Reposition the container, background and layered label (design coords center).
  moveTo(cx: number, cy: number) {
    this.node.setPosition(cx, -cy, 0);
    this.bg.place(cx, cy, this.rect.w, this.rect.h, .5, .5);
    if ((this as any).labelLayered) this.label.place(cx, cy);
    this.rect.x = cx - this.rect.w / 2; this.rect.y = cy - this.rect.h / 2;
  }
  set(opts: { label?: string; kind?: string; disabled?: boolean; upgrade?: boolean; skin?: UiSkin }) {
    opts = { ...opts, skin: opts.skin || this.skinRef };
    const kind = opts.disabled ? 'btnDisabled' : opts.kind === 'primary' ? 'btnPrimary' : opts.kind === 'selected' ? 'btnSelected' :
      opts.kind === 'circleSelected' ? 'circleSelected' : opts.kind === 'circle' ? 'circleBtn' : 'btnSecondary';
    const f = opts.skin[kind].frame;
    if (this.bg.s.spriteFrame !== f) this.bg.s.spriteFrame = f;
    this.disabled = !!opts.disabled;
    if (opts.label !== undefined)
      this.label.set(opts.label, opts.disabled ? '#775e42' : '#423224');
    this.label.setSize(this.rect.h < 32 ? 11 : 14);
    if (opts.upgrade && !opts.disabled) {
      if (!this.dot) this.dot = new UiSprite(this.bg.node.parent!, opts.skin.circle.frame, { color: '#c84b27' });
      this.dot.node.active = true;
      this.dot.place(this.rect.x + this.rect.w - 8 - 4.5, this.rect.y + 7 - 4.5, 9, 9);
    } else if (this.dot) this.dot.node.active = false;
  }
}
export class UiBar {
  private bg: UiSprite; private fill: UiSprite;
  constructor(parent: Node, skin: UiSkin, w: number, h: number) {
    this.bg = new UiSprite(parent, skin.pill.frame, { color: '#ab865a66' });
    this.bg.place(0, 0, w, h);
    this.fill = new UiSprite(parent, skin.pill.frame);
    this.fill.place(1, 1, w - 2, h - 2);
  }
  set(value: number, c: string, w: number, h: number) {
    const n = Math.max(0, Math.min(1, value));
    this.fill.node.active = n > 0;
    if (n > 0) { this.fill.place(1, 1, Math.max(h - 2, (w - 2) * n), h - 2); this.fill.tint(c); }
  }
}
export const ICON_INDEX: Record<string, number> = {
  weapon: 0, sword: 0, cleave: 0, thrust: 0, robe: 1, crown: 2, boots: 3, ring: 4,
  charm: 5, coins: 6, crystal: 7, flight: 8, pet: 9, mind: 10, forge: 11, story: 12,
  potion: 13, map: 14, home: 15, orbit: 15, storm: 15, spin: 15,
};
export const SKILL_INDEX: Record<string, number> = {
  cleave: 0, orbit: 1, meteor: 2, chain: 3, thunder: 3, storm: 4, judgment: 5,
  thrust: 6, spin: 7, dragon: 8,
};
export class UiIcon {
  readonly node: Node; private sp: UiSprite;
  constructor(parent: Node, private skin: UiSkin, private assets: any, size: number) {
    this.node = new Node('icon'); this.node.layer = Layers.Enum.UI_2D;
    this.node.addComponent(UITransform).setContentSize(size, size);
    this.node.parent = parent;
    this.sp = new UiSprite(this.node, skin.circle.frame);
    this.sp.place(-size / 2, -size / 2, size, size, 0, 1);
  }
  set(slot: string, size: number, tint: string, tier: number | null = null) {
    const a = this.assets;
    let f: SpriteFrame | null = null;
    const gem = (slot === 'gem' || slot === 'crystal') ?
      Object.values(GEM_TYPES).findIndex(g => g.color.toLowerCase() === tint.toLowerCase()) : -1;
    if (gem >= 0 && a.cloudwakeGems?.width) {
      const img = a.cloudwakeGems, w = img.width / 2, h = img.height / 2;
      f = frameFor(img, gem % 2 * w, Math.floor(gem / 2) * h, w, h);
    } else if (SKILL_INDEX[slot] !== undefined && a.cloudwakeSkills?.width) {
      const i = SKILL_INDEX[slot], cell = a.cloudwakeSkills.width / 3;
      f = frameFor(a.cloudwakeSkills, (i % 3) * cell, Math.floor(i / 3) * cell, cell, cell);
    } else if (ICON_INDEX[slot] !== undefined && a.cloudwakeIcons?.width) {
      const i = ICON_INDEX[slot];
      f = frameFor(a.cloudwakeIcons, (i % 4) * 256, Math.floor(i / 4) * 256, 256, 256);
    }
    const frame = f || this.skin.circle.frame;
    if (this.sp.s.spriteFrame !== frame) this.sp.s.spriteFrame = frame;
    this.sp.tint(f ? '#ffffff' : tint);
    setIf(this, 'size', size, n => this.sp.place(-n / 2, -n / 2, n, n));
  }
}
