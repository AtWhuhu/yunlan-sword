import { Node, Sprite, UITransform, Layers, Font, SpriteFrame, UIOpacity, Tween, tween, Graphics } from 'cc';
import { UiSkin } from './UiSkin';
import { frameFor } from '../Frames';
import { UiLabel, UiSprite, UiButton, UiIcon, UiShade, col } from './widgets';
import * as M from './model/menus.js';
import { wrapTokens, dialogModel, noticesModel } from './model/hud.js';
import * as M2 from './model/menus2.js';
import {
  MapScreen, StoryScreen, FarmingScreen, ForgeScreen, CultivationScreen,
  GrowthScreen, ProgressionScreen, GearGuideScreen,
} from './MenuScreens2';
import type { Textures } from '../Textures';

// Retained menu layer: home screen, bottom nav, panel screens (bag, vault,
// salvage, lootFilter, settings, help, farmingResult), item detail overlay
// and the shared confirm dialog.
//
// BATCHING: every screen is built in four render layers so draw calls stay
// flat instead of ~1 per node — all UiSkin-atlas sprites under `spr`, all
// image-atlas icons under `ico`, all button bodies under `btn`, and ALL
// labels (incl. button labels via UiButton's labelParent) under `lab`. The
// depth-first renderer then merges each texture run into a few draw calls.
const W = 432;

export type Grp = { root: Node; spr: Node; ico: Node; btn: Node; lab: Node; hit: Node };
export function grp(parent: Node, name: string): Grp {
  const mk = (n: string, p: Node) => {
    const node = new Node(n); node.layer = Layers.Enum.UI_2D;
    node.addComponent(UITransform); node.parent = p; return node;
  };
  const root = mk(name, parent);
  // Button bodies share the UiSkin atlas, so they live in the `spr` run
  // (one texture) rather than a `btn` layer that would re-switch textures.
  const spr = mk('spr', root);
  return { root, spr, ico: mk('ico', root), btn: spr, lab: mk('lab', root), hit: mk('hit', root) };
}

export class HitArea {
  readonly node: Node; entry: any;
  constructor(parent: Node, ui: any, id: string,
    rect: { x: number; y: number; w: number; h: number }, action: () => void) {
    this.node = new Node('hit-' + id); this.node.layer = Layers.Enum.UI_2D;
    const ut = this.node.addComponent(UITransform);
    ut.setContentSize(rect.w, rect.h); ut.setAnchorPoint(0.5, 0.5);
    this.node.setPosition(rect.x + rect.w / 2, -(rect.y + rect.h / 2), 0);
    this.node.parent = parent;
    this.entry = { id, ...rect, action, owner: this.node };
    ui.registerHotspot(this.entry);
  }
  set action(fn: () => void) { this.entry.action = fn; }
}

const INK = '#302b43';
const PAPER = ['#fff1cf', '#e4bf89'] as const;
const GOLD = ['#ffc85f', '#e18a3e'] as const;
const CORAL = ['#f38b77', '#c95e58'] as const;
const MINT = ['#e0edd6', '#a1b9a4'] as const;
type InkPalette = readonly [string, string];
function inkFill(g: Graphics, color: string, weight = 0) {
  g.fillColor = col(color); g.fill();
  if (weight) { g.strokeColor = col(INK); g.lineWidth = weight; g.stroke(); }
}
export function inkBoard(parent: Node, x: number, y: number, w: number, h: number,
  palette: InkPalette = PAPER, raised = false, ornaments = false) {
  const node = new Node('ink-board'); node.layer = Layers.Enum.UI_2D; node.parent = parent;
  node.setPosition(x, -y);
  const face = new Node('ink-face'); face.layer = Layers.Enum.UI_2D; face.parent = node;
  const lip = raised ? node.addComponent(Graphics) : null;
  const g = face.addComponent(Graphics), b = h - (raised ? 4 : 0);
  let current: InkPalette | null = null;
  const repaint = (next: InkPalette) => {
    if (current === next) return;
    current = next;
    if (lip) {
      lip.clear(); lip.roundRect(1.5, 1.5 - h, w - 3, h - 3, 5);
      inkFill(lip, next[1], 2);
    }
    g.clear(); g.roundRect(1.5, 1.5 - b, w - 3, b - 3, 5);
    inkFill(g, next[0], 2);
    if (!raised) {
      g.moveTo(3, 8 - b); g.lineTo(w - 3, 8 - b); g.lineTo(w - 3, 6 - b);
      g.quadraticCurveTo(w - 3, 3 - b, w - 6, 3 - b);
      g.lineTo(6, 3 - b); g.quadraticCurveTo(3, 3 - b, 3, 6 - b);
      g.close();
      inkFill(g, next[1]);
    }
    if (ornaments) {
      for (const cx of [11, w - 11]) {
        g.moveTo(cx - 3, -10); g.lineTo(cx, -6); g.lineTo(cx + 3, -10); g.lineTo(cx, -14); g.close();
        inkFill(g, GOLD[0], 1.5);
      }
    }
  };
  repaint(palette);
  return { node, face, repaint };
}

export function tabBoard(parent: Node, x: number, y: number, w: number, h: number) {
  const board = inkBoard(parent, x, y, w, h, MINT, true);
  return { ...board, select: (on: boolean) => board.repaint(on ? GOLD : MINT) };
}

export function inkPress(board: ReturnType<typeof inkBoard>, action: () => void, foreground: Node[] = []) {
  if (board.face.position.y !== 0) return;
  const bases = foreground.map(n => n.position.clone());
  const press = { depth: 1 };
  const place = () => {
    board.face.setPosition(0, -8 * press.depth);
    board.face.setScale(1, 1 - .08 * press.depth, 1);
    foreground.forEach((n, i) => n.setPosition(bases[i].x, bases[i].y - 3 * press.depth));
  };
  place();
  tween(press).delay(.12).to(.10, { depth: 0 }, { onUpdate: place }).call(() => {
    place(); action();
  }).start();
}
export function plate(p: Node, skin: UiSkin, x: number, y: number, w: number, h: number, accent = false) {
  const s = new UiSprite(p, skin.plate.frame, { sliced: true, color: accent ? '#ffd9c4ff' : '#ffffffff' });
  s.place(x, y, w, h);
  return s;
}
export function rule(p: Node, skin: UiSkin, x: number, y: number, w: number, color = '#dfb74965', h = 1) {
  const s = new UiSprite(p, skin.rrSm.frame, { color }); s.place(x, y - h / 2, w, h); return s;
}
export function diamond(p: Node, skin: UiSkin, x: number, y: number, size: number, color: string) {
  const s = new UiSprite(p, skin.spark.frame, { color }); s.place(x - size, y - size, size * 2, size * 2); return s;
}
export function ellipse(p: Node, skin: UiSkin, x: number, y: number, rx: number, ry: number, color: string) {
  const s = new UiSprite(p, skin.circle.frame, { color }); s.place(x - rx, y - ry, rx * 2, ry * 2); return s;
}
export function label(p: Node, fonts: any, size: number, color: string, align = 'left', bold = false) {
  return new UiLabel(p, { size, color, align: align as any, bold, sans: fonts.sans, serif: fonts.serif, serifFlag: bold && size >= 16 });
}
export function text(p: Node, fonts: any, size: number, color: string, x: number, y: number,
  s: string, align: 'left' | 'center' | 'right' = 'left', bold = false) {
  const l = label(p, fonts, size, color, align, bold); l.place(x, y); l.set(s); return l;
}
export function heroFrame(assets: any, index: number): SpriteFrame | null {
  const img = assets?.cloudwakeHeroes;
  if (!img?.width) return null;
  return frameFor(img, (index % 3) * 512, 0, 512, 1024);
}

// ---------------------------------------------------------------- tiles
// A fixed tile: 4 frame sprites + icon + forge pill + compact strip + dot,
// with the icon in the icons layer and every label in the labels layer.
// x/y are absolute design coords inside the owning screen.
export class ItemTile {
  private icon: UiIcon; private nameL: UiLabel;
  private compactBg: UiSprite; private compactL: UiLabel; private wornL: UiLabel;
  private forgeBg: UiSprite; private forgeL: UiLabel; private dot: UiSprite;
  private emptyD: UiSprite; private hit: HitArea;
  private frame: UiSprite;
  constructor(l: Grp, skin: UiSkin, fonts: any, ui: any, assets: any,
    public x: number, public y: number, public size: number, idBase: string) {
    const s = size;
    // One baked frame sprite (fill+edge+inset+hairline in the alpha channel)
    // replaces the legacy 4-sprite cell stack — every leaf costs draw calls.
    this.frame = new UiSprite(l.spr, skin.cell.frame, { sliced: true, color: '#777e9d' }); this.frame.place(x, y, s, s);
    this.icon = new UiIcon(l.ico, skin, assets, s - 5); this.icon.node.setPosition(x + s / 2, -(y + s / 2 - 1));
    this.emptyD = diamond(l.spr, skin, x + s / 2, y + s / 2, 3, '#dfb74966'); this.emptyD.node.active = false;
    this.forgeBg = new UiSprite(l.spr, skin.rrSm.frame, { sliced: true, color: '#faf0dbdb' }); this.forgeBg.place(x + s - 24, y + 3, 21, 15);
    this.forgeL = label(l.lab, fonts, 9, '#73431e', 'right'); this.forgeL.place(x + s - 9, y + 11);
    this.compactBg = new UiSprite(l.spr, skin.rrSm.frame, { sliced: true, color: '#fff8e7df' }); this.compactBg.place(x + 3, y + s - 17, s - 6, 14);
    this.compactL = label(l.lab, fonts, 8, '#6b513a'); this.compactL.place(x + 7, y + s - 10);
    this.wornL = label(l.lab, fonts, 8, '#a45a23', 'right'); this.wornL.place(x + s - 7, y + s - 10);
    this.dot = new UiSprite(l.spr, skin.circle.frame, { color: '#c84b27' }); this.dot.place(x + 3.5, y + 3.5, 9, 9); this.dot.node.active = false;
    this.nameL = label(l.lab, fonts, 10, '#6b513a', 'center'); this.nameL.place(x + s / 2, y + s + 8);
    this.nameL.node.active = false;
    this.hit = new HitArea(l.hit, ui, idBase, { x, y, w: s, h: s + 17 }, () => {});
  }
  set(m: any | null) {
    if (!m) {
      this.frame.tint('#e2c76d');
      this.icon.node.active = false; this.emptyD.node.active = true;
      this.forgeBg.node.active = this.forgeL.node.active = this.compactBg.node.active = false;
      this.compactL.node.active = this.wornL.node.active = false;
      this.dot.node.active = false; this.nameL.node.active = false; this.hit.action = () => {};
      return;
    }
    const q = m.color;
    this.frame.tint(m.tier >= 0 ? q : '#dfb74980');
    this.icon.node.active = true; this.emptyD.node.active = false;
    this.icon.set(m.slot, this.size - 5, '#ffffff', m.tier >= 0 ? m.tier : null);
    this.icon.node.children[0].getComponent(Sprite)!.color = col(m.tier >= 0 ? '#ffffffff' : '#ffffff31');
    this.forgeBg.node.active = this.forgeL.node.active = !!m.forge;
    if (m.forge) this.forgeL.set(`+${m.forge}`);
    this.compactBg.node.active = this.compactL.node.active = this.wornL.node.active = !!m.compact;
    if (m.compact) { this.compactL.set(m.compact); this.wornL.set(m.worn ? '佩' : ''); }
    this.dot.node.active = !!m.upgrade;
    this.nameL.node.active = !!m.name;
    if (m.name) this.nameL.set(m.name, m.nameColor);
    this.hit.action = m.tap || (() => {});
  }
}

// ------------------------------------------------------------ backdrop
class Backdrop {
  readonly node: Node;
  readonly platform = { x: 239, y: 561 };
  private hub: UiSprite | null = null; private mists: UiSprite[] = [];
  private top: UiSprite; private bottom: UiSprite;
  constructor(parent: Node, skin: UiSkin, assets: any, textures: Textures) {
    this.node = new Node('menu-backdrop'); this.node.layer = Layers.Enum.UI_2D;
    this.node.addComponent(UITransform); this.node.parent = parent;
    if (assets?.sunriseCamp?.width)
      this.hub = new UiSprite(this.node, frameFor(assets.sunriseCamp, 0, 0, assets.sunriseCamp.width, assets.sunriseCamp.height));
    const mist = (textures as any).fog || (textures as any).soft;
    for (let i = 0; i < 3; i++) {
      const s = new UiSprite(this.node, mist.frame, { color: '#fff4d6' });
      s.node.active = false; this.mists.push(s);
    }
    this.top = new UiSprite(this.node, skin.gradient('v', [[0, '#fff8e7'], [0.72, '#fff8e7'], [1, '#fff8e700']]));
    this.bottom = new UiSprite(this.node, skin.gradient('v', [[0, '#fff8e700'], [0.62, '#fff8e7'], [1, '#fff8e7']]));
  }
  update(vh: number, off: number, t: number, hubAsset: any) {
    this.top.place(0, -off, W, 147 + off);
    this.bottom.place(0, 515, W, Math.max(1, vh - off - 515));
    if (this.hub && hubAsset?.width) {
      const scale = Math.max(452 / hubAsset.width, (vh + 20) / hubAsset.height);
      const w = hubAsset.width * scale, h = hubAsset.height * scale;
      const dx = (W - w) / 2 + Math.sin(t * 0.09) * 5;
      const dy = off + (h - vh) / 2 + Math.sin(t * 0.07) * 3;
      this.platform.x = dx + w * .557;
      this.platform.y = h * .595 - dy;
      const ut = this.hub.node.getComponent(UITransform)!;
      ut.setContentSize(w, h); ut.setAnchorPoint(0, 1);
      this.hub.node.setPosition(dx, dy, 0);
    }
    const layers = [
      { y: 214, speed: 3.4, alpha: 0.1, w: 480, h: 95 },
      { y: 382, speed: -6.2, alpha: 0.14, w: 550, h: 66 },
      { y: 500, speed: 9.5, alpha: 0.13, w: 620, h: 88 },
    ];
    this.mists.forEach((s, j) => {
      const l = layers[j], x = ((t * l.speed + l.w * 3) % (l.w + W)) - l.w;
      s.node.active = true;
      s.node.setPosition(x - off, -(l.y + Math.sin(t * 0.17 + j) * 7) - l.h, 0);
      const ut = s.node.getComponent(UITransform)!; ut.setContentSize(l.w, l.h * 2); ut.setAnchorPoint(0, 1);
      s.s.color = col('#fff4d6', l.alpha * 2.2);
    });
  }
}

// ------------------------------------------------------------------ nav
class NavBar {
  readonly g: Grp;
  private footer: UiSprite;
  private tabs: { icon: UiIcon; label: UiLabel; hit: HitArea; dot: UiSprite; board: ReturnType<typeof tabBoard> }[] = [];
  constructor(parent: Node, skin: UiSkin, fonts: any, private ui: any, assets: any) {
    this.g = grp(parent, 'nav');
    const { spr, ico, lab, hit } = this.g;
    this.footer = new UiSprite(spr, skin.solid.frame, { color: PAPER[1] });
    inkBoard(spr, -5, 0, W + 10, 65, PAPER);
    for (let i = 0; i < 5; i++) {
      const board = tabBoard(spr, 7 + i * W / 5, 6, W / 5 - 14, 53);
      const icon = new UiIcon(ico, skin, assets, 33); icon.node.setPosition(i * W / 5 + W / 10, -20);
      const l = label(lab, fonts, 11.5, '#72563d', 'center'); l.place(i * W / 5 + W / 10, 45);
      const dot = new UiSprite(spr, skin.circle.frame, { color: '#c84b27' }); dot.place(i * W / 5 + W / 10 + 14, 6, 8, 8); dot.node.active = false;
      const ha = new HitArea(hit, ui, `nav${i}`, { x: i * W / 5, y: 1, w: W / 5, h: 55 }, () => {});
      this.tabs.push({ icon, label: l, hit: ha, dot, board });
    }
  }
  update(m: any) {
    this.g.root.setPosition(0, -m.top, 0);
    this.footer.place(0, 3, W, m.height - 3);
    m.tabs.forEach((t: any, i: number) => {
      const w = this.tabs[i];
      w.board.select(t.selected);
      w.icon.set(t.icon, 33, '#ffffff', null);
      w.label.set(t.label, INK);
      w.hit.action = () => { this.ui?.game?.emit?.('uiTab'); inkPress(w.board, t.tap, [w.icon.node, w.label.node]); };
      w.dot.node.active = !!t.upgrade;
    });
  }
}

// ------------------------------------------------------------- panel shell
export class PanelShell {
  readonly g: Grp; private offRoot: Node; private off: Grp;
  private room: UiSprite | null = null; private veil: UiSprite; private title: UiLabel; private subs: UiLabel[];
  private coins: UiLabel; private ore: UiLabel; private essence: UiLabel;
  constructor(parent: Node, skin: UiSkin, fonts: any, private roomAssets: any, showRoom = true, plaqueWidth = 264) {
    this.g = grp(parent, 'shell');
    this.g.root.setSiblingIndex(0); // dim + room strip stay under panel content
    this.offRoot = new Node('off'); this.offRoot.layer = Layers.Enum.UI_2D;
    this.offRoot.addComponent(UITransform); this.offRoot.parent = this.g.root;
    this.off = grp(this.offRoot, 'off');
    if (showRoom && roomAssets?.cloudwakeRooms?.width) this.room = new UiSprite(this.off.spr, frameFor(roomAssets.cloudwakeRooms, 0, 0, 1, 1));
    this.veil = new UiSprite(this.off.spr, skin.gradient('v', [[0, '#fff8e738'], [1, '#fff8e7f2']]));
    this.veil.place(0, 0, W, 185);
    plate(this.off.spr, skin, 70, 38, plaqueWidth, 48);
    text(this.off.lab, fonts, 10, '#72563d', 79, 25, '云 岚 仙 籍  /  山 海 行 记');
    this.title = label(this.off.lab, fonts, 26, '#423224', 'left', true); this.title.place(83, 62);
    this.subs = [label(this.off.lab, fonts, 11, '#72563d'), label(this.off.lab, fonts, 11, '#72563d')];
    this.subs[0].place(23, 103); this.subs[1].place(23, 121);
    this.coins = label(this.off.lab, fonts, 12, '#97501e'); this.coins.place(24, 155);
    this.ore = label(this.off.lab, fonts, 12, '#72563d'); this.ore.place(161, 155);
    this.essence = label(this.off.lab, fonts, 12, '#72563d'); this.essence.place(300, 155);
  }
  update(m: any, contentOff: number) {
    const pad = Math.max(0, contentOff || 0);
    this.veil.place(0, -pad, W, 185 + pad);
    this.title.set(m.title);
    const lines = wrapTokens(m.subtitle.split(""), 342, 11);
    this.subs[0].set(lines[0] || ''); this.subs[1].node.active = lines.length > 1;
    if (lines[1]) this.subs[1].set(lines[1]);
    this.coins.set(m.coins); this.ore.set(m.ore); this.essence.set(m.essence);
    const img = this.roomAssets?.cloudwakeRooms;
    if (this.room && img?.width) {
      const h = 185 + pad;
      const sw = img.width / 2, sh = img.height / 2, ratio = W / h;
      let sx = (m.room % 2) * sw, sy = Math.floor(m.room / 2) * sh, cw = sw, ch = sh;
      if (sw / sh > ratio) { cw = sh * ratio; sx += (sw - cw) / 2; }
      else { ch = sw / ratio; sy += (sh - ch) * 0.45; }
      const f = frameFor(img, sx, sy, cw, ch);
      if (this.room.s.spriteFrame !== f) this.room.s.spriteFrame = f;
      this.room.place(0, -pad, W, h);
      this.room.s.color = col('#ffffff', 0.55);
    }
  }
}

// ------------------------------------------------------------------ home
class HomeScreen {
  readonly g: Grp;
  private profileG: Grp; private classG: Grp; private actions: Grp;
  private coinL: UiLabel; private clsRealm: UiLabel; private powerL: UiLabel; private growth: UiLabel;
  private hero: UiSprite | null = null; private heroAssets: any; private clsTitle: UiLabel;
  private pedestal: UiSprite; private aura: UiSprite; private classPlaque: Node;
  private storyIcon: UiIcon; private storyTitle: UiLabel; private storySub: UiLabel; private storyHit: HitArea;
  private storyBoard: ReturnType<typeof inkBoard>;
  private sys: { icon: UiIcon; l1: UiLabel; l2: UiLabel; hit: HitArea; dot: UiSprite; board: ReturnType<typeof inkBoard> }[] = [];
  private classes: { selected: Node; name: UiLabel; desc: UiLabel; hit: HitArea }[] = [];
  private start: ReturnType<typeof inkBoard>; private startHit: HitArea; private startLabel: UiLabel;
  private helpHit: HitArea; private retry: HitArea; private retryLabel: UiLabel; private retryBoard: Node;
  private settingsBoard: ReturnType<typeof inkBoard>;
  private setHit: HitArea; private setDot: UiSprite;
  private note: UiLabel; private helpL: UiLabel;
  constructor(parent: Node, skin: UiSkin, fonts: any, ui: any, assets: any) {
    this.heroAssets = assets;
    this.g = grp(parent, 'home');
    const { spr, ico, lab, hit } = this.g;
    inkBoard(spr, 18, 22, 156, 81, GOLD, false, true);
    text(lab, fonts, 26, INK, 96, 57, '云岚剑记', 'center', true);
    inkBoard(spr, 65, 81, 62, 27, CORAL);
    text(lab, fonts, 13, INK, 96, 93, '归 山', 'center', true);
    this.profileG = grp(this.g.root, 'profile');
    this.classG = grp(this.g.root, 'classes');
    // currency pill
    inkBoard(this.profileG.spr, 258, 23, 112, 33);
    const coinIcon = new UiIcon(this.profileG.ico, skin, assets, 28); coinIcon.node.setPosition(274, -39); coinIcon.set('coins', 28, '#ffffff', null);
    this.coinL = label(this.profileG.lab, fonts, 13, INK, 'right', true); this.coinL.place(357, 39);
    inkBoard(this.profileG.spr, 18, 182, 145, 126, PAPER, false, true);
    inkBoard(this.profileG.spr, 29, 197, 123, 26, CORAL);
    this.clsRealm = label(this.profileG.lab, fonts, 13, INK, 'center', true); this.clsRealm.place(90, 208);
    text(this.profileG.lab, fonts, 11, INK, 33, 237, '武力', 'left', true);
    this.powerL = label(this.profileG.lab, fonts, 30, INK, 'left', true); this.powerL.place(31, 261);
    this.growth = label(this.profileG.lab, fonts, 11, INK); this.growth.place(33, 285);
    this.settingsBoard = inkBoard(this.profileG.spr, 380, 22, 36, 36, MINT, true);
    const dots = this.settingsBoard.face.getComponent(Graphics)!;
    for (const x of [12, 18, 24]) {
      dots.circle(x, -15, 1.7);
      dots.fillColor = col(INK); dots.fill();
    }
    this.setDot = new UiSprite(this.profileG.spr, skin.circle.frame, { color: '#c84b27' }); this.setDot.place(407, 25, 8, 8); this.setDot.node.active = false;
    this.setHit = new HitArea(this.profileG.hit, ui, 'homeSettings', { x: 380, y: 22, w: 36, h: 36 }, () => {});
    text(this.classG.lab, fonts, 11, INK, 373, 43, '择 道 入 山', 'right');
    text(this.classG.lab, fonts, 12, INK, 24, 125, '原创六境 · 自由修行');
    inkBoard(spr, 23, 474, 73, 26);
    text(lab, fonts, 12, INK, 60, 485, '听云台', 'center', true);
    this.pedestal = ellipse(spr, skin, 278, 507, 42, 8, '#302b4342');
    this.aura = new UiSprite(spr, skin.circle.frame, { color: '#9af0c4' });
    this.aura.place(278, 505, 176, 84, 0.5, 0.5);
    this.aura.node.active = false;
    if (assets?.cloudwakeHeroes?.width)
      this.hero = new UiSprite(ico, frameFor(assets.cloudwakeHeroes, 0, 0, 512, 1024));
    this.classPlaque = inkBoard(spr, 226, 506, 104, 28, GOLD).node;
    this.clsTitle = label(lab, fonts, 12, INK, 'center', true); this.clsTitle.place(278, 518);
    this.actions = grp(this.profileG.root, 'home-actions');
    // story plate
    this.storyBoard = inkBoard(this.actions.spr, 20, 548, 392, 60, PAPER, true);
    this.storyIcon = new UiIcon(this.actions.ico, skin, assets, 43); this.storyIcon.node.setPosition(51, -577);
    this.storyIcon.set('story', 43, '#ffffff', null);
    this.storyTitle = label(this.actions.lab, fonts, 15, INK, 'left', true); this.storyTitle.place(81, 567);
    this.storySub = label(this.actions.lab, fonts, 11, INK); this.storySub.place(81, 588);
    text(this.storyBoard.face, fonts, 26, INK, 369, 25, '›', 'center', true);
    this.storyHit = new HitArea(this.actions.hit, ui, 'homeStory', { x: 20, y: 548, w: 392, h: 60 }, () => {});
    // system plates
    for (let i = 0; i < 3; i++) {
      const board = inkBoard(this.actions.spr, 20 + i * 133, 621, 126, 53, [MINT, CORAL, PAPER][i], true);
      const ic = new UiIcon(this.actions.ico, skin, assets, 41); ic.node.setPosition(45 + i * 133, -647);
      const l1 = label(this.actions.lab, fonts, 13, INK, 'left', true); l1.place(68 + i * 133, 638);
      const l2 = label(this.actions.lab, fonts, 10, INK); l2.place(68 + i * 133, 654);
      const hit = new HitArea(this.actions.hit, ui, `homeSys${i}`, { x: 20 + i * 133, y: 621, w: 126, h: 53 }, () => {});
      const dot = new UiSprite(this.actions.spr, skin.circle.frame, { color: '#c84b27' }); dot.place(137 + i * 133, 623, 9, 9); dot.node.active = false;
      this.sys.push({ icon: ic, l1, l2, hit, dot, board });
    }
    // class cards (no profile)
    text(this.classG.lab, fonts, 17, INK, 216, 551, '三道同归，各有锋芒', 'center', true);
    for (let i = 0; i < 3; i++) {
      inkBoard(this.classG.spr, 20 + i * 133, 579, 126, 90, PAPER, true);
      const selected = inkBoard(this.classG.spr, 20 + i * 133, 579, 126, 90, GOLD, true).node;
      const name = label(this.classG.lab, fonts, 22, INK, 'center', true); name.place(83 + i * 133, 605);
      const desc = label(this.classG.lab, fonts, 10, INK, 'center'); desc.place(83 + i * 133, 637);
      const hit = new HitArea(this.classG.hit, ui, `class${i}`, { x: 20 + i * 133, y: 579, w: 126, h: 90 }, () => {});
      this.classes.push({ selected, name, desc, hit });
    }
    this.start = inkBoard(this.g.btn, 20, 685, 392, 51, GOLD, true, true);
    this.startLabel = text(this.start.face, fonts, 20, INK, 196, 22, '', 'center', true);
    this.startHit = new HitArea(hit, ui, 'start', { x: 20, y: 685, w: 392, h: 51 }, () => {});
    this.note = text(lab, fonts, 10, INK, 216, 754, '本机自动存档 · 无需登录', 'center');
    this.helpL = text(lab, fonts, 10, INK, 216, 784, '入山小笺   ›', 'center');
    this.helpHit = new HitArea(hit, ui, 'homeHelp', { x: 130, y: 774, w: 172, h: 25 }, () => {});
    const retry = inkBoard(spr, 88, 478, 256, 32, CORAL, true);
    this.retryBoard = retry.node;
    this.retryLabel = text(lab, fonts, 12, INK, 216, 491, '部分画卷未载入 · 点此重试', 'center', true);
    this.retry = new HitArea(hit, ui, 'retryAssets', { x: 88, y: 478, w: 256, h: 32 }, () => {});
    this.retry.action = () => inkPress(retry, () => this.retryTap(), [this.retryLabel.node]);
  }
  private retryTap: () => void = () => {};
  update(m: any, ui: any, platform: { x: number; y: number }, visualTime = 0) {
    this.profileG.root.active = m.hasProfile; this.classG.root.active = !m.hasProfile;
    this.note.node.active = this.helpL.node.active = !m.hasProfile;
    const actionOffset = m.hasProfile ? Math.max(0, M.navTop(ui) - 743) : 0;
    this.actions.root.setPosition(0, -actionOffset);
    this.start.node.setPosition(20, -(685 + actionOffset));
    this.startHit.node.setPosition(216, -(710.5 + actionOffset));
    if (m.hasProfile) {
      this.coinL.set(m.coins); this.clsRealm.set(m.clsRealm); this.powerL.set(m.power); this.growth.set(m.growth);
      this.setHit.action = () => inkPress(this.settingsBoard, m.settingsTap);
      this.storyHit.action = () => inkPress(this.storyBoard, m.storyTap, [this.storyIcon.node, this.storyTitle.node, this.storySub.node]);
      this.storyTitle.set(m.story.title); this.storySub.set(m.story.sub);
      m.systems.forEach((s: any, i: number) => {
        const w = this.sys[i];
        w.icon.set(s.icon, 41, '#ffffff', null);
        w.l1.set(s.label); w.l2.set(s.sub); w.hit.action = () => inkPress(w.board, s.tap, [w.icon.node, w.l1.node, w.l2.node]);
        w.dot.node.active = !!s.upgrade;
      });
    } else {
      m.classes.forEach((c: any, i: number) => {
        const w = this.classes[i];
        w.selected.active = c.selected;
        w.name.set(c.name);
        w.desc.set(c.desc); w.hit.action = c.tap;
      });
      this.helpHit.action = m.helpTap;
    }
    if (this.hero) {
      const f = heroFrame(this.heroAssets, m.heroIndex);
      if (f && this.hero.s.spriteFrame !== f) this.hero.s.spriteFrame = f;
      const h = 363, w = (h * 512) / 1024;
      this.hero.place(platform.x - w / 2, platform.y + 29 - h, w, h);
    }
    this.pedestal.place(platform.x - 42, platform.y - 8, 84, 16);
    const auraImg = this.heroAssets?.vfxAura;
    if (auraImg?.width) {
      const idx = Math.floor(((visualTime * 0.35) % 1) * 64);
      const cell = auraImg.width / 8;
      this.aura.s.spriteFrame = frameFor(auraImg, (idx % 8) * cell, Math.floor(idx / 8) * cell, cell, cell);
      this.aura.place(platform.x, platform.y + 4, 174, 82, 0.5, 0.5);
      this.aura.tint(['#9af0c4', '#d1b0ff', '#ffd19b'][m.heroIndex % 3] || '#9af0c4', 0.42);
      this.aura.node.active = true;
    } else this.aura.node.active = false;
    this.classPlaque.setPosition(platform.x - 52, -(platform.y + 18));
    this.clsTitle.place(platform.x, platform.y + 30);
    this.clsTitle.set(m.clsTitle);
    this.startLabel.set(m.startLabel);
    this.startHit.action = () => { if (m.ready) inkPress(this.start, m.startTap); };
    this.retry.node.active = this.retryBoard.active = this.retryLabel.node.active = !!m.error;
    this.retryTap = m.retryTap;
  }
}

// ------------------------------------------------------------------ camp
class CampScreen {
  readonly g: Grp;
  private bg: UiSprite | null = null;
  private bgAsset: any = null;
  private realmL: UiLabel; private coinL: UiLabel; private oreL: UiLabel;
  private homeBoard: ReturnType<typeof inkBoard>; private homeIcon: UiIcon; private homeL: UiLabel; private homeHit: HitArea;
  private setBoard: ReturnType<typeof inkBoard>; private setIcon: UiIcon; private setL: UiLabel; private setHit: HitArea;
  private enterBoard: ReturnType<typeof inkBoard>; private enterL: UiLabel; private enterSub: UiLabel; private enterHit: HitArea;
  private spots: {
    board: ReturnType<typeof inkBoard>;
    icon: UiIcon;
    title: UiLabel;
    sub: UiLabel;
    dot: UiSprite;
    hit: HitArea;
    nx: number;
    ny: number;
  }[] = [];
  private layoutKey = '';
  constructor(parent: Node, skin: UiSkin, fonts: any, ui: any, assets: any) {
    this.g = grp(parent, 'camp');
    const { spr, ico, lab, btn, hit } = this.g;
    this.bgAsset = assets?.sectMap || assets?.sunriseCamp || null;
    if (this.bgAsset?.width) {
      this.bg = new UiSprite(spr, frameFor(this.bgAsset, 0, 0, this.bgAsset.width, this.bgAsset.height));
    }
    // Top bar: sect badge + resources + home / settings actions
    inkBoard(spr, 10, 10, 174, 58, GOLD, false, true);
    text(lab, fonts, 19, INK, 22, 29, '云岚宗', 'left', true);
    this.realmL = label(lab, fonts, 10, INK); this.realmL.place(22, 51);

    inkBoard(spr, 190, 10, 128, 58, PAPER, false);
    const coinIc = new UiIcon(ico, skin, assets, 20); coinIc.node.setPosition(206, -26); coinIc.set('coins', 20, '#ffffff', null);
    this.coinL = label(lab, fonts, 12, INK, 'right', true); this.coinL.place(307, 26);
    const oreIc = new UiIcon(ico, skin, assets, 20); oreIc.node.setPosition(206, -52); oreIc.set('crystal', 20, '#ffffff', null);
    this.oreL = label(lab, fonts, 12, INK, 'right', true); this.oreL.place(307, 52);

    this.homeBoard = inkBoard(spr, 324, 10, 46, 58, MINT, true);
    this.homeIcon = new UiIcon(ico, skin, assets, 24); this.homeIcon.node.setPosition(347, -28); this.homeIcon.set('home', 24, '#ffffff', null);
    this.homeL = text(lab, fonts, 10, INK, 347, 52, '归山', 'center', true);
    this.homeHit = new HitArea(hit, ui, 'campHome', { x: 324, y: 10, w: 46, h: 58 }, () => {});

    this.setBoard = inkBoard(spr, 376, 10, 46, 58, PAPER, true);
    this.setIcon = new UiIcon(ico, skin, assets, 24); this.setIcon.node.setPosition(399, -28); this.setIcon.set('charm', 24, '#ffffff', null);
    this.setL = text(lab, fonts, 10, INK, 399, 52, '设置', 'center', true);
    this.setHit = new HitArea(hit, ui, 'campSettings', { x: 376, y: 10, w: 46, h: 58 }, () => {});

    const palettes: Record<string, InkPalette> = { gold: GOLD, mint: MINT, coral: CORAL, paper: PAPER };
    for (const b of M.CAMP_BUILDINGS) {
      const pal = palettes[b.palette] || PAPER;
      const board = inkBoard(spr, 0, 0, 118, 42, pal, true);
      const icon = new UiIcon(ico, skin, assets, 24);
      const title = label(lab, fonts, 12, INK, 'left', true);
      const sub = label(lab, fonts, 8.5, '#72563d', 'left');
      const dot = new UiSprite(spr, skin.circle.frame, { color: '#c84b27' });
      dot.node.active = false;
      const area = new HitArea(hit, ui, `camp_${b.id}`, { x: 0, y: 0, w: 120, h: 92 }, () => {});
      this.spots.push({ board, icon, title, sub, dot, hit: area, nx: b.nx, ny: b.ny });
    }

    this.enterBoard = inkBoard(btn, 20, 720, 392, 54, GOLD, true, true);
    this.enterL = text(this.enterBoard.face, fonts, 18, INK, 196, 19, '前往历练', 'center', true);
    this.enterSub = label(this.enterBoard.face, fonts, 10, '#72563d', 'center');
    this.enterSub.place(196, 38);
    this.enterHit = new HitArea(hit, ui, 'campEnter', { x: 20, y: 720, w: 392, h: 54 }, () => {});
  }
  update(m: any, vh: number, off: number, bottomPad = 0) {
    this.realmL.set(`${m.clsRealm} · 武力 ${m.power}`);
    this.coinL.set(m.coins);
    this.oreL.set(m.ore);
    this.enterSub.set(m.stageLabel);
    this.homeHit.action = () => inkPress(this.homeBoard, m.homeTap, [this.homeIcon.node, this.homeL.node]);
    this.setHit.action = () => inkPress(this.setBoard, m.settingsTap, [this.setIcon.node, this.setL.node]);
    this.enterHit.action = () => inkPress(this.enterBoard, m.enterTap);

    const key = `${vh}:${off}:${bottomPad}`;
    const needLayout = this.layoutKey !== key;
    if (needLayout) {
      this.layoutKey = key;
      const mw = this.bgAsset?.width || 864, mh = this.bgAsset?.height || 1548;
      const scale = Math.max(W / mw, vh / mh);
      const w = mw * scale, h = mh * scale;
      const imgLeft = (W - w) / 2;
      const imgTop = -off + (vh - h) / 2;
      if (this.bg) this.bg.place(imgLeft, imgTop, w, h);

      const bottomBarY = vh - off - bottomPad - 64;
      this.enterBoard.node.setPosition(20, -bottomBarY);
      this.enterHit.entry.y = bottomBarY;
      this.enterHit.node.setPosition(216, -(bottomBarY + 27));

      this.spots.forEach((sp, i) => {
        const b = m.buildings[i];
        const rawX = imgLeft + b.nx * w;
        const rawY = imgTop + b.ny * h;
        const cx = Math.max(66, Math.min(W - 66, rawX));
        const cy = Math.max(108, Math.min(bottomBarY - 38, rawY));
        const bx = cx - 59, by = cy + 6;
        sp.board.node.setPosition(bx, -by);
        sp.board.face.setPosition(0, 0);
        sp.board.face.setScale(1, 1, 1);
        sp.icon.node.setPosition(bx + 18, -(by + 20));
        sp.title.place(bx + 34, by + 13);
        sp.sub.place(bx + 34, by + 28);
        sp.dot.place(bx + 109, by + 3, 9, 9);
        const rx = cx - 60, ry = cy - 42;
        sp.hit.entry.x = rx; sp.hit.entry.y = ry;
        sp.hit.node.setPosition(rx + 60, -(ry + 46));
      });
    }

    m.buildings.forEach((b: any, i: number) => {
      const sp = this.spots[i];
      sp.icon.set(b.icon, 24, '#ffffff', null);
      sp.title.set(b.title);
      sp.sub.set(b.sub);
      sp.dot.node.active = !!b.upgrade;
      sp.hit.action = () => inkPress(sp.board, b.tap, [sp.icon.node, sp.title.node, sp.sub.node]);
    });
  }
}

// ---------------------------------------------------------------- panels
class BagScreen {
  readonly g: Grp;
  private close: UiButton;
  private hero: UiSprite | null = null; private heroAssets: any;
  private clsRealm: UiLabel; private powerL: UiLabel;
  private worn: Grp; private preview: Grp; private showWorn = false;
  private wornToggle: UiButton; private previewIcon: UiIcon;
  private previewName: UiLabel; private previewSub: UiLabel; private previewOpen: UiButton;
  private statV: UiLabel[] = []; private statL: UiLabel[] = [];
  private gear: { tile: ItemTile; slotL: UiLabel }[] = [];
  private tabs: { sel: UiSprite; selL: UiSprite; l: UiLabel; hit: HitArea; dot: UiSprite }[] = [];
  private cells: ItemTile[] = [];
  private count: UiLabel; private pageL: UiLabel;
  private prev: UiButton; private next: UiButton; private guide: UiButton;
  private equipBest: UiButton; private merge: UiButton; private salvage: UiButton; private vault: UiButton;
  private emptyL: UiLabel; private coinL: UiLabel;
  constructor(parent: Node, private skin: UiSkin, private fonts: any, ui: any, assets: any) {
    this.heroAssets = assets;
    this.g = grp(parent, 'bag');
    const { spr, ico, lab, btn, hit } = this.g;
    plate(spr, skin, 61, 15, 213, 58);
    if (assets?.sunriseCamp?.width) {
      const art = assets.sunriseCamp;
      const hub = new UiSprite(spr, frameFor(art, 0, art.height * 0.22, art.width, art.width * 0.8));
      hub.place(0, 86, W, 346);
      hub.s.color = col('#ffffff', 0.13);
    }
    this.close = new UiButton(btn, skin, fonts, 'closePanel', { x: 12, y: 19, w: 44, h: 44 }, { labelParent: lab, hitParent: hit });
    text(lab, fonts, 26, '#423224', 77, 42, '行囊', 'left', true);
    text(lab, fonts, 9, '#72563d', 78, 78, '器 藏 山 海 · 锋 芒 自 成');
    const cb = new UiSprite(spr, skin.pill.frame, { color: '#faf0dbc9', sliced: true }); cb.place(300, 23, 112, 28);
    const cl = new UiSprite(spr, skin.pillLine.frame, { color: '#dfb74960', sliced: true }); cl.place(300, 23, 112, 28);
    const ci = new UiIcon(ico, skin, assets, 28); ci.node.setPosition(316, -37); ci.set('coins', 28, '#ffffff', null);
    this.coinL = label(lab, fonts, 13, '#423224', 'right'); this.coinL.place(399, 37);
    rule(spr, skin, 24, 84, 384);
    this.preview = grp(this.g.root, 'bag-preview');
    ellipse(this.preview.spr, skin, 117, 259, 81, 13, '#b58b5528');
    this.previewIcon = new UiIcon(this.preview.ico, skin, assets, 158); this.previewIcon.node.setPosition(117, -180);
    this.previewName = label(this.preview.lab, fonts, 25, '#423224', 'left', true); this.previewName.place(217, 155);
    this.previewSub = label(this.preview.lab, fonts, 13, '#72563d'); this.previewSub.place(219, 191);
    rule(this.preview.spr, skin, 26, 274, W - 52);
    this.previewOpen = new UiButton(this.preview.btn, skin, fonts, 'bagPreview', { x: 246, y: 288, w: 162, h: 49 }, { labelParent: this.preview.lab, hitParent: this.preview.hit });
    this.wornToggle = new UiButton(btn, skin, fonts, 'bagWorn', { x: 24, y: 288, w: 140, h: 49 }, { labelParent: lab, hitParent: hit });
    this.wornToggle.onTap(() => { this.showWorn = !this.showWorn; });
    this.worn = grp(this.g.root, 'bag-worn');
    ellipse(this.worn.spr, skin, 216, 274, 65, 18, '#b58b5528');
    if (assets?.cloudwakeHeroes?.width) this.hero = new UiSprite(this.worn.ico, frameFor(assets.cloudwakeHeroes, 0, 0, 512, 1024));
    for (let colI = 0; colI < 2; colI++)
      for (let row = 0; row < 3; row++) {
        const tile = new ItemTile(this.worn, skin, fonts, ui, assets, colI ? 340 : 28, 99 + row * 63, 55, `gear${colI}${row}`);
        const sl = label(this.worn.lab, fonts, 9, '#72563d', colI ? 'right' : 'left');
        sl.place(colI ? 330 : 100, 99 + row * 63 + 28);
        this.gear.push({ tile, slotL: sl });
      }
    this.clsRealm = label(this.worn.lab, fonts, 10, '#72563d', 'center'); this.clsRealm.place(216, 296);
    this.powerL = label(this.worn.lab, fonts, 18, '#97501e', 'left', true); this.powerL.place(252, 323);
    for (let i = 0; i < 4; i++) {
      const x = 67 + i * 100;
      const v = label(lab, fonts, 17, '#423224', 'center'); v.place(x, 355); this.statV.push(v);
      const l = label(lab, fonts, 10, '#72563d', 'center'); l.place(x, 377); this.statL.push(l);
      if (i < 3) rule(spr, skin, x + 50, 351, 1, '#b58b553b', 27);
    }
    rule(spr, skin, 24, 394, 384);
    text(lab, fonts, 16, '#423224', 25, 415, '随身灵器', 'left', true);
    this.count = label(lab, fonts, 10, '#72563d'); this.count.place(118, 415);
    this.guide = new UiButton(btn, skin, fonts, 'gearGuide', { x: 182, y: 402, w: 96, h: 26 }, { labelParent: lab, hitParent: hit });
    this.prev = new UiButton(btn, skin, fonts, 'pagePrev', { x: 307, y: 402, w: 25, h: 26 }, { labelParent: lab, hitParent: hit });
    this.pageL = label(lab, fonts, 10, '#6b513a', 'center'); this.pageL.place(359, 415);
    this.next = new UiButton(btn, skin, fonts, 'pageNext', { x: 385, y: 402, w: 25, h: 26 }, { labelParent: lab, hitParent: hit });
    for (let i = 0; i < 4; i++) {
      const sel = new UiSprite(spr, skin.btnSelected.frame); sel.place(22 + i * 98, 438, 94, 27); sel.node.active = false;
      const selL = new UiSprite(spr, skin.rrSm.frame, { color: '#edbf49' }); selL.place(51 + i * 98, 465, 36, 2); selL.node.active = false;
      const l = label(lab, fonts, 12, '#72563d', 'center'); l.place(69 + i * 98, 450);
      const dot = new UiSprite(spr, skin.circle.frame, { color: '#c84b27' }); dot.place(105 + i * 98, 439, 8, 8); dot.node.active = false;
      const ha = new HitArea(hit, ui, `filter${i}`, { x: 22 + i * 98, y: 436, w: 94, h: 32 }, () => {});
      this.tabs.push({ sel, selL, l, hit: ha, dot });
    }
    for (let i = 0; i < M.BAG_PAGE_SIZE; i++)
      this.cells.push(new ItemTile(this.g, skin, fonts, ui, assets, 28 + (i % M.BAG_COLUMNS) * 99, M.BAG_GRID_TOP + Math.floor(i / M.BAG_COLUMNS) * 76, 58, `item${i}`));
    this.emptyL = text(lab, fonts, 13, '#72563d', 216, 584, '此处暂无灵器', 'center'); this.emptyL.node.active = false;
    this.equipBest = new UiButton(btn, skin, fonts, 'equipBest', { x: 22, y: 705, w: 111, h: 31 }, { labelParent: lab, hitParent: hit });
    this.merge = new UiButton(btn, skin, fonts, 'quickMerge', { x: 140, y: 705, w: 86, h: 31 }, { labelParent: lab, hitParent: hit });
    this.salvage = new UiButton(btn, skin, fonts, 'salvageAll', { x: 233, y: 705, w: 85, h: 31 }, { labelParent: lab, hitParent: hit });
    this.vault = new UiButton(btn, skin, fonts, 'vault', { x: 325, y: 705, w: 85, h: 31 }, { labelParent: lab, hitParent: hit });
  }
  update(m: any, ui: any) {
    this.coinL.set(m.coins);
    this.close.set({ label: '‹', kind: 'secondary', skin: this.skin }); (this.close as any).handler = m.shell.closeTap;
    this.worn.root.active = this.showWorn;
    this.preview.root.active = !this.showWorn;
    this.wornToggle.set({ label: this.showWorn ? '查看行囊' : '已佩戴装备', kind: this.showWorn ? 'selected' : 'secondary' });
    const preview = m.items[0]?.item;
    this.previewIcon.node.active = !!preview;
    if (preview) this.previewIcon.set(preview.slot, 158, preview.color, preview.tier);
    this.previewName.set(m.previewName || '此处暂无灵器');
    this.previewSub.set(preview?.compact || '');
    this.previewOpen.setActive(!!preview);
    if (preview) {
      this.previewOpen.set({ label: '查看属性  ›', kind: 'primary', upgrade: preview.upgrade });
      this.previewOpen.onTap(preview.tap);
    }
    if (this.hero) {
      const f = heroFrame(this.heroAssets, m.heroIndex);
      if (f && this.hero.s.spriteFrame !== f) this.hero.s.spriteFrame = f;
      const h = 217, w = (h * 512) / 1024;
      this.hero.place(215 - w / 2, 292 - h, w, h);
    }
    this.clsRealm.set(m.clsRealm); this.powerL.set(m.power);
    m.stats.forEach(([name, value]: any, i: number) => { this.statV[i].set(String(value)); this.statL[i].set(name); });
    let gi = 0;
    m.gear.forEach((list: any) => list.forEach((g: any) => {
      const w = this.gear[gi++];
      w.tile.set(g.item); w.slotL.set(g.slotName);
    }));
    this.count.set(m.count); this.pageL.set(`${m.page + 1} / ${m.pages}`);
    this.guide.set({ label: '装备说明', kind: 'secondary', skin: this.skin }); (this.guide as any).handler = m.guideTap;
    this.prev.set({ label: '‹', kind: 'secondary', disabled: m.prevDisabled, skin: this.skin }); (this.prev as any).handler = m.prevTap;
    this.next.set({ label: '›', kind: 'secondary', disabled: m.nextDisabled, skin: this.skin }); (this.next as any).handler = m.nextTap;
    m.tabs.forEach((t: any, i: number) => {
      const w = this.tabs[i];
      w.sel.node.active = true; w.selL.node.active = t.selected;
      const frame = (t.selected ? this.skin.btnSelected : this.skin.btnSecondary).frame;
      if (w.sel.s.spriteFrame !== frame) w.sel.s.spriteFrame = frame;
      w.l.set(t.label, t.selected ? '#a45a23' : '#72563d');
      w.hit.action = t.tap; w.dot.node.active = !!t.upgrade;
    });
    this.cells.forEach((cell, i) => cell.set(m.items[i]?.item ?? null));
    this.emptyL.node.active = m.empty;
    this.equipBest.set({ label: '一键择优', kind: 'primary', upgrade: m.equipBestUpgrade, skin: this.skin }); (this.equipBest as any).handler = m.equipBestTap;
    this.merge.set({ label: '安全合成', kind: 'secondary', upgrade: m.mergeUpgrade, skin: this.skin }); (this.merge as any).handler = m.mergeTap;
    this.salvage.set({ label: '分解闲置', kind: 'secondary', skin: this.skin }); (this.salvage as any).handler = m.salvageTap;
    this.vault.set({ label: `宝库 ${m.vaultCount}`, kind: 'secondary', skin: this.skin }); (this.vault as any).handler = m.vaultTap;
  }
}

class VaultScreen {
  readonly g: Grp; private shell: PanelShell;
  private take: UiButton; private salvage: UiButton; private filter: UiButton;
  private rows: { on: Node[]; icon: UiIcon; name: UiLabel; sub: UiLabel; btn: UiButton; line: UiSprite }[] = [];
  private emptyL: UiLabel; private pageL: UiLabel; private prev: UiButton; private next: UiButton;
  constructor(parent: Node, private skin: UiSkin, private fonts: any, ui: any, assets: any) {
    this.g = grp(parent, 'vault');
    this.shell = new PanelShell(this.g.root, skin, fonts, assets);
    const { spr, ico, lab, btn, hit } = this.g;
    this.take = new UiButton(btn, skin, fonts, 'vaultTake', { x: 24, y: 198, w: 120, h: 35 }, { labelParent: lab, hitParent: hit });
    this.salvage = new UiButton(btn, skin, fonts, 'vaultSalvage', { x: 154, y: 198, w: 120, h: 35 }, { labelParent: lab, hitParent: hit });
    this.filter = new UiButton(btn, skin, fonts, 'lootFilter', { x: 284, y: 198, w: 124, h: 35 }, { labelParent: lab, hitParent: hit });
    text(lab, fonts, 11, '#72563d', 216, 258, '行囊有空位才能取出；也可直接批量分解宝库闲置', 'center');
    for (let i = 0; i < 7; i++) {
      const r1 = new UiSprite(spr, skin.rrSm.frame, { sliced: true, color: '#faf0db' }); r1.place(24, 279 + i * 54, 384, 48);
      const r2 = new UiSprite(spr, skin.rrSmLine.frame, { sliced: true, color: '#dfb74955' }); r2.place(24, 279 + i * 54, 384, 48);
      const icon = new UiIcon(ico, skin, assets, 30); icon.node.setPosition(49, -(279 + i * 54 + 24));
      const name = label(lab, fonts, 12, '#423224'); name.place(75, 279 + i * 54 + 17);
      const sub = label(lab, fonts, 10, '#72563d'); sub.place(75, 279 + i * 54 + 36);
      const b = new UiButton(btn, skin, fonts, `vaultItem${i}`, { x: 328, y: 279 + i * 54 + 10, w: 65, h: 29 }, { labelParent: lab, hitParent: hit });
      this.rows.push({ on: [r1.node, r2.node, icon.node, name.node, sub.node], icon, name, sub, btn: b, line: r2 });
    }
    this.emptyL = text(lab, fonts, 13, '#72563d', 216, 381, '宝库为空，行囊装满后拾取会自动寄存', 'center'); this.emptyL.node.active = false;
    this.prev = new UiButton(btn, skin, fonts, 'vaultPrev', { x: 157, y: 700, w: 40, h: 30 }, { labelParent: lab, hitParent: hit });
    this.pageL = label(lab, fonts, 10, '#6b513a', 'center'); this.pageL.place(216, 715);
    this.next = new UiButton(btn, skin, fonts, 'vaultNext', { x: 236, y: 700, w: 40, h: 30 }, { labelParent: lab, hitParent: hit });
  }
  update(m: any, ui: any) {
    this.shell.update(m.shell, ui.contentOffset());
    this.take.set({ label: '取出至行囊', kind: 'primary', disabled: m.takeDisabled, skin: this.skin }); (this.take as any).handler = m.takeTap;
    this.salvage.set({ label: '批量分解', kind: 'secondary', skin: this.skin }); (this.salvage as any).handler = m.salvageTap;
    this.filter.set({ label: '拾取过滤', kind: 'secondary', skin: this.skin }); (this.filter as any).handler = m.filterTap;
    m.items.forEach((it: any, i: number) => {
      const r = this.rows[i];
      r.on.forEach((n) => (n.active = true));
      r.btn.setActive(true);
      r.line.tint(it.color + '55');
      r.icon.set(it.slot, 30, '#ffffff', it.tier);
      r.name.set(it.name, it.color); r.sub.set(it.sub);
      r.btn.set({ label: '取出', kind: 'secondary', skin: this.skin }); (r.btn as any).handler = it.takeTap;
    });
    for (const r of this.rows.slice(m.items.length)) {
      r.on.forEach((n) => (n.active = false));
      r.btn.setActive(false);
    }
    this.emptyL.node.active = m.empty;
    this.pageL.set(`${m.page + 1} / ${m.pages}`);
    this.prev.set({ label: '‹', kind: 'secondary', disabled: m.prevDisabled, skin: this.skin }); (this.prev as any).handler = m.prevTap;
    this.next.set({ label: '›', kind: 'secondary', disabled: m.nextDisabled, skin: this.skin }); (this.next as any).handler = m.nextTap;
  }
}

class LootFilterScreen {
  readonly g: Grp; private shell: PanelShell;
  private btns: UiButton[] = []; private note1: UiLabel; private note2: UiLabel; private cur: UiLabel; private back: UiButton;
  constructor(parent: Node, private skin: UiSkin, private fonts: any, ui: any, assets: any) {
    this.g = grp(parent, 'lootFilter');
    this.shell = new PanelShell(this.g.root, skin, fonts, assets);
    const { lab, btn, hit } = this.g;
    for (let i = 0; i < 5; i++) this.btns.push(new UiButton(btn, skin, fonts, `lootFloor${i}`, { x: 0, y: 0, w: 188, h: 40 }, { labelParent: lab, hitParent: hit }));
    this.note1 = label(lab, fonts, 13, '#72563d'); this.note1.place(36, 412);
    this.note2 = label(lab, fonts, 13, '#72563d'); this.note2.place(36, 437);
    this.cur = label(lab, fonts, 14, '#97501e', 'center'); this.cur.place(216, 555);
    this.back = new UiButton(btn, skin, fonts, 'lootBack', { x: 112, y: 626, w: 208, h: 38 }, { labelParent: lab, hitParent: hit });
  }
  update(m: any, ui: any) {
    this.shell.update(m.shell, ui.contentOffset());
    m.floors.forEach((f: any, i: number) => {
      const b = this.btns[i];
      b.moveTo(f.x + 94, f.y + 20);
      b.set({ label: f.label, kind: f.selected ? 'selected' : 'secondary', skin: this.skin });
      (b as any).handler = f.tap;
    });
    const note = '低于保留品质的闲置装备，拾取时直接分解成灵石和玄铁。已锻造或已镶嵌的装备不会自动分解。行囊满时，其余装备自动寄存宝库。';
    const lines = wrapTokens(note.split(""), 360, 13);
    this.note1.set(lines[0] || ''); this.note2.set(lines[1] || '');
    this.cur.set(m.current);
    this.back.set({ label: '返回宝库', kind: 'secondary', skin: this.skin }); (this.back as any).handler = m.backTap;
  }
}

class SalvageScreen {
  readonly g: Grp; private shell: PanelShell;
  private btns: UiButton[] = []; private count: UiLabel; private yieldL: UiLabel;
  private note1: UiLabel; private note2: UiLabel; private now: UiButton; private back: UiButton;
  constructor(parent: Node, private skin: UiSkin, private fonts: any, ui: any, assets: any) {
    this.g = grp(parent, 'salvage');
    this.shell = new PanelShell(this.g.root, skin, fonts, assets);
    const { lab, btn, hit } = this.g;
    for (let i = 0; i < 5; i++) this.btns.push(new UiButton(btn, skin, fonts, `salvageTier${i}`, { x: 0, y: 0, w: 123, h: 35 }, { labelParent: lab, hitParent: hit }));
    this.count = label(lab, fonts, 24, '#97501e', 'center', true); this.count.place(216, 337);
    this.yieldL = label(lab, fonts, 14, '#423224', 'center'); this.yieldL.place(216, 380);
    this.note1 = label(lab, fonts, 12, '#72563d'); this.note1.place(40, 428);
    this.note2 = label(lab, fonts, 12, '#72563d'); this.note2.place(40, 451);
    this.now = new UiButton(btn, skin, fonts, 'salvageNow', { x: 48, y: 550, w: 336, h: 43 }, { labelParent: lab, hitParent: hit });
    this.back = new UiButton(btn, skin, fonts, 'salvageBack', { x: 113, y: 622, w: 206, h: 36 }, { labelParent: lab, hitParent: hit });
  }
  update(m: any, ui: any) {
    this.shell.update(m.shell, ui.contentOffset());
    m.tiers.forEach((t: any, i: number) => {
      const b = this.btns[i];
      b.moveTo(t.x + 61.5, t.y + 17.5);
      b.set({ label: t.label, kind: t.selected ? 'selected' : 'secondary', skin: this.skin });
      (b as any).handler = t.tap;
    });
    this.count.set(m.count); this.yieldL.set(m.yield);
    const note = '批量分解不可撤销。天品装备不会被批量分解，想保留的低品质装备可先穿戴或锻造。';
    const lines = wrapTokens(note.split(""), 350, 12);
    this.note1.set(lines[0] || ''); this.note2.set(lines[1] || '');
    this.now.set({ label: m.nowLabel, kind: 'primary', disabled: m.nowDisabled, skin: this.skin }); (this.now as any).handler = m.nowTap;
    this.back.set({ label: m.backLabel, kind: 'secondary', skin: this.skin }); (this.back as any).handler = m.backTap;
  }
}

class SettingsScreen {
  readonly g: Grp; private shell: PanelShell;
  private rows: { l: UiLabel; btn: UiButton }[] = [];
  private potions: UiLabel; private buy: UiButton;
  private ex: UiButton; private im: UiButton; private help: UiButton; private home: UiButton;
  constructor(parent: Node, private skin: UiSkin, private fonts: any, ui: any, assets: any) {
    this.g = grp(parent, 'settings');
    this.shell = new PanelShell(this.g.root, skin, fonts, assets);
    const { spr, ico, lab, btn, hit } = this.g;
    for (let i = 0; i < 4; i++) {
      const r1 = new UiSprite(spr, skin.rrSm.frame, { sliced: true, color: '#faf0db' }); r1.place(25, 202 + i * 53, 382, 44);
      const r2 = new UiSprite(spr, skin.rrSmLine.frame, { sliced: true, color: '#dfb74944' }); r2.place(25, 202 + i * 53, 382, 44);
      const l = label(lab, fonts, 14, '#423224'); l.place(42, 202 + i * 53 + 22);
      const b = new UiButton(btn, skin, fonts, `toggle${i}`, { x: 309, y: 202 + i * 53 + 7, w: 84, h: 29 }, { labelParent: lab, hitParent: hit });
      this.rows.push({ l, btn: b });
    }
    const c1 = new UiSprite(spr, skin.rr.frame, { sliced: true, color: '#faf0db' }); c1.place(25, 429, 382, 90);
    const c2 = new UiSprite(spr, skin.rrLine.frame, { sliced: true, color: '#c8b78255' }); c2.place(25, 429, 382, 90);
    const ic = new UiIcon(ico, skin, assets, 39); ic.node.setPosition(61, -473); ic.set('potion', 39, '#ffffff', null);
    text(lab, fonts, 15, '#97501e', 96, 453, '回春丹');
    this.potions = label(lab, fonts, 15, '#97501e', 'left', true); this.potions.place(150, 453);
    text(lab, fonts, 10, '#72563d', 96, 478, '恢复48%气血与25体力，五息冷却');
    this.buy = new UiButton(btn, skin, fonts, 'buyPotion', { x: 264, y: 485, w: 130, h: 27 }, { labelParent: lab, hitParent: hit });
    this.ex = new UiButton(btn, skin, fonts, 'exportSave', { x: 25, y: 544, w: 183, h: 37 }, { labelParent: lab, hitParent: hit });
    this.im = new UiButton(btn, skin, fonts, 'importSave', { x: 223, y: 544, w: 184, h: 37 }, { labelParent: lab, hitParent: hit });
    this.help = new UiButton(btn, skin, fonts, 'gameHelp', { x: 25, y: 603, w: 382, h: 36 }, { labelParent: lab, hitParent: hit });
    this.home = new UiButton(btn, skin, fonts, 'toHome', { x: 25, y: 660, w: 382, h: 38 }, { labelParent: lab, hitParent: hit });
  }
  update(m: any, ui: any) {
    this.shell.update(m.shell, ui.contentOffset());
    m.toggles.forEach((t: any, i: number) => {
      const r = this.rows[i];
      r.l.set(t.label);
      r.btn.set({ label: t.on ? '已开启' : '已关闭', kind: t.on ? 'selected' : 'secondary', skin: this.skin });
      (r.btn as any).handler = t.tap;
    });
    this.potions.set(`· 当前 ${m.potions} 枚`);
    this.buy.set({ label: '80灵石 / 3枚', kind: 'secondary', skin: this.skin }); (this.buy as any).handler = m.buyTap;
    this.ex.set({ label: '导出存档', kind: 'secondary', skin: this.skin }); (this.ex as any).handler = m.exportTap;
    this.im.set({ label: '导入存档', kind: 'secondary', skin: this.skin }); (this.im as any).handler = m.importTap;
    this.help.set({ label: '操作与成长说明', kind: 'secondary', skin: this.skin }); (this.help as any).handler = m.helpTap;
    this.home.set({ label: '保存并返回标题', kind: 'secondary', skin: this.skin }); (this.home as any).handler = m.homeTap;
  }
}

class HelpScreen {
  readonly g: Grp; private shell: PanelShell;
  private titles: UiLabel[] = []; private bodies: UiLabel[][] = [];
  private hint1: UiLabel; private hint2: UiLabel;
  constructor(parent: Node, private skin: UiSkin, private fonts: any, ui: any, assets: any) {
    this.g = grp(parent, 'help');
    this.shell = new PanelShell(this.g.root, skin, fonts, assets);
    const { lab } = this.g;
    for (let i = 0; i < 6; i++) {
      const t = label(lab, fonts, 14, '#97501e', 'left', true); t.place(27, 204);
      const body = [label(lab, fonts, 11, '#72563d'), label(lab, fonts, 11, '#72563d'), label(lab, fonts, 11, '#72563d')];
      body.forEach((b, j) => b.place(27, 229 + j * 18));
      this.titles.push(t); this.bodies.push(body);
    }
    this.hint1 = label(lab, fonts, 11, '#69507b', 'center'); this.hint1.place(216, 693);
    this.hint2 = label(lab, fonts, 10, '#72563d', 'center'); this.hint2.place(216, 716);
  }
  update(m: any, ui: any) {
    this.shell.update(m.shell, ui.contentOffset());
    let y = 204;
    m.notes.forEach(([title, body]: any, i: number) => {
      this.titles[i].set(title); this.titles[i].place(27, y);
      const lines = wrapTokens(body.split(""), 377, 11);
      this.bodies[i].forEach((l, j) => {
        l.node.active = j < lines.length;
        if (j < lines.length) { l.set(lines[j]); l.place(27, y + 25 + j * 18); }
      });
      y += 25 + lines.length * 18 + 19;
    });
    this.hint1.set(m.hint1); this.hint2.set(m.hint2);
  }
}

class FarmResultScreen {
  readonly g: Grp; private shell: PanelShell;
  private l1: UiLabel[] = []; private l2: UiLabel[] = [];
  private note1: UiLabel; private note2: UiLabel; private close: UiButton;
  constructor(parent: Node, private skin: UiSkin, private fonts: any, ui: any, assets: any) {
    this.g = grp(parent, 'farmResult');
    this.shell = new PanelShell(this.g.root, skin, fonts, assets);
    const { spr, lab, btn, hit } = this.g;
    plate(spr, skin, 24, 201, 384, 204);
    for (let i = 0; i < 5; i++) { const l = label(lab, fonts, 14, '#423224'); l.place(40, 230 + i * 33.5); this.l1.push(l); }
    plate(spr, skin, 24, 425, 384, 177);
    for (let i = 0; i < 3; i++) { const l = label(lab, fonts, 14, '#423224'); l.place(40, 452 + i * 32); this.l2.push(l); }
    this.note1 = label(lab, fonts, 12, '#72563d'); this.note1.place(40, 544);
    this.note2 = label(lab, fonts, 12, '#72563d'); this.note2.place(40, 563);
    this.close = new UiButton(btn, skin, fonts, 'farmResultClose', { x: 47, y: 632, w: 338, h: 45 }, { labelParent: lab, hitParent: hit });
  }
  update(m: any, ui: any) {
    if (!m) { this.g.root.active = false; return; }
    this.g.root.active = true;
    this.shell.update(m.shell, ui.contentOffset());
    m.lines1.forEach(([text, color, size]: any, i: number) => { this.l1[i].set(text, color); this.l1[i].setSize(size); });
    m.lines2.forEach(([text, color, size]: any, i: number) => { this.l2[i].set(text, color); this.l2[i].setSize(size); });
    const lines = wrapTokens(m.note.split(""), 350, 12);
    this.note1.set(lines[0] || ''); this.note2.set(lines[1] || '');
    this.close.set({ label: '收起结算', kind: 'primary', skin: this.skin }); (this.close as any).handler = m.closeTap;
  }
}

// ---------------------------------------------------------------- detail
class DetailScreen {
  readonly g: Grp;
  readonly shade: UiShade;
  private icon: UiIcon; private title: UiLabel; private sub: UiLabel;
  private gain: UiLabel; private setL: UiLabel; private compT: UiLabel;
  private stats: { l: UiLabel; d: UiLabel }[] = [];
  private affixHint: UiLabel; private affixes: UiLabel[] = [];
  private traitT: UiLabel; private traitD1: UiLabel; private traitD2: UiLabel;
  private gems: { c: UiSprite; icon: UiIcon; l: UiLabel }[] = [];
  private equip: UiButton; private forge: UiButton; private socket: UiButton; private salvage: UiButton; private close: UiButton;
  constructor(parent: Node, private skin: UiSkin, private fonts: any, ui: any, assets: any) {
    this.g = grp(parent, 'detail');
    const { spr, ico, lab, btn, hit } = this.g;
    this.shade = new UiShade(spr, skin, '#493522b8');
    plate(spr, skin, 18, 84, 396, 638);
    ellipse(spr, skin, 113, 276, 63, 16, '#b58b5555');
    this.icon = new UiIcon(ico, skin, assets, 112); this.icon.node.setPosition(113, -229);
    this.title = label(lab, fonts, 21, '#423224', 'left', true); this.title.place(40, 113);
    this.sub = label(lab, fonts, 11, '#72563d'); this.sub.place(40, 142);
    this.gain = label(lab, fonts, 12, '#72563d', 'left', true); this.gain.place(40, 163);
    this.setL = label(lab, fonts, 10, '#97501e'); this.setL.place(40, 303);
    rule(spr, skin, 39, 313, 354);
    text(lab, fonts, 12, '#97501e', 202, 176, '灵器属性');
    this.compT = label(lab, fonts, 10, '#72563d', 'right'); this.compT.place(391, 176);
    for (let i = 0; i < 6; i++) {
      const l = label(lab, fonts, 12, '#423224'); l.place(202, 201 + i * 18);
      const d = label(lab, fonts, 10, '#69507b', 'right'); d.place(366, 201 + i * 18);
      this.stats.push({ l, d });
    }
    text(lab, fonts, 11, '#97501e', 41, 333, '词条（已计入上方属性）');
    this.affixHint = label(lab, fonts, 11, '#72563d'); this.affixHint.place(42, 356);
    for (let i = 0; i < 4; i++) { const l = label(lab, fonts, 12, '#423224'); l.place(43, 356 + i * 21); this.affixes.push(l); }
    this.traitT = label(lab, fonts, 12, '#97501e'); this.traitT.place(41, 424);
    this.traitD1 = label(lab, fonts, 11, '#72563d'); this.traitD1.place(42, 447);
    this.traitD2 = label(lab, fonts, 11, '#72563d'); this.traitD2.place(42, 463);
    for (let i = 0; i < 3; i++) {
      const cc = new UiSprite(spr, skin.circle.frame, { color: '#fff8e7' }); cc.place(84 + i * 128 - 20, 490 - 20, 40, 40);
      const cl = new UiSprite(spr, skin.circleLine.frame, { color: '#bd9c6d' }); cl.place(84 + i * 128 - 20, 490 - 20, 40, 40);
      const icon = new UiIcon(ico, skin, assets, 23); icon.node.setPosition(84 + i * 128, -490);
      const l = label(lab, fonts, 10, '#72563d', 'center'); l.place(84 + i * 128, 522);
      this.gems.push({ c: cl, icon, l });
      (cc as any).node && this.gems[i] && ((this.gems[i] as any).cc = cc);
    }
    this.equip = new UiButton(btn, skin, fonts, 'equipDetail', { x: 39, y: 536, w: 170, h: 40 }, { labelParent: lab, hitParent: hit });
    this.forge = new UiButton(btn, skin, fonts, 'forgeDetail', { x: 224, y: 536, w: 169, h: 40 }, { labelParent: lab, hitParent: hit });
    this.socket = new UiButton(btn, skin, fonts, 'socketDetail', { x: 39, y: 593, w: 170, h: 38 }, { labelParent: lab, hitParent: hit });
    this.salvage = new UiButton(btn, skin, fonts, 'salvageDetail', { x: 224, y: 593, w: 169, h: 38 }, { labelParent: lab, hitParent: hit });
    this.close = new UiButton(btn, skin, fonts, 'closeDetail', { x: 126, y: 658, w: 180, h: 35 }, { labelParent: lab, hitParent: hit });
  }
  update(m: any) {
    this.title.set(m.title, m.color); this.sub.set(m.sub);
    this.gain.set(m.gain, m.gainColor); this.setL.set(m.setLine);
    this.icon.set(m.slot, 112, '#ffffff', m.tier);
    this.compT.set(m.compareTitle);
    this.stats.forEach((w, i) => {
      const s = m.stats[i];
      w.l.node.active = !!s; w.d.node.active = !!s && !!s.delta;
      if (s) { w.l.set(s.text); if (s.delta) w.d.set(s.delta, s.deltaColor); }
    });
    this.affixHint.node.active = !!m.affixHint; if (m.affixHint) this.affixHint.set(m.affixHint);
    this.affixes.forEach((l, i) => {
      const a = m.affixes[i]; l.node.active = !!a;
      if (a) l.set(a.text, a.color);
    });
    this.traitT.set(m.trait.title, m.trait.desc ? '#97501e' : '#72563d');
    const tl = wrapTokens(m.trait.desc.split(""), 346, 11);
    this.traitD1.node.active = !!tl[0]; this.traitD2.node.active = !!tl[1];
    if (tl[0]) this.traitD1.set(tl[0]); if (tl[1]) this.traitD2.set(tl[1]);
    this.gems.forEach((w, i) => {
      const gm = m.gems[i]; const on = !!gm;
      (w as any).cc.node.active = on; w.c.node.active = on; w.icon.node.active = on; w.l.node.active = on;
      if (gm) {
        w.c.tint(gm.color); w.icon.set('crystal', 23, gm.color, gm.tier >= 0 ? gm.tier : null);
        w.l.set(gm.label, gm.labelColor);
      }
    });
    this.equip.set({ label: m.equipLabel, kind: 'primary', disabled: m.equipDisabled, upgrade: m.equipUpgrade, skin: this.skin });
    (this.equip as any).handler = m.equipTap;
    this.forge.set({ label: '前往锻造', kind: 'secondary', upgrade: m.forgeUpgrade, skin: this.skin });
    (this.forge as any).handler = m.forgeTap;
    this.socket.set({ label: '镶嵌灵晶', kind: 'secondary', upgrade: m.socketUpgrade, skin: this.skin });
    (this.socket as any).handler = m.socketTap;
    this.salvage.set({ label: '分解此装备', kind: 'secondary', disabled: m.salvageDisabled, skin: this.skin });
    (this.salvage as any).handler = m.salvageTap;
    this.close.set({ label: '收起详情', kind: 'secondary', skin: this.skin });
    (this.close as any).handler = m.closeTap;
  }
}

// ------------------------------------------------------- dialog + notices
class ConfirmDialog {
  readonly g: Grp; private title: UiLabel; private msg: UiLabel[] = [];
  readonly shade: UiShade;
  private yes: UiButton; private no: UiButton;
  constructor(parent: Node, private skin: UiSkin, private fonts: any) {
    this.g = grp(parent, 'confirm');
    const { spr, lab, btn, hit } = this.g;
    this.shade = new UiShade(spr, skin, '#493522b8');
    plate(spr, skin, 29, 270, 374, 257);
    this.title = label(lab, fonts, 23, '#97501e', 'center', true); this.title.place(216, 308);
    for (let i = 0; i < 4; i++) { const l = label(lab, fonts, 13, '#72563d'); l.place(52, 352 + i * 23); this.msg.push(l); }
    this.yes = new UiButton(btn, skin, fonts, 'confirmYes', { x: 228, y: 454, w: 151, h: 39 }, { labelParent: lab, hitParent: hit });
    this.no = new UiButton(btn, skin, fonts, 'confirmNo', { x: 52, y: 454, w: 151, h: 39 }, { labelParent: lab, hitParent: hit });
  }
  update(m: any) {
    this.title.set(m.title);
    m.lines.forEach((s: string, i: number) => { if (i < 4) this.msg[i].set(s); });
    for (let i = m.lines.length; i < 4; i++) this.msg[i].set('');
    this.yes.set({ label: '确认', kind: 'primary', skin: this.skin }); (this.yes as any).handler = m.onYes;
    this.no.set({ label: '取消', kind: 'secondary', skin: this.skin }); (this.no as any).handler = m.onNo;
  }
}
class NoticeStack {
  slots: { on: Node[]; l: UiLabel; b1: UiSprite; b2: UiSprite }[] = [];
  constructor(parent: Node, skin: UiSkin, fonts: any) {
    const g = grp(parent, 'notices');
    for (let i = 0; i < 2; i++) {
      const b1 = new UiSprite(g.spr, skin.pill.frame, { sliced: true, color: '#fff8e7f2' }); b1.place(0, 0, 100, 27);
      const b2 = new UiSprite(g.spr, skin.pillLine.frame, { sliced: true, color: '#88888866' }); b2.place(0, 0, 100, 27);
      const l = label(g.lab, fonts, 11, '#423224', 'center'); l.place(50, 13.5);
      this.slots.push({ on: [b1.node, b2.node, l.node], l, b1, b2 });
    }
  }
  update(list: any[]) {
    list.forEach((n: any, i: number) => {
      if (i >= 2) return;
      const s = this.slots[i];
      s.on.forEach((node) => (node.active = true));
      const w = n.w || Math.min(300, n.text.length * 12 + 30);
      s.b1.place(216 - w / 2, n.y - 27, w, 27); s.b2.place(216 - w / 2, n.y - 27, w, 27);
      s.b1.tint('#fff8e7f2'); s.b2.tint((n.color || '#423224') + '66');
      s.l.set(n.text, '#423224'); s.l.place(216, n.y - 27 + 13.5);
    });
    for (let i = list.length; i < 2; i++) this.slots[i].on.forEach((n) => (n.active = false));
  }
}

// ------------------------------------------------------------- root layer
export class MenuLayer {
  readonly node: Node;
  enabled = true; // probe toggle: false pins the layer hidden for legacy captures
  private ui: any; private skin: UiSkin; private fonts: any; private assets: any;
  private backdrop: Backdrop; private home: HomeScreen; private camp: CampScreen; private nav: NavBar;
  private paper: UiSprite; private previousPage: string | null = null;
  private bag: BagScreen; private vault: VaultScreen; private lootFilter: LootFilterScreen;
  private salvage: SalvageScreen; private settings: SettingsScreen; private help: HelpScreen;
  private farmResult: FarmResultScreen; private detail: DetailScreen;
  private map: MapScreen; private story: StoryScreen; private farming: FarmingScreen;
  private forge: ForgeScreen; private cultivation: CultivationScreen;
  private growth: GrowthScreen; private progression: ProgressionScreen;
  private gearGuide: GearGuideScreen;
  private confirm: ConfirmDialog; private notices: NoticeStack;
  constructor(parent: Node, assets: any, fonts: { sans: Font | null; serif: Font | null },
    ui: any, textures: Textures, skin: UiSkin) {
    this.ui = ui; this.assets = assets; this.fonts = fonts; this.skin = skin;
    this.node = new Node('menu-ui'); this.node.layer = Layers.Enum.UI_2D;
    this.node.addComponent(UITransform); this.node.parent = parent;
    this.paper = new UiSprite(this.node, skin.solid.frame, { color: '#fff1cf' });
    this.backdrop = new Backdrop(this.node, skin, assets, textures);
    this.home = new HomeScreen(this.node, skin, fonts, ui, assets);
    this.camp = new CampScreen(this.node, skin, fonts, ui, assets);
    this.bag = new BagScreen(this.node, skin, fonts, ui, assets);
    this.vault = new VaultScreen(this.node, skin, fonts, ui, assets);
    this.lootFilter = new LootFilterScreen(this.node, skin, fonts, ui, assets);
    this.salvage = new SalvageScreen(this.node, skin, fonts, ui, assets);
    this.settings = new SettingsScreen(this.node, skin, fonts, ui, assets);
    this.help = new HelpScreen(this.node, skin, fonts, ui, assets);
    this.farmResult = new FarmResultScreen(this.node, skin, fonts, ui, assets);
    this.map = new MapScreen(this.node, skin, fonts, ui, assets);
    this.story = new StoryScreen(this.node, skin, fonts, ui, assets);
    this.farming = new FarmingScreen(this.node, skin, fonts, ui, assets);
    this.forge = new ForgeScreen(this.node, skin, fonts, ui, assets);
    this.cultivation = new CultivationScreen(this.node, skin, fonts, ui, assets);
    this.growth = new GrowthScreen(this.node, skin, fonts, ui, assets);
    this.progression = new ProgressionScreen(this.node, skin, fonts, ui, assets);
    this.gearGuide = new GearGuideScreen(this.node, skin, fonts, ui, assets);
    this.notices = new NoticeStack(this.node, skin, fonts);
    this.nav = new NavBar(this.node, skin, fonts, ui, assets);
    this.detail = new DetailScreen(this.node, skin, fonts, ui, assets);
    this.confirm = new ConfirmDialog(this.node, skin, fonts);
  }
  update() {
    if (!this.enabled) { this.node.active = false; return; }
    const g = this.ui.game, ui = this.ui;
    const panel = ui.panel;
    const homeMode = g.mode === 'home' && !panel;
    const campMode = g.mode === 'playing' && !!g.inCamp && !panel;
    this.node.active = homeMode || campMode || !!panel || !!ui.itemId;
    if (!this.node.active) { this.previousPage = null; return; }
    const off = ui.topPad || 0, vh = ui.viewportHeight || 800;
    this.node.setPosition(0, -off, 0);
    this.paper.node.active = homeMode || campMode || !!panel;
    this.paper.place(0, -off - 24, W, vh + 48);
    const t = g.visualTime || 0;
    this.backdrop.update(vh, off, t, this.assets.sunriseCamp);
    this.backdrop.node.active = homeMode;
    this.home.g.root.active = homeMode;
    if (homeMode) this.home.update(M.homeModel(g, ui), ui, this.backdrop.platform, t);
    this.camp.g.root.active = campMode;
    if (campMode) this.camp.update(M.campModel(g, ui), vh, off, ui.bottomPad || 0);
    this.bag.g.root.active = panel === 'bag';
    this.vault.g.root.active = panel === 'vault';
    this.lootFilter.g.root.active = panel === 'lootFilter';
    this.salvage.g.root.active = panel === 'salvage';
    this.settings.g.root.active = panel === 'settings';
    this.help.g.root.active = panel === 'help';
    this.farmResult.g.root.active = panel === 'farmingResult';
    if (this.bag.g.root.active) this.bag.update(M.bagModel(g, ui), ui);
    if (this.vault.g.root.active) this.vault.update(M.vaultModel(g, ui), ui);
    if (this.lootFilter.g.root.active) this.lootFilter.update(M.lootFilterModel(g, ui), ui);
    if (this.salvage.g.root.active) this.salvage.update(M.salvageModel(g, ui), ui);
    if (this.settings.g.root.active) this.settings.update(M.settingsModel(g, ui), ui);
    if (this.help.g.root.active) this.help.update(M.helpModel(g, ui), ui);
    if (panel === 'farmingResult') this.farmResult.update(M.farmingResultModel(g, ui), ui);
    const shell = (m: any) => { if (m) m.shell = M.shellModel(g, ui, m.title, m.sub); return m; };
    this.map.g.root.active = panel === 'map';
    this.story.g.root.active = panel === 'story';
    this.farming.g.root.active = panel === 'farming';
    this.forge.g.root.active = panel === 'forge';
    this.cultivation.g.root.active = panel === 'cultivation';
    this.growth.g.root.active = panel === 'growth';
    this.progression.g.root.active = panel === 'progression';
    this.gearGuide.g.root.active = panel === 'gearGuide';
    if (this.map.g.root.active) this.map.update(shell(M2.mapModel(g, ui)), ui);
    if (this.story.g.root.active) this.story.update(shell(M2.storyModel(g, ui)), ui);
    if (this.farming.g.root.active) this.farming.update(shell(M2.farmingModel(g, ui)), ui);
    if (this.forge.g.root.active) this.forge.update(shell(M2.forgeModel(g, ui)), ui);
    if (this.cultivation.g.root.active) this.cultivation.update(shell(M2.cultivationModel(g, ui)), ui);
    if (this.growth.g.root.active) this.growth.update(shell(M2.growthModel(g, ui)), ui);
    if (this.progression.g.root.active) this.progression.update(shell(M2.progressionModel(g, ui)), ui);
    if (this.gearGuide.g.root.active) this.gearGuide.update(shell(M2.gearGuideModel(g, ui)), ui);
    const page = homeMode ? 'home' : campMode ? 'camp' : panel;
    if (page && page !== this.previousPage) {
      const root = this.node.children.find(n => n.active && n.name === page);
      if (root) {
        const opacity = root.getComponent(UIOpacity) || root.addComponent(UIOpacity);
        Tween.stopAllByTarget(opacity);
        opacity.opacity = 135;
        tween(opacity).to(.2, { opacity: 255 }, { easing: 'quadOut' }).start();
      }
    }
    this.previousPage = page;
    const dm = ui.itemId ? M.detailModel(g, ui) : null;
    this.detail.g.root.active = !!dm;
    if (dm) {
      this.detail.shade.fit(vh, off);
      this.detail.update(dm);
    }
    const cm = dialogModel(g, ui);
    this.confirm.g.root.active = !!cm;
    if (cm) {
      this.confirm.shade.fit(vh, off);
      this.confirm.update(cm);
    }
    this.notices.update(noticesModel(g, ui) || []);
    this.nav.g.root.active = !!g.profile && (homeMode || !!panel);
    if (this.nav.g.root.active) this.nav.update(M.navModel(g, ui));
  }
}

// Panels fully ported to native widgets; everything else still falls back to
// the legacy View (TEMP, removed in F).
export const NATIVE_PANELS = new Set([
  'bag', 'vault', 'salvage', 'lootFilter', 'settings', 'help', 'farmingResult',
  'map', 'story', 'farming', 'forge', 'cultivation', 'growth', 'progression',
  'gearGuide',
]);
