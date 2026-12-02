// Second batch of native menu screens (E2): map, story, farming, forge,
// cultivation, growth, progression (incl. trials) and gearGuide. Same rules
// as MenuLayer: fixed node trees, SLICED sprites, shared materials, pooled
// widgets, set-if-changed updates, data models in model/menus2.js.
import { Node, Tween, tween, UIOpacity, Vec3 } from 'cc';
import { UiSkin } from './UiSkin';
import { frameFor } from '../Frames';
import { UiLabel, UiSprite, UiButton, UiIcon, col } from './widgets';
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
    this.sub = label(l.lab, fonts, 10, CM); this.sub.place(tx, y + 36);
    this.sub2 = label(l.lab, fonts, 10, CG, 'left', true); this.sub2.place(tx, y + 51);
    this.letter = label(l.lab, fonts, 12, CI, 'center', true); this.letter.place(x + 26, y + h / 2); this.letter.node.active = false;
    this.skin = skin;
    this.btn = new UiButton(l.spr, skin, fonts, `${idBase}Btn`, { x: x + w - 94, y: y + h / 2 - 15, w: 82, h: 30 }, { labelParent: l.lab, hitParent: l.hit });
    // Traditional cinnabar seal stamp shown for completed/claimed states
    this.sealBg = new UiSprite(l.spr, skin.sealRing.frame);
    this.sealBg.place(x + w - 52, y + h / 2, 48, 48, 0.5, 0.5);
    this.sealBg.node.angle = 12;
    this.sealBg.node.active = false;
    this.sealL = label(l.lab, fonts, 10, '#c9462e', 'center', true, true);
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
    this.l = label(l.lab, fonts, 10, '#6b513a', 'center'); this.l.place(x + 52, y + 13);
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

// ------------------------------------------------------------------- map
export class MapScreen {
  readonly g: Grp; private shell: PanelShell; private close: UiButton;
  private regions: UiButton[] = [];
  private boss: UiSprite | null = null; private bossAssets: any;
  private rname: UiLabel; private rsub: UiLabel;
  private farmB: UiButton; private storyB: UiButton;
  private stages: { bg: UiSprite; t: UiLabel; s: UiLabel; st: UiLabel; hit: HitArea }[] = [];
  private foot: UiLabel;
  constructor(parent: Node, private skin: UiSkin, private fonts: any, ui: any, assets: any) {
    this.bossAssets = assets;
    this.g = grp(parent, 'map');
    this.shell = new PanelShell(this.g.root, skin, fonts, assets, true, 167);
    const { spr, ico, lab, hit } = this.g;
    this.close = new UiButton(spr, skin, fonts, 'closePanel', { x: 12, y: 39, w: 44, h: 44 }, { labelParent: lab, hitParent: hit });
    for (let i = 0; i < 6; i++)
      this.regions.push(new UiButton(spr, skin, fonts, `region${i}`,
        { x: 23 + (i % 3) * 132, y: 196 + Math.floor(i / 3) * 40, w: 124, h: 33 }, { labelParent: lab, hitParent: hit }));
    const card = new UiSprite(spr, skin.plate.frame, { sliced: true }); card.place(23, 291, 386, 87);
    if (assets?.bosses?.width) this.boss = new UiSprite(ico, frameFor(assets.bosses, 0, 0, 320, 320));
    this.rname = label(lab, fonts, 23, CG, 'left', true); this.rname.place(41, 317);
    this.rsub = label(lab, fonts, 12, CM); this.rsub.place(42, 348);
    this.farmB = new UiButton(spr, skin, fonts, 'farmingOpen', { x: 248, y: 43, w: 75, h: 36 }, { labelParent: lab, hitParent: hit });
    this.storyB = new UiButton(spr, skin, fonts, 'storyOpen', { x: 333, y: 43, w: 75, h: 36 }, { labelParent: lab, hitParent: hit });
    for (let i = 0; i < 8; i++) {
      const x = 23 + (i % 2) * 197, y = 396 + Math.floor(i / 2) * 74;
      const bg = new UiSprite(spr, skin.plate.frame, { sliced: true }); bg.place(x, y, 188, 65);
      const t = label(lab, fonts, 13, CG, 'left', true); t.place(x + 12, y + 19);
      const s = label(lab, fonts, 10, CM); s.place(x + 12, y + 41);
      const st = label(lab, fonts, 9, CG, 'right'); st.place(x + 174, y + 55);
      const ha = new HitArea(hit, ui, `stage${i}`, { x, y, w: 188, h: 65 }, () => {});
      this.stages.push({ bg, t, s, st, hit: ha });
    }
    this.foot = label(lab, fonts, 11, CM, 'center'); this.foot.place(216, 715);
  }
  update(m: any, ui: any) {
    this.shell.update(m.shell, ui.contentOffset());
    this.close.set({ label: '‹', kind: 'circle', skin: this.skin }); (this.close as any).handler = m.shell.closeTap;
    m.regions.forEach((r: any, i: number) => {
      this.regions[i].set({ label: r.label, kind: r.selected ? 'selected' : 'secondary', skin: this.skin });
      (this.regions[i] as any).handler = r.tap;
    });
    const f = this.boss && frameFor(this.bossAssets.bosses, (m.region.index % 3) * 320, Math.floor(m.region.index / 3) * 320, 320, 320);
    if (this.boss && f) { if (this.boss.s.spriteFrame !== f) this.boss.s.spriteFrame = f; this.boss.place(365 - 45, 378 - 91, 91, 91); this.boss.s.color = col('#ffffffcc'); }
    this.rname.set(m.region.name, m.region.color); this.rsub.set(m.region.subtitle);
    this.farmB.set({ label: '挂机', kind: 'secondary', skin: this.skin }); (this.farmB as any).handler = m.farmingTap;
    this.storyB.set({ label: m.storyLabel, kind: 'secondary', skin: this.skin }); (this.storyB as any).handler = m.storyTap;
    m.stages.forEach((s: any, i: number) => {
      const w = this.stages[i];
      w.bg.tint(s.fill); (w.bg as any).edge?.(s.edge);
      w.t.set(s.title, s.titleColor); w.s.set(s.sub, s.subColor);
      w.st.set(s.state); w.hit.action = s.tap;
    });
    this.foot.set(m.foot);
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
      const stage = label(lab, fonts, 10, CJ, 'left', true); stage.place(38, y + 94);
      const rw = label(lab, fonts, 9, CG, 'left', true); rw.place(38, y + 116);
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

// ---------------------------------------------------------------- farming
export class FarmingScreen {
  readonly g: Grp; private shell: PanelShell; private close: UiButton;
  private setupG: Grp; private runG: Grp;
  private tabs: Tabs;
  private fname: UiLabel; private fhint: UiLabel;
  private cfgB: UiButton[] = []; private cost: UiLabel; private res: UiLabel;
  private rules: UiLabel[] = []; private err: UiLabel[] = [];
  private onB: UiButton; private offB: UiButton;
  private last1: UiLabel; private last2: UiLabel; private lastBg: UiSprite;
  private rTitle: UiLabel; private rTime: UiLabel; private rBar: UiSprite; private rBarBg: UiSprite;
  private rL: UiLabel[] = []; private rNote: UiLabel[] = []; private rStop: UiButton; private rFoot: UiLabel;
  constructor(parent: Node, private skin: UiSkin, private fonts: any, ui: any, assets: any) {
    this.g = grp(parent, 'farming');
    this.shell = new PanelShell(this.g.root, skin, fonts, assets);
    const { spr, lab, hit } = this.g;
    this.close = new UiButton(spr, skin, fonts, 'closePanel', { x: 12, y: 39, w: 44, h: 44 }, { labelParent: lab, hitParent: hit });
    this.setupG = grp(this.g.root, 'setup'); this.runG = grp(this.g.root, 'run');
    const S = this.setupG, R = this.runG;
    this.tabs = new Tabs(S, skin, fonts, ui, 6, 197);
    const hb = new UiSprite(S.spr, skin.rr.frame, { sliced: true, color: '#faf0db' }); hb.place(24, 247, 384, 66);
    this.fname = label(S.lab, fonts, 17, CG); this.fname.place(40, 273);
    this.fhint = label(S.lab, fonts, 11, CM); this.fhint.place(40, 298);
    [[24, 'farmBudget'], [221, 'farmDuration']].forEach(([x, id]: any) =>
      this.cfgB.push(new UiButton(S.spr, skin, fonts, id, { x, y: 328, w: 187, h: 40 }, { labelParent: S.lab, hitParent: S.hit })));
    this.cfgB.push(new UiButton(S.spr, skin, fonts, 'farmQuality', { x: 24, y: 380, w: 384, h: 40 }, { labelParent: S.lab, hitParent: S.hit }));
    this.cost = label(S.lab, fonts, 13, CG); this.cost.place(28, 450);
    this.res = label(S.lab, fonts, 12, CI); this.res.place(28, 478);
    this.rules = [0, 1].map((i) => { const l = label(S.lab, fonts, 11, CM); l.place(28, 505 + i * 18); return l; });
    this.err = [0, 1].map((i) => { const l = label(S.lab, fonts, 11, '#ffb69d'); l.place(28, 550 + i * 17); return l; });
    this.onB = new UiButton(S.spr, skin, fonts, 'farmOnline', { x: 24, y: 586, w: 187, h: 43 }, { labelParent: S.lab, hitParent: S.hit });
    this.offB = new UiButton(S.spr, skin, fonts, 'farmOffline', { x: 221, y: 586, w: 187, h: 43 }, { labelParent: S.lab, hitParent: S.hit });
    this.lastBg = new UiSprite(S.spr, skin.rr.frame, { sliced: true, color: '#faf0db' }); this.lastBg.place(24, 651, 384, 64);
    this.last1 = label(S.lab, fonts, 10, CM); this.last1.place(36, 675);
    this.last2 = label(S.lab, fonts, 10, CG); this.last2.place(36, 700);
    // run view
    const rb = new UiSprite(R.spr, skin.rr.frame, { sliced: true, color: '#faf0db' }); rb.place(24, 200, 384, 340);
    this.rTitle = label(R.lab, fonts, 19, CG, 'center'); this.rTitle.place(216, 233);
    this.rTime = label(R.lab, fonts, 16, CI, 'center'); this.rTime.place(216, 272);
    this.rBarBg = new UiSprite(R.spr, skin.rrSm.frame, { sliced: true, color: '#fff8e7' }); this.rBarBg.place(47, 293, 338, 8);
    this.rBar = new UiSprite(R.spr, skin.rrSm.frame, { sliced: true, color: CJ }); this.rBar.place(47, 293, 10, 8);
    this.rL = [333, 368, 403].map((y, i) => { const l = label(R.lab, fonts, i ? 13 : 14, i === 1 ? CJ : i === 2 ? CM : CI); l.place(47, y); return l; });
    this.rNote = [0, 1, 2].map((i) => { const l = label(R.lab, fonts, 12, CM); l.place(47, 443 + i * 21); return l; });
    this.rStop = new UiButton(R.spr, skin, fonts, 'farmStop', { x: 47, y: 571, w: 338, h: 45 }, { labelParent: R.lab, hitParent: R.hit });
    this.rFoot = label(R.lab, fonts, 11, CM, 'center'); this.rFoot.place(216, 649);
    this.rFoot.set('最多15分钟 · 入场费不退 · 未用预算全退');
  }
  update(m: any, ui: any) {
    this.shell.update(m.shell, ui.contentOffset());
    this.close.set({ label: '‹', kind: 'circle', skin: this.skin }); (this.close as any).handler = m.shell.closeTap;
    this.setupG.root.active = !m.run; this.runG.root.active = !!m.run;
    if (m.run) {
      const r = m.run;
      this.rTitle.set(r.place); this.rTime.set(r.time);
      this.rBar.place(47, 293, Math.max(10, 338 * r.ratio), 8);
      [r.spent, r.earned, r.stats].forEach((s: string, i: number) => this.rL[i].set(s));
      const lines = wrapTokens(r.note.split(""), 338, 12);
      this.rNote.forEach((l, i) => { l.node.active = !!lines[i]; if (lines[i]) l.set(lines[i]); });
      this.rStop.set({ label: r.stopLabel, kind: 'secondary', skin: this.skin }); (this.rStop as any).handler = r.stopTap;
      return;
    }
    const s = m.setup;
    this.tabs.set(s.regions);
    this.fname.set(s.name); this.fhint.set(s.hint);
    [s.budget, s.seconds, s.quality].forEach((t: string, i: number) => {
      this.cfgB[i].set({ label: t, kind: 'secondary', skin: this.skin });
    });
    (this.cfgB[0] as any).handler = s.budgetTap; (this.cfgB[1] as any).handler = s.secondsTap; (this.cfgB[2] as any).handler = s.qualityTap;
    this.cost.set(s.costs); this.res.set(s.reserve);
    const rl = wrapTokens(s.rules.split(""), 376, 11);
    this.rules.forEach((l, i) => { l.node.active = !!rl[i]; if (rl[i]) l.set(rl[i]); });
    const el = s.error ? wrapTokens(s.error.split(""), 376, 11) : [];
    this.err.forEach((l, i) => { l.node.active = !!el[i]; if (el[i]) l.set(el[i]); });
    this.onB.set({ label: '在线挂机', kind: 'primary', disabled: s.disabled, skin: this.skin }); (this.onB as any).handler = s.onlineTap;
    this.offB.set({ label: '离线出发', kind: 'secondary', disabled: s.disabled, skin: this.skin }); (this.offB as any).handler = s.offlineTap;
    this.last1.set(s.last.line1); this.last2.set(s.last.line2);
  }
}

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
    this.noteL = [545, 562].map((y) => { const l = label(lab, fonts, 10, CM, 'center'); l.place(216, y); return l; });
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
    this.forgeNote = label(lab, fonts, 10, CM, 'center'); this.forgeNote.place(216, 646);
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
      const l = label(lab, fonts, 10, CM, 'center', true); l.place(x + 52, 414);
      const ha = new HitArea(hit, ui, `gemSlot${i}`, { x, y: 344, w: 104, h: 84 }, () => {});
      this.slots.push({ bg, well, rim, ic, l, hit: ha, fx });
    }
    this.sockEmptyBg = new UiSprite(spr, skin.plate.frame, { sliced: true }); this.sockEmptyBg.place(48, 468, 336, 42);
    this.sockEmptyL = label(lab, fonts, 12, CM, 'center'); this.sockEmptyL.place(216, 489);
    for (let i = 0; i < 6; i++) {
      const bg = new UiSprite(spr, skin.plate.frame, { sliced: true }); bg.place(0, 0, 188, 46);
      const ic = new UiIcon(ico, skin, assets, 24);
      const t = label(lab, fonts, 11, CI, 'left', true); const s = label(lab, fonts, 10, CM);
      const dot = new UiSprite(spr, (skin.dot || skin.circle).frame); dot.place(0, 0, 10, 10); dot.node.active = false;
      const ha = new HitArea(hit, ui, `sockGem${i}`, { x: 0, y: 0, w: 188, h: 46 }, () => {});
      this.gemSel.push({ bg, ic, t, s, hit: ha, dot });
    }
    this.sockHint = label(lab, fonts, 10, CG, 'center'); this.sockHint.place(216, 638);
    this.sockNote = label(lab, fonts, 10, CM, 'center'); this.sockNote.place(216, 656);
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
  // journey
  private jr: Row[] = []; private pager: PagerB;
  // seals
  private seTitle: UiLabel; private seBack: UiButton;
  private seSlots: UiButton[] = []; private seRes: UiLabel; private seRows: Row[] = []; private seRemove: UiButton;
  constructor(parent: Node, private skin: UiSkin, private fonts: any, ui: any, assets: any) {
    this.heroAssets = assets;
    this.g = grp(parent, 'cultivation');
    this.shell = new PanelShell(this.g.root, skin, fonts, assets);
    const { spr, ico, lab, hit } = this.g;
    this.close = new UiButton(spr, skin, fonts, 'closePanel', { x: 12, y: 39, w: 44, h: 44 }, { labelParent: lab, hitParent: hit });
    this.tabs = new Tabs(this.g, skin, fonts, ui, 5, 197);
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
    this.rNote = label(lab, fonts, 10, CM, 'center'); this.rNote.place(216, 464);
    this.rSwitch = label(lab, fonts, 12, CG, 'center'); this.rSwitch.place(216, 521); this.rSwitch.set('宗门转修 · 装备共用，法诀进度分别保留');
    for (let i = 0; i < 3; i++) {
      const x = 24 + i * 131;
      const bg = new UiSprite(spr, skin.plate.frame, { sliced: true }); bg.place(x, 548, 122, 115);
      const hero = assets?.cloudwakeHeroes?.width ? new UiSprite(ico, frameFor(assets.cloudwakeHeroes, (i % 3) * 512, Math.floor(i / 3) * 1024, 512, 1024)) : null;
      if (hero) hero.place(x + 10, 558, 45, 90);
      const n = label(lab, fonts, 15, CI, 'center', true); n.place(x + 85, 578);
      const h = label(lab, fonts, 9, CM, 'center'); h.place(x + 86, 611);
      const ha = new HitArea(hit, ui, `switch${i}`, { x, y: 548, w: 122, h: 115 }, () => {});
      this.cls.push({ bg, hero, n, h, hit: ha });
    }
    this.campB = new UiButton(spr, skin, fonts, 'campToChange', { x: 112, y: 688, w: 208, h: 31 }, { labelParent: lab, hitParent: hit });
    this.realmG = [this.rCard.node, this.rAura.node, this.rCap.node, this.rName.node, this.rNext.node, this.rCult.node,
      this.rCost.node, this.rNote.node, this.rSwitch.node, ...this.cls.flatMap((c) => [c.bg.node, c.n.node, c.h.node, ...(c.hero ? [c.hero.node] : [])])];
    // skills widgets (3 cards)
    for (let i = 0; i < 3; i++) {
      const y = 246 + i * 155;
      const bg = new UiSprite(spr, skin.plate.frame, { sliced: true }); bg.place(24, y, 384, 143);
      const ic = new UiIcon(ico, skin, assets, 34); ic.node.setPosition(56, -(y + 33));
      const n = label(lab, fonts, 16, CI, 'left', true); n.place(84, y + 25);
      const c = label(lab, fonts, 10, CM); c.place(84, y + 48);
      const d = label(lab, fonts, 12, CI); d.place(39, y + 77);
      const seal = new UiButton(spr, skin, fonts, `sealSkill${i}`, { x: 284, y: y + 51, w: 110, h: 33 }, { labelParent: lab, hitParent: hit });
      const mats = [0, 1, 2].map((k) => { const l = label(lab, fonts, 10, CM); l.place(39 + k * 88, y + 107); return l; });
      const need = label(lab, fonts, 10, CM); need.place(39, y + 126);
      const train = new UiButton(spr, skin, fonts, `train${i}`, { x: 318, y: y + 99, w: 76, h: 31 }, { labelParent: lab, hitParent: hit });
      this.sk.push({ bg, ic, n, c, d, seal, mats, need, train });
    }
    for (let i = 0; i < 6; i++) this.jr.push(new Row(this.g, skin, fonts, ui, assets, 24, 244 + i * 73, 384, 65, `jr${i}`));
    this.pager = new PagerB(this.g, skin, fonts, 701);
    // seals sub-view
    this.seTitle = label(lab, fonts, 17, CG); this.seTitle.place(29, 241);
    this.seBack = new UiButton(spr, skin, fonts, 'sealBack', { x: 293, y: 222, w: 111, h: 36 }, { labelParent: lab, hitParent: hit });
    for (let i = 0; i < 3; i++)
      this.seSlots.push(new UiButton(spr, skin, fonts, `sealSlot${i}`, { x: 29 + i * 125, y: 269, w: 115, h: 39 }, { labelParent: lab, hitParent: hit }));
    this.seRes = label(lab, fonts, 11, CM); this.seRes.place(29, 328);
    for (let i = 0; i < 5; i++) this.seRows.push(new Row(this.g, skin, fonts, ui, assets, 26, 348 + i * 59, 380, 53, `seal${i}`));
    this.seRemove = new UiButton(spr, skin, fonts, 'removeSkillSeal', { x: 276, y: 652, w: 126, h: 37 }, { labelParent: lab, hitParent: hit });
  }
  update(m: any, ui: any) {
    this.shell.update(m.shell, ui.contentOffset());
    this.close.set({ label: '‹', kind: 'circle', skin: this.skin }); (this.close as any).handler = m.shell.closeTap;
    this.tabs.set(m.tabs);
    const mode = m.seals ? 'seals' : m.skills ? 'skills' : m.journey ? 'journey' : 'realm';
    this.realmG.forEach((n) => (n.active = mode === 'realm'));
    this.cls.forEach(({ hit }) => (hit.node.active = mode === 'realm'));
    this.rBtn.setActive(mode === 'realm'); this.campB.setActive(mode === 'realm' && !!m.realm?.campTap);
    this.sk.forEach((w, i) => {
      const s = mode === 'skills' ? m.skills[i] : null;
      w.bg.node.active = w.ic.node.active = w.n.node.active = w.c.node.active = w.d.node.active = w.need.node.active = !!s;
      w.seal.setActive(!!s); w.train.setActive(!!s);
      w.mats.forEach((l) => (l.node.active = !!s));
      if (!s) return;
      w.ic.set(s.icon, 34, s.color, s.tier); w.n.set(s.name, s.color); w.c.set(s.cost); w.d.set(s.desc);
      w.seal.set({ label: s.sealLabel, kind: 'secondary', disabled: s.sealDisabled, upgrade: s.sealDot, skin: this.skin });
      (w.seal as any).handler = s.sealTap;
      w.mats.forEach((l, k) => { const t = s.mats[k]; l.node.active = !!t; if (t) { l.set(t.text, t.short ? CR : CM); l.place(39 + t.col * 88, l.node.position.y * -1); } });
      w.need.set(s.need);
      w.train.set({ label: s.btn, kind: 'primary', disabled: s.disabled, upgrade: s.dot, skin: this.skin });
      (w.train as any).handler = s.tap;
    });
    this.jr.forEach((r, i) => {
      const j = mode === 'journey' ? m.journey[i] : null;
      r.set(j ? { title: j.name, sub: j.desc, sub2: j.reward, color: j.color, btn: j.btn, disabled: j.disabled, tap: j.tap } : null);
    });
    this.pager.set(m.page || 0, m.pages || 0, m.prevTap, m.nextTap, this.skin);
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
      if (r.campTap) { this.campB.set({ label: '返回宗门再转修', kind: 'secondary', skin: this.skin }); (this.campB as any).handler = r.campTap; }
    }
  }
}

// ------------------------------------------------------------------ growth
export class GrowthScreen {
  readonly g: Grp; private shell: PanelShell; private close: UiButton;
  private tabs: Tabs;
  // locked
  private lockT: UiLabel; private lockD: UiLabel[] = []; private lockB: UiButton;
  // gems
  private gemRows: { bg: UiSprite; ic: UiIcon; t: UiLabel; l1: UiLabel; l2: UiLabel }[] = [];
  private gemNote: UiLabel; private sockB: UiButton; private gmB: UiButton;
  // pets & artifacts share a hero/scene block
  private picks: UiButton[] = []; private resBg: UiSprite; private resL: UiLabel;
  private scene: ScnPic; private pic: GrowthPic; private pName: UiLabel; private pDesc: UiLabel[] = [];
  private ownL: UiLabel; private actB: UiButton[] = []; private actCost: UiLabel[] = [];
  private noteL: UiLabel[] = [];
  // mind
  private mindG: Node[] = []; private mPath: UiLabel[] = [];
  private mNodes: { bg: UiSprite; btn: UiButton; d: UiLabel[]; req: UiLabel }[] = [];
  private mPts: UiLabel; private mNote: UiLabel; private mReset: UiButton;
  constructor(parent: Node, private skin: UiSkin, private fonts: any, ui: any, assets: any) {
    this.g = grp(parent, 'growth');
    this.shell = new PanelShell(this.g.root, skin, fonts, assets);
    const { spr, ico, lab, hit } = this.g;
    this.close = new UiButton(spr, skin, fonts, 'closePanel', { x: 12, y: 39, w: 44, h: 44 }, { labelParent: lab, hitParent: hit });
    this.tabs = new Tabs(this.g, skin, fonts, ui, 4, 197);
    this.lockT = label(lab, fonts, 21, CG, 'center'); this.lockT.place(216, 300);
    this.lockD = [0, 1, 2].map((i) => { const l = label(lab, fonts, 14, CM); l.place(45, 355 + i * 27); return l; });
    this.lockB = new UiButton(spr, skin, fonts, 'growthMap', { x: 98, y: 520, w: 236, h: 42 }, { labelParent: lab, hitParent: hit });
    for (let i = 0; i < 4; i++) {
      const y = 248 + i * 84;
      const bg = new UiSprite(spr, skin.plate.frame, { sliced: true }); bg.place(24, y, 384, 76);
      const ic = new UiIcon(ico, skin, assets, 30); ic.node.setPosition(48, -(y + 36));
      const t = label(lab, fonts, 14, CI, 'left', true); t.place(72, y + 20);
      const l1 = label(lab, fonts, 11, CM); l1.place(70, y + 42);
      const l2 = label(lab, fonts, 11, CM); l2.place(70, y + 61);
      this.gemRows.push({ bg, ic, t, l1, l2 });
    }
    this.gemNote = label(lab, fonts, 11, CM, 'center'); this.gemNote.place(216, 611);
    this.sockB = new UiButton(spr, skin, fonts, 'growthSocket', { x: 28, y: 641, w: 180, h: 38 }, { labelParent: lab, hitParent: hit });
    this.gmB = new UiButton(spr, skin, fonts, 'growthGemMerge', { x: 222, y: 641, w: 180, h: 38 }, { labelParent: lab, hitParent: hit });
    // shared hero block
    for (let i = 0; i < 3; i++)
      this.picks.push(new UiButton(spr, skin, fonts, `gp${i}`, { x: 26 + i * 129, y: 250, w: 122, h: 32 }, { labelParent: lab, hitParent: hit }));
    this.scene = new ScnPic(this.g, skin, assets, 24, 294, 384, 145);
    this.resBg = new UiSprite(spr, skin.resPill.frame, { sliced: true }); this.resBg.place(72, 301, 288, 25);
    this.resL = label(lab, fonts, 12, CG, 'center', true); this.resL.place(216, 313);
    this.pic = new GrowthPic(this.g, skin, assets, 216, 395, 120);
    this.pName = label(lab, fonts, 23, CI, 'center', true); this.pName.place(216, 451);
    this.pDesc = [0, 1, 2].map((i) => { const l = label(lab, fonts, 12, CM, 'center'); l.place(216, 480 + i * 20); return l; });
    this.ownL = label(lab, fonts, 13, CI, 'center'); this.ownL.place(216, 500);
    for (let i = 0; i < 3; i++)
      this.actB.push(new UiButton(spr, skin, fonts, `gact${i}`, { x: 28 + i * 130, y: 528, w: 118, h: 37 }, { labelParent: lab, hitParent: hit }));
    this.actCost = [594, 619].map((y) => { const l = label(lab, fonts, 12, CM); l.place(38, y); return l; });
    this.noteL = [0, 1].map((i) => { const l = label(lab, fonts, 11, CM); l.place(36, 659 + i * 18); return l; });
    // mind
    for (let c = 0; c < 3; c++) {
      const l = label(lab, fonts, 17, CG, 'center', true); l.place(25 + c * 130 + 60, 259); this.mPath.push(l); this.mindG.push(l.node);
    }
    for (let c = 0; c < 3; c++)
      for (let r = 0; r < 3; r++) {
        const x = 25 + c * 130, y = 280 + r * 105;
        const bg = new UiSprite(spr, skin.plate.frame, { sliced: true }); bg.place(x, y, 122, 97);
        const btn = new UiButton(spr, skin, fonts, `mind${c}${r}`, { x: x + 3, y: y + 4, w: 116, h: 29 }, { labelParent: lab, hitParent: hit });
        const d = [0, 1].map((i) => { const l = label(lab, fonts, 10, CM); l.place(x + 8, y + 48 + i * 16); return l; });
        const req = label(lab, fonts, 9, CM); req.place(x + 8, y + 86);
        this.mNodes.push({ bg, btn, d, req });
        this.mindG.push(bg.node, req.node, ...d.map((l) => l.node));
      }
    this.mPts = label(lab, fonts, 13, CG, 'center'); this.mPts.place(216, 621); this.mindG.push(this.mPts.node);
    this.mNote = label(lab, fonts, 11, CM, 'center'); this.mNote.place(216, 646); this.mindG.push(this.mNote.node);
    this.mReset = new UiButton(spr, skin, fonts, 'mindReset', { x: 118, y: 668, w: 196, h: 36 }, { labelParent: lab, hitParent: hit });
  }
  update(m: any, ui: any) {
    this.shell.update(m.shell, ui.contentOffset());
    this.close.set({ label: '‹', kind: 'circle', skin: this.skin }); (this.close as any).handler = m.shell.closeTap;
    this.tabs.set(m.tabs);
    const hasLock = !!m.locked, hasGems = !!m.gems, hero = !!(m.pets || m.artifacts), hasMind = !!m.mind;
    this.lockT.node.active = hasLock; this.lockB.setActive(hasLock);
    this.lockD.forEach((l) => (l.node.active = hasLock));
    if (hasLock) {
      this.lockT.set(m.locked.text);
      const lines = wrapTokens(m.locked.desc.split(""), 342, 14);
      this.lockD.forEach((l, i) => { l.node.active = !!lines[i]; if (lines[i]) l.set(lines[i]); });
      this.lockB.set({ label: '继续历练', kind: 'secondary', skin: this.skin }); (this.lockB as any).handler = m.locked.mapTap;
    }
    this.gemRows.forEach((w, i) => {
      const g = hasGems ? m.gems[i] : null;
      w.bg.node.active = w.ic.node.active = w.t.node.active = w.l1.node.active = w.l2.node.active = !!g;
      if (!g) return;
      w.ic.set('gem', 30, g.color, g.tier); w.t.set(g.title);
      w.l1.set(g.l1, g.c1); w.l2.set(g.l2, g.c2);
    });
    this.gemNote.node.active = hasGems; if (hasGems) this.gemNote.set(m.gemsNote);
    this.sockB.setActive(hasGems); this.gmB.setActive(hasGems);
    if (hasGems) {
      this.sockB.set({ label: '镶嵌／拆卸', kind: 'primary', upgrade: m.socketDot, skin: this.skin }); (this.sockB as any).handler = m.socketTap;
      this.gmB.set({ label: '灵晶三合一', kind: 'secondary', upgrade: m.gemMergeDot, skin: this.skin }); (this.gmB as any).handler = m.gemMergeTap;
    }
    // hero block (pets / artifacts)
    const h = m.pets || m.artifacts;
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
      if (h.item != null) this.pic.set(h.item, '#ffffff', vt); else this.pic.set({ pets: { ember: 3, frostsong: 4, terra: 5 } }['pets']?.[ui.petChoice] ?? 3, '#ffffff', vt);
      this.pic.s.node.active = this.pic.ring.node.active = true;
      this.pName.set(h.name, h.color);
      const lines = wrapTokens((h.desc || '').split(""), 342, 12);
      this.pDesc.forEach((l, i) => { l.node.active = !!lines[i]; if (lines[i]) l.set(lines[i]); });
      this.ownL.set(h.owned || '');
      const acts = h.actions || (h.hatch ? [h.hatch] : h.awaken ? [h.awaken] : []);
      this.actB.forEach((b, i) => {
        const a = acts[i];
        b.setActive(!!a);
        if (!a) return;
        if (acts.length === 1) b.moveTo(216, 535);
        else b.moveTo(28 + i * 130 + 59, 528 + 18);
        b.set({ label: a.label, kind: a.kind || 'primary', disabled: !!a.disabled, upgrade: a.dot, skin: this.skin });
        (b as any).handler = a.tap;
      });
      const costs = h.costs || (h.hatch ? [h.hatch.cost] : h.cost ? [h.cost] : []);
      this.actCost.forEach((l, i) => { l.node.active = !!costs[i]; if (costs[i]) l.set(costs[i]); });
      const nl = wrapTokens((h.note || '').split(""), 360, 11);
      this.noteL.forEach((l, i) => { l.node.active = !!nl[i]; if (nl[i]) l.set(nl[i]); });
    } else {
      this.pic.s.node.active = this.pic.ring.node.active = this.pic.aura.node.active = false;
      this.actB.forEach((b) => b.setActive(false));
      this.actCost.forEach((l) => (l.node.active = false));
      this.noteL.forEach((l) => (l.node.active = false));
    }
    // mind
    this.mindG.forEach((n) => (n.active = hasMind));
    this.mReset.setActive(hasMind);
    this.mNodes.forEach((w) => w.btn.setActive(hasMind));
    if (hasMind) {
      const paths = m.mind.paths;
      paths.forEach((p: any, c: number) => this.mPath[c].set(p.name));
      let k = 0;
      paths.forEach((p: any) => p.nodes.forEach((n: any) => {
        const w = this.mNodes[k++];
        w.bg.tint('#ffffff');
        w.btn.set({ label: n.name, kind: n.kind, disabled: n.disabled, upgrade: n.dot, skin: this.skin });
        (w.btn as any).handler = n.tap;
        const lines = wrapTokens(n.desc.split(""), 106, 10);
        w.d.forEach((l, i) => { l.node.active = !!lines[i]; if (lines[i]) l.set(lines[i]); });
        w.req.set(n.req);
      }));
      this.mPts.set(m.mind.points); this.mNote.set(m.mind.note);
      this.mReset.set({ label: '重修心法', kind: 'secondary', disabled: m.mind.resetDisabled, skin: this.skin });
      (this.mReset as any).handler = m.mind.resetTap;
    }
  }
}

// ------------------------------------------------------------- progression
export class ProgressionScreen {
  readonly g: Grp; private shell: PanelShell; private close: UiButton;
  private tabs: Tabs;
  private lockT: UiLabel; private lockD: UiLabel[] = []; private lockB: UiButton;
  // flight
  private fl: Node[] = []; private fPicks: UiButton[] = []; private fResBg: UiSprite; private fRes: UiLabel;
  private fScene: ScnPic; private fPic: GrowthPic; private fName: UiLabel; private fDesc: UiLabel;
  private fCard: UiSprite; private fStat: UiLabel; private fRide: UiLabel; private fCost: UiLabel;
  private fTrain: UiButton; private fEquip: UiButton; private fRideB: UiButton; private fNote: UiLabel;
  // collection
  private col: Node[] = []; private colTabs: Tabs; private titleRows: Row[] = [];
  private colNote: UiLabel; private codexB: UiButton; private codexRows: Row[] = [];
  private codexRes: UiLabel; private codexNote: UiLabel;
  // sets
  private setG: Node[] = []; private slotTabs: Tabs; private gearB: UiButton; private modeTabs: Tabs;
  private setPicks: UiButton[] = []; private setLines: UiLabel[] = []; private setStatus: UiLabel;
  private setCost: UiLabel; private setB: UiButton; private setRes: UiLabel; private setNote: UiLabel;
  private washL: UiLabel[] = []; private washCap: UiLabel; private rerollL: UiLabel[] = [];
  private rrTitle: UiLabel; private rrName: UiLabel; private rrCapB: UiLabel; private rrCapA: UiLabel;
  private rrB: UiLabel[] = []; private rrA: UiLabel[] = []; private rrAcc: UiButton; private rrRej: UiButton;
  private emptyD: UiLabel[] = [];
  // meridians
  private mer: Node[] = []; private merRes: UiLabel; private merPath: UiLabel[] = [];
  private merNodes: { bg: UiSprite; n: UiLabel; d: UiLabel[]; btn: UiButton }[] = [];
  private merReset: UiButton; private merNote: UiLabel;
  // trials
  private tr: Node[] = []; private trTabs: Tabs; private trHint: UiLabel;
  private daily: Row[] = []; private trNote: UiLabel[] = []; private trFoot: UiLabel;
  private towerHead: UiLabel; private floors: UiButton[] = []; private towerL: UiLabel;
  private towerR: UiLabel[] = []; private towerB: UiButton;
  constructor(parent: Node, private skin: UiSkin, private fonts: any, ui: any, assets: any) {
    this.g = grp(parent, 'progression');
    this.shell = new PanelShell(this.g.root, skin, fonts, assets);
    const { spr, ico, lab, hit } = this.g;
    this.close = new UiButton(spr, skin, fonts, 'closePanel', { x: 12, y: 39, w: 44, h: 44 }, { labelParent: lab, hitParent: hit });
    this.tabs = new Tabs(this.g, skin, fonts, ui, 5, 197);
    this.lockT = label(lab, fonts, 23, CG, 'center'); this.lockT.place(216, 316);
    this.lockD = [0, 1].map((i) => { const l = label(lab, fonts, 14, CM); l.place(42, 370 + i * 27); return l; });
    this.lockB = new UiButton(spr, skin, fonts, 'lateContinue', { x: 94, y: 528, w: 244, h: 42 }, { labelParent: lab, hitParent: hit });
    // flight
    for (let i = 0; i < 3; i++)
      this.fPicks.push(new UiButton(spr, skin, fonts, `fp${i}`, { x: 24 + i * 130, y: 246, w: 124, h: 33 }, { labelParent: lab, hitParent: hit }));
    this.fScene = new ScnPic(this.g, skin, assets, 23, 291, 386, 184);
    this.fResBg = new UiSprite(spr, skin.resPill.frame, { sliced: true }); this.fResBg.place(86, 300, 260, 24);
    this.fRes = label(lab, fonts, 10, CG, 'center', true); this.fRes.place(216, 312);
    this.fPic = new GrowthPic(this.g, skin, assets, 216, 395, 120);
    this.fName = label(lab, fonts, 22, CG, 'center', true); this.fName.place(216, 493);
    this.fDesc = label(lab, fonts, 12, CM, 'center'); this.fDesc.place(216, 517);
    this.fCard = new UiSprite(spr, skin.plate.frame, { sliced: true }); this.fCard.place(26, 535, 380, 51);
    this.fStat = label(lab, fonts, 12, CI, 'center', true); this.fStat.place(216, 550);
    this.fRide = label(lab, fonts, 12, CG, 'center'); this.fRide.place(216, 574);
    this.fCost = label(lab, fonts, 11, CM, 'center'); this.fCost.place(216, 609);
    this.fTrain = new UiButton(spr, skin, fonts, 'flightTrain', { x: 28, y: 632, w: 180, h: 40 }, { labelParent: lab, hitParent: hit });
    this.fEquip = new UiButton(spr, skin, fonts, 'flightEquip', { x: 222, y: 632, w: 180, h: 40 }, { labelParent: lab, hitParent: hit });
    this.fRideB = new UiButton(spr, skin, fonts, 'flightRide', { x: 28, y: 685, w: 374, h: 40 }, { labelParent: lab, hitParent: hit });
    this.fNote = label(lab, fonts, 9, CM, 'center'); this.fNote.place(216, 733);
    this.fl = [this.fResBg.node, this.fRes.node, this.fScene.s.node, this.fScene.frame.node, this.fPic.s.node,
      this.fPic.ring.node, this.fPic.aura.node, this.fName.node, this.fDesc.node, this.fCard.node, this.fStat.node,
      this.fRide.node, this.fCost.node, this.fNote.node];
    // collection
    this.colTabs = new Tabs(this.g, skin, fonts, ui, 2, 246);
    for (let i = 0; i < 6; i++) this.titleRows.push(new Row(this.g, skin, fonts, ui, assets, 24, 296 + i * 63, 384, 58, `tt${i}`));
    this.colNote = label(lab, fonts, 11, CM, 'center'); this.colNote.place(216, 709);
    this.codexB = new UiButton(spr, skin, fonts, 'codexRegion', { x: 24, y: 292, w: 384, h: 31 }, { labelParent: lab, hitParent: hit });
    for (let i = 0; i < 6; i++) this.codexRows.push(new Row(this.g, skin, fonts, ui, assets, 24, 334 + i * 57, 384, 52, `cx${i}`));
    this.codexRes = label(lab, fonts, 11, CG, 'center'); this.codexRes.place(216, 701);
    this.codexNote = label(lab, fonts, 10, CM, 'center'); this.codexNote.place(216, 725);
    this.col = [this.colNote.node, this.codexRes.node, this.codexNote.node];
    // sets
    this.slotTabs = new Tabs(this.g, skin, fonts, ui, 6, 246, 24, 384, 31, 'slot');
    this.gearB = new UiButton(spr, skin, fonts, 'lateGearChoose', { x: 24, y: 289, w: 384, h: 33 }, { labelParent: lab, hitParent: hit });
    this.modeTabs = new Tabs(this.g, skin, fonts, ui, 2, 341, 24, 384, 31, 'setm');
    for (let i = 0; i < 3; i++)
      this.setPicks.push(new UiButton(spr, skin, fonts, `setPick${i}`, { x: 24 + i * 130, y: 388, w: 124, h: 33 }, { labelParent: lab, hitParent: hit }));
    this.setLines = [0, 1, 2].map((i) => { const l = label(lab, fonts, 12, CM); l.place(38, 453 + i * 28); return l; });
    this.setStatus = label(lab, fonts, 12, CI, 'center'); this.setStatus.place(216, 552);
    this.setCost = label(lab, fonts, 11, CG, 'center'); this.setCost.place(216, 590);
    this.setB = new UiButton(spr, skin, fonts, 'setImprint', { x: 25, y: 623, w: 382, h: 40 }, { labelParent: lab, hitParent: hit });
    this.washCap = label(lab, fonts, 15, CG); this.washCap.place(41, 420); this.washCap.set('原附加词条');
    this.washL = [0, 1, 2].map((i) => { const l = label(lab, fonts, 13, CI); l.place(44, 462 + i * 31); return l; });
    this.setRes = label(lab, fonts, 11, CG, 'center'); this.setRes.place(216, 693);
    this.setNote = label(lab, fonts, 10, CM, 'center'); this.setNote.place(216, 718);
    this.rrTitle = label(lab, fonts, 19, CG, 'center'); this.rrTitle.place(216, 283); this.rrTitle.set('洗炼待定 · 只收取过一次材料');
    this.rrName = label(lab, fonts, 14, CI, 'center'); this.rrName.place(216, 324);
    this.rrCapB = label(lab, fonts, 14, CM); this.rrCapB.place(43, 381); this.rrCapB.set('原附加词条');
    this.rrCapA = label(lab, fonts, 14, CG); this.rrCapA.place(236, 381); this.rrCapA.set('本次候选');
    this.rrB = [0, 1, 2].map((i) => { const l = label(lab, fonts, 13, CM); l.place(43, 425 + i * 31); return l; });
    this.rrA = [0, 1, 2].map((i) => { const l = label(lab, fonts, 13, CI); l.place(236, 425 + i * 31); return l; });
    this.rrAcc = new UiButton(spr, skin, fonts, 'rerollAccept', { x: 25, y: 629, w: 183, h: 40 }, { labelParent: lab, hitParent: hit });
    this.rrRej = new UiButton(spr, skin, fonts, 'rerollReject', { x: 222, y: 629, w: 183, h: 40 }, { labelParent: lab, hitParent: hit });
    this.emptyD = [0, 1].map((i) => { const l = label(lab, fonts, 14, CM); l.place(40, 370 + i * 28); return l; });
    this.setG = [this.gearB.node, this.setStatus.node, this.setCost.node, this.setRes.node, this.setNote.node,
      this.washCap.node, ...this.setLines.map((l) => l.node), ...this.washL.map((l) => l.node),
      this.rrTitle.node, this.rrName.node, this.rrCapB.node, this.rrCapA.node,
      ...this.rrB.map((l) => l.node), ...this.rrA.map((l) => l.node), ...this.emptyD.map((l) => l.node)];
    // meridians
    this.merRes = label(lab, fonts, 14, CG, 'center'); this.merRes.place(216, 271); this.mer.push(this.merRes.node);
    for (let i = 0; i < 3; i++) { const l = label(lab, fonts, 15, CI, 'center', true); l.place(87 + i * 129, 310); this.merPath.push(l); this.mer.push(l.node); }
    for (let i = 0; i < 9; i++) {
      const x = 24 + (i % 3) * 130, y = 329 + Math.floor(i / 3) * 100;
      const bg = new UiSprite(spr, skin.plate.frame, { sliced: true }); bg.place(x, y, 124, 92);
      const n = label(lab, fonts, 14, CI, 'center'); n.place(x + 62, y + 21);
      const d = [0, 1].map((k) => { const l = label(lab, fonts, 10, CM); l.place(x + 8, y + 41 + k * 15); return l; });
      const btn = new UiButton(spr, skin, fonts, `merid${i}`, { x: x + 6, y: y + 64, w: 112, h: 23 }, { labelParent: lab, hitParent: hit });
      this.merNodes.push({ bg, n, d, btn });
      this.mer.push(bg.node, n.node, ...d.map((l) => l.node));
    }
    this.merReset = new UiButton(spr, skin, fonts, 'meridianReset', { x: 24, y: 653, w: 384, h: 39 }, { labelParent: lab, hitParent: hit });
    this.merNote = label(lab, fonts, 10, CM, 'center'); this.merNote.place(216, 721); this.mer.push(this.merNote.node);
    // trials
    this.trTabs = new Tabs(this.g, skin, fonts, ui, 2, 246);
    this.trHint = label(lab, fonts, 12, CG, 'center'); this.trHint.place(216, 302); this.tr.push(this.trHint.node);
    for (let i = 0; i < 3; i++) this.daily.push(new Row(this.g, skin, fonts, ui, assets, 24, 326 + i * 96, 384, 88, `dy${i}`));
    this.trNote = [0, 1].map((i) => { const l = label(lab, fonts, 12, CM); l.place(31, 645 + i * 22); return l; this.tr.push(l.node); });
    this.towerHead = label(lab, fonts, 14, CG, 'center'); this.towerHead.place(216, 300); this.tr.push(this.towerHead.node);
    for (let f = 0; f < 30; f++)
      this.floors.push(new UiButton(spr, skin, fonts, `towerFloor${f}`, { x: 24 + (f % 6) * 65, y: 333 + Math.floor(f / 6) * 45, w: 59, h: 35 }, { labelParent: lab, hitParent: hit }));
    this.towerL = label(lab, fonts, 17, CI, 'center'); this.towerL.place(216, 588); this.tr.push(this.towerL.node);
    this.towerR = [0, 1].map((i) => { const l = label(lab, fonts, 12, CG); l.place(32, 625 + i * 23); this.tr.push(l.node); return l; });
    this.towerB = new UiButton(spr, skin, fonts, 'towerStart', { x: 24, y: 675, w: 384, h: 39 }, { labelParent: lab, hitParent: hit });
    this.trFoot = label(lab, fonts, 10, CM, 'center'); this.trFoot.place(216, 724); this.tr.push(this.trFoot.node);
  }
  update(m: any, ui: any) {
    this.shell.update(m.shell, ui.contentOffset());
    this.close.set({ label: '‹', kind: 'circle', skin: this.skin }); (this.close as any).handler = m.shell.closeTap;
    this.tabs.set(m.tabs);
    const S = this.skin;
    const hasLock = !!m.locked, hasF = !!m.flight, hasC = !!m.collection, hasS = !!m.sets, hasMer = !!m.meridians, hasT = !!m.trials;
    this.lockT.node.active = hasLock; this.lockB.setActive(hasLock);
    this.lockD.forEach((l) => (l.node.active = hasLock));
    if (hasLock) {
      this.lockT.set(m.locked.text);
      const lines = wrapTokens(m.locked.desc.split(""), 348, 14);
      this.lockD.forEach((l, i) => { l.node.active = !!lines[i]; if (lines[i]) l.set(lines[i]); });
      this.lockB.set({ label: '继续历练', kind: 'secondary', skin: S }); (this.lockB as any).handler = m.locked.mapTap;
    }
    // flight
    this.fl.forEach((n) => (n.active = hasF));
    this.fPicks.forEach((b, i) => {
      const c = m.flight?.choices[i]; b.setActive(!!c);
      if (c) { b.set({ label: c.label, kind: c.selected ? 'selected' : 'secondary', upgrade: c.dot, skin: S }); (b as any).handler = c.tap; }
    });
    [this.fTrain, this.fEquip, this.fRideB].forEach((b) => b.setActive(hasF));
    if (hasF) {
      const f = m.flight;
      this.fScene.set(0); this.fRes.set(f.res); this.fPic.set(f.item, '#ffffff', ui.game?.visualTime || 0);
      this.fName.set(f.name, f.color); this.fDesc.set(f.desc);
      this.fStat.set(f.stats); this.fRide.set(f.ride); this.fCost.set(f.cost);
      this.fTrain.set({ label: f.trainLabel, kind: 'primary', disabled: f.trainDisabled, upgrade: f.trainDot, skin: S }); (this.fTrain as any).handler = f.trainTap;
      this.fEquip.set({ label: f.equipLabel, kind: 'secondary', disabled: f.equipDisabled, upgrade: f.equipDot, skin: S }); (this.fEquip as any).handler = f.equipTap;
      this.fRideB.set({ label: f.rideLabel, kind: 'secondary', disabled: f.rideDisabled, upgrade: f.rideDot, skin: S }); (this.fRideB as any).handler = f.rideTap;
      this.fNote.set(f.note);
    }
    // collection
    const isTitles = hasC && !!m.collection.titles, isCodex = hasC && !!m.collection.codex;
    this.col.forEach((n) => (n.active = hasC));
    this.colTabs.set(hasC ? m.collection.tabs : []);
    this.titleRows.forEach((r, i) => {
      const t = isTitles ? m.collection.titles[i] : null;
      r.set(t ? { title: t.name, color: t.color, sub: t.bonus, sub2: t.desc, btn: t.btn, kind: t.kind, disabled: t.disabled, dot: t.dot, tap: t.tap } : null);
    });
    if (isTitles) this.colNote.set(m.collection.note); else this.colNote.node.active = isTitles;
    this.codexB.setActive(isCodex);
    this.codexRows.forEach((r, i) => {
      const c = isCodex ? m.collection.codex.rows[i] : null;
      r.set(c ? { title: c.name, color: c.color, sub: c.stars, sub2: c.cost, letter: c.letter, btn: c.btn, disabled: c.disabled, dot: c.dot, tap: c.tap } : null);
    });
    if (isCodex) {
      this.codexB.set({ label: m.collection.codex.regionLabel, kind: 'secondary', upgrade: m.collection.codex.regionDot, skin: S });
      (this.codexB as any).handler = m.collection.codex.regionTap;
      this.codexRes.set(m.collection.codex.res); this.codexNote.set(m.collection.codex.note);
    } else { this.codexRes.node.active = false; this.codexNote.node.active = false; }
    // sets
    const hasSets = hasS && !!m.sets;
    this.slotTabs.set(hasS ? m.sets.slotTabs || [] : m.sets?.slotTabs || []);
    this.setG.forEach((n) => (n.active = !!m.sets));
    this.modeTabs.set(m.sets?.modeTabs || []);
    this.setPicks.forEach((b) => b.setActive(!!m.sets?.imprint));
    this.gearB.setActive(!!m.sets); this.setB.setActive(!!m.sets?.imprint || !!m.sets?.wash);
    this.rrAcc.setActive(!!m.sets?.reroll); this.rrRej.setActive(!!m.sets?.reroll);
    if (m.sets) {
      const s = m.sets;
      if (s.reroll) {
        this.rrTitle.node.active = this.rrName.node.active = this.rrCapB.node.active = this.rrCapA.node.active = true;
        this.rrName.set(s.reroll.name);
        [...this.rrB, ...this.rrA].forEach((l) => (l.node.active = false));
        s.reroll.before.forEach((t: string, i: number) => { if (this.rrB[i]) { this.rrB[i].node.active = true; this.rrB[i].set(t); } });
        s.reroll.after.forEach((t: string, i: number) => { if (this.rrA[i]) { this.rrA[i].node.active = true; this.rrA[i].set(t); } });
        this.rrAcc.set({ label: '采纳新词条', kind: 'primary', disabled: s.reroll.acceptDisabled, upgrade: s.reroll.acceptDot, skin: S });
        (this.rrAcc as any).handler = s.reroll.acceptTap;
        this.rrRej.set({ label: '保留原词条', kind: 'secondary', skin: S }); (this.rrRej as any).handler = s.reroll.rejectTap;
        this.gearB.setActive(false);
      } else {
        this.rrTitle.node.active = this.rrName.node.active = this.rrCapB.node.active = this.rrCapA.node.active = false;
        [...this.rrB, ...this.rrA].forEach((l) => (l.node.active = false));
        this.gearB.set({ label: s.gearLabel, kind: 'secondary', disabled: s.gearDisabled, upgrade: s.gearDot, skin: S });
        (this.gearB as any).handler = s.gearTap;
        const el = s.empty ? wrapTokens(s.empty.split(""), 350, 14) : [];
        this.emptyD.forEach((l, i) => { l.node.active = !!el[i]; if (el[i]) l.set(el[i]); });
        if (s.imprint) {
          s.imprint.picks.forEach((p: any, i: number) => {
            this.setPicks[i].set({ label: p.label, kind: p.selected ? 'selected' : 'secondary', upgrade: p.dot, skin: S });
            (this.setPicks[i] as any).handler = p.tap;
          });
          this.setLines.forEach((l, i) => { const t = s.imprint.lines[i]; l.node.active = !!t; if (t) l.set(t.text, t.color); });
          this.washCap.node.active = false; this.washL.forEach((l) => (l.node.active = false));
          this.setStatus.set(s.imprint.status); this.setCost.set(s.imprint.cost);
          this.setB.set({ label: '铭刻此套系', kind: s.imprint.btnSelected ? 'selected' : 'primary', upgrade: s.imprint.dot, skin: S });
          (this.setB as any).handler = s.imprint.tap;
        } else if (s.wash) {
          this.setPicks.forEach((b) => b.setActive(false));
          this.setLines.forEach((l) => (l.node.active = false));
          this.washCap.node.active = true;
          this.washL.forEach((l, i) => { const t = s.wash.affixes[i]; l.node.active = !!t; if (t) l.set(t); });
          this.setStatus.node.active = false; this.setCost.set(s.wash.cost);
          this.setB.set({ label: '消耗材料 · 生成候选', kind: 'primary', upgrade: s.wash.dot, skin: S });
          (this.setB as any).handler = s.wash.tap;
        } else { this.setStatus.node.active = false; this.setCost.node.active = false; this.setB.setActive(false); }
        this.setRes.set(s.res); this.setNote.set(s.note);
      }
    }
    // meridians
    this.mer.forEach((n) => (n.active = hasMer));
    this.merNodes.forEach((w) => w.btn.setActive(hasMer));
    this.merReset.setActive(hasMer);
    if (hasMer) {
      const d = m.meridians;
      this.merRes.set(d.res);
      d.paths.forEach((p: string, i: number) => this.merPath[i].set(p));
      d.nodes.forEach((n: any, i: number) => {
        const w = this.merNodes[i];
        w.bg.tint('#faf0db');
        w.n.set(n.name, n.color);
        const lines = wrapTokens(n.desc.split(""), 108, 10);
        w.d.forEach((l, k) => { l.node.active = !!lines[k]; if (lines[k]) l.set(lines[k]); });
        w.btn.set({ label: n.btn, kind: 'secondary', disabled: n.disabled, upgrade: n.dot, skin: S });
        (w.btn as any).handler = n.tap;
      });
      this.merReset.set({ label: '灵石200 · 重置并退还络息露', kind: 'secondary', disabled: d.resetDisabled, skin: S });
      (this.merReset as any).handler = d.resetTap;
      this.merNote.set('每点通一重耗一脉点；历练与境界共同增加上限');
    }
    // trials
    this.tr.forEach((n) => (n.active = hasT));
    this.trTabs.set(hasT ? m.trials.tabs : []);
    this.daily.forEach((r) => r.set(null));
    this.floors.forEach((b) => b.setActive(false));
    this.towerB.setActive(false);
    if (hasT) {
      const t = m.trials;
      this.trFoot.set(t.foot);
      if (t.daily) {
        this.trHint.set(t.daily.hint); this.towerHead.node.active = false;
        this.towerL.node.active = false; this.towerR.forEach((l) => (l.node.active = false));
        t.daily.rows.forEach((r: any, i: number) =>
          this.daily[i].set({ title: r.name, color: r.color, sub: r.desc, sub2: r.reward, btn: r.btn, disabled: r.disabled, tap: r.tap }));
        const nl = wrapTokens(t.daily.note.split(""), 370, 12);
        this.trNote.forEach((l, i) => { l.node.active = !!nl[i]; if (nl[i]) l.set(nl[i]); });
      } else if (t.tower) {
        this.trHint.node.active = false; this.trNote.forEach((l) => (l.node.active = false));
        this.towerHead.set(t.tower.head);
        t.tower.floors.forEach((f: any, i: number) => {
          this.floors[i].setActive(true);
          this.floors[i].set({ label: f.label, kind: f.selected ? 'selected' : 'secondary', disabled: f.disabled, skin: S });
          (this.floors[i] as any).handler = f.tap;
        });
        this.towerL.set(t.tower.floor);
        const rl = wrapTokens(t.tower.reward.split(""), 367, 12);
        this.towerR.forEach((l, i) => { l.node.active = !!rl[i]; if (rl[i]) l.set(rl[i]); });
        this.towerB.setActive(true);
        this.towerB.set({ label: t.tower.btn, kind: 'secondary', skin: S });
        (this.towerB as any).handler = t.tower.tap;
      }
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
