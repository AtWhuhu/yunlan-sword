import { Node, Sprite, Label, UITransform, Color, Graphics, Layers, Font,
  EffectAsset, Material, Vec4, gfx, Mask } from 'cc';
import { QuadSprite } from '../QuadSprite';
import { projectShadow, SUN } from '../../native/BattleLighting.js';
import { rgba } from '../transform.js';
import { createTextures, Textures, ringFrame } from '../Textures';
import { FxLayer } from './FxLayer';
import { frameFor } from '../Frames';
import { PathPen } from '../path-pen.js';
import * as S from '../sync.js';
import { project, unproject, GROUND, enemyActorIndex, QUALITY, GEM_TYPES, MAP_OPENERS,
  TITLES, castLift, mountedFlight, altarHoldTime, range, clamp,
  W } from '../../generated/GameRuntime';
import { drawThreeBridges } from './three-bridges-art.js';
import { drawSpiritBoat } from './spirit-boat-art.js';

// Everything the pure sync.js descriptors need, injected from the runtime.
const D = { project, unproject, GROUND, enemyActorIndex, QUALITY, GEM_TYPES, MAP_OPENERS,
  TITLES, castLift, mountedFlight, altarHoldTime, range, clamp };

function toColor(value: any, alpha = 1): Color {
  const [r, g, b, a] = rgba(value);
  return new Color(r, g, b, Math.round(a * Math.max(0, Math.min(1, alpha))));
}
function ensure<T>(list: T[], n: number, make: () => T): T[] {
  while (list.length < n) list.push(make());
  return list;
}
function ui(node: Node, w: number, h: number) {
  let t = node.getComponent(UITransform);
  if (!t) t = node.addComponent(UITransform);
  t.setContentSize(Math.max(0.01, w), Math.max(0.01, h));
}
// Corners in canvas space (y down): top edge sits at -0.94h, foot at +0.06h,
// Same quad-sprite vertex layout the legacy atlas() draws used.
function quadCorners(x: number, y: number, w: number, h: number, squash = 1) {
  return [
    { x: -w / 2, y: -h * 0.94 * squash }, { x: w / 2, y: -h * 0.94 * squash },
    { x: -w / 2, y: h * 0.06 * squash }, { x: w / 2, y: h * 0.06 * squash },
  ];
}
function spriteOf(node: Node): Sprite {
  let s = node.getComponent(Sprite) || node.addComponent(Sprite);
  s.sizeMode = Sprite.SizeMode.CUSTOM;
  s.type = Sprite.Type.SIMPLE;
  return s;
}
function hashPhase(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 997;
  return h / 997 * Math.PI * 2;
}

type RingView = { fillNode: Node; edgeNode: Node; fill: Sprite; edge: Sprite };
type BarView = { node: Node; bg: Sprite; fg: Sprite };
type BadgeView = { bgNode: Node; labelNode: Node; bg: Sprite; label: Label };
type IconView = { node: Node; main: Sprite; outline: Sprite };
type LabelView = { node: Node; label: Label };

function poolChild(pool: Node, name: string) {
  const n = new Node(name);
  n.layer = Layers.Enum.UI_2D;
  n.addComponent(UITransform);
  n.parent = pool;
  return n;
}

class JadeArena {
  readonly ground: Sprite;
  private view = new Vec4();
  private bounds = new Vec4();

  constructor(parent: Node, textures: Textures, private material: Material, stone?: any) {
    this.ground = spriteOf(poolChild(parent, 'jade-arena'));
    this.ground.spriteFrame = stone?.width
      ? frameFor(stone, 0, 0, stone.width, stone.height)
      : textures.fog.frame;
    this.ground.customMaterial = material;
    const uv = this.ground.spriteFrame.uv;
    material.setProperty('arenaUv', new Vec4(uv[0], uv[5], uv[2] - uv[0], uv[1] - uv[5]));
  }

  sync(height: number, camera: { x: number; y: number }, layout: { width: number; height: number }) {
    ui(this.ground.node, W, height);
    this.ground.node.setPosition(W / 2, -height / 2);
    this.view.set(camera.x, camera.y, W / GROUND.sx, height / GROUND.sy);
    this.bounds.set(layout.width / 2, layout.height / 2, 0, 0);
    this.material.setProperty('arenaView', this.view);
    this.material.setProperty('arenaBounds', this.bounds);
  }
}

// A piece's renderables are scattered across per-texture pool layers so that
// same-texture sprites stay adjacent in the draw list and batch together.
class Piece {
  node: Node;
  shNode: Node;
  sprite: QuadSprite;
  shadowQuad: QuadSprite | null = null;
  flashQuad: QuadSprite | null = null;
  shadowBlob: Sprite;
  boat: Graphics | null = null;
  rings: RingView[] = [];
  bars: BarView[] = [];
  labels: LabelView[] = [];
  badges: BadgeView[] = [];
  icons: IconView[] = [];
  beams: Sprite[] = [];
  lines: Sprite[] = [];
  glows: Sprite[] = [];
  rects: { node: Node; fill: Sprite; edge: Sprite }[] = [];
  swayIndex = -1;
  lastKey = '';
  boatState = '';
  constructor(public layer: BattleLayer, parent: Node) {
    this.node = new Node('piece');
    this.node.layer = Layers.Enum.UI_2D;
    this.node.parent = parent;
    const sn = poolChild(parent === layer.belowNode ? layer.belowNode : layer.shadowsNode, 'shadow');
    this.shNode = sn;
    this.shadowBlob = spriteOf(poolChild(sn, 'blob'));
    this.shadowBlob.node.active = false;
    this.sprite = poolChild(this.node, 'sprite').addComponent(QuadSprite);
  }
  ringAt(i: number): RingView {
    return ensure(this.rings, i + 1, () => {
      const fillNode = poolChild(this.layer.ringFillsNode, 'rfill');
      const edgeNode = poolChild(this.layer.ringEdgesNode, 'redge');
      return { fillNode, edgeNode, fill: spriteOf(fillNode), edge: spriteOf(edgeNode) };
    })[i];
  }
  barAt(i: number): BarView {
    return ensure(this.bars, i + 1, () => {
      const node = poolChild(this.layer.barsNode, 'bar');
      const bg = spriteOf(node);
      const fgNode = poolChild(node, 'fg');
      return { node, bg, fg: spriteOf(fgNode) };
    })[i];
  }
  private makeLabel(node: Node) {
    const label = node.addComponent(Label);
    label.cacheMode = Label.CacheMode.CHAR;
    label.font = this.layer.font;
    label.horizontalAlign = Label.HorizontalAlign.CENTER;
    label.verticalAlign = Label.VerticalAlign.CENTER;
    return label;
  }
  labelAt(i: number): LabelView {
    return ensure(this.labels, i + 1, () => {
      const node = poolChild(this.layer.labelsNode, 'label');
      const label = this.makeLabel(node);
      label.isBold = true;
      return { node, label };
    })[i];
  }
  badgeAt(i: number): BadgeView {
    return ensure(this.badges, i + 1, () => {
      const bgNode = poolChild(this.layer.barsNode, 'badge');
      const labelNode = poolChild(this.layer.labelsNode, 'bt');
      return { bgNode, labelNode, bg: spriteOf(bgNode), label: this.makeLabel(labelNode) };
    })[i];
  }
  iconAt(i: number): IconView {
    return ensure(this.icons, i + 1, () => {
      const node = poolChild(this.layer.iconsNode, 'icon');
      const outline = spriteOf(node);
      const mNode = poolChild(node, 'm');
      return { node, outline, main: spriteOf(mNode) };
    })[i];
  }
  beamAt(i: number): Sprite {
    return ensure(this.beams, i + 1, () => spriteOf(poolChild(this.layer.beamsNode, 'beam')))[i];
  }
  lineAt(i: number): Sprite {
    return ensure(this.lines, i + 1, () => spriteOf(poolChild(this.layer.linesNode, 'line')))[i];
  }
  glowAt(i: number): Sprite {
    return ensure(this.glows, i + 1, () => spriteOf(poolChild(this.layer.glowsNode, 'glow')))[i];
  }
  rectAt(i: number) {
    return ensure(this.rects, i + 1, () => {
      const node = poolChild(this.layer.barsNode, 'rect');
      const edge = spriteOf(node);
      const fNode = poolChild(node, 'f');
      return { node, edge, fill: spriteOf(fNode) };
    })[i];
  }
  // Hide every pooled widget owned by this piece.
  hideAll() {
    this.node.active = false;
    this.shNode.active = false;
    this.shadowBlob.node.active = false;
    if (this.shadowQuad) this.shadowQuad.node.active = false;
    if (this.flashQuad) this.flashQuad.node.active = false;
    if (this.boat) this.boat.node.active = false;
    for (const v of this.rings) { v.fillNode.active = false; v.edgeNode.active = false; }
    for (const v of this.bars) v.node.active = false;
    for (const v of this.labels) v.node.active = false;
    for (const v of this.badges) { v.bgNode.active = false; v.labelNode.active = false; }
    for (const v of this.icons) v.node.active = false;
    for (const s of this.beams) s.node.active = false;
    for (const s of this.lines) s.node.active = false;
    for (const s of this.glows) s.node.active = false;
    for (const v of this.rects) v.node.active = false;
  }
}

export class BattleLayer {
  node: Node;
  font: Font;
  textures: Textures;
  private terrainMat: Material | null = null;
  private sunriseMats: Material[] = [];
  private shadowMat: Material | null = null;
  private propMat: Material | null = null;
  private plaza: Sprite;
  private plazaView = new Vec4();
  private arena: JadeArena | null = null;
  private brightArena = false;
  private staticNode: Node;
  private groundNode: Node;
  private terrainNode: Node;
  private tiles: Sprite[] = [];
  private tileLowQ = false;
  private tileKey = '';
  private staticKey = '';
  private fxNode: Node;
  private overlayFog: Sprite;
  private overlayFlash: Sprite;
  actorsNode: Node;
  belowNode: Node;
  shadowsNode: Node;
  squadsNode: Node;
  ringFillsNode: Node;
  ringEdgesNode: Node;
  linesNode: Node;
  beamsNode: Node;
  glowsNode: Node;
  iconsNode: Node;
  barsNode: Node;
  labelsNode: Node;
  quadsNode: Node;
  private swayEffect: EffectAsset | null = null;
  private actorMats = new Map<string, Material | null>();
  get swayMatCount() { return [...this.actorMats.values()].filter(Boolean).length; }
  private pieces = new Map<string, Piece>();
  private order: string[] = [];
  private live = new Set<string>();
  private belowLive = new Set<string>();
  private escortRoute: Graphics;
  private escortRouteKey = '';
  private escortPiece: Piece;
  private moveTarget: { node: Node; edge: Sprite };
  private lowQuality = false;
  private now = 0;
  private fx!: FxLayer;
  private clip!: Node;
  private clipVh = 0;
  get clipNode() { return this.clip; }
  fxLive = 0;
  constructor(parent: Node, public assets: any, font: Font,
    effects: { lighting?: EffectAsset; sway?: EffectAsset; vfxFlow?: EffectAsset } = {}) {
    this.font = font;
    this.textures = createTextures();
    const terrain = assets.terrain;
    if (effects.lighting && terrain) {
      const tryMats: Record<string, Material> = {};
      for (const [name, technique] of [['terrain', 0], ['shadow', 1]] as const) {
        const m = new Material();
        m.initialize({ effectAsset: effects.lighting, technique });
        tryMats[name] = m;
      }
      if (Object.values(tryMats).every(m => m.passes[0]?.tryCompile())) {
        tryMats.terrain.setProperty('terrainParams',
          new Vec4(1 / terrain.width, 1 / terrain.height, SUN.x, SUN.y));
        this.terrainMat = tryMats.terrain;
        this.shadowMat = tryMats.shadow;
        const sunrise = assets.sunriseStone;
        if (sunrise?.width) {
          for (let mirror = 0; mirror < 4; mirror++) {
            const material = new Material();
            material.initialize({ effectAsset: effects.lighting, technique: 0 });
            material.setProperty('terrainParams', new Vec4(1 / sunrise.width, 1 / sunrise.height,
              mirror & 1 ? -SUN.x : SUN.x, mirror & 2 ? -SUN.y : SUN.y));
            this.sunriseMats.push(material);
          }
        }
      } else for (const m of Object.values(tryMats)) m.destroy();
    }
    let plazaMat: Material | null = null;
    if (effects.lighting) {
      for (const technique of [2, 3]) {
        const mat = new Material();
        mat.initialize({ effectAsset: effects.lighting, technique });
        if (!mat.passes[0]?.tryCompile()) { mat.destroy(); continue; }
        if (technique === 3) {
          if (assets.props?.width) {
            mat.setProperty('propParams', new Vec4(5 / assets.props.width, 5 / assets.props.height, 0, 0));
            this.propMat = mat;
          } else mat.destroy();
        } else plazaMat = mat;
      }
    }
    if (effects.sway) this.swayEffect = effects.sway;
    // Static design-viewport clip: one Mask stencil (cheapest single-rect clip —
    // 1 stencil drawcall vs masking every layer). Legacy worldScene clips to the
    // same rect before camera shake, so the mask parent must NOT shake.
    this.clip = new Node('world-clip');
    this.clip.layer = Layers.Enum.UI_2D;
    const clipUi = this.clip.addComponent(UITransform);
    clipUi.setContentSize(W, 1136);
    this.clip.addComponent(Mask);
    this.clip.parent = parent;
    this.node = new Node('Native Battlefield');
    this.node.layer = Layers.Enum.UI_2D;
    this.node.addComponent(UITransform);
    this.node.parent = this.clip;
    const layer = (name: string) => {
      const n = new Node(name);
      n.layer = Layers.Enum.UI_2D;
      n.addComponent(UITransform);
      n.parent = this.node;
      return n;
    };
    const bg = layer('background');
    const bgSprite = spriteOf(bg);
    bgSprite.spriteFrame = this.textures.px.frame;
    bgSprite.color = toColor('#52715f');
    ui(bg, W, 2200);
    bg.setPosition(W / 2, -1100);
    this.plaza = spriteOf(layer('perspective-plaza'));
    this.plaza.spriteFrame = this.textures.fog.frame;
    this.plaza.customMaterial = plazaMat;
    const uv = this.plaza.spriteFrame.uv;
    plazaMat?.setProperty('plazaUv', new Vec4(uv[0], uv[5], uv[2] - uv[0], uv[1] - uv[5]));
    if (effects.lighting) {
      const mat = new Material();
      mat.initialize({ effectAsset: effects.lighting, technique: 4 });
      if (mat.passes[0]?.tryCompile())
        this.arena = new JadeArena(this.node, this.textures, mat, assets.sunriseStone);
      else mat.destroy();
    }
    this.groundNode = layer('ground-art');
    this.terrainNode = layer('terrain');
    // Pool layers: same-texture sprites stay adjacent so the batcher merges them.
    this.shadowsNode = layer('shadows');
    // Silhouette quads get their own layer: interleaving QuadSprite+shadowMat
    // leaves with plain Sprite blobs flushed the batcher once per actor (~24
    // extra draw calls measured in the attribution probe).
    this.squadsNode = layer('squads');
    this.ringFillsNode = layer('ring-fills');
    this.ringEdgesNode = layer('ring-edges');
    this.belowNode = layer('below-actors');
    this.linesNode = this.belowNode;
    this.staticNode = this.groundNode;
    this.escortPiece = new Piece(this, this.belowNode);
    // Drop beams: legacy drawDrops runs before the actor pass, so beams
    // stay below actors (a beam over an enemy reads as a solid bar).
    this.beamsNode = layer('beams');
    this.actorsNode = layer('actors');
    this.fxNode = layer('fx');
    this.quadsNode = layer('quads');
    this.glowsNode = layer('glows');
    this.iconsNode = layer('icons');
    this.barsNode = layer('bars');
    this.labelsNode = layer('labels');
    const textTop = layer('text-top');
    const overlay = layer('overlay');
    this.overlayFog = spriteOf(this.child(overlay, 'fog'));
    this.overlayFog.spriteFrame = this.textures.fog.frame;
    this.overlayFog.color = new Color(11, 32, 47, 119);
    this.overlayFlash = spriteOf(this.child(overlay, 'flash'));
    this.overlayFlash.spriteFrame = this.textures.px.frame;
    this.overlayFlash.color = new Color(211, 77, 50, 0);
    const escortNode = this.child(this.belowNode, 'escort');
    this.escortRoute = escortNode.addComponent(Graphics);
    this.escortRoute.lineCap = Graphics.LineCap.ROUND;
    this.moveTarget = { node: this.child(this.belowNode, 'moveTarget'), edge: null as any };
    this.moveTarget.edge = spriteOf(this.moveTarget.node);
    this.moveTarget.edge.spriteFrame = this.textures.ring.frame;
    this.moveTarget.node.active = false;
    // Handoff C: pooled additive VFX + floating texts live under the fx layer.
    this.fx = new FxLayer(this.fxNode, this.assets, this.textures, font, textTop, effects.vfxFlow);
  }
  private child(parent: Node, name: string) {
    const n = new Node(name);
    n.layer = Layers.Enum.UI_2D;
    n.addComponent(UITransform);
    n.parent = parent;
    return n;
  }
  private spriteQuad(piece: Piece, desc: any, kind: string) {
    const img = this.assets[desc.image];
    if (!img?.width) { piece.sprite.node.active = false; return; }
    piece.sprite.node.active = true;
    const w = desc.h * desc.sw / desc.sh, sq = desc.squash ?? 1;
    const s = piece.sprite;
    s.flip = !!desc.flip;
    s.setGeometry(quadCorners(0, 0, w, desc.h, sq),
      { x: (desc.index % desc.cols) * desc.sw, y: Math.floor(desc.index / desc.cols) * desc.sh, w: desc.sw, h: desc.sh }, img);
    s.color = new Color(255, 255, 255, Math.round(255 * (desc.alpha ?? 1)));
    s.node.setPosition(desc.x, -desc.y);
    // Idle sway on live hero/enemy silhouettes: ONE shared material — the
    // shader reads the sway weight from the vertex z channel and derives the
    // phase from world position, so every silhouette merges into one batch.
    let material = kind === 'prop' && !this.brightArena ? this.propMat : null;
    if ((kind === 'hero' || kind === 'enemy') && this.swayEffect) {
      const key = desc.image + (desc.sway ? ':sway' : ':still');
      if (!this.actorMats.has(key)) {
        const mat = new Material();
        mat.initialize({ effectAsset: this.swayEffect, technique: 0 });
        mat.setProperty('swayParams', new Vec4(desc.sway ? 2.2 : 0, 2.2, 4 / img.width, 4 / img.height));
        if (mat.passes[0]?.tryCompile()) this.actorMats.set(key, mat);
        else { mat.destroy(); this.actorMats.set(key, null); }
      }
      material = this.actorMats.get(key) ?? null;
    }
    if (material !== s.customMaterial) s.customMaterial = material;
  }
  private applyShadow(piece: Piece, desc: any) {
    piece.shNode.active = !!(desc.shadow || (desc.castShadow && desc.sprite));
    if (this.shadowMat && desc.castShadow && desc.sprite && !desc.culled) {
      if (!piece.shadowQuad) {
        const n = poolChild(this.squadsNode, 'shadowQuad');
        piece.shadowQuad = n.addComponent(QuadSprite);
        piece.shadowQuad.customMaterial = this.shadowMat;
      }
      const img = this.assets[desc.sprite.image];
      const w = desc.sprite.h * desc.sprite.sw / desc.sprite.sh, sq = desc.sprite.squash ?? 1;
      const corners = quadCorners(0, 0, w, desc.sprite.h, sq);
      const foot = { x: 0, y: desc.sprite.h * 0.05 * sq };
      const sx = this.brightArena ? 0.56 : 0.42;
      const proj = this.brightArena ? 0.34 : 0.22;
      const projected = projectShadow(corners, foot).map((p: { x: number; y: number }, i: number) => ({
        x: corners[i].x * sx + (p.x - corners[i].x) * proj,
        y: foot.y + (p.y - foot.y) * proj,
      }));
      piece.shadowQuad.flip = !!desc.sprite.flip;
      piece.shadowQuad.setGeometry(projected,
        { x: (desc.sprite.index % desc.sprite.cols) * desc.sprite.sw,
          y: Math.floor(desc.sprite.index / desc.sprite.cols) * desc.sprite.sh,
          w: desc.sprite.sw, h: desc.sprite.sh }, img);
      const castAlpha = this.brightArena ? 0.30 : 0.23;
      piece.shadowQuad.color = new Color(255, 255, 255, Math.round(255 * castAlpha * (desc.sprite.alpha ?? 1)));
      piece.shadowQuad.node.setPosition(desc.shadow?.x ?? desc.sprite.x,
        -(desc.shadow?.y ?? desc.sprite.y) + foot.y + (this.brightArena ? 6 : 0));
      piece.shadowQuad.node.active = true;
    } else if (piece.shadowQuad) piece.shadowQuad.node.active = false;
    if (desc.shadow) {
      const s = piece.shadowBlob;
      s.node.active = true;
      s.spriteFrame = (this.brightArena ? this.textures.soft : this.textures.disc).frame;
      s.color = this.brightArena ? toColor('#142530', Math.min(.72, desc.shadow.alpha * 2.4))
        : toColor('#403048', Math.min(.58, desc.shadow.alpha * 1.35));
      ui(s.node, desc.shadow.rx * (this.brightArena ? 2.35 : 1.76), desc.shadow.rx * (this.brightArena ? 0.92 : .52));
      // Tuck contact shadow directly beneath the feet so actors feel physically planted on the stone.
      s.node.setPosition(desc.shadow.x + (this.brightArena ? 3 : -SUN.x * 4),
        -desc.shadow.y + (this.brightArena ? 6 : SUN.y * 4));
    } else piece.shadowBlob.node.active = false;
  }
  private applyDescriptor(piece: Piece, d: any) {
    piece.lastKey = d.key;
    this.spriteQuad(piece, d.sprite ?? {}, d.kind);
    this.applyShadow(piece, d);
    // Hit flash: an additive copy of the same frame, like legacy 'lighter'.
    if (d.flash) {
      if (!piece.flashQuad) {
        const n = poolChild(this.quadsNode, 'flash');
        piece.flashQuad = n.addComponent(QuadSprite);
        // One shared additive material — per-instance materials break batching.
        piece.flashQuad.customMaterial = this.fx.addMat;
      }
      const img = this.assets[d.flash.image];
      if (img?.width) {
        const w = d.flash.h * d.flash.sw / d.flash.sh;
        piece.flashQuad.flip = !!d.flash.flip;
        piece.flashQuad.setGeometry(quadCorners(0, 0, w, d.flash.h),
          { x: (d.flash.index % d.flash.cols) * d.flash.sw,
            y: Math.floor(d.flash.index / d.flash.cols) * d.flash.sh, w: d.flash.sw, h: d.flash.sh }, img);
        piece.flashQuad.color = new Color(255, 255, 255, Math.round(255 * Math.min(1, d.flash.alpha ?? 1)));
        piece.flashQuad.node.setPosition(d.flash.x, -d.flash.y);
        piece.flashQuad.node.active = true;
      }
    } else if (piece.flashQuad) piece.flashQuad.node.active = false;
    // Escort boat: baked path art, rebuilt only when its hit state toggles.
    if (d.boat) {
      if (!piece.boat) {
        const n = poolChild(piece.node, 'boat');
        piece.boat = n.addComponent(Graphics);
        piece.boat.lineCap = Graphics.LineCap.ROUND;
        piece.boat.lineJoin = Graphics.LineJoin.ROUND;
      }
      const state = d.boat.hit ? 'hit' : 'calm';
      if (piece.boatState !== state) {
        piece.boatState = state;
        piece.boat.clear();
        drawSpiritBoat(new PathPen(piece.boat) as any, 0, 0, 0, d.boat.hit);
      }
      piece.boat.node.active = true;
      piece.boat.node.setPosition(d.boat.x, -(d.boat.y + Math.sin(this.now * 3) * 2.5));
    } else if (piece.boat) piece.boat.node.active = false;
    for (let i = 0; i < d.rings.length; i++) {
      const r = d.rings[i], v = piece.ringAt(i);
      v.fillNode.active = true;
      ui(v.fillNode, r.rx * 2, r.ry * 2);
      v.fillNode.setPosition(r.x, -r.y);
      v.fill.spriteFrame = this.textures.disc.frame;
      v.fill.color = r.fill ? toColor(r.fill) : new Color(0, 0, 0, 0);
      v.edgeNode.active = true;
      ui(v.edgeNode, r.rx * 2, r.ry * 2);
      v.edgeNode.setPosition(r.x, -r.y);
      v.edge.spriteFrame = ringFrame(r.width || 2, r.rx * 2);
      v.edge.color = toColor(r.stroke ?? '#00000000');
    }
    for (let i = d.rings.length; i < piece.rings.length; i++) {
      piece.rings[i].fillNode.active = false;
      piece.rings[i].edgeNode.active = false;
    }
    for (let i = 0; i < d.bars.length; i++) {
      const b = d.bars[i], v = piece.barAt(i);
      v.node.active = true;
      ui(v.node, b.w, b.h);
      v.node.setPosition(b.x + b.w / 2, -(b.y + b.h / 2));
      v.bg.spriteFrame = this.textures.px.frame;
      v.bg.color = toColor(b.bg);
      ui(v.fg.node, Math.max(0.5, b.w * b.v), b.h);
      v.fg.node.setPosition(-b.w / 2 + Math.max(0.5, b.w * b.v) / 2, 0);
      v.fg.spriteFrame = this.textures.px.frame;
      v.fg.color = toColor(b.fill);
    }
    for (let i = d.bars.length; i < piece.bars.length; i++) piece.bars[i].node.active = false;
    for (let i = 0; i < d.labels.length; i++) {
      const l = d.labels[i], v = piece.labelAt(i);
      v.node.active = true;
      v.node.setPosition(l.x, -l.y);
      if (v.label.string !== l.text) v.label.string = l.text;
      v.label.fontSize = l.size;
      v.label.lineHeight = l.size + 2;
      v.label.color = toColor(l.color);
    }
    for (let i = d.labels.length; i < piece.labels.length; i++) piece.labels[i].node.active = false;
    for (let i = 0; i < d.badges.length; i++) {
      const b = d.badges[i], v = piece.badgeAt(i);
      v.bgNode.active = true;
      ui(v.bgNode, b.w, b.h);
      v.bgNode.setPosition(b.x + b.w / 2, -(b.y + b.h / 2));
      v.bg.spriteFrame = this.textures.px.frame;
      v.bg.color = toColor(b.fill);
      v.labelNode.active = true;
      ui(v.labelNode, b.w, b.h);
      v.labelNode.setPosition(b.x + b.w / 2, -(b.y + b.h / 2));
      if (v.label.string !== b.text) v.label.string = b.text;
      v.label.fontSize = b.textSize;
      v.label.lineHeight = b.textSize + 2;
      v.label.color = toColor(b.textColor);
    }
    for (let i = d.badges.length; i < piece.badges.length; i++) {
      piece.badges[i].bgNode.active = false;
      piece.badges[i].labelNode.active = false;
    }
    for (let i = 0; i < d.icons.length; i++) {
      const ic = d.icons[i], v = piece.iconAt(i), img = this.assets[ic.image];
      if (!img?.width) { v.node.active = false; continue; }
      v.node.active = true;
      v.node.setPosition(ic.x, -ic.y);
      v.node.angle = ic.angle ? -ic.angle * 180 / Math.PI : 0;
      const cell = img.width / ic.cols;
      ui(v.main.node, ic.size, ic.size);
      v.main.node.setPosition(0, 0);
      v.main.spriteFrame = frameFor(img, (ic.index % ic.cols) * cell,
        Math.floor(ic.index / ic.cols) * cell, cell, cell);
      v.main.color = new Color(255, 255, 255, 255);
      const tier = ic.tier ?? -1;
      const oImg = ic.outline && tier >= 0 && tier <= 5 ? this.assets[ic.outline] : null;
      if (oImg?.width) {
        v.outline.node.active = true;
        const n = ic.size * 128 / 96;
        ui(v.outline.node, n, n);
        v.outline.node.setPosition(0, 0);
        const oc = ic.ocols ?? ic.cols, or2 = ic.orows ?? ic.cols;
        v.outline.spriteFrame = frameFor(oImg,
          ((ic.index % oc) + (tier % 3) * oc) * 128,
          (Math.floor(ic.index / oc) + Math.floor(tier / 3) * or2) * 128, 128, 128);
        v.outline.color = new Color(255, 255, 255, Math.round(255 * (0.82 + Math.sin(0) * 0)));
      } else v.outline.node.active = false;
    }
    for (let i = d.icons.length; i < piece.icons.length; i++) piece.icons[i].node.active = false;
    for (let i = 0; i < d.beams.length; i++) {
      const b = d.beams[i], v = piece.beamAt(i);
      v.node.active = true;
      v.spriteFrame = this.textures.beam.frame;
      v.color = toColor(b.color);
      ui(v.node, b.half * 2, b.tall);
      v.node.setPosition(b.x, -(b.y - b.tall / 2));
    }
    for (let i = d.beams.length; i < piece.beams.length; i++) piece.beams[i].node.active = false;
    for (let i = 0; i < d.lines.length; i++) {
      const l = d.lines[i], v = piece.lineAt(i);
      v.node.active = true;
      v.spriteFrame = this.textures.px.frame;
      v.color = toColor(l.color);
      const dx = l.x2 - l.x1, dy = l.y2 - l.y1, len = Math.hypot(dx, dy) || 1;
      ui(v.node, len, l.w);
      v.node.setPosition((l.x1 + l.x2) / 2, -(l.y1 + l.y2) / 2);
      v.node.angle = Math.atan2(-dy, dx) * 180 / Math.PI;
    }
    for (let i = d.lines.length; i < piece.lines.length; i++) piece.lines[i].node.active = false;
    for (let i = 0; i < d.glows.length; i++) {
      const gl = d.glows[i], v = piece.glowAt(i);
      v.node.active = true;
      v.spriteFrame = this.textures.soft.frame;
      v.color = toColor(gl.color, gl.alpha ?? 1);
      ui(v.node, gl.r * 2, gl.r * 2);
      v.node.setPosition(gl.x, -gl.y);
    }
    for (let i = d.glows.length; i < piece.glows.length; i++) piece.glows[i].node.active = false;
    for (let i = 0; i < d.rects.length; i++) {
      const r = d.rects[i], v = piece.rectAt(i);
      v.node.active = true;
      ui(v.node, r.w + 2, r.h + 2);
      v.edge.spriteFrame = this.textures.px.frame;
      v.edge.color = toColor(r.stroke ?? '#00000000');
      ui(v.fill.node, r.w, r.h);
      v.fill.spriteFrame = this.textures.px.frame;
      v.fill.color = toColor(r.fill);
      if (r.anchor === 'left') {
        v.node.setPosition(r.x + r.w / 2 * (r.sx ?? 1), -r.y);
      } else v.node.setPosition(r.x, -r.y);
      v.node.angle = (r.angle ?? 0) * 180 / Math.PI;
      v.node.setScale(r.sx ?? 1, r.sy ?? 1);
    }
    for (let i = d.rects.length; i < piece.rects.length; i++) piece.rects[i].node.active = false;
    if (d.culled) piece.hideAll(); else piece.node.active = true;
  }
  private bakeStatic(g: any, vh: number) {
    const key = `${g.stageId}:${g.stage?.region}:${g.inCamp ? 1 : 0}`;
    if (key === this.staticKey) return;
    this.staticKey = key;
    let gfx = this.groundNode.getComponent(Graphics);
    if (!gfx) gfx = this.groundNode.addComponent(Graphics);
    gfx.clear();
    gfx.lineCap = Graphics.LineCap.ROUND;
    gfx.lineJoin = Graphics.LineJoin.ROUND;
    const c = new PathPen(gfx);
    const layout = g.world.layout;
    const TAU = Math.PI * 2;
    if (layout.islands) {
      c.fillStyle = '#354b65bd';
      c.rectFill(-layout.width, -layout.height, layout.width * 2, layout.height * 2);
      for (const p of layout.islands) {
        c.beginPath(); c.arc(p.x, p.y + 24, p.r, 0, TAU);
        c.fillStyle = '#405b7199'; c.fill();
        c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU);
        c.fillStyle = '#829383'; c.fill();
        c.strokeStyle = '#302b43'; c.lineWidth = 8; c.stroke();
      }
      const road = (pts: any[], width: number, color: string) => {
        c.beginPath();
        pts.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y));
        c.lineWidth = width; c.strokeStyle = color; c.stroke();
      };
      road(layout.road, 155, '#454157');
      road(layout.road, 130, '#cbcaab');
    } else {
      if (g.stage.region === 1 && !g.inCamp)
        drawThreeBridges(c as any, 0, layout.height / 2 + 200, 0);
      if (g.stage.region === 5 && !g.inCamp) {
        c.beginPath(); c.arc(0, 0, 1720, 0, TAU);
        c.fillStyle = g.mission.time % 24 < 12 ? '#5b95acaa' : '#9cb9b866'; c.fill();
        for (let r = 360; r < 1680; r += 330) {
          c.beginPath(); c.arc(0, 0, r, 0, TAU);
          c.strokeStyle = '#d0eee344'; c.lineWidth = 3; c.stroke();
        }
      }
      for (const o of g.world.objects)
        if (o.type !== 'escort') {
          c.beginPath(); c.arc(o.x, o.y, 110, 0, TAU);
          c.fillStyle = '#b3c3a13a'; c.fill();
          c.strokeStyle = '#302b4380'; c.lineWidth = 5; c.stroke();
        }
    }
    for (const pool of layout.pools || []) {
      c.beginPath(); c.arc(pool.x, pool.y, 175, 0, TAU);
      c.fillStyle = '#492f32'; c.fill();
      c.strokeStyle = '#302b43'; c.lineWidth = 10; c.stroke();
      c.beginPath(); c.arc(pool.x, pool.y, 130, 0, TAU);
      c.fillStyle = '#e4854eaa'; c.fill();
    }
    const left = -layout.width / 2, right = layout.width / 2,
      top = -layout.height / 2, bottom = layout.height / 2;
    if (this.arenaEnabled(g)) {
      for (const s of this.mistSprites) s.node.active = false;
    } else {
      c.strokeStyle = '#302b437a'; c.lineWidth = 3;
      c.rectStroke(left, top, layout.width, layout.height);
      this.mistEdges(layout);
    }
  }
  private mistSprites: Sprite[] = [];
  private mistEdges(layout: any) {
    // Mist texture ramps along local +x; rotate it toward the outside edge.
    const edges = [
      { x: -layout.width / 2 - 94, y: 0, w: 188, len: layout.height + 200, angle: 180 },
      { x: layout.width / 2 + 94, y: 0, w: 188, len: layout.height + 200, angle: 0 },
      { x: 0, y: -layout.height / 2 - 94, w: 188, len: layout.width + 200, angle: 90 },
      { x: 0, y: layout.height / 2 + 94, w: 188, len: layout.width + 200, angle: -90 },
    ];
    ensure(this.mistSprites, 4, () => {
      const n = this.child(this.groundNode, 'mist');
      return spriteOf(n);
    });
    for (let i = 0; i < 4; i++) {
      const s = this.mistSprites[i], e = edges[i];
      s.node.active = true;
      s.spriteFrame = this.textures.mist.frame;
      s.color = toColor('#c6cfe9', 0.8);
      ui(s.node, e.w, e.len);
      s.node.setPosition(e.x, -e.y);
      s.node.angle = e.angle;
    }
  }
  private syncTiles(g: any, vh: number) {
    const r = S.tileRange(g.camera, vh, GROUND);
    const key = `${r.startX},${r.endX},${r.startY},${r.endY},${g.region.terrain}`;
    if (key === this.tileKey) return;
    this.tileKey = key;
    const terrain = this.assets.terrain;
    const tx = g.region.terrain, tile = 256;
    const list: { x: number; y: number }[] = [];
    for (let x = r.startX; x <= r.endX; x++) for (let y = r.startY; y <= r.endY; y++)
      list.push({ x: x * tile, y: y * tile });
    ensure(this.tiles, list.length, () => {
      const n = this.child(this.terrainNode, 'tile');
      const s = spriteOf(n);
      if (this.terrainMat) s.customMaterial = this.terrainMat;
      return s;
    });
    for (let i = 0; i < list.length; i++) {
      const s = this.tiles[i], t = list[i];
      s.node.active = true;
      if (terrain?.width) {
        const sunrise = tx === 0 ? this.assets.sunriseStone : null;
        const flipX = sunrise?.width && (t.x / tile) % 2 !== 0;
        const flipY = sunrise?.width && (t.y / tile) % 2 !== 0;
        const mirror = (flipX ? 1 : 0) + (flipY ? 2 : 0);
        const terrainMat = sunrise?.width ? this.sunriseMats[mirror] ?? null : this.terrainMat;
        if (s.customMaterial !== terrainMat) s.customMaterial = terrainMat;
        s.spriteFrame = sunrise?.width
          ? frameFor(sunrise, 0, 0, 512, 512)
          : frameFor(terrain, (tx % 2) * 512, Math.floor(tx / 2) * 512, 512, 512);
        s.node.setScale(flipX ? -1 : 1, flipY ? -1 : 1);
        // Legacy dest is tile*sx+1 wide from the top-left corner.
        const dw = tile * GROUND.sx + 1, dh = tile * GROUND.sy + 1;
        ui(s.node, dw, dh);
        s.node.setPosition(GROUND.x + t.x * GROUND.sx + dw / 2,
          -(vh / 2 + t.y * GROUND.sy + dh / 2));
      }
    }
    for (let i = list.length; i < this.tiles.length; i++) this.tiles[i].node.active = false;
  }
  private bakeEscortRoute(g: any, vh: number, escort: any) {
    const o = escort?.boat;
    const key = !escort?.routePoints?.length ? 'none'
      : `${escort.waypoint}:${Math.round(o.x / 40)}:${Math.round(o.y / 40)}`;
    if (key === this.escortRouteKey) return;
    this.escortRouteKey = key;
    const gfx = this.escortRoute;
    gfx.clear();
    if (!escort?.routePoints?.length) return;
    gfx.lineWidth = 2.5;
    gfx.strokeColor = toColor(escort.stopped ? '#ffad8a88' : '#f4dc9888');
    const pts = escort.routePoints;
    // Baked dashes along the remaining route.
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      for (let t = 0; t < len; t += 15) {
        const t1 = Math.min(len, t + 8), u0 = t / len, u1 = t1 / len;
        gfx.moveTo(a.x + (b.x - a.x) * u0, -(a.y + (b.y - a.y) * u0));
        gfx.lineTo(a.x + (b.x - a.x) * u1, -(a.y + (b.y - a.y) * u1));
      }
    }
    gfx.stroke();
  }
  private arenaEnabled(g: any) {
    return !!this.arena && !g.inCamp && g.region?.terrain === 0;
  }
  private viewCamera(g: any, height: number) {
    if (!this.arenaEnabled(g)) return g.camera;
    const lead = height / GROUND.sy;
    const bounds = g.world.layout;
    const south = clamp((bounds.height / 2 - g.player.y - 335) / 200, 0, 1);
    return {
      x: clamp(g.camera.x, g.player.x - 66, g.player.x + 66),
      y: clamp(g.camera.y, g.player.y - lead * (.115 + south * .085), g.player.y - lead * .10),
    };
  }
  sync(g: any, viewportHeight: number, dt: number, lowQuality = false) {
    this.lowQuality = lowQuality;
    this.now = g.visualTime;
    const vh = viewportHeight;
    const camera = this.viewCamera(g, vh);
    const shakeOn = g.profile?.settings?.shake && g.shake > 0;
    const sx = shakeOn ? (Math.sin(g.visualTime * 118) * 0.72 + Math.cos(g.visualTime * 211) * 0.28) * g.shake * 28 : 0;
    const sy = shakeOn ? (Math.cos(g.visualTime * 97) * 0.72 + Math.sin(g.visualTime * 179) * 0.28) * g.shake * 18 : 0;
    this.node.setPosition(-W / 2 + sx, vh / 2 + sy);
    const pos = (x: number, y: number, z = 0) => {
      const p = project(x, y, z, camera);
      p.y += vh / 2 - GROUND.y;
      return p;
    };
    this.bakeStatic(g, vh);
    this.groundNode.setPosition(GROUND.x - camera.x * GROUND.sx,
      camera.y * GROUND.sy - vh / 2);
    this.groundNode.setScale(GROUND.sx, GROUND.sy);
    this.brightArena = this.arenaEnabled(g);
    if (this.arena) {
      this.arena.ground.node.active = this.brightArena;
      if (this.brightArena) this.arena.sync(vh, camera, g.world.layout);
    }
    const showPlaza = !this.brightArena && g.region.terrain === 0 && !!this.plaza.customMaterial;
    this.plaza.node.active = showPlaza;
    this.terrainNode.active = !this.brightArena && !showPlaza;
    if (showPlaza) {
      ui(this.plaza.node, W, vh);
      this.plaza.node.setPosition(W / 2, -vh / 2);
      this.plazaView.set(g.camera.x * GROUND.sx / 101, g.camera.y * GROUND.sy / 65, W, vh);
      this.plaza.customMaterial!.setProperty('plazaView', this.plazaView);
    } else if (!this.brightArena) this.syncTiles(g, vh);
    if (this.tileLowQ !== lowQuality) {
      this.tileLowQ = lowQuality;
      for (const s of this.tiles) s.customMaterial = lowQuality ? null : this.terrainMat;
    }
    this.terrainNode.setPosition(-g.camera.x * GROUND.sx, g.camera.y * GROUND.sy);
    const frame = S.describeFrame(g, pos, D, W, vh);
    this.bakeEscortRoute(g, vh, frame.escort);
    // Escort dynamic guide: rings, lines, endpoint badge — a fixed piece.
    if (frame.escort) {
      this.escortPiece.node.active = true;
      this.applyDescriptor(this.escortPiece, {
        key: 'escortGuide', rings: frame.escort.rings, bars: [], labels: [],
        badges: frame.escort.badges, lines: frame.escort.lines, icons: [],
        beams: [], glows: [], rects: [], sprite: null,
      });
    } else this.escortPiece.hideAll();
    // Below-actor world elements: hazard telegraphs, drops, area markers.
    const below = [...frame.hazards, ...frame.drops, ...frame.areas];
    const belowIds = below.map((d: any) => d.key);
    for (const id of S.diffKeys(this.belowLive, belowIds).exit) {
      this.pieces.get(id)?.hideAll();
      this.belowLive.delete(id);
    }
    for (const d of below) {
      let piece = this.pieces.get(d.key);
      if (!piece) {
        piece = new Piece(this, this.belowNode);
        this.pieces.set(d.key, piece);
      }
      this.belowLive.add(d.key);
      this.applyDescriptor(piece, d);
    }
    // Y-sorted actors with persistent nodes per id.
    const actors = S.collectActors(g);
    const desiredIds = actors.map(a => a.id);
    const { enter, exit } = S.diffKeys(this.live, desiredIds);
    for (const id of exit) {
      const piece = this.pieces.get(id);
      if (piece) piece.hideAll();
      this.live.delete(id);
    }
    for (const actor of actors) {
      let piece = this.pieces.get(actor.id);
      if (!piece) {
        piece = new Piece(this, this.actorsNode);
        this.pieces.set(actor.id, piece);
      }
      this.live.add(actor.id);
      const d = S.describeActor(actor, g, pos, D, W);
      if (showPlaza && actor.kind === 'prop' && d.sprite) {
        const x = d.sprite.x;
        if (this.propMat ? x > 113 && x < W - 113 : x > 62 && x < W - 62) {
          piece.hideAll();
          continue;
        }
      }
      piece.node.active = true;
      piece.node.setPosition(0, 0);
      this.applyDescriptor(piece, d);
    }
    // Apply sibling order only where it actually changed.
    for (const op of S.siblingOps(this.order, desiredIds)) {
      const piece = this.pieces.get(op.id);
      if (piece) piece.node.setSiblingIndex(op.index);
    }
    this.order = desiredIds;
    if (frame.moveTarget) {
      const m = frame.moveTarget;
      this.moveTarget.node.active = true;
      this.moveTarget.edge.color = toColor(m.stroke);
      ui(this.moveTarget.node, m.rx * 2, m.ry * 2);
      this.moveTarget.node.setPosition(m.x, -m.y);
    } else this.moveTarget.node.active = false;
    // Skill VFX, projectiles, particles, floating texts, area dynamics.
    this.fx.sync(g, pos, GROUND, QUALITY, this.brightArena, lowQuality);
    this.fxLive = this.fx.livePrims;
    // Overlay fog + damage flash.
    ui(this.overlayFog.node, W, vh);
    this.overlayFog.node.setPosition(W / 2, -(vh / 2));
    this.overlayFog.color = g.region.terrain === 0 ? new Color(255, 236, 175, 0) : new Color(11, 32, 47, 37);
    ui(this.overlayFlash.node, W, vh);
    this.overlayFlash.node.setPosition(W / 2, -(vh / 2));
    const uFlash = Math.max(0, Math.min(1, (g.unleashFlash || 0) / 0.52));
    if (uFlash > 0.01) {
      const a = Math.round(255 * Math.min(0.46, uFlash * uFlash * 0.55));
      this.overlayFlash.color = new Color(255, 238, 176, a);
    } else {
      this.overlayFlash.color = new Color(211, 77, 50, Math.round(255 * frame.flash));
    }
  }
}
