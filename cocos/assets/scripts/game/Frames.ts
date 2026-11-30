import { SpriteFrame, Texture2D, Rect } from 'cc';

// Atlas sub-rect SpriteFrames, created once and cached per texture object +
// rect. Runtime-created Texture2Ds can share an empty uuid, so key by the
// texture object itself, not its uuid.
const cache = new WeakMap<Texture2D, Map<string, SpriteFrame>>();
export function frameFor(image: { texture: Texture2D; width: number; height: number },
  x: number, y: number, w: number, h: number): SpriteFrame {
  let frames = cache.get(image.texture);
  if (!frames) { frames = new Map(); cache.set(image.texture, frames); }
  const key = `${x},${y},${w},${h}`;
  let frame = frames.get(key);
  if (!frame) {
    frame = new SpriteFrame();
    frame.texture = image.texture;
    frame.rect = new Rect(x, y, w, h);
    frame.packable = false;
    frames.set(key, frame);
  }
  return frame;
}
