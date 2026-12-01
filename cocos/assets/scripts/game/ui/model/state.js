// cc-free battle UI state: a faithful port of render.js View's modal state
// (panel/dialog/drawers) plus battle-view drawer toggling. Mixed into UiVm.
import { upgradeAvailability } from "../../../../../../src/upgrade-availability.js";
import { nextStoryNode } from "../../../../../../src/story.js";
import { GROUND } from "../../../../../../src/space.js";
import { battleGearY, battleDockY } from "./layout.js";

export class UiState {
  constructor(game, deps = {}) {
    this.game = game;
    this.viewportHeight = deps.viewportHeight || 800;
    this.topPad = deps.topPad || 0;
    this.bottomPad = deps.bottomPad || 0;
    this.touch = deps.touch ?? true;
    this.hotspots = [];
    this.ground = GROUND;
    this.initState();
  }
  // Widgets register fixed hit rects once; id-keyed, replaced on re-register.
  registerHotspot(b) {
    // Same id may exist in several layer trees (menu + battle both have a
    // confirmYes): dedupe per owner so hit() can skip an inactive tree and
    // still reach the visible twin.
    const i = this.hotspots.findIndex((h) => h.id === b.id && h.owner === b.owner);
    if (i >= 0) this.hotspots[i] = b; else this.hotspots.push(b);
  }
  unregisterHotspot(id) {
    const i = this.hotspots.findIndex((h) => h.id === id);
    if (i >= 0) this.hotspots.splice(i, 1);
  }
  initState() {
    this.panel = null; this.panelStack = []; this.itemId = null; this.dialog = null;
    this.page = 0; this.bagFilter = "all"; this.forgeTab = "forge";
    this.cultivationTab = "realm"; this.sealPicker = null;
    this.selectedEquipment = null; this.selectedGem = null;
    this.selectedRecipe = null; this.lateTab = null; this.trialTab = null;
    this.towerFloor = null;
    this.mapRegion = this.game.profile ? Math.floor(this.game.profile.unlocked / 8) : 0;
    this.keys = new Set();
    this.battleGearOpen = false; this.battleSkillsOpen = false;
    this.battleMoreOpen = false;
    this.worldTouch = null; this.drawerTouch = null;
    this.bagTouch = null; this.boonTouch = null;
    this.worldPointer = null; this.joystick = null;
    this.recovery = null; this.upgrades = null;
  }
  contentOffset() {
    if (!this.panel && !this.game.inCamp && (this.game.mode === "playing" || this.game.mode === "victory" || this.game.mode === "dead")) return 0;
    return this.topPad || 0;
  }
  hasUpgrade(action, ...ids) {
    const { profile, visualTime } = this.game;
    if (!this.upgrades || this.upgrades.profile !== profile || visualTime >= this.upgrades.until) {
      this.upgrades = {
        ...upgradeAvailability(profile, (item) => this.game.equipmentGain(item)),
        profile, until: visualTime + 0.5,
      };
    }
    return this.upgrades.has(action, ...ids);
  }
  hit(x, y) {
    return [...this.hotspots].reverse().find((b) => {
      if (b.disabled) return false;
      if (this.dialog && b.id !== "confirmYes" && b.id !== "confirmNo") return false;
      if (!this.dialog && this.game.boonOffer && !this.panel && !/^boon[0-2]$/.test(b.id)) return false;
      if (!this.dialog && this.itemId) {
        let owner = b.owner;
        while (owner && owner.name !== "detail") owner = owner.parent;
        if (!owner) return false;
      }
      if (b.owner) {
        // Widgets register their rect in parent-local design coords; resolve
        // the node's live design-space center by summing ancestor offsets
        // (y-down positions are stored negated), so moved drawers and buttons
        // hit-test correctly without re-registering.
        if (!b.owner.activeInHierarchy) return false;
        let cx = 0, cy = 0, n = b.owner;
        while (n && n.name !== "menu-ui" && n.name !== "native-ui" && n.name !== "Game Canvas") {
          cx += n.position.x; cy += n.position.y; n = n.parent;
        }
        return Math.abs(x - cx) <= b.w / 2 && Math.abs(y + cy) <= b.h / 2;
      }
      if (b.active === false) return false;
      return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    });
  }
  open(panel, { replace = false } = {}) {
    this.closeBattleDrawer(); this.battleSkillsOpen = false;
    this.panelStack ||= [];
    if (replace) {
      this.panelStack = [];
    } else if (this.panel && this.panel !== panel) {
      const existing = this.panelStack.findIndex((s) => s.panel === panel);
      if (existing >= 0) {
        this.panelStack.length = existing;
      } else {
        this.panelStack.push({
          panel: this.panel,
          page: this.page,
          forgeTab: this.forgeTab,
          cultivationTab: this.cultivationTab,
          growthTab: this.growthTab,
          lateTab: this.lateTab,
          collectionTab: this.collectionTab,
          bagFilter: this.bagFilter,
        });
      }
    }
    this.panel = panel; this.page = 0; this.itemId = null; this.sealPicker = null;
    this.upgrades = null;
    this.game.uiPaused = true; this.releaseInputs();
    if (panel === "map") this.mapRegion = Math.floor((this.game.profile?.unlocked || 0) / 8);
    if (panel === "story" && this.game.profile) this.storyChapter = nextStoryNode(this.game.profile).region;
    this.game?.emit?.("uiPanel");
  }
  back() {
    this.upgrades = null;
    if (this.dialog) {
      this.dialog = null;
      this.game.uiPaused = !!(this.panel || this.itemId || this.battleGearOpen || this.battleMoreOpen);
      return;
    }
    if (this.itemId) { this.itemId = null; this.game?.emit?.("uiClick"); return; }
    if (this.sealPicker) { this.sealPicker = null; this.game?.emit?.("uiClick"); return; }
    if (this.panel === "farmingResult" && this.game.profile?.farming.last)
      this.game.profile.farming.last.unread = false;
    if (this.panelStack && this.panelStack.length > 0) {
      const prev = this.panelStack.pop();
      this.panel = prev.panel;
      this.page = prev.page ?? 0;
      if (prev.forgeTab !== undefined) this.forgeTab = prev.forgeTab;
      if (prev.cultivationTab !== undefined) this.cultivationTab = prev.cultivationTab;
      if (prev.growthTab !== undefined) this.growthTab = prev.growthTab;
      if (prev.lateTab !== undefined) this.lateTab = prev.lateTab;
      if (prev.collectionTab !== undefined) this.collectionTab = prev.collectionTab;
      if (prev.bagFilter !== undefined) this.bagFilter = prev.bagFilter;
      this.itemId = null; this.sealPicker = null; this.dialog = null;
      this.game.uiPaused = true; this.releaseInputs();
      this.game?.emit?.("uiClick");
      return;
    }
    this.close();
  }
  close() {
    const hadOverlay = !!(this.panel || this.itemId || this.dialog);
    if (this.panel === "farmingResult" && this.game.profile?.farming.last)
      this.game.profile.farming.last.unread = false;
    this.battleGearOpen = false; this.battleMoreOpen = false;
    this.panel = null; this.panelStack = []; this.itemId = null; this.sealPicker = null; this.dialog = null;
    this.upgrades = null;
    this.game.uiPaused = false; this.releaseInputs(); this.game.saveNow();
    if (hadOverlay) this.game?.emit?.("uiClick");
  }
  confirm(title, message, action) {
    this.dialog = { title, message, action };
    this.game.uiPaused = true; this.releaseInputs();
  }
  confirmRetry(stage, action) {
    const progress = this.game.keepsCacheProgress(stage.id)
      ? "已开启的古匣和地上掉落保留，未开启的古匣需重新解封。"
      : "当前目标进度将重置。";
    this.confirm("重试本关", `已拾取物品保留。${progress}`, action);
  }
  confirmEntry(stage, action, force = false) {
    if (!force && !this.game.profile.completed.includes(stage.id)) { action(); return; }
    this.confirm("再度入境",
      "已拾取物品保留，当前目标进度重置；首通与主线补给只领一次。", action);
  }
  releaseInputs() {
    this.joystick = null; this.worldPointer = null; this.worldTouch = null;
    this.drawerTouch = null; this.bagTouch = null; this.boonTouch = null; this.keys.clear();
    this.game.setMove(0, 0); this.game.moveTarget = null;
  }
  // battle-view.js closeBattleDrawer + toggle()
  closeBattleDrawer() {
    this.battleGearOpen = false; this.battleMoreOpen = false;
    this.game.uiPaused = !!(this.panel || this.itemId || this.dialog);
  }
  toggleDrawer(kind) {
    const open = kind === "gear" ? this.battleGearOpen : kind === "more" ? this.battleMoreOpen : this.battleSkillsOpen;
    this.battleGearOpen = false; this.battleMoreOpen = false; this.battleSkillsOpen = false;
    if (!open) this[kind === "gear" ? "battleGearOpen" : kind === "more" ? "battleMoreOpen" : "battleSkillsOpen"] = true;
    this.game.uiPaused = !!(this.battleGearOpen || this.battleMoreOpen || this.panel || this.itemId || this.dialog);
    if (this.game.uiPaused) this.releaseInputs();
    this.game?.emit?.("uiPanel");
  }
  drawerTop() {
    return this.battleGearOpen ? battleGearY(this) : battleDockY(this) - 362;
  }
  key(code, down) {
    this.touch = false;
    if (!down) { this.keys.delete(code); this.keyboardMove(); return; }
    if (this.keys.has(code)) return;
    this.keys.add(code);
    const g = this.game;
    if (code === "Escape") {
      if (this.dialog) { this.dialog = null; g.uiPaused = !!(this.panel || this.itemId || this.battleGearOpen || this.battleMoreOpen); }
      else if (g.boonOffer) return;
      else if (this.itemId || this.sealPicker || this.panel) this.back();
      else if (this.battleGearOpen || this.battleMoreOpen) this.closeBattleDrawer();
      else if (this.battleSkillsOpen) this.battleSkillsOpen = false;
      else g.pause();
      return;
    }
    if (this.panel === "farmingResult" || this.dialog || g.boonOffer) return;
    if (code === "Enter") {
      if (g.mode === "home" && !this.panel) { g.start(); this.close(); }
      else if (g.mode === "victory" && !this.panel) g.nextStage();
      else if (g.paused && !this.panel) g.pause();
      return;
    }
    if (code === "KeyH") { this.open("help"); return; }
    if (!g.profile || g.mode === "home") return;
    const shortcuts = { KeyI: "bag", KeyM: "map", KeyC: "cultivation", KeyB: "forge", KeyG: "growth" };
    if (shortcuts[code]) {
      if (this.panel === shortcuts[code]) this.close(); else this.open(shortcuts[code]);
      return;
    }
    if (this.panel || this.dialog) return;
    if (code === "KeyP") g.pause();
    if (code === "KeyQ" || code === "Digit1") g.cast(0);
    if (code === "KeyE" || code === "Digit2") g.cast(1);
    if (code === "KeyF" || code === "Digit3") g.cast(2);
    if (code === "KeyR") g.usePotion();
    if (code === "KeyT") g.castArtifact();
    this.keyboardMove();
  }
  keyboardMove() {
    if (!this.game.active || this.game.inCamp || this.panel) return;
    const k = this.keys;
    this.game.setMove(
      +(k.has("KeyD") || k.has("ArrowRight")) - +(k.has("KeyA") || k.has("ArrowLeft")),
      +(k.has("KeyS") || k.has("ArrowDown")) - +(k.has("KeyW") || k.has("ArrowUp")));
  }
}

// TEMP two-way mirror: unported panels still draw/input through the legacy
// View, so panel-ish fields stay in sync between it and the native UiVm.
// Whichever side changed since the last frame wins; removed in handoff E/F.
export const MIRROR_FIELDS = [
  "panel", "itemId", "dialog", "page", "bagFilter", "forgeTab",
  "cultivationTab", "sealPicker", "selectedEquipment", "selectedGem",
  "selectedRecipe", "mapRegion", "storyChapter", "lateTab", "trialTab",
  "towerFloor", "battleGearOpen", "battleMoreOpen", "battleSkillsOpen",
  "salvageTier",
];
export function createMirror() {
  const last = new WeakMap();
  return (a, b) => {
    const prevA = last.get(a) || {}, prevB = last.get(b) || {};
    for (const f of MIRROR_FIELDS) {
      if (a[f] !== prevA[f]) b[f] = a[f];
      else if (b[f] !== prevB[f]) a[f] = b[f];
      prevA[f] = a[f]; prevB[f] = b[f];
    }
    last.set(a, prevA); last.set(b, prevB);
  };
}
