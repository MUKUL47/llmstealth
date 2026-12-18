// Danger costs for click-to-move routes and the objective arrow (loop 2 FIXLIST C1, C10): a route treats a guard's
// body and the tiles round it, his cone and lit floor as dearer ground, so A* walks round them when it can and through
// them only when nothing else reaches the click.

// Multipliers on a tile's step cost (FIXLIST C1).
export const BODY_COST = 20;
export const CONE_COST = 10;
export const LIT_COST = 1.5;
// Chebyshev tiles round a watcher's own tile that count as his body.
const BODY_RING = 1;

export interface Watcher {
  x: number;
  y: number;
  // Facing, degrees, 0 along +x (the sim's Transform.rot).
  rot: number;
  // Cone half-angle cosine and range in tiles (the sim's Observer); range 0 for a body with no cone.
  cosHalf: number;
  range: number;
  // A camera has a cone and no body to walk into.
  body: boolean;
}

export interface DangerInput {
  w: number;
  h: number;
  watchers: readonly Watcher[];
  // Whether a sightline from tile a may step to its 8-neighbour (the sim's sight rules); absent sees through walls.
  sightStep?(x: number, y: number, dx: number, dy: number): boolean;
  lit?(x: number, y: number): boolean;
}

// Tile walk from a to b, one 8-neighbour step at a time, each step checked against the sight rules.
export function tileSight(ax: number, ay: number, bx: number, by: number, step: (x: number, y: number, dx: number, dy: number) => boolean): boolean {
  let x = ax;
  let y = ay;
  const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
  for (let k = 1; k <= n; k++) {
    const nx = Math.round(ax + ((bx - ax) * k) / n);
    const ny = Math.round(ay + ((by - ay) * k) / n);
    if (!step(x, y, nx - x, ny - y)) return false;
    x = nx;
    y = ny;
  }
  return true;
}

export function dangerGrid(d: DangerInput): Float32Array {
  const { w, h } = d;
  const g = new Float32Array(w * h).fill(1);
  if (d.lit) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d.lit(x, y)) g[y * w + x] = LIT_COST;
  const raise = (x: number, y: number, c: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = y * w + x;
    if (g[i]! < c) g[i] = c;
  };
  for (const o of d.watchers) {
    const ox = Math.floor(o.x);
    const oy = Math.floor(o.y);
    if (o.range > 0) {
      const fx = Math.cos((o.rot * Math.PI) / 180);
      const fy = Math.sin((o.rot * Math.PI) / 180);
      const r = Math.ceil(o.range);
      for (let y = oy - r; y <= oy + r; y++)
        for (let x = ox - r; x <= ox + r; x++) {
          const vx = x + 0.5 - o.x;
          const vy = y + 0.5 - o.y;
          const dist = Math.hypot(vx, vy);
          if (dist > o.range || dist < 1e-6 || (vx * fx + vy * fy) / dist < o.cosHalf) continue;
          if (d.sightStep && !tileSight(ox, oy, x, y, d.sightStep)) continue;
          raise(x, y, CONE_COST);
        }
    }
    if (o.body) for (let y = oy - BODY_RING; y <= oy + BODY_RING; y++) for (let x = ox - BODY_RING; x <= ox + BODY_RING; x++) raise(x, y, BODY_COST);
  }
  return g;
}

// A body watcher the walk's next `ahead` tiles of path would bring the player within `reach` of, if any.
export function bodyAhead(from: { x: number; y: number }, path: readonly { x: number; y: number }[], watchers: readonly Watcher[], ahead: number, reach: number): Watcher | undefined {
  let left = ahead;
  let a = from;
  for (const b of path) {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.ceil(Math.min(len, left) / 0.1));
    for (let k = 0; k <= n; k++) {
      const t = Math.min(len, left) * (k / n);
      const px = len > 1e-6 ? a.x + ((b.x - a.x) * t) / len : a.x;
      const py = len > 1e-6 ? a.y + ((b.y - a.y) * t) / len : a.y;
      // Walking away from a body he already stands near is fine; walking closer into reach is not.
      for (const o of watchers) {
        const dp = Math.hypot(o.x - px, o.y - py);
        if (o.body && dp < reach && dp < Math.hypot(o.x - from.x, o.y - from.y) - 0.05) return o;
      }
    }
    left -= len;
    if (left <= 0) break;
    a = b;
  }
  return undefined;
}
