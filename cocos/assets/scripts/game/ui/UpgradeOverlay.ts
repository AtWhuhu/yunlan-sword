import { Node, Sprite, UITransform, Layers, Font } from 'cc';
import { UiSkin } from './UiSkin';
import { frameFor } from '../Frames';
import { UiLabel, UiSprite, UiIcon, col } from './widgets';
import { plate } from './MenuLayer';

const W = 432;
const AURA_ACTIONS = new Set([
  'breakthrough', 'merge', 'quickMerge', 'awaken', 'flightLevel',
  'meridian', 'mindLearn', 'imprint', 'story', 'achievement',
]);
const STAR_ACTIONS = new Set([
  'gemMerge', 'socket', 'socketBest', 'skillSeal', 'petStar',
  'petLevel', 'hatch', 'research', 'story', 'achievement',
]);
const PARRY_ACTIONS = new Set(['forge', 'reroll', 'acceptReroll']);

// 独立顶层系统庆祝覆盖层：挂载在 MenuLayer 与 BattleHud 之上，
// 确保玩家在任意系统菜单（工坊/修行/养成/进阶/行囊）内也能看到完整庆祝特效。
export class UpgradeOverlay {
  readonly root: Node;
  private shade: UiSprite;
  private stage: Node;
  private cardNode: Node;
  private sunburst: UiSprite;
  private aura: UiSprite;
  private burst: UiSprite;
  private glow: UiSprite;
  private icon: UiIcon;
  private growthPic: UiSprite;
  private sparks: UiSprite[] = [];
  private title: UiLabel;
  private name: UiLabel;
  private delta: UiLabel;

  constructor(
    parent: Node,
    private skin: UiSkin,
    fonts: { sans: Font | null; serif: Font | null },
    private assets: any,
    textures: any,
  ) {
    this.root = new Node('global-upgrade-overlay');
    this.root.layer = Layers.Enum.UI_2D;
    this.root.addComponent(UITransform);
    this.root.parent = parent;
    this.root.active = false;

    // 柔和聚焦暗幕（不注册触摸热点，避免阻挡玩家连续操作）
    this.shade = new UiSprite(this.root, skin.solid.frame, { color: '#1b1410' });
    this.shade.place(0, 0, W, 960);

    this.stage = new Node('stage');
    this.stage.layer = Layers.Enum.UI_2D;
    this.stage.addComponent(UITransform);
    this.stage.parent = this.root;

    // 居中卡片容器（锚点设在卡片中心，便于整体弹性缩放）
    this.cardNode = new Node('card');
    this.cardNode.layer = Layers.Enum.UI_2D;
    this.cardNode.addComponent(UITransform);
    this.cardNode.parent = this.stage;
    this.cardNode.setPosition(216, -329, 0);

    const cardOffset = new Node('offset');
    cardOffset.layer = Layers.Enum.UI_2D;
    cardOffset.addComponent(UITransform);
    cardOffset.parent = this.cardNode;
    cardOffset.setPosition(-216, 329, 0);

    // 底层圣光旋转射线
    this.sunburst = new UiSprite(cardOffset, textures.soft.frame, { color: '#ffe394' });
    this.sunburst.place(216, 329, 360, 360, 0.5, 0.5);
    this.sunburst.node.active = false;

    // 居中牌匾底座
    plate(cardOffset, skin, 62, 190, 308, 277);
    const plaqueX = (W - 214) / 2;
    plate(cardOffset, skin, plaqueX, 199, 214, 52);
    for (const cx of [plaqueX + 22, W - plaqueX - 22]) {
      new UiSprite(cardOffset, skin.spark.frame, { color: '#e5b740' }).place(cx, 225, 14, 14, 0.5, 0.5);
    }

    // 中层法阵序列帧
    this.aura = new UiSprite(cardOffset, textures.soft.frame, { color: '#ffd98a' });
    this.aura.place(216, 329, 238, 238, 0.5, 0.5);
    this.aura.node.active = false;

    this.glow = new UiSprite(cardOffset, textures.soft.frame);
    this.glow.place(101, 214, 230, 230);

    for (let i = 0; i < 26; i++) {
      const s = new UiSprite(cardOffset, skin.spark.frame);
      s.node.active = false;
      this.sparks.push(s);
    }

    this.icon = new UiIcon(cardOffset, skin, assets, 110);
    // 灵宠/灵物/飞剑专用 3x3 图集大图标
    const growthInit = assets?.cloudwakeGrowth?.width
      ? frameFor(assets.cloudwakeGrowth, 0, 0, 1, 1)
      : skin.circle.frame;
    this.growthPic = new UiSprite(cardOffset, growthInit);
    this.growthPic.place(216, 329, 120, 120, 0.5, 0.5);
    this.growthPic.node.active = false;

    // 前景爆发序列帧（开场 0.65s 内播完）
    this.burst = new UiSprite(cardOffset, textures.soft.frame, { color: '#ffffff' });
    this.burst.place(216, 329, 260, 260, 0.5, 0.5);
    this.burst.node.active = false;

    this.title = new UiLabel(cardOffset, {
      size: 22, align: 'center', bold: true, serif: fonts.serif, serifFlag: true, sans: fonts.sans,
    });
    this.title.place(216, 224);
    this.name = new UiLabel(cardOffset, { size: 12, align: 'center', sans: fonts.sans });
    this.name.place(216, 414);
    this.delta = new UiLabel(cardOffset, { size: 13, align: 'center', bold: true, sans: fonts.sans });
    this.delta.place(216, 442);
  }

  private setFlipbook(sprite: UiSprite, imageName: string, normT: number, maxFrame = 63): boolean {
    const img = this.assets?.[imageName];
    if (!img?.width) return false;
    const u = Math.max(0, Math.min(0.9999, normT));
    const idx = Math.min(maxFrame, Math.floor(u * (maxFrame + 1)));
    const cell = img.width / 8;
    const f = frameFor(img, (idx % 8) * cell, Math.floor(idx / 8) * cell, cell, cell);
    if (sprite.s.spriteFrame !== f) sprite.s.spriteFrame = f;
    return true;
  }

  update(m: any, visualTime = 0, viewportHeight = 800, _topPad = 0) {
    this.root.active = !!m;
    if (!m) return;

    // 确保始终位于 uiRoot 最顶层
    const parent = this.root.parent;
    if (parent && this.root.getSiblingIndex() !== parent.children.length - 1) {
      this.root.setSiblingIndex(parent.children.length - 1);
    }

    this.shade.place(0, 0, W, Math.max(800, viewportHeight) + 24);
    this.shade.tint('#1b1410', 0.34 * m.fade);
    this.stage.setPosition(0, -(Math.max(800, viewportHeight) - 800) / 2, 0);

    // 弹性弹出缩放（0.82 -> 1.06 -> 1.0）
    const age = m.age ?? 0;
    const pop = age < 0.14
      ? 0.82 + 0.24 * (age / 0.14)
      : age < 0.30
        ? 1.06 - 0.06 * ((age - 0.14) / 0.16)
        : 1.0;
    this.cardNode.setScale(pop, pop, 1);

    // 1. 底层圣光旋转序列帧
    if (this.setFlipbook(this.sunburst, 'vfxSunburst', (visualTime * 0.55) % 1, 63)) {
      this.sunburst.node.active = true;
      this.sunburst.node.angle = -(visualTime * 22) % 360;
      this.sunburst.tint(m.color, 0.58 * m.fade);
    } else {
      this.sunburst.node.active = false;
    }

    // 2. 中层法阵序列帧（突破 / 合成 / 灵物 / 飞剑 / 心法 / 经脉 / 领赏）
    const showAura = AURA_ACTIONS.has(m.action) || (m.tier ?? 0) >= 4;
    if (showAura && this.setFlipbook(this.aura, 'vfxAura', (visualTime * 0.65) % 1, 63)) {
      this.aura.node.active = true;
      this.aura.tint(m.color, 0.48 * m.fade);
    } else {
      this.aura.node.active = false;
    }

    // 3. 中心光晕与四散星芒
    this.glow.tint(m.color, m.fade * 0.55);
    this.sparks.forEach((s, i) => {
      const sp = m.sparks[i];
      s.node.active = !!sp;
      if (sp) {
        s.place(sp.x - 4, sp.y - 4, 8, 8);
        s.tint(sp.x % 2 ? '#fff5e8' : m.color, sp.alpha * m.fade);
      }
    });

    // 4. 主体图标（优先支持 cloudwakeGrowth 3x3 图集）
    const growthImg = this.assets?.cloudwakeGrowth;
    if (m.art !== undefined && growthImg?.width) {
      this.icon.node.active = false;
      this.growthPic.node.active = true;
      const cw = growthImg.width / 3, ch = growthImg.height / 3;
      const f = frameFor(growthImg, (m.art % 3) * cw, Math.floor(m.art / 3) * ch, cw, ch);
      if (this.growthPic.s.spriteFrame !== f) this.growthPic.s.spriteFrame = f;
      this.growthPic.place(216, m.iconY, m.size, m.size, 0.5, 0.5);
      this.growthPic.tint('#ffffff', m.fade);
    } else {
      this.growthPic.node.active = false;
      this.icon.node.active = true;
      this.icon.node.setPosition(216, -m.iconY);
      this.icon.set(m.icon, m.size, m.iconColor, null);
    }

    // 5. 开场瞬时爆发序列帧
    const burstWindow = 0.68;
    if (age >= 0 && age < burstWindow) {
      const bt = age / burstWindow;
      const sheet = PARRY_ACTIONS.has(m.action)
        ? 'vfxParry'
        : STAR_ACTIONS.has(m.action) && (m.tier ?? 0) < 4
          ? 'vfxStarPop'
          : 'vfxLevelUp';
      const maxFrame = sheet === 'vfxParry' ? 17 : sheet === 'vfxLevelUp' ? 44 : 63;
      if (this.setFlipbook(this.burst, sheet, bt, maxFrame)) {
        this.burst.node.active = true;
        this.burst.tint('#ffffff', Math.min(1, (1 - bt) * 1.45) * m.fade);
      } else {
        this.burst.node.active = false;
      }
    } else {
      this.burst.node.active = false;
    }

    this.title.set(m.title, m.color, m.fade);
    this.name.set(m.name, '#503724', m.fade);
    this.delta.set(m.delta, m.color, m.fade);
  }
}
