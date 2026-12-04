// Second batch of native menu screens (E2): map, story, farming, forge,
// cultivation, growth, progression (incl. trials) and gearGuide. Same rules
// as MenuLayer: fixed node trees, SLICED sprites, shared materials, pooled
// widgets, set-if-changed updates, data models in model/menus2.js.
import { Node, Tween, tween, UIOpacity, UITransform, Vec3 } from 'cc';
import { UiSkin } from './UiSkin';
import { frameFor } from '../Frames';
import { UiLabel, UiSprite, UiButton, UiIcon, UiBar, col } from './widgets';
import { wrapTokens } from './model/hud.js';
import { navTop } from './model/menus.js';
import * as M2 from './model/menus2.js';
import {
  grp, HitArea, plate, rule, ellipse, label, text, heroFrame, ItemTile, PanelShell, tabBoard, inkPress,
} from './MenuLayer';
import type { Grp } from './MenuLayer';

const W = 432;
const CG = '#9b5114', CJ = '#246658', CI = '#2e231c', CM = '#6a523b', CR = '#b53b24', CD = '#7a6148';
const IVORY = '#fff4d6';
const SEAL_LABELS = new Set(['已达成', '已领', '已领取', '已装备', '已佩戴', '已通', '已满', '已解锁']);

// ----------------------------------------------------------------- widgets
// Sleek recessed silk-parchment segmented rail with deep celadon-jade active pill.
// Uses pure UiSkin 9-slice sprites (zero Graphics nodes) for optimal batching.
class Tabs {
  private rail: UiSprite;
  private items: { selBg: UiSprite; l: UiLabel; hit: HitArea; dot: UiSprite }[] = [];
  constructor(l: Grp, skin: UiSkin, fonts: any, private ui: any, n: number, y: number,
    x0 = 24, total = 384, h = 32, idBase = 'tab') {
    this.rail = new UiSprite(l.spr, skin.tabRail.frame, { sliced: true });
    this.rail.place(x0 - 2, y - 2, total + 4, h + 4);
    this.rail.node.active = false;
    const w = total / n;
    for (let i = 0; i < n; i++) {
      const x = x0 + i * w;
      const selBg = new UiSprite(l.spr, skin.jadeCard.frame, { sliced: true });
      selBg.place(x + 1, y, w - 2, h);
      selBg.node.active = false;
      const lb = label(l.lab, fonts, 12, CM, 'center', true); lb.place(x + w / 2, y + h / 2);
      const dot = new UiSprite(l.spr, (skin.dot || skin.circle).frame); dot.place(x + w - 12, y - 1, 10, 10); dot.node.active = false;
      const hit = new HitArea(l.hit, ui, `${idBase}${i}`, { x, y: y - 3, w, h: h + 6 }, () => {});
      this.items.push({ selBg, l: lb, hit, dot });
    }
  }
  set(list: any[]) {
    const anyOn = list.some(Boolean);
    this.rail.node.active = anyOn;
    this.items.forEach((w, i) => {
      const t = list[i];
      if (!t) { w.selBg.node.active = w.dot.node.active = false; w.l.set(''); w.hit.action = () => {}; return; }
      const on = !!t.selected;
      w.selBg.node.active = on;
      w.l.set(t.label, on ? IVORY : '#5c4632', 1, on);
      w.hit.action = () => { if (t.tap) { this.ui?.game?.emit?.('uiTab'); t.tap(); } };
      w.dot.node.active = !!t.dot;
    });
  }
}

// Generic scroll row: antique-gold parchment plate + optional circular icon
// medallion + title/sub/reward pill + right action button or cinnabar seal stamp.
class Row {
  bg: UiSprite; iconMedallion: UiSprite | null = null; icon: UiIcon | null = null;
  rewardPill: UiSprite; sealBg: UiSprite; sealL: UiLabel;
  title: UiLabel; sub: UiLabel; sub2: UiLabel;
  btn: UiButton; hit: HitArea; letter: UiLabel; private skin!: UiSkin;
  constructor(l: Grp, skin: UiSkin, fonts: any, ui: any, assets: any,
    public x: number, public y: number, public w: number, public h: number,
    idBase: string, iconSize = 0) {
    this.bg = new UiSprite(l.spr, skin.plate.frame, { sliced: true }); this.bg.place(x, y, w, h);
    let tx = x + 16;
    if (iconSize) {
      this.iconMedallion = new UiSprite(l.spr, skin.circleBtn.frame);
      this.iconMedallion.place(x + 28, y + h / 2, iconSize + 10, iconSize + 10, 0.5, 0.5);
      this.icon = new UiIcon(l.ico, skin, assets, iconSize - 2); this.icon.node.setPosition(x + 28, -(y + h / 2));
      tx = x + 58;
    }
    this.rewardPill = new UiSprite(l.spr, skin.rrSm.frame, { sliced: true, color: '#edd6a47a' });
    this.rewardPill.place(tx - 4, y + 43, w - (tx - x) - 104, 16);
    this.rewardPill.node.active = false;
    this.title = label(l.lab, fonts, 13.5, CI, 'left', true); this.title.place(tx, y + 18);
    this.sub = label(l.lab, fonts, 11, CM); this.sub.place(tx, y + 36);
    this.sub2 = label(l.lab, fonts, 11, CG, 'left', true); this.sub2.place(tx, y + 51);
    this.letter = label(l.lab, fonts, 12, CI, 'center', true); this.letter.place(x + 26, y + h / 2); this.letter.node.active = false;
    this.skin = skin;
    this.btn = new UiButton(l.spr, skin, fonts, `${idBase}Btn`, { x: x + w - 94, y: y + h / 2 - 15, w: 82, h: 30 }, { labelParent: l.lab, hitParent: l.hit });
    // Traditional cinnabar seal stamp shown for completed/claimed states
    this.sealBg = new UiSprite(l.spr, skin.sealRing.frame);
    this.sealBg.place(x + w - 52, y + h / 2, 48, 48, 0.5, 0.5);
    this.sealBg.node.angle = 12;
    this.sealBg.node.active = false;
    this.sealL = label(l.lab, fonts, 11, '#c9462e', 'center', true, true);
    this.sealL.place(x + w - 52, y + h / 2);
    this.sealL.node.angle = 12;
    this.sealL.node.active = false;
    this.hit = new HitArea(l.hit, ui, idBase, { x, y, w: w - 100, h }, () => {});
    this.tx = tx;
  }
  private tx: number;
  set(m: any | null) {
    const on = !!m;
    this.bg.node.active = on;
    const hasSub2 = !!(on && m.sub2);
    const useSeal = !!(on && m.btn && m.disabled && SEAL_LABELS.has(m.btn));
    this.title.node.active = on;
    this.sub.node.active = on;
    this.sub2.node.active = hasSub2;
    this.rewardPill.node.active = hasSub2;
    if (this.icon) this.icon.node.active = on && !!m.icon;
    if (this.iconMedallion) this.iconMedallion.node.active = on && !!m.icon;
    this.letter.node.active = on && !!m.letter;
    this.btn.setActive(on && !!m.btn && !useSeal);
    this.sealBg.node.active = useSeal;
    this.sealL.node.active = useSeal;
    const rowAction = on ? (m.rowTap || (!m.btn ? m.tap : null)) : null;
    this.hit.node.active = !!rowAction;
    this.hit.action = rowAction || (() => {});
    if (!m) return;
    if (hasSub2) {
      this.title.place(this.tx, this.y + 15);
      this.sub.place(this.tx, this.y + 33);
      this.sub2.place(this.tx + 2, this.y + 51);
      this.rewardPill.place(this.tx - 4, this.y + 43, Math.max(96, this.w - (this.tx - this.x) - 104), 16);
    } else {
      this.title.place(this.tx, this.y + Math.round(this.h * 0.34));
      this.sub.place(this.tx, this.y + Math.round(this.h * 0.70));
    }
    this.bg.tint(m.fill || '#ffffff'); (this.bg as any).edge?.(m.edge);
    if (m.color) this.title.set(m.title ?? '', m.color); else this.title.set(m.title ?? '');
    this.sub.set(m.sub ?? '');
    if (hasSub2) this.sub2.set(m.sub2 ?? '', m.sub2Color || CG);
    if (m.letter) this.letter.set(m.letter);
    if (this.icon && m.icon) this.icon.set(m.icon.slot || 'gem', (m.iconSize || 30) - 2, m.icon.slot === 'gem' ? m.color : '#ffffff', m.icon.tier ?? null);
    if (useSeal) {
      this.sealL.set(m.btn, '#c9462e', 1, true);
    } else if (m.btn) {
      this.btn.set({ label: m.btn, kind: m.kind || 'secondary', disabled: !!m.disabled, upgrade: !!m.dot, skin: this.skin });
      (this.btn as any).handler = m.btnTap || m.tap;
    }
  }
}

class PagerB {
  prev: UiButton; next: UiButton; l: UiLabel; private px: number;
  constructor(l: Grp, skin: UiSkin, fonts: any, y: number, x = 307) {
    this.px = x;
    this.prev = new UiButton(l.spr, skin, fonts, 'pgPrev', { x, y, w: 25, h: 26 }, { labelParent: l.lab, hitParent: l.hit });
    this.next = new UiButton(l.spr, skin, fonts, 'pgNext', { x: x + 78, y, w: 25, h: 26 }, { labelParent: l.lab, hitParent: l.hit });
    this.l = label(l.lab, fonts, 11, '#6b513a', 'center'); this.l.place(x + 52, y + 13);
  }
  moveY(y: number) {
    this.prev.moveTo(this.px + 12.5, y + 13);
    this.next.moveTo(this.px + 78 + 12.5, y + 13);
    this.l.place(this.px + 52, y + 13);
  }
  set(page: number, pages: number, prevTap: any, nextTap: any, skin: UiSkin) {
    const on = pages > 1;
    this.prev.setActive(on); this.next.setActive(on); this.l.node.active = on;
    if (!on) return;
    this.l.set(`${page + 1} / ${pages}`);
    this.prev.set({ label: '‹', kind: 'secondary', disabled: page <= 0, skin }); (this.prev as any).handler = prevTap;
    this.next.set({ label: '›', kind: 'secondary', disabled: page >= pages - 1, skin }); (this.next as any).handler = nextTap;
  }
}

// cloudwakeRooms quadrant picture with cover crop + border plate
class ScnPic {
  s: UiSprite; frame: UiSprite;
  constructor(l: Grp, skin: UiSkin, private assets: any, x: number, y: number, w: number, h: number, private standalone = false) {
    this.s = new UiSprite(l.spr, frameFor(assets.cloudwakeRooms, 0, 0, 1, 1));
    this.s.place(x, y, w, h);
    this.frame = new UiSprite(l.spr, skin.rr.frame, { sliced: true, color: '#00000000' });
    this.frame.place(x, y, w, h);
    this.x = x; this.y = y; this.w = w; this.h = h;
  }
  private x: number; private y: number; private w: number; private h: number;
  set(index: number, dim = 0) {
    const img = this.standalone ? this.assets?.sunriseForge : this.assets?.cloudwakeRooms;
    if (!img?.width) { this.s.node.active = this.frame.node.active = false; return; }
    const sw = img.width / (this.standalone ? 1 : 2), sh = img.height / (this.standalone ? 1 : 2), ratio = this.w / this.h;
    let sx = this.standalone ? 0 : (index % 2) * sw,
      sy = this.standalone ? 0 : Math.floor(index / 2) * sh, cw = sw, ch = sh;
    if (sw / sh > ratio) { cw = sh * ratio; sx += (sw - cw) / 2; }
    else { ch = sw / ratio; sy += (sh - ch) * 0.45; }
    const f = frameFor(img, sx, sy, cw, ch);
    if (this.s.s.spriteFrame !== f) this.s.s.spriteFrame = f;
    this.s.node.active = this.frame.node.active = true;
    this.s.s.color = col('#ffffff', 1 - dim * 6);
  }
}

// cloudwakeGrowth 3×3 item icon
class GrowthPic {
  s: UiSprite; ring: UiSprite; aura: UiSprite;
  private baseX: number; private baseY: number;
  constructor(l: Grp, skin: UiSkin, private assets: any, x: number, y: number, private size: number) {
    this.baseX = x; this.baseY = y;
    this.aura = new UiSprite(l.spr, skin.circle.frame, { color: '#ffd98a' });
    this.aura.place(x - size * 0.72, y - size * 0.72, size * 1.44, size * 1.44);
    this.aura.node.active = false;
    this.s = new UiSprite(l.ico, frameFor(assets.cloudwakeGrowth ?? assets.cloudwakeRooms, 0, 0, 1, 1));
    this.ring = new UiSprite(l.spr, skin.circleLine.frame, { color: '#dfb74966' });
    this.place(x, y);
  }
  private place(x: number, y: number) {
    this.s.place(x - this.size / 2, y - this.size / 2, this.size, this.size);
    this.ring.place(x - this.size / 2 - 4, y - this.size / 2 - 4, this.size + 8, this.size + 8);
  }
  set(index: number, tint = '#ffffff', visualTime = 0) {
    const img = this.assets?.cloudwakeGrowth;
    if (!img?.width) { this.s.node.active = this.ring.node.active = this.aura.node.active = false; return; }
    const f = frameFor(img, (index % 3) * (img.width / 3), Math.floor(index / 3) * (img.height / 3), img.width / 3, img.height / 3);
    if (this.s.s.spriteFrame !== f) this.s.s.spriteFrame = f;
    this.s.s.color = col(tint);
    const bob = Math.sin(visualTime * 2.2) * 3.5;
    this.s.place(this.baseX - this.size / 2, this.baseY - this.size / 2 + bob, this.size, this.size);
    const auraImg = this.assets?.vfxAura;
    if (auraImg?.width) {
      const idx = Math.floor(((visualTime * 0.42) % 1) * 64);
      const cell = auraImg.width / 8;
      const af = frameFor(auraImg, (idx % 8) * cell, Math.floor(idx / 8) * cell, cell, cell);
      if (this.aura.s.spriteFrame !== af) this.aura.s.spriteFrame = af;
      this.aura.tint('#f5c96e', 0.46);
      this.aura.node.active = true;
    } else this.aura.node.active = false;
    this.s.node.active = this.ring.node.active = true;
  }
}

// --------------------------------------------------------------- adventure
// 首页（历练页）：关卡 / 巡猎 / 问剑塔 三分区共用一个外壳；存档未建立时
// 只渲染分区钮与顶部设置/主线按钮。
// Stage nodes on the painted map path (design px, centre), bottom → top; #8 is the boss.
// Matches the stone platforms painted in assets/wechat/cloudwake-stagemap.jpg
// (drawn at 24,280 size 384x342); #8 sits at the summit gate.
const STAGE_NODES: [number, number][] = [
  [175, 596], [282, 570], [182, 515], [281, 483], [148, 442], [248, 409], [166, 367], [298, 312],
];
const TOWER_SPAN = M2.TOWER_SPAN;
export class AdventureScreen {
  readonly g: Grp; private shell: PanelShell; private close: UiButton;
  private tabs: Tabs; private setB: UiButton; private storyB: UiButton;
  // stages
  private stagesG: Grp;
  private regions: UiButton[] = [];
  private boss: UiSprite | null = null; private bossAssets: any;
  private rname: UiLabel; private rsub: UiLabel;
  private stages: { glow: UiSprite; ring: UiSprite; face: UiSprite | null; code: UiLabel; stars: UiLabel; hit: HitArea; lock: UiSprite | null }[] = [];
  private pathDots: UiSprite[] = [];
  private rstars: UiLabel;
  private fTitle: UiLabel; private fSub: UiLabel; private fStars: UiLabel; private fGo: UiButton;
  private fGateRoot: Node; private fGate: UiBar;
  // farm
  private farmG: Grp; private setupG: Grp; private runG: Grp;
  private freeBadge: UiSprite | null = null; private freeL!: UiLabel;
  private frMedals: { ring: UiSprite; lb: UiLabel; lock: UiSprite | null; hit: HitArea }[] = [];
  private frYields: { ic: UiIcon; tx: UiLabel }[] = [];
  private fname: UiLabel; private fhint: UiLabel;
  private cfgB: UiButton[] = []; private cost: UiLabel; private res: UiLabel;
  private rules: UiLabel[] = []; private err: UiLabel[] = [];
  private onB: UiButton; private offB: UiButton;
  private last1: UiLabel; private last2: UiLabel; private lastBg: UiSprite;
  private rTitle: UiLabel; private rTime: UiLabel; private rBar: UiSprite; private rBarBg: UiSprite;
  private rL: UiLabel[] = []; private rNote: UiLabel[] = []; private rStop: UiButton; private rFoot: UiLabel;
  // tower
  private towerG: Grp;
  private twHead: UiLabel; private twLock: UiLabel; private twLockG: Node;
  private twFloors: { plate: UiSprite; seal: UiSprite; sealL: UiLabel; chest: UiSprite | null; label: UiLabel; mark: UiLabel; hit: HitArea }[] = [];
  private twUp: UiButton; private twDown: UiButton; private twName: UiLabel;
  private twR: UiLabel[] = []; private twB: UiButton; private twFoot: UiLabel;
  private twIcons: { bg: UiSprite; ic: UiIcon; tx: UiLabel }[] = [];
  private twHero: UiSprite | null = null; private twDouble!: UiSprite; private twDoubleL!: UiLabel;
  private uiRef: any;
  constructor(parent: Node, private skin: UiSkin, private fonts: any, ui: any, assets: any) {
    this.bossAssets = assets; this.uiRef = ui;
    this.g = grp(parent, 'adventure');
    this.shell = new PanelShell(this.g.root, skin, fonts, assets, true, 167);
    const { spr, ico, lab, hit } = this.g;
    this.close = new UiButton(spr, skin, fonts, 'closePanel', { x: 12, y: 39, w: 44, h: 44 }, { labelParent: lab, hitParent: hit });
    this.setB = new UiButton(spr, skin, fonts, 'adventureSettings', { x: 268, y: 43, w: 60, h: 36 }, { labelParent: lab, hitParent: hit });
    this.storyB = new UiButton(spr, skin, fonts, 'storyOpen', { x: 333, y: 43, w: 75, h: 36 }, { labelParent: lab, hitParent: hit });
    this.tabs = new Tabs(this.g, skin, fonts, ui, 3, 197);
    // ---------- stages section ----------
    this.stagesG = grp(this.g.root, 'advStages');
    {
      const { spr: s, ico: i2, lab: l, hit: h } = this.stagesG;
      // Region chips: one row, locked regions greyed (no "锁 ·" prefix).
      for (let i = 0; i < 6; i++)
        this.regions.push(new UiButton(s, skin, fonts, `region${i}`,
          { x: 18 + i * 66, y: 236, w: 62, h: 30 }, { labelParent: l, hitParent: h }));
      // Painted mountain map inside a scroll frame; stages are nodes on its path.
      const frame = new UiSprite(s, skin.plate.frame, { sliced: true }); frame.place(18, 268, 396, 350);
      if (assets?.stageMap?.width) {
        const a = assets.stageMap;
        new UiSprite(s, frameFor(a, 0, 0, a.width, a.height)).place(24, 272, 384, 342);
      }
      const veil = new UiSprite(s, skin.gradient('v', [[0, '#f6ecd7f5'], [0.62, '#f6ecd7d9'], [1, '#f6ecd700']])); veil.place(24, 272, 384, 96);
      if (assets?.bosses?.width) this.boss = new UiSprite(i2, frameFor(assets.bosses, 0, 0, 320, 320));
      this.rname = label(l, fonts, 22, CG, 'left', true); this.rname.place(36, 294);
      this.rsub = label(l, fonts, 12, CI); this.rsub.place(37, 318);
      this.rstars = label(l, fonts, 12, CG, 'left', true); this.rstars.place(37, 337);
      for (let i = 0; i < 7; i++)
        for (let k = 0; k < 3; k++) {
          const d = new UiSprite(s, (skin.diamond || skin.dot).frame); d.node.active = false; this.pathDots.push(d);
        }
      for (let i = 0; i < 8; i++) {
        const [x, y] = STAGE_NODES[i], r = i === 7 ? 34 : 25;
        const glow = new UiSprite(s, skin.circle.frame, { color: '#ffe39a88' }); glow.place(x - r - 9, y - r - 9, r * 2 + 18, r * 2 + 18);
        const ring = new UiSprite(s, (skin.hudMedal || skin.circleBtn).frame); ring.place(x - r - 3, y - r - 3, r * 2 + 6, r * 2 + 6);
        const lock = skin.hudLock ? new UiSprite(s, skin.hudLock.frame) : null;
        if (lock) { lock.place(x + r - 16, y - r - 6, 20, 22); lock.node.active = false; }
        const face = i === 7 && assets?.bosses?.width ? new UiSprite(i2, frameFor(assets.bosses, 0, 0, 320, 320)) : null;
        if (face) face.place(x - r + 7, y - r + 5, r * 2 - 14, r * 2 - 14);
        const code = label(l, fonts, i === 7 ? 12 : 14, '#fff4d6', 'center', true, true);
        code.place(x, i === 7 ? y + r - 8 : y);
        const stars = label(l, fonts, 12, '#ffd56a', 'center', true, true); stars.place(x, y + r - 1);
        const ha = new HitArea(h, ui, `stage${i}`, { x: x - r - 6, y: y - r - 6, w: r * 2 + 12, h: r * 2 + 22 }, () => {});
        this.stages.push({ glow, ring, face, code, stars, hit: ha, lock });
      }
      // Focus card: the selected node's title, requirement, stars and one action.
      new UiSprite(s, skin.plate.frame, { sliced: true }).place(18, 630, 396, 96);
      this.fTitle = label(l, fonts, 17, CI, 'left', true); this.fTitle.place(36, 656);
      this.fStars = label(l, fonts, 14, '#d89a1f', 'left', true); this.fStars.place(36, 683);
      this.fSub = label(l, fonts, 12, CM); this.fSub.place(36, 706);
      this.fGateRoot = new Node('bossGate'); this.fGateRoot.layer = this.g.root.layer; this.fGateRoot.addComponent(UITransform); this.fGateRoot.parent = s;
      this.fGateRoot.setPosition(112, -683); this.fGate = new UiBar(this.fGateRoot, skin, 120, 6, '#7a5c3a33'); this.fGateRoot.active = false;
      this.fGo = new UiButton(s, skin, fonts, 'stageGo', { x: 270, y: 654, w: 128, h: 48 }, { labelParent: l, hitParent: h });
    }
    // ---------- farm section ----------
    this.farmG = grp(this.g.root, 'advFarm');
    {
      this.setupG = grp(this.farmG.root, 'setup'); this.runG = grp(this.farmG.root, 'run');
      const S = this.setupG, R = this.runG;
      // Painted hunting-ground scene up top, its name on a ribbon.
      new UiSprite(S.spr, skin.plate.frame, { sliced: true }).place(18, 236, 396, 170);
      if (assets?.farmScene?.width) {
        const a = assets.farmScene, ch = Math.round(a.width * 158 / 384);
        new UiSprite(S.spr, frameFor(a, 0, Math.round((a.height - ch) / 2), a.width, ch)).place(24, 242, 384, 158);
      }
      this.freeBadge = skin.hudBadge ? new UiSprite(S.spr, skin.hudBadge.frame) : null;
      if (this.freeBadge) this.freeBadge.place(316, 246, 88, 62);
      this.freeL = label(S.lab, fonts, 13, '#fff4d6', 'center', true, true); this.freeL.place(360, 278);
      new UiSprite(S.spr, skin.resPill.frame, { sliced: true }).place(30, 362, 214, 32);
      this.fname = label(S.lab, fonts, 16, '#fff4d6', 'left', true, true); this.fname.place(44, 378);
      for (let i = 0; i < 6; i++) {
        const cx = 48 + i * 67, cy = 436;
        const ring = new UiSprite(S.spr, (skin.hudMedal || skin.circleBtn).frame); ring.place(cx - 24, cy - 24, 48, 48);
        const lb = label(S.lab, fonts, 12, '#fff4d6', 'center', true, true); lb.place(cx, cy);
        const lock = skin.hudLock ? new UiSprite(S.spr, skin.hudLock.frame) : null; if (lock) lock.place(cx + 10, cy - 30, 18, 20);
        const hit = new HitArea(S.hit, ui, `farmRegion${i}`, { x: cx - 30, y: cy - 30, w: 60, h: 60 }, () => {});
        this.frMedals.push({ ring, lb, lock, hit });
      }
      this.fhint = label(S.lab, fonts, 12, CM, 'center'); this.fhint.place(216, 466);
      // Three config tokens in one row: budget/free, duration, auto-sell.
      [[24, 'farmBudget', 112], [142, 'farmDuration', 112], [260, 'farmQuality', 148]].forEach(([x, id, w]: any) =>
        this.cfgB.push(new UiButton(S.spr, skin, fonts, id, { x, y: 482, w, h: 44 }, { labelParent: S.lab, hitParent: S.hit })));
      new UiSprite(S.spr, skin.plate.frame, { sliced: true }).place(18, 534, 396, 74);
      this.cost = label(S.lab, fonts, 13, CG, 'left', true); this.cost.place(34, 554);
      this.res = label(S.lab, fonts, 11, CI); this.res.place(34, 574);
      this.rules = [0, 1].map((i) => { const l = label(S.lab, fonts, 11, CM); l.place(34, 574 + i * 17); return l; });
      for (let k = 0; k < 3; k++) {
        const x = 30 + k * 128;
        const ic = new UiIcon(S.ico, skin, assets, 24); ic.node.setPosition(x + 12, -586);
        const tx = label(S.lab, fonts, 11, CI); tx.place(x + 28, 586);
        this.frYields.push({ ic, tx });
      }
      this.err = [0, 1].map((i) => { const l = label(S.lab, fonts, 12, '#b3402c', 'center'); l.place(216, 618 + i * 17); return l; });
      this.onB = new UiButton(S.spr, skin, fonts, 'farmOnline', { x: 24, y: 640, w: 187, h: 50 }, { labelParent: S.lab, hitParent: S.hit });
      this.offB = new UiButton(S.spr, skin, fonts, 'farmOffline', { x: 221, y: 640, w: 187, h: 50 }, { labelParent: S.lab, hitParent: S.hit });
      this.lastBg = new UiSprite(S.spr, skin.ribbon ? skin.ribbon.frame : skin.rr.frame, { sliced: true }); this.lastBg.place(18, 696, 396, 58);
      this.last1 = label(S.lab, fonts, 11, CM); this.last1.place(58, 716);
      this.last2 = label(S.lab, fonts, 11, CG); this.last2.place(58, 734);
      const rb = new UiSprite(R.spr, skin.rr.frame, { sliced: true, color: '#faf0db' }); rb.place(24, 238, 384, 340);
      this.rTitle = label(R.lab, fonts, 19, CG, 'center'); this.rTitle.place(216, 271);
      this.rTime = label(R.lab, fonts, 16, CI, 'center'); this.rTime.place(216, 310);
      this.rBarBg = new UiSprite(R.spr, skin.rrSm.frame, { sliced: true, color: '#fff8e7' }); this.rBarBg.place(47, 331, 338, 8);
      this.rBar = new UiSprite(R.spr, skin.rrSm.frame, { sliced: true, color: CJ }); this.rBar.place(47, 331, 10, 8);
      this.rL = [371, 406, 441].map((y, i) => { const l = label(R.lab, fonts, i ? 13 : 14, i === 1 ? CJ : i === 2 ? CM : CI); l.place(47, y); return l; });
      this.rNote = [0, 1, 2].map((i) => { const l = label(R.lab, fonts, 12, CM); l.place(47, 481 + i * 21); return l; });
      this.rStop = new UiButton(R.spr, skin, fonts, 'farmStop', { x: 47, y: 609, w: 338, h: 45 }, { labelParent: R.lab, hitParent: R.hit });
      this.rFoot = label(R.lab, fonts, 11, CM, 'center'); this.rFoot.place(216, 687);
      this.rFoot.set('最多15分钟 · 入场费不退 · 未用预算全退');
    }
    // ---------- tower section ----------
    this.towerG = grp(this.g.root, 'advTower');
    {
      const { spr: s, ico: i3, lab: l, hit: h } = this.towerG;
      // Painted tower body; five floor plaques ride up its front.
      new UiSprite(s, skin.plate.frame, { sliced: true }).place(18, 236, 396, 386);
      if (assets?.towerArt?.width) {
        const a = assets.towerArt, sh = Math.round(a.width * 374 / 384);
        new UiSprite(s, frameFor(a, 0, Math.max(0, Math.round((a.height - sh) * 0.35)), a.width, Math.min(sh, a.height))).place(24, 242, 384, 374);
      }
      this.twHead = label(l, fonts, 13, '#fff4d6', 'center', true, true);
      new UiSprite(s, skin.resPill.frame, { sliced: true }).place(96, 248, 240, 26);
      this.twHead.place(216, 261);
      for (let k = 0; k < TOWER_SPAN; k++) {
        const y = 288 + k * 64;
        const plate = new UiSprite(s, (skin.hudPlaque || skin.ribbon || skin.plate).frame, { sliced: true }); plate.place(104, y, 224, 46);
        const lb = label(l, fonts, 15, '#fff4d6', 'center', true, true); lb.place(216, y + 23);
        const mark = label(l, fonts, 11, CJ, 'left', true); mark.place(258, y + 23);
        // Cleared floors: filled cinnabar seal with a tick, stamped on the plaque's left end.
        const seal = skin.hudSeal ? new UiSprite(s, skin.hudSeal.frame) : new UiSprite(s, skin.circle.frame, { color: '#c8402c' });
        seal.place(74, y + 4, 38, 38);
        const sealL = label(l, fonts, 16, skin.hudSeal ? '#c8402c' : '#fff4d6', 'center', true, !skin.hudSeal); sealL.place(93, y + 23); sealL.set('✓');
        // Every fifth floor: the painted treasure chest from the props atlas (cell 5).
        const chest = assets?.props?.width ? new UiSprite(i3, frameFor(assets.props, 256, 320, 256, 320)) : null;
        if (chest) chest.place(318, y - 8, 48, 60);
        const hit = new HitArea(h, ui, `towerRow${k}`, { x: 112, y, w: 208, h: 46 }, () => {});
        this.twFloors.push({ plate, seal, sealL, chest, label: lb, mark, hit });
      }
      this.twUp = new UiButton(s, skin, fonts, 'towerUp', { x: 360, y: 288, w: 44, h: 44 }, { labelParent: l, hitParent: h });
      this.twDown = new UiButton(s, skin, fonts, 'towerDown', { x: 360, y: 556, w: 44, h: 44 }, { labelParent: l, hitParent: h });
      // Floor card: name, rewards, one action.
      new UiSprite(s, skin.plate.frame, { sliced: true }).place(18, 630, 396, 100);
      this.twName = label(l, fonts, 16, CI, 'left', true); this.twName.place(34, 654);
      this.twR = [0, 1].map((i) => { const l2 = label(l, fonts, 12, CG); l2.place(34, 680 + i * 20); return l2; });
      for (let k = 0; k < 4; k++) {
        const x = 34 + k * 60;
        const bg = new UiSprite(s, (skin.hudSlot || skin.gemWell).frame, { sliced: true }); bg.place(x, 672, 52, 40);
        const ic = new UiIcon(i3, skin, assets, 26); ic.node.setPosition(x + 15, -692);
        const tx = label(l, fonts, 11, '#fff4d6', 'left', true, true); tx.place(x + 29, 692);
        this.twIcons.push({ bg, ic, tx });
      }
      this.twHero = assets?.heroes?.width ? new UiSprite(i3, frameFor(assets.heroes, 0, 0, 256, 320)) : null;
      if (this.twHero) this.twHero.node.active = false;
      this.twDouble = new UiSprite(s, (skin.ribbon || skin.resPill).frame, { sliced: true }); this.twDouble.place(250, 626, 160, 30);
      this.twDoubleL = label(l, fonts, 12, '#c8402c', 'center', true); this.twDoubleL.place(330, 641); this.twDoubleL.set('每日首登双倍');
      this.twB = new UiButton(s, skin, fonts, 'towerStart', { x: 280, y: 650, w: 122, h: 48 }, { labelParent: l, hitParent: h });
      this.twFoot = label(l, fonts, 11, CM, 'center'); this.twFoot.place(216, 742);
      // Locked overlay covers the whole tower until 1-8 is cleared.
      this.twLockG = new Node('towerLock'); this.twLockG.layer = this.g.root.layer; this.twLockG.addComponent(UITransform); this.twLockG.parent = l;
      new UiSprite(this.twLockG, skin.solid.frame, { color: '#16302ccc' }).place(24, 242, 384, 374);
      new UiSprite(this.twLockG, skin.plate.frame, { sliced: true }).place(66, 396, 300, 64);
      this.twLock = label(this.twLockG, fonts, 14, CI, 'center', true); this.twLock.place(216, 428);
    }
  }
  update(m: any, ui: any) {
    this.shell.update(m.shell, ui.contentOffset());
    this.close.set({ label: '‹', kind: 'circle', skin: this.skin }); (this.close as any).handler = m.shell.closeTap;
    this.setB.set({ label: '设置', kind: 'secondary', skin: this.skin }); (this.setB as any).handler = m.settingsTap;
    this.storyB.set({ label: m.storyLabel, kind: 'secondary', upgrade: m.storyDot, skin: this.skin });
    (this.storyB as any).handler = m.storyTap;
    this.tabs.set(m.tabs);
    const hasFarm = !!m.farm, hasTower = !!m.tower, hasStages = !hasFarm && !hasTower && !!m.regions;
    this.stagesG.root.active = hasStages;
    this.farmG.root.active = hasFarm;
    this.towerG.root.active = hasTower;
    if (hasFarm) {
      const f = m.farm;
      this.setupG.root.active = !f.run; this.runG.root.active = !!f.run;
      if (f.run) {
        const r = f.run;
        this.rTitle.set(r.place); this.rTime.set(r.time);
        this.rBar.place(47, 331, Math.max(10, 338 * (r.ratio || 0)), 8);
        [r.spent, r.earned, r.stats].forEach((s: string, i: number) => this.rL[i].set(s || ''));
        const lines = wrapTokens((r.note || '').split(''), 338, 12);
        this.rNote.forEach((l, i) => { l.node.active = !!lines[i]; if (lines[i]) l.set(lines[i]); });
        this.rStop.set({ label: r.stopLabel, kind: 'secondary', skin: this.skin }); (this.rStop as any).handler = r.stopTap;
      } else {
        const s = f.setup;
        s.regions.forEach((r: any, i: number) => {
          const w = this.frMedals[i]; if (!w) return;
          w.ring.s.spriteFrame = (r.selected ? (this.skin.hudMedalOn || this.skin.circleSelected) : (this.skin.hudMedal || this.skin.circleBtn)).frame;
          w.ring.tint(r.locked && !r.selected ? '#8f9a95' : '#ffffff');
          w.lb.set(r.label, r.selected ? '#4a2508' : r.locked ? '#c9d3cd' : '#fff4d6', 1, !r.selected);
          if (w.lock) w.lock.node.active = !!r.locked;
          w.hit.action = () => { this.uiRef?.game?.emit?.('uiTab'); r.tap(); };
        });
        this.fname.set(s.name, '#fff4d6', 1, true); this.fhint.set(s.hint);
        const free = s.budget === '免费巡猎';
        if (this.freeBadge) this.freeBadge.node.active = free;
        this.freeL.node.active = free && !!this.freeBadge; if (free) this.freeL.set('免费巡猎', '#fff4d6', 1, true);
        [s.budget, s.seconds, s.quality].forEach((t: string, i: number) => {
          this.cfgB[i].set({ label: t, kind: 'secondary', skin: this.skin });
        });
        (this.cfgB[0] as any).handler = s.budgetTap; (this.cfgB[1] as any).handler = s.secondsTap; (this.cfgB[2] as any).handler = s.qualityTap;
        this.cost.set(s.costs); this.res.set(s.reserve); this.res.node.active = !!s.reserve;
        const ys = s.reserve ? [] : (s.yields || []);
        const rl = s.reserve || ys.length ? [] : wrapTokens((s.rules || '').split(''), 364, 11);
        this.rules.forEach((l, i) => { l.node.active = !!rl[i]; if (rl[i]) l.set(rl[i]); });
        this.frYields.forEach((w, k) => {
          const y = ys[k]; w.ic.node.active = w.tx.node.active = !!y;
          if (y) { w.ic.set(y.icon, 24, '#ffffff'); w.tx.set(y.text, CI); }
        });
        const el = s.error ? wrapTokens(s.error.split(''), 376, 12) : [];
        this.err.forEach((l, i) => { l.node.active = !!el[i]; if (el[i]) l.set(el[i]); });
        this.onB.set({ label: '在线挂机', kind: 'primary', disabled: s.disabled, skin: this.skin }); (this.onB as any).handler = s.onlineTap;
        this.offB.set({ label: '离线出发', kind: 'secondary', disabled: s.disabled, skin: this.skin }); (this.offB as any).handler = s.offlineTap;
        this.last1.set(s.last.line1); this.last2.set(s.last.line2);
      }
      return;
    }
    if (hasTower) {
      const t = m.tower;
      this.twHead.set(t.head, '#fff4d6', 1, true);
      const locked = !!t.locked;
      this.twLockG.active = locked;
      if (locked) this.twLock.set(t.lockText || '');
      (t.window || []).forEach((f: any, k: number) => {
        const w = this.twFloors[k];
        const tint = f.state === 'locked' ? '#8f9a95' : f.selected ? '#fff1c4' : '#ffffff';
        w.plate.tint(tint);
        w.label.set(f.label, f.state === 'locked' ? '#b9c4be' : f.selected ? '#ffe39a' : '#fff4d6', 1, true);
        w.seal.node.active = w.sealL.node.active = f.state === 'cleared';
        w.mark.node.active = false;
        if (w.chest) { w.chest.node.active = !!f.treasure; if (f.treasure) w.chest.tint(f.state === 'locked' ? '#a4aca8' : '#ffffff'); }
        w.hit.action = f.tap;
      });
      this.twUp.set({ label: '上', kind: 'circle', disabled: !t.canUp, skin: this.skin }); (this.twUp as any).handler = t.up;
      this.twDown.set({ label: '下', kind: 'circle', disabled: !t.canDown, skin: this.skin }); (this.twDown as any).handler = t.down;
      this.twName.set(t.floor);
      const icons = t.rewardIcons || [];
      const rl = icons.length ? [] : wrapTokens((t.reward || '').split(''), 236, 12);
      this.twR.forEach((l, i) => { l.node.active = !!rl[i]; if (rl[i]) l.set(rl[i]); });
      this.twIcons.forEach((w, k) => {
        const r = icons[k];
        w.bg.node.active = w.ic.node.active = w.tx.node.active = !!r;
        if (!r) return;
        w.ic.set(r.icon, 26, r.color || '#ffffff');
        w.tx.set(r.text, '#fff4d6', 1, true);
      });
      this.twDouble.node.active = this.twDoubleL.node.active = !!t.doubleToday && !t.locked;
      const cur = (t.window || []).findIndex((f: any) => f.selected);
      if (this.twHero) {
        this.twHero.node.active = cur >= 0 && !t.locked;
        if (cur >= 0) {
          const a = this.bossAssets.heroes, hc = t.heroCell || 0;
          const fr = frameFor(a, (hc % 4) * 256, Math.floor(hc / 4) * 320, 256, 320);
          if (this.twHero.s.spriteFrame !== fr) this.twHero.s.spriteFrame = fr;
          this.twHero.place(322, 288 + cur * 64 - 30, 52, 65);
        }
      }
      this.twB.set({ label: t.btn.length > 4 ? '重修' : t.btn, kind: 'primary', disabled: locked || !!t.btnDisabled, skin: this.skin });
      (this.twB as any).handler = t.tap;
      this.twFoot.set(t.foot);
      return;
    }
    if (!hasStages) return;
    m.regions.forEach((r: any, i: number) => {
      this.regions[i].set({ label: r.short, kind: r.selected ? 'selected' : 'secondary', disabled: r.locked && !r.selected, skin: this.skin });
      (this.regions[i] as any).handler = r.tap;
    });
    const ri = m.region.index, bf = this.boss && frameFor(this.bossAssets.bosses, (ri % 3) * 320, Math.floor(ri / 3) * 320, 320, 320);
    // Region boss breaks out over the map frame's top-right edge (concept banner).
    if (this.boss && bf) { if (this.boss.s.spriteFrame !== bf) this.boss.s.spriteFrame = bf; this.boss.place(300, 226, 118, 118); this.boss.node.active = true; }
    this.rname.set(m.region.name, m.region.color); this.rsub.set(m.region.subtitle);
    this.rstars.set(`本境 ★ ${m.regionStars}/${m.regionStarMax} · 首领关需 ${m.bossGate} 星`, m.regionStars >= m.bossGate ? CJ : CG);
    m.stages.forEach((st: any, i: number) => {
      const w = this.stages[i];
      w.glow.node.active = !!st.current;
      w.ring.s.spriteFrame = (st.current ? (this.skin.hudMedalOn || this.skin.circleSelected) : (this.skin.hudMedal || this.skin.circleBtn)).frame;
      if (w.lock) w.lock.node.active = !!st.locked;
      w.ring.tint(st.locked ? '#8f9a94' : '#ffffff');
      if (w.face) { if (bf && w.face.s.spriteFrame !== bf) w.face.s.spriteFrame = bf; w.face.tint(st.locked ? '#7d8783' : '#ffffff'); }
      w.code.set(st.code, st.locked ? '#c9d3cd' : st.current ? '#3a220c' : '#fff4d6', 1, !st.current);
      w.stars.node.active = !st.locked;
      if (!st.locked) w.stars.set(st.starText, st.starColor, 1, true);
      w.hit.action = st.select;
      if (i < 7) {
        const [x0, y0] = STAGE_NODES[i], [x1, y1] = STAGE_NODES[i + 1];
        for (let k = 0; k < 3; k++) {
          const t = (k + 1) / 4, d = this.pathDots[i * 3 + k];
          d.node.active = true;
          d.place(x0 + (x1 - x0) * t - 5, y0 + (y1 - y0) * t - 5, 10, 10);
          d.tint(st.done ? '#f0c766' : '#c8c2b0', st.done ? 1 : 0.8);
        }
      }
    });
    const f = m.focus;
    if (f) {
      this.fTitle.set(f.title, f.locked ? CD : CI);
      this.fStars.node.active = !f.gate; this.fStars.set(f.starText, f.starColor);
      this.fGateRoot.active = !!f.gate;
      if (f.gate) { this.fGate.set(f.gate.ratio, '#c48a2c', 120, 6); this.fStars.node.active = true; this.fStars.set(`${f.gate.have}/${f.gate.need}`, CG); }
      this.fSub.set(f.sub, f.subColor);
      this.fGo.set({ label: f.action, kind: 'primary', disabled: f.locked, skin: this.skin });
      (this.fGo as any).handler = f.tap;
    }
  }
}

// ------------------------------------------------------------------ story
export class StoryScreen {
  readonly g: Grp; private shell: PanelShell; private close: UiButton;
  private tabs: Tabs; private chap: UiLabel;
  private nodes: { bg: UiSprite; t: UiLabel; st: UiLabel; tx: UiLabel[]; stage: UiLabel; rw: UiLabel; btn: UiButton }[] = [];
  constructor(parent: Node, private skin: UiSkin, private fonts: any, ui: any, assets: any) {
    this.g = grp(parent, 'story');
    this.shell = new PanelShell(this.g.root, skin, fonts, assets);
    const { spr, lab, hit } = this.g;
    this.close = new UiButton(spr, skin, fonts, 'closePanel', { x: 12, y: 39, w: 44, h: 44 }, { labelParent: lab, hitParent: hit });
    this.tabs = new Tabs(this.g, skin, fonts, ui, 6, 197);
    this.chap = label(lab, fonts, 17, CG, 'center', true); this.chap.place(216, 251);
    for (let i = 0; i < 3; i++) {
      const y = 270 + i * 143;
      const bg = new UiSprite(spr, skin.plate.frame, { sliced: true }); bg.place(24, y, 384, 134);
      const t = label(lab, fonts, 15, CI, 'left', true); t.place(38, y + 22);
      const st = label(lab, fonts, 11, CM, 'right', true); st.place(394, y + 22);
      const tx = [0, 1, 2].map((k) => { const l = label(lab, fonts, 12, CM); l.place(38, y + 42 + k * 16); return l; });
      const stage = label(lab, fonts, 11, CJ, 'left', true); stage.place(38, y + 94);
      const rw = label(lab, fonts, 11, CG, 'left', true); rw.place(38, y + 116);
      const btn = new UiButton(spr, skin, fonts, `storyN${i}`, { x: 316, y: y + 97, w: 80, h: 29 }, { labelParent: lab, hitParent: hit });
      this.nodes.push({ bg, t, st, tx, stage, rw, btn });
    }
  }
  update(m: any, ui: any) {
    this.shell.update(m.shell, ui.contentOffset());
    this.close.set({ label: '‹', kind: 'circle', skin: this.skin }); (this.close as any).handler = m.shell.closeTap;
    this.tabs.set(m.regions);
    this.chap.set(m.chapterTitle);
    this.nodes.forEach((w, i) => {
      const n = m.nodes[i];
      w.bg.node.active = !!n;
      [w.t, w.st, w.stage, w.rw, ...w.tx].forEach((x) => (x.node.active = !!n));
      w.btn.setActive(!!n);
      if (!n) return;
      w.bg.tint('#ffffff');
      w.t.set(n.title); w.st.set(n.status, n.statusColor);
      const lines = wrapTokens(n.text.split(""), 356, 12);
      w.tx.forEach((l, k) => { l.node.active = !!lines[k]; if (lines[k]) l.set(lines[k]); });
      w.stage.set(n.stage); w.rw.set(n.reward);
      w.btn.set({ label: n.btn, kind: n.kind, disabled: n.disabled, skin: this.skin });
      (w.btn as any).handler = n.tap;
    });
  }
}

// farming 分区已并入 AdventureScreen（见 advFarm）。

// ------------------------------------------------------------------- forge
export class ForgeScreen {
  readonly g: Grp; private shell: PanelShell; private close: UiButton;
  private tabs: Tabs; private hint: UiLabel;
  private mergeTiles: Grp; private tiles: ItemTile[] = []; private arrow: UiLabel; private result: UiLabel; private costL: UiLabel;
  private emptyL: UiLabel[] = []; private mergeB: UiButton; private noteL: UiLabel[] = [];
  private recipeB: UiButton[] = []; private pager: PagerB;
  private gemRows: Row[] = [];
  private scene: ScnPic; private itemName: UiLabel; private itemSub: UiLabel;
  private forgePlate: UiSprite; private forgeEdge: UiSprite; private forgePedestal: UiSprite; private forgeIcon: UiIcon;
  private forgeFlash: UiSprite; private forgeSparks: UiSprite; private forgeParry: UiSprite; private forgeFxStart = 0;
  private forgePop: UiLabel; private lastForgeKey = ''; private lastForgeLv = -1;
  private lastMergeAt = -1;
  private fxAssets: any;
  private statL: UiLabel[] = []; private cost1: UiLabel; private cost2: UiLabel;
  private forgeB: UiButton; private forgeNote: UiLabel; private pickB: UiButton;
  private sockItemBg: UiSprite; private sockItemIcon: UiIcon; private sockItemName: UiLabel; private sockItemSub: UiLabel;
  private slots: { bg: UiSprite; well: UiSprite; rim: UiSprite; ic: UiIcon; l: UiLabel; hit: HitArea; fx: UiSprite }[] = [];
  private lastSlotItem = ''; private lastSlotSigs: string[] = ['', '', '']; private slotFxStart = [0, 0, 0];
  private gemSel: { bg: UiSprite; ic: UiIcon; t: UiLabel; s: UiLabel; hit: HitArea; dot: UiSprite }[] = [];
  private sockEmptyBg: UiSprite; private sockEmptyL: UiLabel;
  private sockHint: UiLabel; private sockNote: UiLabel; private sockB: UiButton; private sockBest: UiButton;
  constructor(parent: Node, private skin: UiSkin, private fonts: any, ui: any, assets: any) {
    this.fxAssets = assets;
    this.g = grp(parent, 'forge');
    this.shell = new PanelShell(this.g.root, skin, fonts, assets, false);
    const { spr, ico, lab, hit } = this.g;
    this.close = new UiButton(spr, skin, fonts, 'closePanel', { x: 12, y: 39, w: 44, h: 44 }, { labelParent: lab, hitParent: hit });
    this.tabs = new Tabs(this.g, skin, fonts, ui, 4, 197);
    this.hint = label(lab, fonts, 12, CG, 'center'); this.hint.place(216, 255);
    this.mergeTiles = grp(spr, 'mergeTiles');
    for (let i = 0; i < 3; i++) this.tiles.push(new ItemTile(this.mergeTiles, skin, fonts, ui, assets, 46 + i * 125, 281, 83, `mg${i}`));
    this.arrow = label(lab, fonts, 25, CG, 'center'); this.arrow.place(216, 389);
    this.result = label(lab, fonts, 20, CG, 'center', true); this.result.place(216, 424);
    this.costL = label(lab, fonts, 12, CM, 'center'); this.costL.place(216, 456);
    this.emptyL = [0, 1].map((i) => { const l = label(lab, fonts, 13, CM); l.place(51, 400 + i * 18); return l; });
    this.mergeB = new UiButton(spr, skin, fonts, 'mergeNow', { x: 77, y: 482, w: 278, h: 39 }, { labelParent: lab, hitParent: hit });
    this.noteL = [545, 562].map((y) => { const l = label(lab, fonts, 11, CM, 'center'); l.place(216, y); return l; });
    for (let i = 0; i < 3; i++)
      this.recipeB.push(new UiButton(spr, skin, fonts, `recipe${i}`, { x: 40, y: 585 + i * 34, w: 352, h: 28 }, { labelParent: lab, hitParent: hit }));
    this.pager = new PagerB(this.g, skin, fonts, 701);
    for (let i = 0; i < 6; i++) this.gemRows.push(new Row(this.g, skin, fonts, ui, assets, 24, 285 + i * 64, 384, 56, `gm${i}`, 30));
    // forge tab
    this.scene = new ScnPic(this.g, skin, assets, 23, 288, 386, 187, true);
    this.forgePlate = new UiSprite(spr, skin.rr.frame, { sliced: true, color: '#fff8e7' }); this.forgePlate.place(23, 478, 386, 119);
    this.forgeEdge = new UiSprite(spr, skin.rrLine.frame, { sliced: true }); this.forgeEdge.place(23, 478, 386, 119);
    this.forgePedestal = ellipse(spr, skin, 216, 453, 72, 13, '#72563d48');
    this.forgeFlash = new UiSprite(spr, skin.circle.frame, { color: '#ffd966' });
    this.forgeFlash.place(216, 374, 150, 150, .5, .5); this.forgeFlash.node.active = false;
    this.forgeIcon = new UiIcon(ico, skin, assets, 152); this.forgeIcon.node.setPosition(216, -374);
    this.forgeParry = new UiSprite(ico, skin.circle.frame, { color: '#fff2ba' });
    this.forgeParry.place(216, 374, 240, 240, .5, .5); this.forgeParry.node.active = false;
    this.forgeSparks = new UiSprite(ico, skin.circle.frame, { color: '#ffffff' });
    this.forgeSparks.place(216, 374, 290, 290, .5, .5); this.forgeSparks.node.active = false;
    this.forgePop = label(lab, fonts, 18, '#c86a12', 'center', true);
    this.forgePop.place(216, 316); this.forgePop.node.active = false;
    this.pickB = new UiButton(spr, skin, fonts, 'forgePick', { x: 285, y: 246, w: 122, h: 26 }, { labelParent: lab, hitParent: hit });
    this.itemName = label(lab, fonts, 24, CI, 'left', true); this.itemName.place(37, 503);
    this.itemSub = label(lab, fonts, 13, CG); this.itemSub.place(37, 531);
    this.statL = [0, 1, 2].map((i) => { const l = label(lab, fonts, 12, CI); l.place(37, 551 + i * 17); return l; });
    this.cost1 = label(lab, fonts, 13, CM); this.cost1.place(37, 618);
    this.cost2 = label(lab, fonts, 13, CM); this.cost2.place(231, 618);
    this.forgeB = new UiButton(spr, skin, fonts, 'forgeNow', { x: 23, y: 669, w: 386, h: 49 }, { labelParent: lab, hitParent: hit });
    this.forgeNote = label(lab, fonts, 11, CM, 'center'); this.forgeNote.place(216, 646);
    // socket tab: equipped item preview + centered carved jade-bronze gem-socket pedestals + non-overlapping gem grid
    this.sockItemBg = new UiSprite(spr, skin.plate.frame, { sliced: true }); this.sockItemBg.place(24, 278, 384, 54);
    this.sockItemIcon = new UiIcon(ico, skin, assets, 40); this.sockItemIcon.node.setPosition(54, -305);
    this.sockItemName = label(lab, fonts, 16, CI, 'left', true); this.sockItemName.place(86, 296);
    this.sockItemSub = label(lab, fonts, 11, CJ, 'left', true); this.sockItemSub.place(86, 316);
    for (let i = 0; i < 3; i++) {
      const x = 44 + i * 120;
      const bg = new UiSprite(spr, skin.plate.frame, { sliced: true }); bg.place(x, 344, 104, 84);
      const well = new UiSprite(spr, skin.gemWell.frame); well.place(x + 52, 376, 52, 52, .5, .5);
      const rim = new UiSprite(spr, skin.circleLine.frame, { color: '#e2b85f' }); rim.place(x + 52, 376, 54, 54, .5, .5);
      const ic = new UiIcon(ico, skin, assets, 29); ic.node.setPosition(x + 52, -376);
      const fx = new UiSprite(ico, skin.circle.frame, { color: '#ffffff' });
      fx.place(x + 52, 376, 112, 112, .5, .5); fx.node.active = false;
      const l = label(lab, fonts, 11, CM, 'center', true); l.place(x + 52, 414);
      const ha = new HitArea(hit, ui, `gemSlot${i}`, { x, y: 344, w: 104, h: 84 }, () => {});
      this.slots.push({ bg, well, rim, ic, l, hit: ha, fx });
    }
    this.sockEmptyBg = new UiSprite(spr, skin.plate.frame, { sliced: true }); this.sockEmptyBg.place(48, 468, 336, 42);
    this.sockEmptyL = label(lab, fonts, 12, CM, 'center'); this.sockEmptyL.place(216, 489);
    for (let i = 0; i < 6; i++) {
      const bg = new UiSprite(spr, skin.plate.frame, { sliced: true }); bg.place(0, 0, 188, 46);
      const ic = new UiIcon(ico, skin, assets, 24);
      const t = label(lab, fonts, 11, CI, 'left', true); const s = label(lab, fonts, 11, CM);
      const dot = new UiSprite(spr, (skin.dot || skin.circle).frame); dot.place(0, 0, 10, 10); dot.node.active = false;
      const ha = new HitArea(hit, ui, `sockGem${i}`, { x: 0, y: 0, w: 188, h: 46 }, () => {});
      this.gemSel.push({ bg, ic, t, s, hit: ha, dot });
    }
    this.sockHint = label(lab, fonts, 11, CG, 'center'); this.sockHint.place(216, 638);
    this.sockNote = label(lab, fonts, 11, CM, 'center'); this.sockNote.place(216, 656);
    this.sockB = new UiButton(spr, skin, fonts, 'socketNow', { x: 42, y: 674, w: 164, h: 38 }, { labelParent: lab, hitParent: hit });
    this.sockBest = new UiButton(spr, skin, fonts, 'socketBest', { x: 226, y: 674, w: 164, h: 38 }, { labelParent: lab, hitParent: hit });
  }
  update(m: any, ui: any) {
    this.shell.update(m.shell, ui.contentOffset());
    this.close.set({ label: '‹', kind: 'circle', skin: this.skin }); (this.close as any).handler = m.shell.closeTap;
    this.tabs.set(m.tabs);
    const show = {
      merge: !!m.merge, gems: !!m.gems, forge: !!m.forge, socket: !!m.socket, none: !!m.noItem,
    };
    // merge
    const mm = m.merge;
    this.mergeTiles.root.active = !!mm;
    this.tiles.forEach((t, i) => { t.set(mm ? mm.tiles[i] : null); (t as any).hit.action = () => {}; });
    const mergeFx = ui.game?.upgradeFx;
    if (mm && mergeFx && ['merge', 'quickMerge'].includes(mergeFx.action) && mergeFx.at !== this.lastMergeAt) {
      this.lastMergeAt = mergeFx.at;
      this.tiles.forEach((t, i) => {
        const node = (t as any).frame?.node;
        if (node) {
          Tween.stopAllByTarget(node);
          node.setScale(new Vec3(1.14, 1.14, 1));
          tween(node).delay(i * 0.04).to(0.22, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
        }
      });
    }
    this.arrow.node.active = !!mm && !!mm.result; if (mm?.result) this.arrow.set('→');
    this.result.node.active = !!mm; if (mm) this.result.set(mm.result || '', mm.resultColor);
    this.costL.node.active = !!mm; if (mm) this.costL.set(mm.cost);
    const el = mm && !mm.result ? wrapTokens(mm.empty.split(""), 330, 13) : [];
    this.emptyL.forEach((l, i) => { l.node.active = !!el[i]; if (el[i]) l.set(el[i]); });
    this.mergeB.setActive(!!mm);
    if (mm) { this.mergeB.set({ label: '三器合一', kind: 'primary', disabled: mm.mergeDisabled, upgrade: mm.mergeDot, skin: this.skin }); (this.mergeB as any).handler = mm.mergeTap; }
    this.noteL.forEach((l, i) => { l.node.active = !!mm; if (mm) l.set(['自动选组内武力最高三件，保留首件锻造与灵晶', '其他两件灵晶返还；已穿戴装备不参与合成'][i]); });
    this.recipeB.forEach((b, i) => {
      const r = mm?.recipes[i];
      b.setActive(!!r);
      if (r) { b.set({ label: r.label, kind: r.selected ? 'selected' : 'secondary', upgrade: r.dot, skin: this.skin }); (b as any).handler = r.tap; }
    });
    // gems + socket pager share one pager; keep socket pager above the bottom action buttons
    const pg = mm || m.gems || m.socket;
    this.pager.moveY(m.socket ? 602 : 701);
    this.pager.set(pg ? pg.page : 0, pg ? pg.pages : 0, pg?.prevTap, pg?.nextTap, this.skin);
    // gem merge rows
    this.gemRows.forEach((r, i) => {
      const g = m.gems?.rows[i];
      r.set(g ? {
        title: g.title, sub: g.sub, color: g.color,
        icon: { slot: 'gem', tier: Math.min(5, g.rank - 1) }, iconSize: 30,
        btn: g.btn, disabled: g.disabled, dot: g.dot, tap: g.tap,
      } : null);
    });
    const gemEmpty = m.gems?.empty;
    if (!mm && gemEmpty) { this.emptyL[0].node.active = true; this.emptyL[0].set(gemEmpty); }
    // forge tab
    const fm = m.forge;
    this.scene.s.node.active = this.scene.frame.node.active = !!fm;
    this.forgePlate.node.active = this.forgeEdge.node.active = this.forgePedestal.node.active = this.forgeIcon.node.active = !!fm;
    if (fm) {
      this.scene.set(fm.scene ?? 1);
      this.forgeEdge.tint(fm.color + '66');
      this.forgeIcon.set(m.item.slot, 152, fm.color, m.item.tier);
      const itemKey = String(m.item.uid ?? m.item.name);
      if (this.lastForgeKey === itemKey && this.lastForgeLv >= 0 && m.item.forge > this.lastForgeLv) {
        this.playForgeFx(m.item.forge);
      }
      this.lastForgeKey = itemKey;
      this.lastForgeLv = m.item.forge;
      if (this.forgeFxStart > 0) {
        const dt = (performance.now() - this.forgeFxStart) / 680;
        const sparkSheet = this.fxAssets?.vfxSparks || this.fxAssets?.vfxLevelUp;
        if (dt >= 0 && dt < 1 && sparkSheet?.width) {
          const idx = Math.min(34, Math.floor(dt * 35));
          const cell = sparkSheet.width / 8;
          this.forgeSparks.s.spriteFrame = frameFor(sparkSheet, (idx % 8) * cell, Math.floor(idx / 8) * cell, cell, cell);
          this.forgeSparks.node.active = true;
          this.forgeSparks.tint('#ffffff', Math.min(1, (1 - dt) * 1.55));
        } else {
          this.forgeSparks.node.active = false;
        }
        const parrySheet = this.fxAssets?.vfxParry;
        if (dt >= 0 && dt < 0.72 && parrySheet?.width) {
          const idx = Math.min(17, Math.floor((dt / 0.72) * 18));
          const cell = parrySheet.width / 8;
          this.forgeParry.s.spriteFrame = frameFor(parrySheet, (idx % 8) * cell, Math.floor(idx / 8) * cell, cell, cell);
          this.forgeParry.node.active = true;
          this.forgeParry.tint('#ffe088', Math.min(1, (1 - dt / 0.72) * 1.4));
        } else {
          this.forgeParry.node.active = false;
        }
        if (dt >= 1) this.forgeFxStart = 0;
      }
    } else {
      this.forgeFlash.node.active = false;
      this.forgeSparks.node.active = false;
      this.forgeParry.node.active = false;
      this.forgeFxStart = 0;
      this.forgePop.node.active = false;
      this.lastForgeKey = ''; this.lastForgeLv = -1;
    }
    this.pickB.setActive(!!(m.item && (fm || m.socket)));
    if (m.item && (fm || m.socket)) {
      this.pickB.set({ label: `${m.item.name} +${m.item.forge} · 换`, kind: 'secondary', skin: this.skin });
      (this.pickB as any).handler = m.cycleTap;
    }
    this.itemName.node.active = !!fm; this.itemSub.node.active = !!fm;
    if (fm) { this.itemName.set(fm.name); this.itemSub.set(fm.sub); }
    this.statL.forEach((l, i) => { l.node.active = !!fm?.stats[i]; if (fm?.stats[i]) l.set(fm.stats[i]); });
    this.cost1.node.active = !!fm; this.cost2.node.active = !!fm;
    const gap = Math.max(0, navTop(ui) - 730);
    if (fm) {
      this.cost1.place(37, 618 + gap * 0.65);
      this.cost2.place(231, 618 + gap * 0.65);
      this.cost1.set(fm.coins, fm.coinsOk ? CM : CR);
      this.cost2.set(fm.ore, fm.oreOk ? CM : CR);
    }
    this.forgeB.setActive(!!fm);
    if (fm) {
      this.forgeB.moveTo(216, 693.5 + gap);
      this.forgeB.set({ label: fm.btn, kind: 'primary', disabled: fm.disabled, upgrade: fm.dot, skin: this.skin });
      this.forgeB.onTap(fm.tap);
    }
    this.forgeNote.node.active = !!fm;
    if (fm) { this.forgeNote.place(216, 646 + gap * 0.83); this.forgeNote.set(fm.note); }
    if (m.noItem) { this.emptyL[0].node.active = true; this.emptyL[0].set(m.noItem); }
    // socket tab
    const sm = m.socket;
    this.sockItemBg.node.active = this.sockItemIcon.node.active = this.sockItemName.node.active = this.sockItemSub.node.active = !!(sm && m.item);
    if (sm && m.item) {
      this.sockItemIcon.set(m.item.slot, 42, '#ffffff', m.item.tier);
      this.sockItemName.set(`${m.item.name}${m.item.forge ? ` +${m.item.forge}` : ''}`, CI);
      const filled = sm.slots.filter((s: any) => s.rank).length;
      this.sockItemSub.set(`已镶嵌 ${filled} / ${sm.slots.length} 孔位 · 点击孔位可拆卸`);
    }
    const slotCount = sm?.slots?.length || 0;
    const slotGap = 16, slotW = 104;
    const slotStartX = Math.round(216 - (slotCount * slotW + Math.max(0, slotCount - 1) * slotGap) / 2);
    const curSlotItem = sm && m.item ? String(m.item.uid ?? m.item.name) : '';
    const sameSockItem = curSlotItem && curSlotItem === this.lastSlotItem;
    this.slots.forEach((w, i) => {
      const s = sm?.slots[i];
      w.bg.node.active = w.well.node.active = w.rim.node.active = w.ic.node.active = w.l.node.active = !!s;
      w.hit.node.active = !!s;
      if (!s) {
        w.fx.node.active = false;
        this.lastSlotSigs[i] = '';
        this.slotFxStart[i] = 0;
        return;
      }
      const sig = `${s.rank || 0}:${s.color || ''}`;
      if (sameSockItem && s.rank && sig !== this.lastSlotSigs[i]) {
        this.slotFxStart[i] = performance.now();
        Tween.stopAllByTarget(w.ic.node);
        w.ic.node.setScale(new Vec3(1.32, 1.32, 1));
        tween(w.ic.node).to(0.22, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
      }
      this.lastSlotSigs[i] = sig;
      const sx = slotStartX + i * (slotW + slotGap);
      w.bg.place(sx, 344, slotW, 84);
      w.well.place(sx + 52, 376, 52, 52, .5, .5);
      w.well.tint(s.rank ? '#ffffff' : '#efe7d6');
      w.rim.place(sx + 52, 376, 54, 54, .5, .5);
      w.rim.tint(s.rank ? s.color : '#e2b85f88');
      w.ic.node.setPosition(sx + 52, -376);
      w.ic.set('gem', 29, s.color, s.rank ? Math.min(5, s.rank - 1) : -1);
      if (this.slotFxStart[i] > 0) {
        const dt = (performance.now() - this.slotFxStart[i]) / 520;
        const starSheet = this.fxAssets?.vfxStarPop;
        if (dt >= 0 && dt < 1 && starSheet?.width) {
          const idx = Math.min(63, Math.floor(dt * 64));
          const cell = starSheet.width / 8;
          w.fx.s.spriteFrame = frameFor(starSheet, (idx % 8) * cell, Math.floor(idx / 8) * cell, cell, cell);
          w.fx.place(sx + 52, 376, 112, 112, .5, .5);
          w.fx.tint(s.color || '#ffe89c', Math.min(1, (1 - dt) * 1.4));
          w.fx.node.active = true;
        } else {
          w.fx.node.active = false;
          this.slotFxStart[i] = 0;
        }
      } else {
        w.fx.node.active = false;
      }
      w.l.place(sx + 52, 414);
      w.l.set(s.label, s.rank ? s.color : CM);
      w.hit.entry.x = sx; w.hit.entry.y = 344;
      w.hit.node.setPosition(sx + 52, -(344 + 42), 0);
      w.hit.action = s.tap || (() => {});
    });
    this.lastSlotItem = curSlotItem;
    this.gemSel.forEach((w, i) => {
      const s = sm?.gems[i];
      w.bg.node.active = w.ic.node.active = w.t.node.active = w.s.node.active = !!s;
      w.dot.node.active = !!s?.dot;
      if (!s) { w.hit.action = () => {}; return; }
      w.bg.place(s.x, s.y, 188, 46); w.bg.tint(s.selected ? '#ffeeb8' : '#ffffff');
      w.ic.node.setPosition(s.x + 22, -(s.y + 23)); w.ic.set('gem', 24, s.color, Math.min(5, s.rank - 1));
      w.t.place(s.x + 42, s.y + 15); w.t.set(s.title, s.color);
      w.s.place(s.x + 42, s.y + 33); w.s.set(s.sub);
      w.dot.place(s.x + 176, s.y + 2, 10, 10);
      w.hit.entry.x = s.x; w.hit.entry.y = s.y;
      w.hit.node.setPosition(s.x + 94, -(s.y + 23), 0);
      w.hit.action = s.tap;
    });
    const sockEmpty = sm?.empty;
    this.sockEmptyBg.node.active = this.sockEmptyL.node.active = !!sockEmpty;
    if (sockEmpty) this.sockEmptyL.set(sockEmpty);
    this.sockHint.node.active = !!sm; this.sockNote.node.active = !!sm;
    if (sm) { this.sockHint.set(sm.hint); this.sockNote.set(sm.note); }
    this.sockB.setActive(!!sm); this.sockBest.setActive(!!sm);
    if (sm) {
      this.sockB.set({ label: '镶嵌所选灵晶', kind: 'primary', disabled: sm.socketDisabled, upgrade: sm.socketDot, skin: this.skin });
      (this.sockB as any).handler = sm.socketTap;
      this.sockBest.set({ label: '一键镶嵌最优', kind: 'secondary', upgrade: sm.bestDot, skin: this.skin });
      (this.sockBest as any).handler = sm.bestTap;
    }
    this.hint.node.active = !!(mm?.hint || m.gems?.hint);
    if (mm?.hint) this.hint.set(mm.hint); else if (m.gems?.hint) this.hint.set(m.gems.hint);
  }
  private playForgeFx(level: number) {
    this.forgeFxStart = performance.now();
    const icon = this.forgeIcon.node;
    Tween.stopAllByTarget(icon);
    icon.setScale(new Vec3(1.26, 1.26, 1));
    tween(icon)
      .to(0.11, { scale: new Vec3(0.93, 0.93, 1) }, { easing: 'quadOut' })
      .to(0.16, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
      .start();
    const fl = this.forgeFlash.node;
    fl.active = true;
    const fOp = fl.getComponent(UIOpacity) || fl.addComponent(UIOpacity);
    Tween.stopAllByTarget(fl); Tween.stopAllByTarget(fOp);
    fl.setScale(new Vec3(0.55, 0.55, 1)); fOp.opacity = 220;
    tween(fl).to(0.36, { scale: new Vec3(1.45, 1.45, 1) }, { easing: 'quadOut' }).start();
    tween(fOp).to(0.36, { opacity: 0 }, { easing: 'quadOut' }).call(() => { fl.active = false; }).start();
    const pop = this.forgePop.node;
    pop.active = true;
    this.forgePop.set(`淬火成功 +${level}`, '#c86a12');
    const pOp = pop.getComponent(UIOpacity) || pop.addComponent(UIOpacity);
    Tween.stopAllByTarget(pop); Tween.stopAllByTarget(pOp);
    pop.setPosition(216, -326, 0); pOp.opacity = 255;
    tween(pop).to(0.68, { position: new Vec3(216, -292, 0) }, { easing: 'quadOut' }).start();
    tween(pOp).delay(0.28).to(0.40, { opacity: 0 }).call(() => { pop.active = false; }).start();
  }
}

// ------------------------------------------------------------- cultivation
export class CultivationScreen {
  readonly g: Grp; private shell: PanelShell; private close: UiButton;
  private tabs: Tabs;
  // realm
  private realmG: Node[] = []; private rCard: UiSprite; private rAura: UiSprite; private rCap: UiLabel; private rName: UiLabel;
  private rNext: UiLabel; private rCult: UiLabel; private rCost: UiLabel; private rBtn: UiButton;
  private rNote: UiLabel; private rSwitch: UiLabel;
  private cls: { bg: UiSprite; hero: UiSprite | null; n: UiLabel; h: UiLabel; hit: HitArea }[] = [];
  private campB: UiButton; private heroAssets: any;
  // skills
  private sk: { bg: UiSprite; ic: UiIcon; n: UiLabel; c: UiLabel; d: UiLabel; seal: UiButton; mats: UiLabel[]; need: UiLabel; train: UiButton }[] = [];
  // talents (心性)
  private talG: Node[] = []; private talNote: UiLabel; private talEmpty: UiLabel;
  private slotRows: { bg: UiSprite; n: UiLabel; hit: HitArea }[] = [];
  private talHead: UiLabel; private chB: UiButton[][] = []; private chDesc: UiLabel[] = []; private talReset: UiButton;
  private pickerPh!: UiSprite; private pickerY = -1;
  // seals
  private seTitle: UiLabel; private seBack: UiButton;
  private seSlots: UiButton[] = []; private seRes: UiLabel; private seRows: Row[] = []; private seRemove: UiButton;
  constructor(parent: Node, private skin: UiSkin, private fonts: any, ui: any, assets: any) {
    this.heroAssets = assets;
    this.g = grp(parent, 'cultivation');
    this.shell = new PanelShell(this.g.root, skin, fonts, assets);
    const { spr, ico, lab, hit } = this.g;
    this.close = new UiButton(spr, skin, fonts, 'closePanel', { x: 12, y: 39, w: 44, h: 44 }, { labelParent: lab, hitParent: hit });
    this.tabs = new Tabs(this.g, skin, fonts, ui, 3, 197);
    // realm widgets
    this.rCard = new UiSprite(spr, skin.plate.frame, { sliced: true }); this.rCard.place(24, 247, 384, 242);
    this.rAura = new UiSprite(spr, skin.circle.frame, { color: '#ffd46b' });
    this.rAura.place(216, 320, 178, 178, 0.5, 0.5); this.rAura.node.active = false;
    this.rCap = label(lab, fonts, 11, CM, 'center'); this.rCap.place(216, 272); this.rCap.set('当 前 境 界');
    this.rName = label(lab, fonts, 42, CG, 'center', true); this.rName.place(216, 319);
    this.rNext = label(lab, fonts, 11, CM, 'center'); this.rNext.place(216, 361);
    this.rCult = label(lab, fonts, 12, CM); this.rCult.place(44, 395);
    this.rCost = label(lab, fonts, 12, CM); this.rCost.place(44, 420);
    this.rBtn = new UiButton(spr, skin, fonts, 'breakthrough', { x: 258, y: 394, w: 130, h: 40 }, { labelParent: lab, hitParent: hit });
    this.rNote = label(lab, fonts, 11, CM, 'center'); this.rNote.place(216, 464);
    this.rSwitch = label(lab, fonts, 12, CG, 'center'); this.rSwitch.place(216, 521); this.rSwitch.set('道途转修 · 装备共用，法诀进度分别保留');
    for (let i = 0; i < 3; i++) {
      const x = 24 + i * 131;
      const bg = new UiSprite(spr, skin.plate.frame, { sliced: true }); bg.place(x, 548, 122, 115);
      const hero = assets?.cloudwakeHeroes?.width ? new UiSprite(ico, frameFor(assets.cloudwakeHeroes, (i % 3) * 512, Math.floor(i / 3) * 1024, 512, 1024)) : null;
      if (hero) hero.place(x + 10, 558, 45, 90);
      const n = label(lab, fonts, 15, CI, 'center', true); n.place(x + 85, 578);
      const h = label(lab, fonts, 11, CM, 'center'); h.place(x + 86, 611);
      const ha = new HitArea(hit, ui, `switch${i}`, { x, y: 548, w: 122, h: 115 }, () => {});
      this.cls.push({ bg, hero, n, h, hit: ha });
    }
    this.campB = new UiButton(spr, skin, fonts, 'realmBack', { x: 112, y: 688, w: 208, h: 31 }, { labelParent: lab, hitParent: hit });
    this.realmG = [this.rCard.node, this.rAura.node, this.rCap.node, this.rName.node, this.rNext.node, this.rCult.node,
      this.rCost.node, this.rNote.node, this.rSwitch.node, ...this.cls.flatMap((c) => [c.bg.node, c.n.node, c.h.node, ...(c.hero ? [c.hero.node] : [])])];
    // skills widgets (3 cards)
    for (let i = 0; i < 3; i++) {
      const y = 246 + i * 155;
      const bg = new UiSprite(spr, skin.plate.frame, { sliced: true }); bg.place(24, y, 384, 143);
      const ic = new UiIcon(ico, skin, assets, 34); ic.node.setPosition(56, -(y + 33));
      const n = label(lab, fonts, 16, CI, 'left', true); n.place(84, y + 25);
      const c = label(lab, fonts, 11, CM); c.place(84, y + 48);
      const d = label(lab, fonts, 12, CI); d.place(39, y + 77);
      const seal = new UiButton(spr, skin, fonts, `sealSkill${i}`, { x: 284, y: y + 51, w: 110, h: 33 }, { labelParent: lab, hitParent: hit });
      const mats = [0, 1, 2].map((k) => { const l = label(lab, fonts, 11, CM); l.place(39 + k * 88, y + 107); return l; });
      const need = label(lab, fonts, 11, CM); need.place(39, y + 126);
      const train = new UiButton(spr, skin, fonts, `train${i}`, { x: 318, y: y + 99, w: 76, h: 31 }, { labelParent: lab, hitParent: hit });
      this.sk.push({ bg, ic, n, c, d, seal, mats, need, train });
    }
    // talents (心性) sub-view：破境位行 + 选中位的候选 + 重修
    this.talNote = label(lab, fonts, 11, CM, 'center'); this.talNote.place(216, 248);
    this.talEmpty = label(lab, fonts, 12, CM, 'center'); this.talEmpty.place(216, 330);
    for (let i = 0; i < 7; i++) {
      const y = 264 + i * 40;
      const bg = new UiSprite(spr, skin.plate.frame, { sliced: true }); bg.place(24, y, 384, 34);
      const n = label(lab, fonts, 12, CI, 'left', true); n.place(38, y + 17);
      const ha = new HitArea(hit, ui, `talentSlot${i}`, { x: 24, y, w: 384, h: 34 }, () => {});
      this.slotRows.push({ bg, n, hit: ha });
    }
    this.talG = [this.talNote.node, this.talEmpty.node, ...this.slotRows.flatMap((w) => [w.bg.node, w.n.node])];
    const ph = new UiSprite(spr, skin.rr.frame, { sliced: true, color: '#fbf3df' }); ph.place(18, 548, 396, 175);
    this.talHead = label(lab, fonts, 13, CG, 'left', true); this.talHead.place(30, 571);
    for (let r = 0; r < 3; r++) {
      const row: UiButton[] = [];
      for (let c = 0; c < 3; c++)
        row.push(new UiButton(spr, skin, fonts, `talent${r}${c}`, { x: 30 + c * 126, y: 604 + r * 30, w: 120, h: 26 }, { labelParent: lab, hitParent: hit }));
      this.chB.push(row);
    }
    this.chDesc = [0, 1].map((i) => { const l = label(lab, fonts, 11, CM, 'center'); l.place(216, 684 + i * 17); return l; });
    this.talReset = new UiButton(spr, skin, fonts, 'talentReset', { x: 290, y: 556, w: 116, h: 30 }, { labelParent: lab, hitParent: hit });
    this.pickerPh = ph;
    this.talG.push(ph.node, this.talHead.node, ...this.chDesc.map((l) => l.node));
    // seals sub-view
    this.seTitle = label(lab, fonts, 17, CG); this.seTitle.place(29, 241);
    this.seBack = new UiButton(spr, skin, fonts, 'sealBack', { x: 293, y: 222, w: 111, h: 36 }, { labelParent: lab, hitParent: hit });
    for (let i = 0; i < 3; i++)
      this.seSlots.push(new UiButton(spr, skin, fonts, `sealSlot${i}`, { x: 29 + i * 125, y: 269, w: 115, h: 39 }, { labelParent: lab, hitParent: hit }));
    this.seRes = label(lab, fonts, 11, CM); this.seRes.place(29, 328);
    for (let i = 0; i < 5; i++) this.seRows.push(new Row(this.g, skin, fonts, ui, assets, 26, 348 + i * 59, 380, 53, `seal${i}`));
    this.seRemove = new UiButton(spr, skin, fonts, 'removeSkillSeal', { x: 276, y: 652, w: 126, h: 37 }, { labelParent: lab, hitParent: hit });
  }
  // The talent picker sits right under the last open slot instead of at a fixed y.
  private placePicker(slots: number) {
    const top = Math.min(548, 264 + Math.max(1, slots) * 40 + 14);
    if (top === this.pickerY) return;
    this.pickerY = top;
    const dy = top - 548;
    this.pickerPh.place(18, 548 + dy, 396, 175);
    this.talHead.place(30, 571 + dy);
    this.talReset.moveTo(290 + 58, 556 + dy + 15);
    this.chB.forEach((row, r) => row.forEach((b, c) => b.moveTo(30 + c * 126 + 60, 576 + 28 + r * 30 + dy + 13)));
    this.chDesc.forEach((l, i) => l.place(216, 684 + i * 17 + dy));
  }
  update(m: any, ui: any) {
    this.shell.update(m.shell, ui.contentOffset());
    this.close.set({ label: '‹', kind: 'circle', skin: this.skin }); (this.close as any).handler = m.shell.closeTap;
    this.tabs.set(m.tabs);
    const mode = m.seals ? 'seals' : m.skills ? 'skills' : m.talents ? 'talents' : 'realm';
    this.realmG.forEach((n) => (n.active = mode === 'realm'));
    this.cls.forEach(({ hit }) => (hit.node.active = mode === 'realm'));
    this.rBtn.setActive(mode === 'realm'); this.campB.setActive(mode === 'realm' && !!m.realm?.campTap);
    this.talG.forEach((n) => (n.active = mode === 'talents'));
    // UiButton.node is only the hotspot; face, lip and label need setActive.
    if (mode !== 'talents') { this.chB.flat().forEach((b) => b.setActive(false)); this.talReset.setActive(false); }
    else this.talReset.setActive(true);
    this.slotRows.forEach(({ hit }) => (hit.node.active = mode === 'talents'));
    if (mode === 'talents' && m.talents) {
      const t = m.talents;
      this.talNote.set(t.note || '');
      this.talEmpty.set(t.noSlots || (t.empty ? t.emptyText : '') || '');
      this.talEmpty.node.active = !!(t.noSlots || t.empty);
      this.placePicker(t.slots.length);
      t.slots.forEach((s: any, i: number) => {
        const w = this.slotRows[i];
        w.bg.node.active = w.n.node.active = true;
        w.bg.tint(s.picked ? '#f4e6c4' : '#faf0db');
        w.n.set(`第 ${i + 1} 位 · ${s.pickedLabel}`, s.picked ? CI : CM);
        w.hit.action = s.tap;
      });
      for (let i = t.slots.length; i < this.slotRows.length; i++) {
        this.slotRows[i].bg.node.active = this.slotRows[i].n.node.active = false;
      }
      const pk = t.picker;
      this.talHead.node.active = !!pk;
      if (pk) {
        this.talHead.set(`第 ${pk.index + 1} 位 · 可选心性`);
        this.chB.flat().forEach((b, i) => {
          const c = pk.choices[i];
          b.setActive(!!c);
          if (c) {
            b.set({ label: `${c.path}·${c.name}`, kind: c.selected ? 'selected' : 'secondary', disabled: !!c.disabled, skin: this.skin });
            (b as any).handler = c.tap;
          }
        });
        const picked = pk.choices.find((c: any) => c.selected);
        const dl = wrapTokens(((picked?.desc || pk.hint || '')).split(''), 380, 10);
        this.chDesc.forEach((l, i) => { l.node.active = !!dl[i]; if (dl[i]) l.set(dl[i]); });
      } else {
        this.chB.flat().forEach((b) => b.setActive(false));
        this.chDesc.forEach((l) => (l.node.active = false));
      }
      this.talReset.set({ label: '重修心性', kind: 'secondary', disabled: !!t.resetDisabled, skin: this.skin });
      (this.talReset as any).handler = t.resetTap;
    }
    this.sk.forEach((w, i) => {
      const s = mode === 'skills' ? m.skills[i] : null;
      w.bg.node.active = w.ic.node.active = w.n.node.active = w.c.node.active = w.d.node.active = w.need.node.active = !!s;
      w.seal.setActive(!!s); w.train.setActive(!!s);
      w.mats.forEach((l) => (l.node.active = !!s));
      if (!s) return;
      w.ic.set(s.icon, 34, s.color, s.tier); w.n.set(s.name, s.color); w.c.set(s.cost); w.d.set(s.desc);
      w.seal.set({ label: s.sealLabel, kind: 'secondary', disabled: s.sealDisabled, upgrade: s.sealDot, skin: this.skin });
      (w.seal as any).handler = s.sealTap;
      w.mats.forEach((l, k) => { const t = s.mats[k]; l.node.active = !!t; if (t) { l.set(t.text, t.short ? CR : CM); l.place(39 + t.col * 136, l.node.position.y * -1); } });
      w.need.set(s.need);
      w.train.set({ label: s.btn, kind: 'primary', disabled: s.disabled, upgrade: s.dot, skin: this.skin });
      (w.train as any).handler = s.tap;
    });
    // seals
    const se = m.seals;
    this.seTitle.node.active = this.seRes.node.active = !!se;
    this.seBack.setActive(!!se); this.seRemove.setActive(!!se);
    this.seSlots.forEach((b, i) => b.setActive(!!se?.slots[i]));
    this.seRows.forEach((r, i) => {
      const s = se?.seals[i];
      r.set(s ? { title: s.name, color: s.color, sub: s.sub, btn: s.btn, disabled: s.disabled, dot: s.dot, tap: s.tap } : null);
    });
    if (se) {
      this.seTitle.set(se.title);
      this.seBack.set({ label: '返回法诀', kind: 'secondary', skin: this.skin }); (this.seBack as any).handler = se.backTap;
      se.slots.forEach((s: any, i: number) => {
        this.seSlots[i].set({ label: s.label, kind: s.selected ? 'selected' : 'secondary', upgrade: s.dot, skin: this.skin });
        (this.seSlots[i] as any).handler = s.tap;
      });
      this.seRes.set(se.res);
      this.seRemove.set({ label: '卸下当前印', kind: 'secondary', disabled: se.removeDisabled, skin: this.skin });
      (this.seRemove as any).handler = se.removeTap;
    }
    if (mode === 'realm' && m.realm) {
      const r = m.realm;
      const vt = ui.game?.visualTime || 0;
      const auraImg = this.heroAssets?.vfxAura;
      if (r.dot && auraImg?.width) {
        const idx = Math.floor(((vt * 0.55) % 1) * 64);
        const cell = auraImg.width / 8;
        this.rAura.s.spriteFrame = frameFor(auraImg, (idx % 8) * cell, Math.floor(idx / 8) * cell, cell, cell);
        this.rAura.tint('#e5a93b', 0.36 + 0.14 * Math.sin(vt * 3.5));
        this.rAura.node.active = true;
      } else this.rAura.node.active = false;
      this.rName.set(r.name); this.rNext.set(r.next);
      this.rCult.set(r.cult, r.cultOk ? CM : CR); this.rCost.set(r.cost);
      this.rBtn.set({ label: r.btn, kind: 'primary', disabled: r.disabled, upgrade: r.dot, skin: this.skin });
      (this.rBtn as any).handler = r.tap;
      this.rNote.set(r.note);
      r.classes.forEach((c: any, i: number) => {
        const w = this.cls[i];
        w.bg.tint(c.current ? '#f0dfbd' : '#faf0db');
        if (w.hero) { const f = heroFrame(this.heroAssets, c.hero); if (f && w.hero.s.spriteFrame !== f) w.hero.s.spriteFrame = f; }
        w.n.set(c.name, c.color); w.h.set(c.hint); w.hit.action = c.tap;
      });
      if (r.campTap) { this.campB.set({ label: '回历练页再转修', kind: 'secondary', skin: this.skin }); (this.campB as any).handler = r.campTap; }
    }
  }
}

// -------------------------------------------------------------------- pets
// 协战灵宠：成长系只留这一页（灵晶/法宝/心法分区已移除）。
export class PetsScreen {
  readonly g: Grp; private shell: PanelShell; private close: UiButton;
  // locked
  private lockT: UiLabel; private lockD: UiLabel[] = []; private lockB: UiButton;
  // hero/scene block
  private picks: UiButton[] = []; private resBg: UiSprite; private resL: UiLabel;
  private scene: ScnPic; private pic: GrowthPic; private pName: UiLabel; private pDesc: UiLabel[] = [];
  private ownL: UiLabel; private actB: UiButton[] = []; private actCost: UiLabel[] = [];
  private noteL: UiLabel[] = [];
  constructor(parent: Node, private skin: UiSkin, private fonts: any, ui: any, assets: any) {
    this.g = grp(parent, 'pets');
    this.shell = new PanelShell(this.g.root, skin, fonts, assets);
    const { spr, lab, hit } = this.g;
    this.close = new UiButton(spr, skin, fonts, 'closePanel', { x: 12, y: 39, w: 44, h: 44 }, { labelParent: lab, hitParent: hit });
    this.lockT = label(lab, fonts, 21, CG, 'center'); this.lockT.place(216, 300);
    this.lockD = [0, 1, 2].map((i) => { const l = label(lab, fonts, 14, CM); l.place(45, 355 + i * 27); return l; });
    this.lockB = new UiButton(spr, skin, fonts, 'petsBack', { x: 98, y: 520, w: 236, h: 42 }, { labelParent: lab, hitParent: hit });
    // hero block
    for (let i = 0; i < 3; i++)
      this.picks.push(new UiButton(spr, skin, fonts, `petPick${i}`, { x: 26 + i * 129, y: 204, w: 122, h: 34 }, { labelParent: lab, hitParent: hit }));
    this.scene = new ScnPic(this.g, skin, assets, 24, 248, 384, 150);
    this.resBg = new UiSprite(spr, skin.resPill.frame, { sliced: true }); this.resBg.place(62, 254, 308, 26);
    this.resL = label(lab, fonts, 12, '#ffe39a', 'center', true, true); this.resL.place(216, 267);
    this.pic = new GrowthPic(this.g, skin, assets, 216, 338, 116);
    this.pName = label(lab, fonts, 23, CI, 'center', true); this.pName.place(216, 424);
    this.pDesc = [0, 1, 2].map((i) => { const l = label(lab, fonts, 12, CM, 'center'); l.place(216, 452 + i * 19); return l; });
    this.ownL = label(lab, fonts, 13, CI, 'center', true); this.ownL.place(216, 514);
    for (let i = 0; i < 3; i++)
      this.actB.push(new UiButton(spr, skin, fonts, `petAct${i}`, { x: 28 + i * 130, y: 540, w: 118, h: 40 }, { labelParent: lab, hitParent: hit }));
    this.actCost = [604, 628].map((y) => { const l = label(lab, fonts, 12, CM); l.place(38, y); return l; });
    this.noteL = [0, 1].map((i) => { const l = label(lab, fonts, 11, CM); l.place(36, 664 + i * 18); return l; });
  }
  update(m: any, ui: any) {
    this.shell.update(m.shell, ui.contentOffset());
    this.close.set({ label: '‹', kind: 'circle', skin: this.skin }); (this.close as any).handler = m.shell.closeTap;
    const hasLock = !!m.locked, h = m.pets;
    this.lockT.node.active = hasLock; this.lockB.setActive(hasLock);
    this.lockD.forEach((l) => (l.node.active = hasLock));
    if (hasLock) {
      this.lockT.set(m.locked.text);
      const lines = wrapTokens(m.locked.desc.split(""), 342, 14);
      this.lockD.forEach((l, i) => { l.node.active = !!lines[i]; if (lines[i]) l.set(lines[i]); });
      this.lockB.set({ label: '继续历练', kind: 'secondary', skin: this.skin }); (this.lockB as any).handler = m.locked.closeTap;
    }
    // hero block (pets only)
    this.picks.forEach((b, i) => {
      const c = h?.choices[i];
      b.setActive(!!c);
      if (c) { b.set({ label: c.label, kind: c.selected ? 'selected' : 'secondary', upgrade: c.dot, skin: this.skin }); (b as any).handler = c.tap; }
    });
    this.scene.s.node.active = this.scene.frame.node.active = !!h;
    this.resBg.node.active = this.resL.node.active = !!h;
    this.pName.node.active = this.ownL.node.active = !!h;
    this.pDesc.forEach((l) => (l.node.active = !!h));
    if (h) {
      this.scene.set(h.scene ?? 2);
      this.resL.set(h.res);
      const vt = ui.game?.visualTime || 0;
      this.pic.set({ ember: 3, frostsong: 4, terra: 5 }[ui.petChoice] ?? 3, '#ffffff', vt);
      this.pic.s.node.active = this.pic.ring.node.active = true;
      this.pName.set(h.name, h.color);
      const lines = wrapTokens((h.desc || '').split(""), 342, 12);
      this.pDesc.forEach((l, i) => { l.node.active = !!lines[i]; if (lines[i]) l.set(lines[i]); });
      this.ownL.set(h.owned || '');
      const acts = h.actions || (h.hatch ? [h.hatch] : []);
      this.actB.forEach((b, i) => {
        const a = acts[i];
        b.setActive(!!a);
        if (!a) return;
        if (acts.length === 1) b.moveTo(216, 535);
        else b.moveTo(28 + i * 130 + 59, 528 + 18);
        b.set({ label: a.label, kind: a.kind || 'primary', disabled: !!a.disabled, upgrade: a.dot, skin: this.skin });
        (b as any).handler = a.tap;
      });
      const costs = h.costs || (h.hatch ? [h.hatch.cost] : []);
      this.actCost.forEach((l, i) => { l.node.active = !!costs[i]; if (costs[i]) l.set(costs[i]); });
      const nl = wrapTokens((h.note || '').split(""), 360, 11);
      this.noteL.forEach((l, i) => { l.node.active = !!nl[i]; if (nl[i]) l.set(nl[i]); });
    } else {
      this.pic.s.node.active = this.pic.ring.node.active = this.pic.aura.node.active = false;
      this.actB.forEach((b) => b.setActive(false));
      this.actCost.forEach((l) => (l.node.active = false));
      this.noteL.forEach((l) => (l.node.active = false));
    }
  }
}

// --------------------------------------------------------------- gearGuide
export class GearGuideScreen {
  readonly g: Grp; private shell: PanelShell; private close: UiButton;
  private titles: UiLabel[] = []; private body: UiLabel[][] = []; private back: UiButton;
  constructor(parent: Node, private skin: UiSkin, private fonts: any, ui: any, assets: any) {
    this.g = grp(parent, 'gearGuide');
    this.shell = new PanelShell(this.g.root, skin, fonts, assets);
    const { lab, hit, spr } = this.g;
    this.close = new UiButton(spr, skin, fonts, 'closePanel', { x: 12, y: 39, w: 44, h: 44 }, { labelParent: lab, hitParent: hit });
    for (let i = 0; i < 6; i++) {
      const t = label(lab, fonts, 14, CG, 'left', true); t.place(27, 200 + i * 90); this.titles.push(t);
      const lines = [0, 1, 2, 3].map((k) => { const l = label(lab, fonts, 11, CM); l.place(27, 223 + i * 90 + k * 16); return l; });
      this.body.push(lines);
    }
    this.back = new UiButton(spr, skin, fonts, 'guideBack', { x: 113, y: 690, w: 206, h: 36 }, { labelParent: lab, hitParent: hit });
  }
  update(m: any, ui: any) {
    this.shell.update(m.shell, ui.contentOffset());
    this.close.set({ label: '‹', kind: 'circle', skin: this.skin }); (this.close as any).handler = m.shell.closeTap;
    let y = 200;
    m.notes.forEach(([t, b]: [string, string], i: number) => {
      this.titles[i].place(27, y); this.titles[i].set(t);
      const lines = wrapTokens(b.split(""), 377, 11);
      this.body[i].forEach((l, k) => {
        l.node.active = !!lines[k];
        if (lines[k]) { l.set(lines[k]); l.place(27, y + 23 + k * 16); }
      });
      y += 23 + lines.length * 16 + 13;
    });
    this.back.moveTo(216, Math.min(Math.max(y + 4 + 18, 690 + 18), (ui.viewportHeight || 800) - (ui.topPad || 0) - 56 - 22));
    this.back.set({ label: '返回行囊', kind: 'secondary', skin: this.skin }); (this.back as any).handler = m.backTap;
  }
}
