import { STAGES } from "./content.js";
export const WORLD_LIMIT = 1280;
export const POINTS = [
  { x: -370, y: 530 },
  { x: 470, y: -40 },
  { x: -380, y: -680 },
];
export const ESCORT_ROUTE = [
  { x: -420, y: 450 },
  { x: 430, y: 100 },
  { x: -470, y: -200 },
  { x: 460, y: -520 },
  { x: -330, y: -850 },
  { x: 0, y: -1090 },
];
export function seeded(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}
export const range = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export function makeWorld(stageId, camp = false) {
  const stage = STAGES[stageId],
    random = seeded(9283 + stage.region * 1093),
    props = [];
  const protectedPoints = [{ x: 0, y: 920 }, { x: 0, y: 0 }, ...POINTS];
  for (let i = 0; i < 155; i++) {
    const x = (random() * 2 - 1) * WORLD_LIMIT,
      y = (random() * 2 - 1) * WORLD_LIMIT;
    // A broad winding road remains passable through the entire map.
    const road = Math.abs(x - Math.sin(y / 400) * 150) < 150;
    if (road || protectedPoints.some((p) => range({ x, y }, p) < 145)) continue;
    const type =
      random() < 0.68 ? (random() < 0.8 ? (stage.region % 2 ? 0 : 1) : 2) : 3;
    props.push({
      id: `p${i}`,
      x,
      y,
      type,
      size: type < 2 ? 130 + random() * 65 : 55 + random() * 45,
      radius: type < 2 ? 24 : type === 2 ? 27 : 18,
    });
  }
  const objects = [];
  if (camp) {
    objects.push(
      { id: "spring", type: "spring", x: 0, y: 730, radius: 0 },
      { id: "forge", type: "forge", x: 170, y: 500, radius: 30 },
      { id: "portal", type: "portal", x: -100, y: 240, radius: 0 },
    );
    return {
      props: props.filter((p) => p.y < -100 || Math.abs(p.x) > 390),
      objects,
      camp,
    };
  }
  if (["altar", "cache", "rift", "elite"].includes(stage.type)) {
    const n = stage.target;
    for (let i = 0; i < n; i++)
      objects.push({
        id: `o${i}`,
        type: stage.type,
        ...POINTS[i],
        progress: 0,
        done: false,
        activated: false,
        radius: 0,
      });
  }
  if (stage.type === "escort")
    objects.push({
      id: "escort",
      type: "escort",
      x: 0,
      y: 730,
      hp: 1000 + stageId * 30,
      maxHP: 1000 + stageId * 30,
      waypoint: 0,
      radius: 0,
    });
  if (stage.type === "boss")
    objects.push({
      id: "bossGate",
      type: "bossGate",
      x: 0,
      y: -510,
      done: false,
      radius: 0,
    });
  return { props, objects, camp };
}
export function canStand(world, x, y) {
  return (
    Math.abs(x) <= WORLD_LIMIT &&
    Math.abs(y) <= WORLD_LIMIT &&
    !world.props.some((p) => Math.hypot(p.x - x, p.y - y) < p.radius + 14)
  );
}
export function moveBody(world, body, dx, dy) {
  if (canStand(world, body.x + dx, body.y + dy)) {
    body.x += dx;
    body.y += dy;
    return;
  }
  if (canStand(world, body.x + dx, body.y)) body.x += dx;
  if (canStand(world, body.x, body.y + dy)) body.y += dy;
  body.x = clamp(body.x, -WORLD_LIMIT, WORLD_LIMIT);
  body.y = clamp(body.y, -WORLD_LIMIT, WORLD_LIMIT);
}
