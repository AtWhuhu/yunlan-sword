import { STAGES } from "./content.js";
import { MAPS, segmentDistance } from "./maps.js";
export const WORLD_VERSION = 6;
export function seeded(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}
export const range = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
// Region-themed scenic palettes from cloudwake-props (0..3, 8..12, 14).
const PALETTES = [
  [8, 0, 2, 3],
  [1, 0, 2, 12],
  [8, 9, 9, 14],
  [10, 2, 2, 11],
  [8, 0, 11, 14],
  [10, 9, 9, 11],
];
export function makeWorld(stageId, camp = false) {
  const stage = STAGES[stageId],
    layout = MAPS[stage.region],
    random = seeded(9283 + stage.region * 1093),
    props = [];
  // 战场只沿边缘放置少量山石装饰，中场空出。
  if (!camp)
    for (let i = 0; i < 40 && props.length < 10; i++) {
      const side = random() < 0.5 ? -1 : 1,
        x = side * (layout.width / 2 - 40 - random() * 90),
        y = (random() - 0.5) * (layout.height - 160);
      if (
        range({ x, y }, layout.spawn) < 260 ||
        props.some((p) => range(p, { x, y }) < 150) ||
        layout.pools?.some((p) => range(p, { x, y }) < (layout.poolRadius || 0) + 60)
      )
        continue;
      const base = random() < 0.6 ? (random() < 0.8 ? (stage.region % 2 ? 0 : 1) : 2) : 3;
      props.push({
        id: `p${i}`,
        x,
        y,
        type: (PALETTES[stage.region] || [0, 1, 2, 3])[base],
        size: base < 2 ? 130 + random() * 65 : 55 + random() * 45,
        radius: base < 2 ? 24 : base === 2 ? 27 : 18,
      });
    }
  return { props, objects: [], camp, layout };
}
export function groundExists(layout, x, y) {
  return (
    Math.abs(x) <= layout.width / 2 &&
    Math.abs(y) <= layout.height / 2 &&
    (!layout.islands ||
      layout.islands.some((p) => Math.hypot(x - p.x, y - p.y) < p.r - 14))
  );
}
export function terrainAt(world, x, y, time = 0) {
  const layout = world.layout;
  if (!layout || world.camp) return "ground";
  if (layout === MAPS[1] && Math.abs(x - Math.sin(y / 260) * 150) < 60)
    return "water";
  if (layout === MAPS[2]) return "ice";
  if (layout.pools?.some((p) => Math.hypot(x - p.x, y - p.y) < layout.poolRadius))
    return "lava";
  if (layout.tideRadius && time % 24 < 12 && Math.hypot(x, y) < layout.tideRadius)
    return "water";
  return "ground";
}
export function canStand(world, x, y) {
  return (
    groundExists(world.layout || MAPS[0], x, y) &&
    !world.props.some((p) => Math.hypot(p.x - x, p.y - y) < p.radius + 14)
  );
}
export function moveBody(world, body, dx, dy) {
  if (!canStand(world, body.x, body.y)) unstuckBody(world, body);
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 4));
  for (let n = 0; n < steps; n++) {
    const next = { x: body.x + dx / steps, y: body.y + dy / steps };
    if (travelClear(world, body, next)) {
      body.x = next.x;
      body.y = next.y;
      continue;
    }
    if (travelClear(world, body, { x: next.x, y: body.y })) body.x = next.x;
    if (travelClear(world, body, { x: body.x, y: next.y })) body.y = next.y;
  }
  body.x = clamp(body.x, -world.layout.width / 2, world.layout.width / 2);
  body.y = clamp(body.y, -world.layout.height / 2, world.layout.height / 2);
}
function travelClear(world, a, b) {
  return (
    canStand(world, b.x, b.y) &&
    !world.props.some((p) => {
      const r = p.radius + 14;
      if (
        p.x < Math.min(a.x, b.x) - r ||
        p.x > Math.max(a.x, b.x) + r ||
        p.y < Math.min(a.y, b.y) - r ||
        p.y > Math.max(a.y, b.y) + r
      )
        return false;
      return segmentDistance(p.x, p.y, a, b) < r - 1e-7;
    })
  );
}
export function unstuckBody(world, body) {
  if (
    canStand(world, body.x, body.y) &&
    Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4).some((a) =>
      travelClear(world, body, {
        x: body.x + Math.cos(a) * 12,
        y: body.y + Math.sin(a) * 12,
      }),
    )
  )
    return false;
  for (let r = 8; r <= 160; r += 8)
    for (let i = 0; i < 16; i++) {
      const p = {
        x: body.x + Math.cos((i * Math.PI) / 8) * r,
        y: body.y + Math.sin((i * Math.PI) / 8) * r,
      };
      if (
        canStand(world, p.x, p.y) &&
        (range(p, world.layout.spawn) < 25 ||
          pathTo(world, p, world.layout.spawn).length)
      ) {
        Object.assign(body, p);
        return true;
      }
    }
  if (canStand(world, world.layout.spawn.x, world.layout.spawn.y)) {
    Object.assign(body, world.layout.spawn);
    return true;
  }
  return false;
}

// A small shared navigation grid also keeps monsters on floating-island bridges.
// It is built once per map; reverse distance fields are reused while a target stays in its cell.
export function pathTo(world, from, target, budget = { remaining: Infinity }) {
  const step = 65,
    l = world.layout,
    nx = Math.floor(l.width / step) + 1,
    ny = Math.floor(l.height / step) + 1;
  const point = (id) => ({
    x: (id % nx) * step - l.width / 2,
    y: Math.floor(id / nx) * step - l.height / 2,
  });
  const clear = (a, b) => {
    if (
      world.props.some((p) => segmentDistance(p.x, p.y, a, b) < p.radius + 16)
    )
      return false;
    const count = Math.ceil(range(a, b) / 18);
    for (let i = 1; i <= count; i++)
      if (
        !canStand(
          world,
          a.x + ((b.x - a.x) * i) / count,
          a.y + ((b.y - a.y) * i) / count,
        )
      )
        return false;
    return true;
  };
  if (!world.nav) {
    const cells = new Uint8Array(nx * ny);
    for (let i = 0; i < cells.length; i++) {
      const p = point(i);
      cells[i] = canStand(world, p.x, p.y) ? 1 : 0;
    }
    world.nav = { cells, fields: new Map(), links: new Map() };
  }
  const indexOf = (p) => {
    const gx = clamp(Math.round((p.x + l.width / 2) / step), 0, nx - 1),
      gy = clamp(Math.round((p.y + l.height / 2) / step), 0, ny - 1);
    let best = -1,
      distance = Infinity;
    for (let y = Math.max(0, gy - 3); y <= Math.min(ny - 1, gy + 3); y++)
      for (let x = Math.max(0, gx - 3); x <= Math.min(nx - 1, gx + 3); x++) {
        const id = y * nx + x,
          q = point(id),
          d = range(p, q);
        if (
          world.nav.cells[id] &&
          d < distance &&
          (!canStand(world, p.x, p.y) || clear(p, q))
        ) {
          best = id;
          distance = d;
        }
      }
    return best;
  };
  const goal = indexOf(target),
    start = indexOf(from);
  if (goal < 0 || start < 0) return [];
  const neighbors = (id) => {
    if (world.nav.links.has(id)) return world.nav.links.get(id);
    const x = id % nx,
      y = Math.floor(id / nx),
      out = [];
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ]) {
      const xx = x + dx,
        yy = y + dy,
        next = yy * nx + xx;
      if (xx < 0 || yy < 0 || xx >= nx || yy >= ny || !world.nav.cells[next])
        continue;
      if (
        dx &&
        dy &&
        (!world.nav.cells[y * nx + xx] || !world.nav.cells[yy * nx + x])
      )
        continue;
      if (!clear(point(id), point(next))) continue;
      out.push(next);
    }
    world.nav.links.set(id, out);
    return out;
  };
  let field = world.nav.fields.get(goal);
  if (!field) {
    field = { previous: new Int32Array(nx * ny).fill(-1), queue: [goal], head: 0 };
    field.previous[goal] = goal;
    if (world.nav.fields.size > 10) world.nav.fields.clear();
    world.nav.fields.set(goal, field);
  }
  const { previous, queue } = field;
  while (previous[start] < 0 && field.head < queue.length && budget.remaining > 0) {
    const current = queue[field.head++];
    budget.remaining--;
    for (const next of neighbors(current))
      if (previous[next] < 0) {
        previous[next] = current;
        queue.push(next);
      }
  }
  if (previous[start] < 0) return [];
  const route = [];
  for (let id = start; id !== goal && route.length < nx * ny; id = previous[id])
    route.push(point(id));
  route.push(point(goal));
  return route;
}
