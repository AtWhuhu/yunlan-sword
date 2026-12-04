import { Node, Sprite, UITransform, Color, Layers, Font, Tween, tween, UIOpacity, Graphics } from 'cc';
import { UiSkin, createUiSkin } from './UiSkin';
import { frameFor } from '../Frames';
import { UiLabel, UiSprite, UiButton, UiBar, UiIcon, UiShade, col } from './widgets';
import * as M from './model/hud.js';

// Retained battle-time UI. Every widget builds its fixed node tree once in
// the constructor; update() only writes changed properties or toggles
// visibility. Design coords are y-down (x, -y); dynamic height comes from
// ui.viewportHeight and ui.topPad (WeChat capsule row).
const W = 432;

class HitArea {
  readonly node: Node;
  constructor(parent: Node, private ui: any, public id: string,
    public rect: { x: number; y: number; w: number; h: number }, action: () => void) {
    this.node = new Node('hit-' + id); this.node.layer = Layers.Enum.UI_2D;
    const ut = this.node.addComponent(UITransform);
    ut.setContentSize(rect.w, rect.h); ut.setAnchorPoint(0.5, 0.5);
    this.node.setPosition(rect.x + rect.w / 2, -(rect.y + rect.h / 2), 0);
    this.node.parent = parent;
    this.entry = { id, ...rect, action, owner: this.node };
    ui.registerHotspot(this.entry);
  }
  entry: any;
  set action(fn: () => void) { this.entry.action = fn; }
  set active(v: boolean) { this.node.active = v; this.entry.active = v; }
}
function plate(parent: Node, skin: UiSkin, x: number, y: number, w: number, h: number) {
  const s = new UiSprite(parent, skin.plate.frame, { sliced: true });
  s.place(x, y, w, h);
  return s;
}
function jadePlaque(parent: Node, skin: UiSkin, x: number, y: number, w: number, h: number, color = '#ffffffff') {
  const s = new UiSprite(parent, skin.jadePlaque.frame, { sliced: true, color });
  s.place(x, y, w, h);
  return s;
}
function modalPlaque(parent: Node, skin: UiSkin, y: number, width: number) {
  const x = (W - width) / 2;
  jadePlaque(parent, skin, x, y, width, 52);
  for (const cx of [x + 22, W - x - 22])
    new UiSprite(parent, skin.spark.frame, { color: '#f7dc92' }).place(cx, y + 26, 14, 14, .5, .5);
}
function rectNode(parent: Node, skin: UiSkin, x: number, y: number, w: number, h: number,
  fill: string | null, line: string | null, small = false) {
  const g = new Node('rr'); g.layer = Layers.Enum.UI_2D;
  g.addComponent(UITransform); g.parent = parent;
  if (fill) { const f = new UiSprite(g, skin[small ? 'rrSm' : 'rr'].frame, { color: fill, sliced: true }); f.place(0, 0, w, h); }
  if (line) { const l = new UiSprite(g, skin[small ? 'rrSmLine' : 'rrLine'].frame, { color: line, sliced: true }); l.place(0, 0, w, h); }
  g.setPosition(x, -y, 0);
  return g;
}

class PortraitCard {
  root: Node;
  plate: UiSprite; avatar: UiSprite; cls: UiLabel; realm: UiLabel; power: UiLabel;
  hpText: UiLabel; hpBar: UiBar; stBar: UiBar;
  constructor(pp: Node, skin: UiSkin, fonts: any, private assets: any) {
    this.root = new Node('portrait'); this.root.layer = Layers.Enum.UI_2D;
    this.root.addComponent(UITransform); this.root.parent = pp;
    const p = this.root;
    this.plate = jadePlaque(p, skin, 14, 24, 255, 68, '#fffffff2');
    const ring = new UiSprite(p, skin.circle.frame, { color: '#173b37' }); ring.place(23, 34, 48, 48);
    const rl = new UiSprite(p, skin.circleLine.frame, { color: '#e6be66' }); rl.place(22, 33, 50, 50);
    this.avatar = new UiSprite(p, skin.circle.frame); this.avatar.place(25, 36, 44, 44);
    if (skin.hudAvatar) { ring.node.active = rl.node.active = false; new UiSprite(p, skin.hudAvatar.frame).place(16, 27, 62, 62); }
    // Keep the 44px avatar box: TRIMMED mode would re-apply the 340px bust
    // frame's native size when update() swaps spriteFrames.
    this.avatar.s.sizeMode = Sprite.SizeMode.CUSTOM;
    this.cls = new UiLabel(p, { size: 15, bold: true, color: '#fff4d6', sans: fonts.sans, onDark: true }); this.cls.place(82, 42);
    this.realm = new UiLabel(p, { size: 11, color: '#bfe2d6', sans: fonts.sans, onDark: true }); this.realm.place(127, 43);
    this.power = new UiLabel(p, { size: 12, bold: true, color: '#ffd97a', sans: fonts.sans, onDark: true }); this.power.place(82, 61);
    this.hpText = new UiLabel(p, { size: 11, color: '#e2f0ea', align: 'right', sans: fonts.sans, onDark: true }); this.hpText.place(252, 61);
    const hb = new Node('bars'); hb.layer = Layers.Enum.UI_2D; hb.addComponent(UITransform); hb.parent = p; hb.setPosition(82, -74);
    // Painted gold capsule sits behind the bar as its frame (its inside is opaque ivory).
    if (skin.hudBar) new UiSprite(hb, skin.hudBar.frame, { sliced: true }).place(-4, -4, 178, 14);
    this.hpBar = new UiBar(hb, skin, 170, 6, '#0d2623cc');
    const sb = new Node('bars2'); sb.layer = Layers.Enum.UI_2D; sb.addComponent(UITransform); sb.parent = p; sb.setPosition(82, -83);
    this.stBar = new UiBar(sb, skin, 170, 3.5, '#0d2623cc');
  }
  update(m: any) {
    this.cls.set(m.className, '#fff4d6', 1, true); this.realm.set(m.realm, '#bfe2d6', 1, true);
    this.power.set(`武力 ${m.power}`, '#ffd97a', 1, true); this.hpText.set(m.hpText, '#e2f0ea', 1, true);
    this.hpBar.set(m.hp / m.hpMax, '#e55a40', 170, 6);
    this.stBar.set(m.stamina / m.staminaMax, '#64d8bb', 170, 3.5);
    if (this.assets.cloudwakeHeroes?.width) {
      const fr = frameFor(this.assets.cloudwakeHeroes, m.heroCell * 512 + 86, 80, 340, 340);
      if (this.avatar.s.spriteFrame !== fr) this.avatar.s.spriteFrame = fr;
      this.avatar.s.color = col('#ffffff');
    }
  }
}

// Objective card = run timer (top bar, phase marks) + goal progress.
class ObjectiveCard {
  root: Node; title: UiLabel; lines: UiLabel[] = []; nav: UiButton;
  time: UiLabel; phase: UiLabel; timerBar: UiBar; timerRoot: Node; marks: UiSprite[] = [];
  goalBar: UiBar; goalRoot: Node;
  constructor(p: Node, skin: UiSkin, fonts: any, ui: any) {
    this.root = new Node('objective'); this.root.layer = Layers.Enum.UI_2D;
    this.root.addComponent(UITransform); this.root.parent = p;
    const bg = skin.hudScroll
      ? (() => { const s = new UiSprite(this.root, skin.hudScroll.frame, { sliced: true }); s.place(8, 100, 282, 89); return s; })()
      : plate(this.root, skin, 14, 104, 270, 81);
    bg.tint('#ffffffeb');
    this.title = new UiLabel(this.root, { size: 14, bold: true, sans: fonts.sans }); this.title.place(30, 123);
    this.phase = new UiLabel(this.root, { size: 11, bold: true, align: 'right', sans: fonts.sans }); this.phase.place(230, 124);
    this.time = new UiLabel(this.root, { size: 17, bold: true, align: 'right', sans: fonts.sans }); this.time.place(276, 122);
    this.timerRoot = new Node('runTimer'); this.timerRoot.layer = Layers.Enum.UI_2D;
    this.timerRoot.addComponent(UITransform); this.timerRoot.parent = this.root; this.timerRoot.setPosition(30, -136);
    this.timerBar = new UiBar(this.timerRoot, skin, 246, 6, '#7a5c3a33');
    for (let i = 0; i < 2; i++) {
      const s = new UiSprite(this.timerRoot, skin.rrSm.frame, { color: '#5a4533aa' });
      s.place(0, -2, 1.5, 10); this.marks.push(s);
    }
    for (let i = 0; i < 1; i++) { const l = new UiLabel(this.root, { size: 12.5, sans: fonts.sans }); l.place(30, 156); l.node.active = false; this.lines.push(l); }
    this.goalRoot = new Node('goalBar'); this.goalRoot.layer = Layers.Enum.UI_2D;
    this.goalRoot.addComponent(UITransform); this.goalRoot.parent = this.root; this.goalRoot.setPosition(30, -170);
    this.goalBar = new UiBar(this.goalRoot, skin, 246, 4, '#7a5c3a26');
    this.nav = new UiButton(this.root, skin, fonts, 'navigate', { x: 221, y: 109, w: 56, h: 34 });
    this.questHit = new HitArea(this.root, ui, 'questinfo', { x: 14, y: 104, w: 270, h: 81 }, () => {});
  }
  questHit: HitArea;
  update(m: any) {
    this.title.set(m.title, '#2e231c');
    this.lines.forEach((l, i) => {
      if (i < m.lines.length) { l.node.active = true; l.set(m.lines[i], '#4b3b2c'); }
      else l.node.active = false;
    });
    const t = m.timer;
    this.timerRoot.active = !!t;
    this.time.node.active = !!t && !m.navAction;
    this.phase.node.active = !!m.phase && !m.navAction;
    if (t) {
      this.time.set(t.text, t.warn ? '#c8381f' : '#2e231c');
      this.timerBar.set(t.ratio, t.color, 246, 6);
      this.marks.forEach((s, i) => {
        const at = t.marks[i];
        s.node.active = at !== undefined;
        if (at !== undefined) s.place(246 * at - 0.75, -2, 1.5, 10);
      });
    }
    if (m.phase) this.phase.set(m.phase.label, ['#5f7a4c', '#b0662a', '#b53b24'][m.phase.index] || '#6a523b');
    this.goalBar.set(m.ratio, m.progressColor, 246, 4);
    this.nav.setActive(!!m.navAction);
    if (m.navAction) {
      this.nav.set({ label: m.navLabel, kind: 'selected' });
      (this.nav as any).handler = m.navAction;
    }
    this.questHit.action = m.questAction || (() => {});
  }
}

class BossBar {
  root: Node; text: UiLabel; bar: UiBar; castRoot: Node; castText: UiLabel; castBar: UiBar;
  constructor(p: Node, skin: UiSkin, fonts: any) {
    this.root = new Node('bossbar'); this.root.layer = Layers.Enum.UI_2D;
    this.root.addComponent(UITransform); this.root.parent = p;
    jadePlaque(this.root, skin, 88, 195, 256, 34, '#fffffff2');
    this.text = new UiLabel(this.root, { size: 11, color: '#ffe8a8', align: 'center', bold: true, sans: fonts.sans, onDark: true });
    this.text.place(216, 206);
    const bg = new Node('bossbarbg'); bg.layer = Layers.Enum.UI_2D; bg.addComponent(UITransform); bg.parent = this.root; bg.setPosition(104, -218);
    this.bar = new UiBar(bg, skin, 224, 6, '#0d2623cc');
    this.castRoot = rectNode(this.root, skin, 94, M.bossCastY, 244, M.bossCastHeight, '#3a1f24ef', '#f2aa82', true);
    this.castText = new UiLabel(this.castRoot, { size: 12, color: '#ffe5d0', align: 'center', bold: true, sans: fonts.sans, onDark: true });
    this.castText.place(122, 12);
    const cb = new Node('cb'); cb.layer = Layers.Enum.UI_2D; cb.addComponent(UITransform); cb.parent = this.castRoot; cb.setPosition(11, -23);
    this.castBar = new UiBar(cb, skin, 222, 5, '#1d0d10cc');
  }
  update(m: any) {
    this.root.active = !!m;
    if (!m) return;
    this.text.set(m.text, '#ffe8a8', 1, true); this.bar.set(m.ratio, m.barColor, 224, 6);
    this.castRoot.active = !!m.cast;
    if (m.cast) { this.castText.set(m.cast.warning, '#ffe5d0', 1, true); this.castBar.set(m.cast.ratio, '#ffad85', 222, 5); }
  }
}

// 老收纳层（装备/法诀/更多）已移除：战斗 HUD 只留法诀快捷钮 + 暂停。
class SkillButtonW {
  root: Node; body: UiSprite; ring: UiSprite; icon: UiIcon; cd: UiSprite; cdPill: Node; cdText: UiLabel; label: UiLabel; small: UiLabel; hit: HitArea; nameBg: UiSprite;
  constructor(p: Node, skin: UiSkin, fonts: any, ui: any, id: string, x: number, y: number, r: number, assets: any) {
    this.root = new Node('skill-' + id); this.root.layer = Layers.Enum.UI_2D;
    this.root.addComponent(UITransform); this.root.parent = p; this.root.setPosition(x, -y);
    const sh = new UiSprite(this.root, skin.circle.frame, { color: '#17363244' }); sh.place(-r, -r + 3, r * 2, r * 2);
    this.body = new UiSprite(this.root, skin.circleBtn.frame); this.body.place(-r, -r, r * 2, r * 2);
    this.ring = new UiSprite(this.root, skin.circleLine.frame, { color: '#e2b85f66' }); this.ring.place(-r + 4, -r + 4, r * 2 - 8, r * 2 - 8);
    this.icon = new UiIcon(this.root, skin, assets, r * 1.25); this.icon.node.setPosition(0, 2);
    this.cd = new UiSprite(this.root, skin.circle.frame, { color: '#142a27c8' });
    this.cd.s.fillType = Sprite.FillType.RADIAL; this.cd.s.fillStart = 0.25; this.cd.s.fillCenter.set(0.5, 0.5);
    this.cd.place(-r + 1, -r + 1, r * 2 - 2, r * 2 - 2); this.cd.node.active = false;
    this.cdPill = rectNode(this.root, skin, 3, r - 18, 29, 18, '#fbf4e4f2', '#c7a05e99', true); this.cdPill.active = false;
    this.cdText = new UiLabel(this.cdPill, { size: 11, align: 'center', bold: true, sans: fonts.sans }); this.cdText.place(14.5, 9);
    // Name sits on a jade ribbon across the lower rim so it never drops into the safe area.
    this.nameBg = new UiSprite(this.root, skin.resPill.frame, { sliced: true });
    this.nameBg.place(-r - 2, r - 14, r * 2 + 4, 20);
    this.label = new UiLabel(this.root, { size: 12, align: 'center', bold: true, color: '#fff4d6', sans: fonts.sans, onDark: true }); this.label.place(0, r - 4);
    this.small = new UiLabel(this.root, { size: 11, align: 'center', color: '#fff4d6', sans: fonts.sans, onDark: true }); this.small.place(0, -r - 10);
    this.hit = new HitArea(this.root, ui, id, { x: -r - 4, y: -r - 4, w: r * 2 + 8, h: r * 2 + 10 }, () => {});
  }
  update(m: any) {
    this.body.tint(m.locked ? '#8d9b95' : '#ffffff');
    this.icon.set(m.icon, m.r * 1.25, m.locked ? '#9eb2aa' : '#ffffff', m.tier);
    this.cd.node.active = m.cooldown > 0; this.cdPill.active = m.cooldown > 0;
    if (m.cooldown > 0) { this.cd.s.fillRange = m.frac; this.cdText.set(m.cdText, '#2e231c'); }
    this.label.set(m.name, '#fff4d6', 1, true); this.small.set(m.small, '#fff4d6', 1, true); this.small.node.active = !!m.small;
    this.hit.action = m.tap;
  }
}

// 战斗底部只有三枚法诀圆钮（回春丹/法宝/技能面板/更多面板已全数移除）。
// Dock geometry (dock-local design px): three 64px skill seals on a carved
// jade pedestal, centred at x = 100/216/332, y = DOCK_CY; the auto/manual chip
// sits at the pedestal's left end. Everything stays above dockY + 62, i.e.
// clear of bottomPad.
export const DOCK_R = 32, DOCK_CY = 26, DOCK_XS = [100, 216, 332];
class DockW {
  root: Node; autoLabel: UiLabel; autoChip: UiSprite; skills: SkillButtonW[] = [];
  constructor(p: Node, skin: UiSkin, fonts: any, ui: any, assets: any) {
    this.root = new Node('dock'); this.root.layer = Layers.Enum.UI_2D;
    this.root.addComponent(UITransform); this.root.parent = p;
    const base = new UiSprite(this.root, (skin.hudPedestal || skin.jadeDock).frame, { sliced: true });
    if (skin.hudPedestal) base.place(4, 6, 424, 66); else base.place(6, DOCK_CY - 6, 420, 40);
    for (let i = 0; i < 3; i++)
      this.skills.push(new SkillButtonW(this.root, skin, fonts, ui, `dock${i}`, DOCK_XS[i], DOCK_CY, DOCK_R, assets));
    this.autoChip = new UiSprite(this.root, skin.resPill.frame, { sliced: true });
    this.autoChip.place(12, DOCK_CY + 2, 46, 20);
    this.autoLabel = new UiLabel(this.root, { size: 11, bold: true, align: 'center', color: '#7ff0c6', sans: fonts.sans, onDark: true });
    this.autoLabel.place(35, DOCK_CY + 12);
  }
  update(m: any, skin: UiSkin) {
    this.root.setPosition(0, -m.y, 0);
    m.skills.forEach((s: any, i: number) => this.skills[i].update({ r: DOCK_R, ...s }));
    this.autoLabel.set(m.auto ? '自动' : '手动', m.auto ? '#7ff0c6' : '#c4d8d1', 1, true);
  }
}

class NoticeStack {
  slots: { bg: Node; label: UiLabel }[] = [];
  constructor(p: Node, skin: UiSkin, fonts: any) {
    for (let i = 0; i < 2; i++) {
      const bg = rectNode(p, skin, 0, 0, 100, 28, '#1b4d47ee', '#e2b85fdd', true); bg.active = false;
      const label = new UiLabel(bg, { size: 11.5, bold: true, color: '#fff4d6', align: 'center', sans: fonts.sans, onDark: true }); label.place(50, 14);
      this.slots.push({ bg, label });
    }
  }
  update(ms: any[]) {
    this.slots.forEach((s, i) => {
      const n = ms[i];
      s.bg.active = !!n;
      if (!n) return;
      s.bg.setPosition(216 - n.w / 2, -n.y);
      const ut = s.bg.getComponent(UITransform)!; ut.setContentSize(n.w, 28);
      (s.bg.children[0] as any).getComponent(UITransform).setContentSize(n.w, 28);
      (s.bg.children[1] as any).getComponent(UITransform).setContentSize(n.w, 28);
      (s.bg.children[1] as any).getComponent(Sprite).color = col('#e2b85fdd', n.alpha);
      (s.bg.children[0] as any).getComponent(Sprite).color = col('#1b4d47ee', n.alpha);
      s.label.place(n.w / 2, 14);
      s.label.set(n.text, '#fff4d6', n.alpha, true);
    });
  }
}

class ConfirmDialog {
  root: Node; title: UiLabel; lines: UiLabel[] = []; yes: UiButton; no: UiButton;
  shade: UiShade;
  constructor(p: Node, skin: UiSkin, fonts: any) {
    this.root = new Node('confirm'); this.root.layer = Layers.Enum.UI_2D;
    this.root.addComponent(UITransform); this.root.parent = p; this.root.active = false;
    this.shade = new UiShade(this.root, skin, '#152523bf');
    plate(this.root, skin, 29, 270, 374, 257);
    jadePlaque(this.root, skin, 84, 254, 264, 44);
    this.title = new UiLabel(this.root, { size: 20, color: '#fff4d6', align: 'center', bold: true, serif: fonts.serif, serifFlag: true, sans: fonts.sans, onDark: true }); this.title.place(216, 276);
    for (let i = 0; i < 5; i++) { const l = new UiLabel(this.root, { size: 13, color: '#5a4533', sans: fonts.sans }); l.place(52, 336 + i * 24); l.node.active = false; this.lines.push(l); }
    this.yes = new UiButton(this.root, skin, fonts, 'confirmYes', { x: 228, y: 454, w: 151, h: 39 });
    this.no = new UiButton(this.root, skin, fonts, 'confirmNo', { x: 52, y: 454, w: 151, h: 39 });
  }
  update(m: any, skin: UiSkin) {
    this.root.active = !!m;
    if (!m) return;
    this.title.set(m.title, '#fff4d6', 1, true);
    this.lines.forEach((l, i) => { l.node.active = i < m.lines.length; if (i < m.lines.length) l.set(m.lines[i]); });
    this.yes.set({ label: '确认', kind: 'primary', skin: skin }); (this.yes as any).handler = m.onYes;
    this.no.set({ label: '取消', kind: 'secondary', skin: skin }); (this.no as any).handler = m.onNo;
  }
}

class BoonCard {
  readonly root: Node;
  private surface: Node;
  private face: Node;
  private opacity: UIOpacity;
  private shadow: UiSprite;
  private back: Node;
  private body: UiSprite;
  private lens = { x: .5, y: .5 };
  private sheen: Graphics;
  private well: UiSprite;
  private halo: UiSprite;
  private art: UiIcon;
  private medallion: UiSprite;
  private grade: UiLabel;
  private name: UiLabel;
  private rank: UiLabel;
  private desc: UiLabel[] = [];
  private sparks: UiSprite[] = [];
  private btn: HitArea;
  private motion = { deal: 0, pick: 0, sink: 0 };
  private data: any;
  constructor(p: Node, private skin: UiSkin, fonts: any, ui: any, assets: any, private x: number, private i: number,
    choose: () => void) {
    this.root = new Node('boon' + i); this.root.layer = Layers.Enum.UI_2D;
    this.root.addComponent(UITransform); this.root.parent = p;
    this.opacity = this.root.addComponent(UIOpacity);
    const { width: w, height: h } = M.BOON_CARD;
    this.shadow = new UiSprite(this.root, skin.circle.frame, { color: '#171528' });
    this.surface = new Node('card-tilt'); this.surface.layer = Layers.Enum.UI_2D; this.surface.parent = this.root;
    this.face = new Node('slip-face'); this.face.layer = Layers.Enum.UI_2D;
    this.face.addComponent(UITransform); this.face.parent = this.surface;
    this.back = new Node('slip-back'); this.back.layer = Layers.Enum.UI_2D; this.back.parent = this.surface;
    new UiSprite(this.back, skin.cardBack.frame, { sliced: true }).place(-w / 2, -h / 2, w, h);
    new UiSprite(this.back, skin.spark.frame, { color: '#ffc85f' }).place(0, 0, 46, 46, .5, .5);
    this.body = new UiSprite(this.face, skin.cardJade.frame, { name: 'cartoon-card-face', sliced: true });
    this.body.place(-w / 2, -h / 2, w, h);
    this.well = new UiSprite(this.face, skin.cardBack.frame, { sliced: true });
    this.halo = new UiSprite(this.face, skin.circle.frame);
    const sheenNode = new Node('cartoon-sheen');
    sheenNode.layer = Layers.Enum.UI_2D; sheenNode.parent = this.face;
    this.sheen = sheenNode.addComponent(Graphics);
    this.sheen.fillColor = col('#fff6d8a1');
    const plaque = new UiSprite(this.face, skin.btnPrimary.frame, { sliced: true });
    plaque.place(-55, -192, 110, 33);
    plaque.node.setPosition(-55, 192, 10);
    const copy = new UiSprite(this.face, skin.plate.frame, { sliced: true });
    copy.place(-54, 52, 108, 117);
    copy.node.setPosition(-54, -52, 6);
    this.art = new UiIcon(this.face, skin, assets, 180);
    for (let k = 0; k < 11; k++) this.sparks.push(new UiSprite(this.face, skin.spark.frame));
    new UiSprite(this.face, skin.circleBtn.frame).place(43, -175, 23, 23, .5, .5);
    this.medallion = new UiSprite(this.face, skin.spark.frame);
    this.medallion.place(43, -175, 17, 17, .5, .5);
    this.grade = new UiLabel(this.face, { size: 12, bold: true, align: 'center', sans: fonts.sans }); this.grade.place(0, 15);
    this.name = new UiLabel(this.face, { size: 17, color: '#302b43', bold: true, align: 'center', serif: fonts.serif, serifFlag: true, sans: fonts.sans });
    this.name.node.setPosition(-9, 175, 17);
    this.rank = new UiLabel(this.face, { size: 11, color: '#302b43', align: 'center', sans: fonts.sans }); this.rank.place(0, 37);
    for (let k = 0; k < 4; k++) {
      const l = new UiLabel(this.face, { size: 12, color: '#302b43', sans: fonts.sans });
      l.node.setPosition(-47, -(71 + k * 19), 8); this.desc.push(l);
    }
    new UiSprite(this.face, skin.spark.frame, { color: '#eec582' }).place(0, 182, 17, 17, .5, .5);
    this.btn = new HitArea(this.root, ui, 'boon' + i, { x: -w / 2, y: -h / 2, w, h }, choose);
  }
  deal(data: any) {
    this.data = data;
    this.root.active = !!data;
    this.face.active = false;
    this.btn.active = false;
    Tween.stopAllByTarget(this.motion);
    this.motion.deal = this.motion.pick = this.motion.sink = 0;
    if (!data) return;
    this.lens.x = this.lens.y = .5;
    this.body.s.spriteFrame = this.skin[data.fusionReady ? 'cardViolet' : data.element === 'gold' ? 'cardAmber' : 'cardJade'].frame;
    this.art.set(data.art, 108, '#ffffff');
    const jewel = data.fusionReady ? '#edbfff' : data.element === 'gold' ? '#ffcb68' : data.color;
    this.medallion.tint(jewel);
    this.grade.set(data.fusionReady ? '可合道' : data.element === 'gold' ? '通用玉简' : '职业玉简', '#302b43');
    this.rank.set(data.rank);
    this.desc.forEach((l, k) => l.set(data.lines[k] || ''));
    tween(this.motion).delay(this.i * .105).to(.54, { deal: 1 }, { easing: 'cubicOut' }).start();
  }
  select(done: () => void) {
    this.btn.active = false;
    tween(this.motion).to(.40, { pick: 1 }, { easing: 'quadOut' }).delay(.08).call(done).start();
  }
  dismiss() {
    this.btn.active = false;
    tween(this.motion).to(.40, { sink: 1 }, { easing: 'quadOut' }).start();
  }
  dispose() { Tween.stopAllByTarget(this.motion); }
  draw(time: number, centerY: number, locked: boolean, lowQuality: boolean,
    dt: number, pointer: { x: number; y: number } | null, sensor: { x: number; y: number } | null) {
    if (!this.data) return;
    const { deal, pick, sink } = this.motion;
    const sway = Math.sin(time * 1.65 + this.i * 1.9);
    if (deal >= .5 && !this.face.active) {
      this.face.active = true;
      this.name.set(this.data.name);
    }
    this.back.active = deal < .5;
    this.opacity.opacity = Math.round(255 * (1 - .84 * sink));
    this.root.setPosition(this.x + (1 - this.i) * pick * 14, -centerY + pick * 47 - sink * 63 - (1 - deal) * 34);
    const press = pointer && !locked ? .98 : 1;
    const snap = Math.sin(deal * Math.PI * 2) * .12;
    this.root.setScale((1 - snap + pick * .21 - sink * .07) * press, (.80 + deal * .20 + snap + pick * .17 - sink * .05) * press, 1);
    const clamp = (v: number) => Math.max(0, Math.min(1, v));
    const targetX = pointer ? clamp(.5 + (pointer.x - this.x) / M.BOON_CARD.width) :
      sensor?.x ?? .5 + .22 * Math.sin(time / 1.6 + this.i * 1.75);
    const targetY = pointer ? clamp(.5 + (pointer.y - centerY) / M.BOON_CARD.height) :
      sensor?.y ?? .5 + .18 * Math.cos(time / 2 + this.i * 1.75);
    const ease = 1 - Math.pow(.88, dt * 60);
    this.lens.x += (targetX - this.lens.x) * ease;
    this.lens.y += (targetY - this.lens.y) * ease;
    const dx = this.lens.x - .5, dy = this.lens.y - .5;
    const turn = deal < .5 ? -180 * deal : 180 * (1 - deal);
    this.surface.setRotationFromEuler(-dy * 32, turn + dx * 32, (1 - deal) * (this.i - 1) * 8);
    this.drawSheen(time, dx, dy, lowQuality);
    this.btn.active = !locked && deal >= .93;
    this.shadow.place(-sway * 6, 210 + pick * 40, 154 + pick * 14, 46, .5, .5);
    this.shadow.tint('#171528', .58 - pick * .34);
    this.well.place(-56, -158, 112, 159);
    this.well.node.setPosition(-56 - dx * 3, 158 + dy * 3, 2);
    this.halo.place(-66, -144, 132, 132);
    this.halo.node.setPosition(-66 - dx * 9, 144 + dy * 9, 4);
    const breakout = 0;
    this.art.node.setPosition(sway * 4 - dx * 16 + (1 - this.i) * 5 + breakout * .33,
      92 + breakout + dy * 16 + Math.cos(time * 1.6 + this.i) * 5 + pick * 12, 25);
    this.art.node.angle = sway * 3;
    this.halo.tint(this.data.color, .65);
    for (let k = 0; k < this.sparks.length; k++) {
      const f = (time * .83 + k / this.sparks.length) % 1;
      const a = f * Math.PI * 2;
      let x = Math.cos(a) * 60, y = -142 + Math.sin(a) * 77;
      if (this.data.element === 'thunder') { x = Math.sin(k * 3) * 63 + Math.sin(f * 18) * 10; y = -222 + f * 173; }
      else if (this.data.element === 'spear') { x = Math.cos(a) * (32 + f * 36); y = -48 - f * 173; }
      else if (this.data.element === 'sword') { x = Math.cos(a) * 67; y = -141 + Math.sin(a + .55) * 85; }
      const radius = 7 + pick * 141;
      if (pick) { x += Math.cos(k * .898) * radius; y += Math.sin(k * .898) * radius; }
      const side = 6 + (k % 3) * 3 + pick * 10;
      const spark = this.sparks[k];
      spark.node.active = !lowQuality || pick > 0 || k < 4;
      if (!spark.node.active) continue;
      const streak = pick ? 1 : this.data.element === 'sword' ? 2.45 : this.data.element === 'thunder' ? 1.75 : 1;
      spark.place(x - dx * 24, y + 42 - dy * 24, side * streak, side, .5, .5);
      spark.node.setPosition(x - dx * 24, -y - 42 + dy * 24, 36);
      spark.node.angle = this.data.element === 'sword' ? 90 - a * 180 / Math.PI : this.data.element === 'thunder' ? (k % 2 ? 63 : 126) : k * 13;
      spark.tint(pick ? '#ffe09b' : '#fff1cf', pick ? 1 - pick * .62 : f > .12 && f < .83 ? .94 : 0);
    }
  }

  private drawSheen(time: number, dx: number, dy: number, lowQuality: boolean) {
    this.sheen.clear();
    if (lowQuality || !this.face.active) return;
    const slope = .72, mid = (time * .68 + this.i * .17) % 1 * 347 - 175 + dy * 22 + dx * 27;
    const clip = (poly: number[][], edge: number, sign: number) => poly.flatMap((p, i) => {
      const q = poly[(i + 1) % poly.length];
      const a = (p[1] - p[0] * slope - edge) * sign, b = (q[1] - q[0] * slope - edge) * sign;
      const cross = a / (a - b);
      return [...(a >= 0 ? [p] : []), ...((a < 0) !== (b < 0) ?
        [[p[0] + (q[0] - p[0]) * cross, p[1] + (q[1] - p[1]) * cross]] : [])];
    });
    const poly = clip(clip([[-57, -40], [57, -40], [57, 156], [-57, 156]], mid - 11, 1), mid + 11, -1);
    if (!poly.length) return;
    this.sheen.moveTo(poly[0][0], poly[0][1]);
    for (const [x, y] of poly.slice(1)) this.sheen.lineTo(x, y);
    this.sheen.close(); this.sheen.fill();
  }
}

class BoonOverlay {
  root: Node; cards: BoonCard[] = []; banner: Node; bannerL: UiLabel;
  shade: UiShade;
  private content: Node;
  private pickBurst: UiSprite;
  private pickBurstStart = 0;
  private pickBurstSheet = 'vfxStarPop';
  private pickBurstX = 216;
  private offer: any = null;
  private selecting = false;
  constructor(p: Node, skin: UiSkin, fonts: any, private ui: any, private assets: any) {
    this.root = new Node('boonOverlay'); this.root.layer = Layers.Enum.UI_2D;
    this.root.addComponent(UITransform); this.root.parent = p; this.root.active = false;
    this.shade = new UiShade(this.root, skin, '#080a11d4');
    this.content = new Node('boon-stage'); this.content.layer = Layers.Enum.UI_2D;
    this.content.addComponent(UITransform); this.content.parent = this.root;
    new UiSprite(this.content, skin.btnPrimary.frame, { sliced: true }).place(74, 91, 284, 52);
    const t = new UiLabel(this.content, { size: 24, color: '#302b43', align: 'center', bold: true, serif: fonts.serif, serifFlag: true, sans: fonts.sans });
    t.place(216, 117); t.set('悟道 · 择一玉简');
    for (let i = 0; i < 3; i++)
      this.cards.push(new BoonCard(this.content, skin, fonts, ui, assets, M.BOON_CARD.firstX + i * M.BOON_CARD.stride, i, () => {
        if (this.selecting || !this.offer) return;
        const offer = this.offer;
        this.selecting = true;
        this.pickBurstStart = performance.now();
        this.pickBurstX = M.BOON_CARD.firstX + i * M.BOON_CARD.stride;
        this.pickBurstSheet = offer.choices?.[i]?.fusionReady ? 'vfxLevelUp' : 'vfxStarPop';
        this.cards[i].root.setSiblingIndex(this.content.children.length - 1);
        this.cards.forEach((card, k) => { if (k !== i) card.dismiss(); });
        this.cards[i].select(() => {});
        if (this.ui.game.boonOffer === offer) this.ui.game.chooseBoon(i);
      }));
    this.pickBurst = new UiSprite(this.content, skin.circle.frame, { color: '#ffe599' });
    this.pickBurst.place(216, M.BOON_CARD.centerY, 260, 260, 0.5, 0.5);
    this.pickBurst.node.active = false;
    this.banner = new Node('fusionBanner'); this.banner.layer = Layers.Enum.UI_2D;
    this.banner.addComponent(UITransform); this.banner.parent = p; this.banner.active = false;
    rectNode(this.banner, skin, 96, 210, 240, 44, '#fff8e7', '#b97522aa');
    this.bannerL = new UiLabel(this.banner, { size: 19, color: '#a65b1f', align: 'center', bold: true, sans: fonts.sans });
    this.bannerL.place(216, 232);
  }
  dispose() { this.cards.forEach(card => card.dispose()); }
  update(m: any, fm: any, time: number, dt: number, lowQuality: boolean, sensor: { x: number; y: number } | null) {
    this.root.active = !!m;
    if ((m?.offer || null) !== this.offer) {
      this.offer = m?.offer || null;
      this.selecting = false;
      this.pickBurstStart = 0;
      this.pickBurst.node.active = false;
      this.cards.forEach((card, i) => { card.root.setSiblingIndex(2 + i); card.deal(m?.choices[i]); });
    }
    if (m) {
      const h = this.ui.viewportHeight;
      this.content.setPosition(0, -(h - 800) / 2);
      const touch = this.ui.boonTouch;
      this.cards.forEach((card, i) => card.draw(time, M.BOON_CARD.centerY, this.selecting, lowQuality, dt,
        touch?.offer === this.offer && touch.card === 'boon' + i ?
          { x: touch.x, y: touch.y - (h - 800) / 2 } : null, sensor));
      if (this.pickBurstStart > 0) {
        const bt = (performance.now() - this.pickBurstStart) / 480;
        const sheet = this.assets?.[this.pickBurstSheet];
        if (bt >= 0 && bt < 1 && sheet?.width) {
          const maxF = this.pickBurstSheet === 'vfxLevelUp' ? 44 : 63;
          const idx = Math.min(maxF, Math.floor(bt * (maxF + 1)));
          const cell = sheet.width / 8;
          this.pickBurst.s.spriteFrame = frameFor(sheet, (idx % 8) * cell, Math.floor(idx / 8) * cell, cell, cell);
          this.pickBurst.node.setSiblingIndex(this.content.children.length - 1);
          this.pickBurst.place(this.pickBurstX, M.BOON_CARD.centerY, 280, 280, 0.5, 0.5);
          this.pickBurst.tint(this.pickBurstSheet === 'vfxLevelUp' ? '#f4c6ff' : '#ffe89c', Math.min(1, (1 - bt) * 1.4));
          this.pickBurst.node.active = true;
        } else {
          this.pickBurst.node.active = false;
          this.pickBurstStart = 0;
        }
      }
    }
    this.banner.active = !!fm;
    if (fm) this.bannerL.set(fm.text, '#a65b1f', fm.alpha);
  }
}

// 「无双」 ornate Xianxia ultimate medallion button: rotating sunburst halo +
// animated aura ring + dark jade/gold medallion + radial charge ring + pulse wave.
class UnleashButton {
  root: Node; sunburst: UiSprite; aura: UiSprite; parry: UiSprite; flame: UiSprite | null;
  fill: Sprite; core: UiSprite; rim: UiSprite;
  label: UiLabel; shadow: UiLabel; sub: UiLabel; hit: HitArea;
  constructor(p: Node, skin: UiSkin, fonts: any, ui: any, private assets: any, x: number, y: number) {
    this.root = new Node('unleashBtn'); this.root.layer = Layers.Enum.UI_2D;
    this.root.addComponent(UITransform); this.root.parent = p; this.root.active = false;
    this.root.setPosition(x + 38, -y - 38);
    // Outer rotating sunburst halo (full charge / active)
    this.sunburst = new UiSprite(this.root, skin.circle.frame, { color: '#ffd966' });
    this.sunburst.place(0, 0, 118, 118, 0.5, 0.5); this.sunburst.node.active = false;
    // Animated spirit aura flame behind the medallion
    this.aura = new UiSprite(this.root, skin.circle.frame, { color: '#ffcb52' });
    this.aura.place(0, 0, 102, 102, 0.5, 0.5); this.aura.node.active = false;
    this.flame = skin.hudFlame ? new UiSprite(this.root, skin.hudFlame.frame) : null;
    if (this.flame) { this.flame.place(0, 6, 104, 118, 0.5, 0.5); this.flame.node.active = false; }
    // Dark ornate outer backing ring
    const outer = new UiSprite(this.root, skin.circle.frame, { color: '#261a14ee' });
    outer.place(0, 0, 78, 78, 0.5, 0.5);
    // Radial charge progress ring (bold outer gauge)
    const fn = new Node('unleashFill'); fn.layer = Layers.Enum.UI_2D;
    const ut = fn.addComponent(UITransform);
    ut.setContentSize(76, 76); ut.setAnchorPoint(0.5, 0.5);
    fn.setPosition(0, 0, 0); fn.parent = this.root;
    this.fill = fn.addComponent(Sprite);
    this.fill.spriteFrame = skin.ring.frame;
    this.fill.type = Sprite.Type.FILLED;
    this.fill.fillType = Sprite.FillType.RADIAL;
    this.fill.fillStart = 0.25;
    this.fill.fillRange = 0;
    this.fill.color = col('#f5c142');
    // Inner jade/gold medallion disc + decorative gold rim
    this.core = new UiSprite(this.root, skin.circle.frame, { color: '#2f241e' });
    this.core.place(0, 0, 62, 62, 0.5, 0.5);
    this.rim = new UiSprite(this.root, skin.circleLine.frame, { color: '#e5b84b' });
    this.rim.place(0, 0, 64, 64, 0.5, 0.5);
    const innerRim = new UiSprite(this.root, skin.circleLine.frame, { color: '#fff0be88' });
    innerRim.place(0, 0, 56, 56, 0.5, 0.5);
    // Ready pulse ring wave
    this.parry = new UiSprite(this.root, skin.circle.frame, { color: '#fff3ba' });
    this.parry.place(0, 0, 96, 96, 0.5, 0.5); this.parry.node.active = false;
    // Center typography: bold "无双" + live percentage / 可释 / countdown
    this.shadow = new UiLabel(this.root, { size: 17, bold: true, align: 'center', color: '#1b0f08', serif: fonts.serif, serifFlag: true, sans: fonts.sans, onDark: true });
    this.shadow.place(1, -5); this.shadow.set('无双');
    this.label = new UiLabel(this.root, { size: 17, bold: true, align: 'center', serif: fonts.serif, serifFlag: true, sans: fonts.sans, onDark: true });
    this.label.place(0, -6); this.label.set('无双');
    this.sub = new UiLabel(this.root, { size: 11, bold: true, align: 'center', sans: fonts.sans, onDark: true });
    this.sub.place(0, 14); this.sub.set('0%');
    this.hit = new HitArea(this.root, ui, 'unleash', { x: -40, y: -40, w: 80, h: 80 }, () => {});
  }
  update(m: any, t: number) {
    this.root.active = !!m;
    this.hit.active = !!m;
    if (!m) return;
    let s = 1, txt = '#f2deb6', subTxt = `${Math.floor(m.ratio * 100)}%`, subCol = '#cbb082';
    const sunImg = this.assets?.vfxSunburst;
    const auraImg = this.assets?.vfxAura;
    const parryImg = this.assets?.vfxParry;
    if (m.activeRemain > 0) {
      this.fill.fillRange = Math.min(1, m.activeRemain / (m.activeTotal || 1));
      this.fill.color = col(m.color);
      this.core.tint('#3b2214');
      this.rim.tint(m.color);
      txt = '#fff8dc';
      subTxt = `${m.activeRemain.toFixed(1)}s`;
      subCol = '#ffe38a';
      s = 1.04 + 0.04 * Math.sin(t * 10);
      if (sunImg?.width) {
        const idx = Math.floor(((t * 0.7) % 1) * 64), cell = sunImg.width / 8;
        this.sunburst.s.spriteFrame = frameFor(sunImg, (idx % 8) * cell, Math.floor(idx / 8) * cell, cell, cell);
        this.sunburst.node.angle = -(t * 55) % 360;
        this.sunburst.tint(m.color, 0.72);
        this.sunburst.node.active = true;
      } else this.sunburst.node.active = false;
      if (auraImg?.width) {
        const idx = Math.floor(((t * 0.9) % 1) * 64), cell = auraImg.width / 8;
        this.aura.s.spriteFrame = frameFor(auraImg, (idx % 8) * cell, Math.floor(idx / 8) * cell, cell, cell);
        this.aura.tint(m.color, 0.85);
        this.aura.node.active = true;
      } else this.aura.node.active = false;
      this.parry.node.active = false;
    } else if (m.ready) {
      this.fill.fillRange = 1;
      this.fill.color = col('#ffd447');
      this.core.tint('#5c3012');
      this.rim.tint('#ffe37d');
      txt = '#fff9df';
      subTxt = '可释放';
      subCol = '#ffe26a';
      s = 1.05 + 0.07 * Math.sin(t * 7);
      if (sunImg?.width) {
        const idx = Math.floor(((t * 0.55) % 1) * 64), cell = sunImg.width / 8;
        this.sunburst.s.spriteFrame = frameFor(sunImg, (idx % 8) * cell, Math.floor(idx / 8) * cell, cell, cell);
        this.sunburst.node.angle = -(t * 36) % 360;
        this.sunburst.tint('#ffd65c', 0.68 + 0.2 * Math.sin(t * 6));
        this.sunburst.node.active = true;
      } else this.sunburst.node.active = false;
      if (auraImg?.width) {
        const idx = Math.floor(((t * 0.75) % 1) * 64), cell = auraImg.width / 8;
        this.aura.s.spriteFrame = frameFor(auraImg, (idx % 8) * cell, Math.floor(idx / 8) * cell, cell, cell);
        this.aura.tint('#ffbe3b', 0.85);
        this.aura.node.active = true;
      } else this.aura.node.active = false;
      if (parryImg?.width) {
        const cyc = (t * 0.9) % 1;
        const idx = Math.min(17, Math.floor(cyc * 18)), cell = parryImg.width / 8;
        this.parry.s.spriteFrame = frameFor(parryImg, (idx % 8) * cell, Math.floor(idx / 8) * cell, cell, cell);
        this.parry.tint('#fff0a8', (1 - cyc) * 0.8);
        this.parry.node.active = true;
      } else this.parry.node.active = false;
    } else {
      this.fill.fillRange = m.ratio;
      this.fill.color = col(m.ratio > 0.7 ? '#f4c244' : '#c6993d');
      this.core.tint('#2a2320');
      this.rim.tint('#b89248');
      this.sunburst.node.active = false;
      this.parry.node.active = false;
      if (m.ratio >= 0.65 && auraImg?.width) {
        const idx = Math.floor(((t * 0.45) % 1) * 64), cell = auraImg.width / 8;
        this.aura.s.spriteFrame = frameFor(auraImg, (idx % 8) * cell, Math.floor(idx / 8) * cell, cell, cell);
        this.aura.tint('#e5b44c', (m.ratio - 0.65) * 1.4);
        this.aura.node.active = true;
      } else this.aura.node.active = false;
    }
    if (this.flame) {
      const on = m.activeRemain > 0 || m.ready;
      this.flame.node.active = on;
      if (on) this.flame.tint('#ffffff', 0.85 + 0.15 * Math.sin(t * 8));
    }
    this.root.setScale(s, s, 1);
    this.shadow.set('无双');
    this.label.set('无双', txt);
    this.sub.set(subTxt, subCol);
    this.hit.action = m.tap;
  }
}

class PausedOverlay {
  root: Node; resume: UiButton; bag: UiButton; home: UiButton;
  shade: UiShade;
  constructor(p: Node, skin: UiSkin, fonts: any) {
    this.root = new Node('paused'); this.root.layer = Layers.Enum.UI_2D;
    this.root.addComponent(UITransform); this.root.parent = p; this.root.active = false;
    this.shade = new UiShade(this.root, skin, '#152523bf');
    plate(this.root, skin, 40, 256, 352, 283);
    modalPlaque(this.root, skin, 276, 242);
    const t = new UiLabel(this.root, { size: 26, color: '#fff4d6', align: 'center', bold: true, serif: fonts.serif, serifFlag: true, sans: fonts.sans, onDark: true }); t.place(216, 302); t.set('暂歇片刻');
    const s = new UiLabel(this.root, { size: 12, color: '#6a523b', align: 'center', sans: fonts.sans }); s.place(216, 344); s.set('战斗已暂停，进度已保存');
    this.resume = new UiButton(this.root, skin, fonts, 'resume', { x: 75, y: 384, w: 282, h: 43 });
    this.bag = new UiButton(this.root, skin, fonts, 'pauseBag', { x: 75, y: 449, w: 134, h: 34 });
    this.home = new UiButton(this.root, skin, fonts, 'pauseHome', { x: 224, y: 449, w: 133, h: 34 });
  }
  update(m: any, skin: UiSkin) {
    this.root.active = !!m;
    if (!m) return;
    this.resume.set({ label: '继续历练', kind: 'primary', skin: skin }); (this.resume as any).handler = m.onResume;
    this.bag.set({ label: '整理行囊', kind: 'secondary', skin: skin }); (this.bag as any).handler = m.onBag;
    this.home.set({ label: '返回标题', kind: 'secondary', skin: skin }); (this.home as any).handler = m.onHome;
  }
}

// Settlement card. Victory: 1-3 stars with per-condition ticks, run loot and
// stage rewards. Defeat (timeout / downed): kept-loot note, the single best
// power step with a direct button, then the remaining gainful steps.
class ResultScreen {
  root: Node; chipL: UiLabel; chipBg: Node; title: UiLabel; region: UiLabel; stats: UiLabel[] = [];
  stars: UiLabel[] = []; starConds: UiLabel[] = []; bestL: UiLabel;
  lootIcons: { bg: Node; icon: UiIcon; name: UiLabel; glow: UiSprite }[] = [];
  next: UiButton; again: UiButton; camp: UiButton;
  best: UiButton; bestDetail: UiLabel; alts: UiButton[] = [];
  retry: UiButton; bag: UiButton; deadCamp: UiButton;
  shade: UiShade;
  private sunburst: UiSprite; private plaqueNode: Node | null = null;
  private shownAt = -1; private wasActive = false;
  constructor(p: Node, skin: UiSkin, fonts: any, private assets: any) {
    this.root = new Node('result'); this.root.layer = Layers.Enum.UI_2D;
    this.root.addComponent(UITransform); this.root.parent = p; this.root.active = false;
    // Lighter shade so the cleared battlefield stays visible behind the scroll.
    this.shade = new UiShade(this.root, skin, '#15252380');
    plate(this.root, skin, 23, 154, 386, 499);
    // Sun rays sit above the scroll, behind the title plaque.
    this.sunburst = new UiSprite(this.root, skin.circle.frame, { color: '#ffd978' });
    this.sunburst.place(216, 232, 300, 300, 0.5, 0.5);
    this.sunburst.node.active = false;
    this.chipBg = rectNode(this.root, skin, 155, 178, 122, 23, '#fbf4e4', '#c7a05e99', true);
    this.chipL = new UiLabel(this.chipBg, { size: 11, color: '#9b5114', align: 'center', bold: true, sans: fonts.sans }); this.chipL.place(61, 11.5);
    this.chipBg.active = false;
    const before = this.root.children.length;
    modalPlaque(this.root, skin, 214, 282);
    this.plaqueNode = this.root.children[before] || null;
    this.title = new UiLabel(this.root, { size: 30, color: '#fff4d6', align: 'center', bold: true, serif: fonts.serif, serifFlag: true, sans: fonts.sans, onDark: true }); this.title.place(216, 240);
    this.region = new UiLabel(this.root, { size: 14, color: '#6a523b', align: 'center', sans: fonts.sans }); this.region.place(216, 283);
    for (let i = 0; i < 3; i++) {
      const st = new UiLabel(this.root, { size: 34, bold: true, align: 'center', sans: fonts.sans }); st.place(156 + i * 60, 318); st.node.active = false;
      const c = new UiLabel(this.root, { size: 11, align: 'center', sans: fonts.sans }); c.place(156 + i * 60, 345); c.node.active = false;
      this.stars.push(st); this.starConds.push(c);
    }
    this.bestL = new UiLabel(this.root, { size: 11, bold: true, color: '#c8381f', align: 'center', sans: fonts.sans }); this.bestL.place(216, 298); this.bestL.node.active = false;
    // Loot: four 86x62 cells, 34px icon over an 11px name.
    for (let i = 0; i < 4; i++) {
      const x = 39 + i * 90;
      const bg = rectNode(this.root, skin, x, 402, 86, 62, '#fbf5e8cc', '#c7a05e99', true);
      const glow = new UiSprite(bg, skin.circle.frame); glow.place(43 - 30, 23 - 30, 60, 60);
      if (skin.hudSlot) {
        (bg.children[0] as any).active = (bg.children[1] as any).active = false;
        new UiSprite(bg, skin.hudSlot.frame, { sliced: true }).place(0, 0, 86, 62);
        glow.node.setSiblingIndex(bg.children.length - 1);
      }
      const icon = new UiIcon(bg, skin, assets, 34); icon.node.setPosition(43, -23);
      const name = new UiLabel(bg, { size: 11, align: 'center', sans: fonts.sans }); name.place(43, 50);
      bg.active = false; this.lootIcons.push({ bg, icon, name, glow });
    }
    for (let i = 0; i < 7; i++) { const l = new UiLabel(this.root, { align: 'center', sans: fonts.sans }); l.node.active = false; this.stats.push(l); }
    this.next = new UiButton(this.root, skin, fonts, 'nextStage', { x: 49, y: 490, w: 334, h: 48 });
    this.again = new UiButton(this.root, skin, fonts, 'stageAgain', { x: 49, y: 552, w: 161, h: 40 });
    this.camp = new UiButton(this.root, skin, fonts, 'campAfterWin', { x: 224, y: 552, w: 159, h: 40 });
    this.best = new UiButton(this.root, skin, fonts, 'bestStep', { x: 51, y: 374, w: 330, h: 42 });
    this.bestDetail = new UiLabel(this.root, { size: 11, color: '#6a523b', align: 'center', sans: fonts.sans }); this.bestDetail.place(216, 428);
    for (let i = 0; i < 3; i++)
      this.alts.push(new UiButton(this.root, skin, fonts, `recoverAlt${i}`, { x: 51 + i * 112, y: 443, w: 106, h: 32 }));
    this.retry = new UiButton(this.root, skin, fonts, 'retryStage', { x: 51, y: 490, w: 330, h: 44 });
    this.bag = new UiButton(this.root, skin, fonts, 'deadBag', { x: 51, y: 550, w: 157, h: 37 });
    this.deadCamp = new UiButton(this.root, skin, fonts, 'deadCamp', { x: 223, y: 550, w: 158, h: 37 });
  }
  update(m: any, skin: UiSkin, visualTime = 0) {
    this.root.active = !!m && !m.trial;
    if (!this.root.active) { this.wasActive = false; return; }
    if (!this.wasActive) { this.wasActive = true; this.shownAt = visualTime; }
    // Entrance timeline (seconds since shown): plaque drops in, stars pop one by
    // one, numbers count up, loot cells flip in.
    const t = Math.max(0, visualTime - this.shownAt);
    const pop = (start: number, dur = 0.28) => {
      const k = Math.min(1, Math.max(0, (t - start) / dur));
      return k <= 0 ? 0 : k < 0.6 ? (k / 0.6) * 1.25 : 1.25 - (k - 0.6) / 0.4 * 0.25;
    };
    const roll = (text: string, start: number) => {
      const k = Math.min(1, Math.max(0, (t - start) / 0.8));
      return k >= 1 ? text : String(text || '').replace(/\d+/g, (n) => String(Math.round(Number(n) * k)));
    };
    if (this.plaqueNode) { const s = Math.min(1, pop(0, 0.32) || 0.01); this.plaqueNode.setScale(s, s, 1); }
    this.title.node.setScale(Math.max(0.01, pop(0.05, 0.32)), Math.max(0.01, pop(0.05, 0.32)), 1);
    const sunImg = this.assets?.vfxSunburst;
    if (m.won && sunImg?.width) {
      const idx = Math.floor(((visualTime * 0.45) % 1) * 64);
      const cell = sunImg.width / 8;
      this.sunburst.s.spriteFrame = frameFor(sunImg, (idx % 8) * cell, Math.floor(idx / 8) * cell, cell, cell);
      this.sunburst.node.angle = -(visualTime * 18) % 360;
      this.sunburst.tint('#ffd97a', 0.7 * Math.min(1, t / 0.5));
      this.sunburst.node.active = true;
    } else this.sunburst.node.active = false;
    this.chipL.set(m.won ? '六 境 历 练' : '道 途 尚 长');
    this.title.set(m.won ? '此关已清' : m.title, m.won ? '#ffe9a4' : '#fff4d6', 1, true);
    this.region.set(m.region);
    // Stars + condition ticks (victory only).
    this.stars.forEach((st, i) => {
      st.node.active = m.won; this.starConds[i].node.active = m.won;
      if (!m.won) return;
      const lit = i < m.stars;
      st.set(lit ? '★' : '☆', lit ? '#e0a02a' : '#b9a68a');
      const sc = lit ? Math.max(0.01, pop(0.35 + i * 0.25)) : Math.min(1, t / 0.35);
      st.node.setScale(sc, sc, 1);
      const ok = !!m.starFlags?.[i];
      this.starConds[i].set(`${ok ? '◆' : '◇'} ${m.starLabels[i]}`, ok ? '#456e46' : '#9a8670');
    });
    this.bestL.node.active = !!(m.won && m.newBest);
    if (m.won && m.newBest) this.bestL.set('新纪录');
    // Run loot items (both outcomes when the engine reports them).
    const loot = m.lootSummary;
    const items = loot?.items || [];
    this.lootIcons.forEach((t, i) => {
      const it = items[i];
      t.bg.active = !!it && m.won;
      if (!it || !m.won) return;
      const flip = pop(1.3 + i * 0.12, 0.3);
      t.bg.setScale(Math.max(0.01, flip), 1, 1);
      (t.bg.children[0] as any).getComponent(Sprite).color = col(it.color + '24');
      (t.bg.children[1] as any).getComponent(Sprite).color = col(it.color + 'aa');
      t.glow.tint(it.color, 0.42 + 0.12 * Math.sin(visualTime * 3 + i));
      t.icon.set(it.slot, 34, it.color, it.tier);
      t.name.set(it.name, skin.hudSlot ? it.color : '#2e231c', 1, !!skin.hudSlot);
    });
    const lines: [string, number, number, string, number?][] = m.won ? [
      [roll(m.time, 0.9), 216, 366, '#2e231c', 13],
      [roll(loot ? loot.text : m.loot, 1.0), 216, 388, '#2e231c', 16],
      [items.length ? '' : m.xp, 216, 430, '#6a523b', 12],
      [loot?.salvage || m.bonus || '', 216, 476, '#9b5114', 11],
      [`掉落已自动收入行囊${loot?.more ? ` · 另有 ${loot.more} 件` : ''}`, 216, 612, '#6a523b', 11],
    ] : [
      [m.reasonText, 216, 314, '#2e231c', 13],
      [m.keptText, 216, 336, '#6a523b', 12],
      [m.powerNote, 216, 356, m.under ? '#b53b24' : '#9b5114', 12],
    ];
    this.stats.forEach((l, i) => {
      const t = lines[i];
      l.node.active = !!t?.[0];
      if (t?.[0]) { l.setSize(t[4] || 13); l.place(t[1], t[2]); l.set(t[0], t[3]); }
    });
    const show = (b: UiButton, on: boolean) => { b.setActive(on); };
    show(this.next, m.won); show(this.again, m.won); show(this.camp, m.won);
    show(this.best, !m.won); this.bestDetail.node.active = !m.won;
    show(this.retry, !m.won); show(this.bag, !m.won); show(this.deadCamp, !m.won);
    this.alts.forEach((b, i) => b.setActive(!m.won && !!m.alternatives?.[i]));
    if (m.won) {
      this.next.set({ label: m.nextLabel, kind: 'primary', skin: skin }); (this.next as any).handler = m.onNext;
      this.again.set({ label: m.againLabel, kind: 'secondary', skin: skin }); (this.again as any).handler = m.onAgain;
      this.camp.set({ label: '返回历练', kind: 'secondary', skin: skin }); (this.camp as any).handler = m.onCamp;
    } else {
      const b = m.bestStep;
      this.best.set({ label: b.label, kind: b.disabled ? 'secondary' : 'selected', disabled: b.disabled, upgrade: !b.disabled, skin: skin });
      (this.best as any).handler = b.tap; this.bestDetail.set(b.detail);
      (m.alternatives || []).forEach((a: any, i: number) => {
        if (!this.alts[i]) return;
        this.alts[i].set({ label: `${a.name} +${a.gain}`, kind: 'secondary', upgrade: true, skin: skin });
        (this.alts[i] as any).handler = a.tap;
      });
      this.retry.set({ label: '整装重试', kind: 'primary', skin: skin }); (this.retry as any).handler = m.onRetry;
      this.bag.set({ label: '检查装备', kind: 'secondary', skin: skin }); (this.bag as any).handler = m.onBag;
      this.deadCamp.set({ label: '返回历练', kind: 'secondary', skin: skin }); (this.deadCamp as any).handler = m.onCamp;
    }
  }
}

class TrialResult {
  root: Node; title: UiLabel; name: UiLabel; stat: UiLabel; notes: UiLabel[] = [];
  again: UiButton; book: UiButton; camp: UiButton;
  shade: UiShade;
  private sunburst: UiSprite;
  constructor(p: Node, skin: UiSkin, fonts: any, private assets: any) {
    this.root = new Node('trial'); this.root.layer = Layers.Enum.UI_2D;
    this.root.addComponent(UITransform); this.root.parent = p; this.root.active = false;
    this.shade = new UiShade(this.root, skin, '#152523bf');
    this.sunburst = new UiSprite(this.root, skin.circle.frame, { color: '#ffd978' });
    this.sunburst.place(216, 224, 340, 340, 0.5, 0.5);
    this.sunburst.node.active = false;
    plate(this.root, skin, 23, 154, 386, 499);
    modalPlaque(this.root, skin, 203, 282);
    this.title = new UiLabel(this.root, { size: 30, color: '#fff4d6', align: 'center', bold: true, serif: fonts.serif, serifFlag: true, sans: fonts.sans, onDark: true }); this.title.place(216, 229);
    this.name = new UiLabel(this.root, { size: 17, align: 'center', bold: true, sans: fonts.sans }); this.name.place(216, 280);
    this.stat = new UiLabel(this.root, { size: 13, color: '#6a523b', align: 'center', sans: fonts.sans }); this.stat.place(216, 322);
    for (let i = 0; i < 4; i++) { const l = new UiLabel(this.root, { size: 13, color: '#9b5114', sans: fonts.sans }); l.place(48, 370 + i * 26); l.node.active = false; this.notes.push(l); }
    this.again = new UiButton(this.root, skin, fonts, 'trialAgain', { x: 49, y: 492, w: 334, h: 41 });
    this.book = new UiButton(this.root, skin, fonts, 'trialBook', { x: 49, y: 552, w: 161, h: 38 });
    this.camp = new UiButton(this.root, skin, fonts, 'trialCamp', { x: 224, y: 552, w: 159, h: 38 });
  }
  update(m: any, skin: UiSkin, visualTime = 0) {
    this.root.active = !!m?.trial;
    if (!m?.trial) return;
    const t = m.trial;
    const sunImg = this.assets?.vfxSunburst;
    if (t.won && sunImg?.width) {
      const idx = Math.floor(((visualTime * 0.45) % 1) * 64);
      const cell = sunImg.width / 8;
      this.sunburst.s.spriteFrame = frameFor(sunImg, (idx % 8) * cell, Math.floor(idx / 8) * cell, cell, cell);
      this.sunburst.node.angle = -(visualTime * 18) % 360;
      this.sunburst.tint('#ffd97a', 0.55);
      this.sunburst.node.active = true;
    } else this.sunburst.node.active = false;
    this.title.set(t.won ? '试炼已清' : '暂歇再试', t.won ? '#ffe9a4' : '#fff4d6', 1, true);
    this.name.set(t.name, '#2e231c'); this.stat.set(t.stat);
    this.notes.forEach((l, i) => { l.node.active = i < t.note.length; if (i < t.note.length) l.set(t.note[i]); });
    this.again.set({ label: t.againLabel, kind: 'primary', disabled: t.againDisabled, skin: skin }); (this.again as any).handler = t.onAgain;
    this.book.set({ label: '返回试炼录', kind: 'secondary', skin: skin }); (this.book as any).handler = t.onBook;
    this.camp.set({ label: '返回历练', kind: 'secondary', skin: skin }); (this.camp as any).handler = t.onCamp;
  }
}

export class BattleHud {
  readonly node: Node;
  enabled = true; // probe gate: false pins the HUD hidden
  private shade: UiSprite; portrait: PortraitCard; objective: ObjectiveCard;
  private boss: BossBar;
  private mapBtn: UiSprite; mapHit: HitArea; mapLabel: UiLabel; pause: UiButton; pauseTagNode: Node; pauseLabel: UiLabel;
  private dock: DockW;
  private quick: { root: Node; iconBg: Node; icon: UiIcon; text: UiLabel; sub: UiLabel; btn: UiButton };
  private notices: NoticeStack; confirm: ConfirmDialog; paused: PausedOverlay;
  private boons: BoonOverlay; private unleash: UnleashButton;
  private result: ResultScreen; trial: TrialResult;
  private intro: Node; private introName: UiLabel; private introSub: UiLabel;
  constructor(parent: Node, private assets: any, private fonts: { sans: Font | null; serif: Font | null },
    private ui: any, private textures: any, public skin?: UiSkin) {
    this.skin = skin || createUiSkin(assets);
    UiButton.registry = ui;
    this.node = new Node('battle-hud'); this.node.layer = Layers.Enum.UI_2D;
    this.node.addComponent(UITransform); this.node.parent = parent;
    const p = this.node;
    this.shade = new UiSprite(p, this.skin.solid.frame, { color: '#173c3818' }); this.shade.place(0, 0, W, 16);
    this.portrait = new PortraitCard(p, this.skin, fonts, assets);
    (this.portrait as any).framesMod = null;
    this.objective = new ObjectiveCard(p, this.skin, fonts, ui);
    this.boss = new BossBar(p, this.skin, fonts);
    // Map button: circular jade-gold medallion + painted map icon + frosted silk-gold tag.
    this.mapRoot = new Node('mapbtn'); this.mapRoot.layer = Layers.Enum.UI_2D;
    this.mapRoot.addComponent(UITransform); this.mapRoot.parent = p;
    this.mapBtn = new UiSprite(this.mapRoot, this.skin.circleBtn.frame); this.mapBtn.place(298, 98, 46, 46);
    this.mapIcon = new UiIcon(this.mapRoot, this.skin, assets, 26); this.mapIcon.node.setPosition(321, -121);
    this.mapIcon.set('map', 26, '#ffffff', null);
    const mapTag = new UiSprite(this.mapRoot, this.skin.resPill.frame, { sliced: true }); mapTag.place(302, 144, 38, 16);
    this.mapLabel = new UiLabel(this.mapRoot, { size: 11, color: '#fff4d6', align: 'center', bold: true, sans: fonts.sans, onDark: true });
    this.mapLabel.place(321, 152); this.mapLabel.set('行记', '#fff4d6', 1, true);
    this.mapHit = new HitArea(this.mapRoot, ui, 'minimap', { x: 295, y: 95, w: 52, h: 68 }, () => ui.open('story'));
    this.pause = new UiButton(p, this.skin, fonts, 'pause', { x: 358, y: 98, w: 46, h: 46 });
    const pauseTag = new Node('pauseTag'); pauseTag.layer = Layers.Enum.UI_2D; pauseTag.addComponent(UITransform); pauseTag.parent = p;
    const pausePill = new UiSprite(pauseTag, this.skin.resPill.frame, { sliced: true }); pausePill.place(362, 144, 38, 16);
    this.pauseTagNode = pauseTag;
    this.pauseLabel = new UiLabel(pauseTag, { size: 11, color: '#fff4d6', align: 'center', bold: true, sans: fonts.sans, onDark: true });
    this.pauseLabel.place(381, 152); this.pauseLabel.set('暂停', '#fff4d6', 1, true);
    this.dock = new DockW(p, this.skin, fonts, ui, assets);
    const qr = new Node('quick'); qr.layer = Layers.Enum.UI_2D; qr.addComponent(UITransform); qr.parent = p;
    const qp = new UiSprite(qr, this.skin.plate.frame, { sliced: true }); qp.place(38, 0, 356, 52);
    const qib = rectNode(qr, this.skin, 46, 6, 40, 40, '#f4e7cb', '#7a5c3a', true);
    const qi = new UiIcon(qib, this.skin, assets, 34); qi.node.setPosition(20, -20);
    const qt = new UiLabel(qr, { size: 13, bold: true, sans: fonts.sans }); qt.place(94, 17);
    const qs = new UiLabel(qr, { size: 11, color: '#6b533b', sans: fonts.sans }); qs.place(94, 36);
    const qb = new UiButton(qr, this.skin, fonts, 'quickEquip', { x: 276, y: 7, w: 110, h: 38 });
    this.quick = { root: qr, iconBg: qib, icon: qi, text: qt, sub: qs, btn: qb };
    this.notices = new NoticeStack(p, this.skin, fonts);
    this.unleash = new UnleashButton(p, this.skin, fonts, ui, assets, 340,
      (ui.viewportHeight || 800) - 72 - 182);
    this.paused = new PausedOverlay(p, this.skin, fonts);
    this.result = new ResultScreen(p, this.skin, fonts, assets);
    this.trial = new TrialResult(p, this.skin, fonts, assets);
    this.boons = new BoonOverlay(p, this.skin, fonts, ui, assets);
    this.intro = new Node('bossIntro'); this.intro.layer = Layers.Enum.UI_2D;
    this.intro.addComponent(UITransform); this.intro.parent = p; this.intro.active = false;
    jadePlaque(this.intro, this.skin, 56, 262, 320, 74, '#fffffff2');
    this.introSub = new UiLabel(this.intro, { size: 11, color: '#ffd9a8', align: 'center', bold: true, sans: fonts.sans, onDark: true }); this.introSub.place(216, 280);
    this.introName = new UiLabel(this.intro, { size: 26, color: '#fff4d6', align: 'center', bold: true, serif: fonts.serif, serifFlag: true, sans: fonts.sans, onDark: true }); this.introName.place(216, 309);
    this.confirm = new ConfirmDialog(p, this.skin, fonts);
  }
  private mapIcon: UiIcon; private mapRoot: Node;
  dispose() { this.boons.dispose(); }
  update(dt: number, lowQuality: boolean, sensor: { x: number; y: number } | null) {
    if (!this.enabled) { this.node.active = false; return; }
    const g = this.ui.game, ui = this.ui;
    const native = ((g.mode === 'playing' && !g.inCamp) || g.mode === 'victory' || g.mode === 'dead') && !ui.panel;
    this.node.active = native;
    if (!native) return;
    const hudOn = g.mode === 'playing' && !g.paused;
    this.shade.node.active = hudOn;
    (this.portrait as any).root.active = hudOn;
    this.objective.root.active = hudOn;
    this.mapRoot.active = hudOn;
    this.pause.setActive(hudOn);
    this.pauseTagNode.active = hudOn;
    this.boss.root.active = false;
    this.quick.root.active = false;
    if (hudOn) {
      this.portrait.update(M.hudModel(g));
      const om = M.objectiveModel(g, ui);
      this.objective.update(om);
      this.boss.update(om.boss || null);
      this.mapIcon.set('map', 28, '#ffffff', null);
      this.pause.set({ label: '❚❚', kind: 'circle', skin: this.skin }); (this.pause as any).handler = () => g.pause();
      const qm = M.quickEquipModel(g, ui);
      this.quick.root.active = !!qm;
      if (qm) {
        this.quick.root.setPosition(0, -qm.y, 0);
        (this.quick.iconBg.children[0] as any).getComponent(Sprite).color = col(qm.color + '28');
        (this.quick.iconBg.children[1] as any).getComponent(Sprite).color = col(qm.color + 'cc');
        this.quick.icon.set(qm.slot || 'robe', 34, qm.color, qm.tier ?? null);
        this.quick.text.set(qm.name, '#2d2118');
        this.quick.sub.set(qm.sub || '', qm.color);
        this.quick.btn.set({ label: qm.label, kind: 'primary', upgrade: true, skin: this.skin });
        (this.quick.btn as any).handler = qm.tap;
      }
    }
    this.unleash.update(hudOn ? M.unleashModel(g, ui) : null, g.visualTime);
    const bi = hudOn && !g.boonOffer ? M.bossIntroModel(g) : null;
    this.intro.active = !!bi;
    if (bi) { this.introSub.set(bi.sub, '#ffd9a8', bi.alpha, true); this.introName.set(bi.name, '#fff4d6', bi.alpha, true); }
    this.dock.root.active = hudOn;
    this.dock.update(M.dockModel(g, ui), this.skin);
    // Overlays.
    this.paused.update(g.mode === 'playing' && g.paused ? M.pausedModel(g, ui) : null, this.skin);
    this.result.update((g.mode === 'victory' || g.mode === 'dead') ? M.resultModel(g, ui) : null, this.skin, g.visualTime);
    this.trial.update((g.mode === 'victory' || g.mode === 'dead') ? M.resultModel(g, ui) : null, this.skin, g.visualTime);
    this.confirm.update(M.dialogModel(g, ui), this.skin);
    this.boons.update(
      M.boonDraftActive(g, ui) ? M.boonModel(g, ui) : null,
      M.fusionBannerModel(g),
      g.visualTime, dt, lowQuality, sensor,
    );
    for (const overlay of [this.paused, this.result, this.trial, this.boons, this.confirm]) {
      if (overlay.root.active) overlay.shade.fit(ui.viewportHeight);
    }
    const resultUp = g.mode === 'victory' || g.mode === 'dead';
    this.notices.update(M.upgradeActive(g) || resultUp ? [] : M.noticesModel(g, ui));
  }
}