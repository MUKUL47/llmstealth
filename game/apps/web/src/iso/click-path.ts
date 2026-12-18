// Click-to-move routes (loop 1, gameplay critic 5): A* on the sim's walkable tile grid and string pulling so the player
// walks straight lines instead of tile zigzags. Client only: the route turns into the same per-tick move intents as
// the keys, so replays and the state hash never see it.
// Loop 2 (gameplay 1-2, ux 1-2): tiles near guards, in cones and in light cost more, a click behind a closed door walks
// to the door, and the "nearest reachable" fallback is only taken when it is close to the click and not a detour.
import { UNITS_PER_TILE, type EntityId } from "@llmstealth/core";

export interface Pt {
  x: number;
  y: number;
}

export interface Nav {
  w: number;
  h: number;
  // A tile a mover can stand on.
  open(x: number, y: number): boolean;
  // Whether a mover on (x, y) can step to the 8-neighbour (x + dx, y + dy).
  step(x: number, y: number, dx: number, dy: number): boolean;
  // Cost multiplier (>= 1) for entering a tile; absent means 1 everywhere.
  cost?(x: number, y: number): number;
  // A side step blocked only by a closed door (no wall), so a click behind it can walk to it.
  door?(x: number, y: number, dx: number, dy: number): boolean;
}

export interface Route {
  // Floor points to walk through in order; the last is where the walk ends.
  waypoints: Pt[];
  // False when the click was not reachable and the route ends at a tile that is (near the click, or at a door).
  reached: boolean;
  // The closed door the walk stops at: the tile in front of it and the step through it.
  door?: { x: number; y: number; dx: number; dy: number };
}

// Fallback limits (loop 2 FIXLIST C2): a stand-in tile at most this far from the click, reached by a path at most
// this many times the straight line to it; otherwise the click is refused.
export const FALLBACK_MAX_TILES = 2;
export const FALLBACK_MAX_DETOUR = 1.5;

// The player's disc radius (90 units of 256), tiles: smoothed lines and the route's end keep this clear of walls.
export const BODY_HALF = 0.36;
const ORTH = 10;
const DIAG = 14;
const NEIGHBOURS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
];

const octile = (ax: number, ay: number, bx: number, by: number) => {
  const dx = Math.abs(ax - bx);
  const dy = Math.abs(ay - by);
  return ORTH * Math.max(dx, dy) + (DIAG - ORTH) * Math.min(dx, dy);
};

interface Search {
  parent: Int32Array;
  found: boolean;
  goal: number;
  // The searched tile nearest the click in a straight line.
  best: number;
  bestD: number;
}

function search(nav: Nav, sx: number, sy: number, to: Pt, through: boolean, maxExpansions: number): Search {
  const tx = Math.floor(to.x);
  const ty = Math.floor(to.y);
  const w = nav.w;
  const n = w * nav.h;
  const g = new Float64Array(n).fill(Infinity);
  const parent = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const heap: number[] = [];
  const f = new Float64Array(n);
  const push = (i: number) => {
    heap.push(i);
    let c = heap.length - 1;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (f[heap[p]!]! <= f[i]!) break;
      heap[c] = heap[p]!;
      c = p;
    }
    heap[c] = i;
  };
  const pop = () => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length) {
      let p = 0;
      for (;;) {
        const l = 2 * p + 1;
        if (l >= heap.length) break;
        const r = l + 1;
        const m = r < heap.length && f[heap[r]!]! < f[heap[l]!]! ? r : l;
        if (f[heap[m]!]! >= f[last]!) break;
        heap[p] = heap[m]!;
        p = m;
      }
      heap[p] = last;
    }
    return top;
  };
  const start = sy * w + sx;
  const goal = tx >= 0 && ty >= 0 && tx < w && ty < nav.h && nav.open(tx, ty) ? ty * w + tx : -1;
  g[start] = 0;
  f[start] = octile(sx, sy, tx, ty);
  push(start);
  let best = start;
  let bestD = Math.hypot(sx + 0.5 - to.x, sy + 0.5 - to.y);
  let found = false;
  let expansions = 0;
  while (heap.length && expansions++ < maxExpansions) {
    const i = pop();
    if (closed[i]) continue;
    closed[i] = 1;
    if (i === goal) {
      found = true;
      break;
    }
    const x = i % w;
    const y = (i - x) / w;
    const d = Math.hypot(x + 0.5 - to.x, y + 0.5 - to.y);
    if (d < bestD - 1e-9) {
      best = i;
      bestD = d;
    }
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= nav.h) continue;
      const k = ny * w + nx;
      if (closed[k]) continue;
      if (!nav.step(x, y, dx, dy) && !(through && (dx === 0 || dy === 0) && nav.door?.(x, y, dx, dy))) continue;
      // The tile's cost multiplies the step, so the octile heuristic (cost 1) stays admissible.
      const ng = g[i]! + (dx && dy ? DIAG : ORTH) * Math.max(1, nav.cost?.(nx, ny) ?? 1);
      if (ng >= g[k]!) continue;
      g[k] = ng;
      parent[k] = i;
      f[k] = ng + octile(nx, ny, tx, ty);
      push(k);
    }
  }
  return { parent, found, goal, best, bestD };
}

const chain = (s: Search, end: number, w: number): Pt[] => {
  const tiles: Pt[] = [];
  for (let c = end; c !== -1; c = s.parent[c]!) tiles.push({ x: (c % w) + 0.5, y: Math.floor(c / w) + 0.5 });
  return tiles.reverse();
};

export const pathLength = (from: Pt, pts: readonly Pt[]): number => pts.reduce((a, q, i) => a + Math.hypot(q.x - (i ? pts[i - 1]!.x : from.x), q.y - (i ? pts[i - 1]!.y : from.y)), 0);

// A* toward the clicked tile, weighted by nav.cost. When the click cannot be reached: a closed door on the way makes
// the door the end; otherwise the searched tile nearest the click stands in, within the fallback limits; otherwise
// there is no route (undefined), and the walker must not move.
// The open way round wins unless it is this long and this many times the way through a closed door.
export const DOOR_DETOUR_TILES = 8;
export const DOOR_DETOUR_RATIO = 2.5;

export function planRoute(nav: Nav, from: Pt, to: Pt, maxExpansions = 6000): Route | undefined {
  const sx = Math.floor(from.x);
  const sy = Math.floor(from.y);
  if (sx < 0 || sy < 0 || sx >= nav.w || sy >= nav.h) return undefined;
  const w = nav.w;
  const finish = (tiles: Pt[], end: Pt | undefined, reached: boolean, door?: Route["door"]): Route => {
    if (end) tiles[tiles.length - 1] = end;
    tiles[0] = { x: from.x, y: from.y };
    return { waypoints: smooth(nav, tiles).slice(1), reached, ...(door ? { door } : {}) };
  };
  const a = search(nav, sx, sy, to, false, maxExpansions);
  // The click itself is the last point when its tile was reached (held off the tile's closed sides, where the body
  // could never stand).
  const open = a.found ? finish(chain(a, a.goal, w), standable(nav, to), true) : undefined;
  if (open && (!nav.door || pathLength(from, open.waypoints) <= DOOR_DETOUR_TILES)) return open;
  if (nav.door) {
    const b = search(nav, sx, sy, to, true, maxExpansions);
    // A click just past a locked door with a long way round (c1-l3: the stacks' passage door, 30 tiles round through
    // the desk room) means "through here": stop at the door and say when it opens, not a walk through the guards.
    if (open && (!b.found || pathLength(from, open.waypoints) <= DOOR_DETOUR_RATIO * pathLength(from, chain(b, b.goal, w)))) return open;
    if (b.found) {
      const tiles = chain(b, b.goal, w);
      for (let i = 1; i < tiles.length; i++) {
        const p = tiles[i - 1]!;
        const q = tiles[i]!;
        const dx = Math.round(q.x - p.x);
        const dy = Math.round(q.y - p.y);
        if (nav.step(Math.floor(p.x), Math.floor(p.y), dx, dy)) continue;
        const kept = tiles.slice(0, i);
        // Stop against the door, as close as the body allows.
        const end = standable(nav, { x: p.x + dx * 0.49, y: p.y + dy * 0.49 });
        if (kept.length === 1) return { waypoints: Math.hypot(end.x - from.x, end.y - from.y) > 0.05 ? [end] : [], reached: false, door: { x: Math.floor(p.x), y: Math.floor(p.y), dx, dy } };
        return finish(kept, end, false, { x: Math.floor(p.x), y: Math.floor(p.y), dx, dy });
      }
    }
  }
  if (open) return open;
  if (a.best === sy * w + sx || a.bestD > FALLBACK_MAX_TILES) return undefined;
  const tiles = chain(a, a.best, w);
  const end = tiles[tiles.length - 1]!;
  const route = finish(tiles, undefined, false);
  const straight = Math.hypot(end.x - from.x, end.y - from.y);
  // Under a tile the 1.5x rule is noise; a short hop round a pillar is fine.
  if (pathLength(from, route.waypoints) > Math.max(FALLBACK_MAX_DETOUR * straight, straight + 1)) return undefined;
  return route;
}

// A point in its tile moved in from every side the body cannot cross, so the walk can actually end on it.
export function standable(nav: Nav, p: Pt): Pt {
  const tx = Math.floor(p.x);
  const ty = Math.floor(p.y);
  const r = BODY_HALF + 0.02;
  let { x, y } = p;
  if (!nav.step(tx, ty, -1, 0)) x = Math.max(x, tx + r);
  if (!nav.step(tx, ty, 1, 0)) x = Math.min(x, tx + 1 - r);
  if (!nav.step(tx, ty, 0, -1)) y = Math.max(y, ty + r);
  if (!nav.step(tx, ty, 0, 1)) y = Math.min(y, ty + 1 - r);
  return { x, y };
}

// From each kept point, the farthest later one a body can walk to in a straight line, without the shortcut crossing
// costlier tiles than the tile path it replaces (a pulled string would otherwise cut back through a guard's cone).
export function smooth(nav: Nav, pts: Pt[]): Pt[] {
  if (pts.length <= 2) return pts.slice();
  const out = [pts[0]!];
  const tileCost = (p: Pt) => Math.max(1, nav.cost?.(Math.floor(p.x), Math.floor(p.y)) ?? 1);
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    const ok = (j: number) => {
      if (!lineClear(nav, pts[i]!, pts[j]!)) return false;
      if (!nav.cost) return true;
      let allowed = 1;
      for (let k = i; k <= j; k++) allowed = Math.max(allowed, tileCost(pts[k]!));
      return lineMaxCost(nav, pts[i]!, pts[j]!) <= allowed + 1e-6;
    };
    while (j > i + 1 && !ok(j)) j--;
    out.push(pts[j]!);
    i = j;
  }
  return out;
}

// Three parallel lines (centre and both body edges) sampled every 0.2 tiles: every tile they enter must be open and
// every tile change a legal step, which also catches edge walls and closed doors between tiles.
export function lineClear(nav: Nav, a: Pt, b: Pt): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return true;
  const px = (-dy / len) * BODY_HALF;
  const py = (dx / len) * BODY_HALF;
  const n = Math.ceil(len / 0.2);
  for (const o of [0, 1, -1]) {
    let cx = Math.floor(a.x + px * o);
    let cy = Math.floor(a.y + py * o);
    if (!nav.open(cx, cy)) return false;
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const x = Math.floor(a.x + dx * t + px * o);
      const y = Math.floor(a.y + dy * t + py * o);
      if (x === cx && y === cy) continue;
      if (Math.abs(x - cx) > 1 || Math.abs(y - cy) > 1 || !nav.open(x, y) || !nav.step(cx, cy, x - cx, y - cy)) return false;
      cx = x;
      cy = y;
    }
  }
  return true;
}

// The costliest tile a body-wide line touches.
export function lineMaxCost(nav: Nav, a: Pt, b: Pt): number {
  if (!nav.cost) return 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const n = Math.max(1, Math.ceil(len / 0.2));
  const px = len > 1e-6 ? (-dy / len) * BODY_HALF : 0;
  const py = len > 1e-6 ? (dx / len) * BODY_HALF : 0;
  let m = 1;
  for (const o of [0, 1, -1]) for (let k = 0; k <= n; k++) m = Math.max(m, nav.cost(Math.floor(a.x + (dx * k) / n + px * o), Math.floor(a.y + (dy * k) / n + py * o)));
  return m;
}

// What the nav needs from the sim's occupancy grid (gameplay-base Occupancy).
export interface OccupancyLike {
  isBlock(floor: number, tx: number, ty: number): boolean;
  blockersAt(floor: number, tx: number, ty: number, kind?: "move"): EntityId[];
  isDisc(e: EntityId): boolean;
  edgeBlocked(floor: number, axis: "h" | "v", x: number, y: number, kind?: "move"): boolean;
  isEdgeWall(floor: number, axis: "h" | "v", x: number, y: number, kind?: "move"): boolean;
  edgeBlockersAt(floor: number, axis: "h" | "v", x: number, y: number, kind?: "move"): EntityId[];
  segmentBlocks(floor: number, x0: number, y0: number, x1: number, y1: number, kind?: "move"): boolean;
}

// Occupancy.canStep's rules (no corner cutting, edge walls, closed doors, angled walls between centres), except that
// character discs do not block: they move, and the route's cost keeps it off guards instead.
export function occupancyNav(occ: OccupancyLike, floor: number, w: number, h: number, cost?: (x: number, y: number) => number): Nav {
  const U = UNITS_PER_TILE;
  const open = (x: number, y: number) => !occ.isBlock(floor, x, y) && occ.blockersAt(floor, x, y, "move").every((e) => occ.isDisc(e));
  const cut = (x: number, y: number, dx: number, dy: number) => occ.segmentBlocks(floor, x * U + U / 2, y * U + U / 2, (x + dx) * U + U / 2, (y + dy) * U + U / 2, "move");
  const orth = (x: number, y: number, dx: number, dy: number) =>
    open(x + dx, y + dy) && !cut(x, y, dx, dy) && !(dx !== 0 ? occ.edgeBlocked(floor, "v", x + Math.max(dx, 0), y, "move") : occ.edgeBlocked(floor, "h", x, y + Math.max(dy, 0), "move"));
  return {
    w,
    h,
    open,
    ...(cost ? { cost } : {}),
    door: (x, y, dx, dy) => doorOnStep(occ, floor, x, y, dx, dy) !== undefined && open(x + dx, y + dy) && !cut(x, y, dx, dy),
    step: (x, y, dx, dy) =>
      dx === 0 || dy === 0
        ? orth(x, y, dx, dy)
        : !cut(x, y, dx, dy) && orth(x, y, dx, 0) && orth(x + dx, y, 0, dy) && orth(x, y, 0, dy) && orth(x, y + dy, dx, 0),
  };
}

// The door entity closing the side between (x, y) and its orthogonal neighbour, if that side has no wall.
export function doorOnStep(occ: OccupancyLike, floor: number, x: number, y: number, dx: number, dy: number): EntityId | undefined {
  if ((dx !== 0) === (dy !== 0)) return undefined;
  const axis = dx !== 0 ? "v" : "h";
  const ex = dx !== 0 ? x + Math.max(dx, 0) : x;
  const ey = dy !== 0 ? y + Math.max(dy, 0) : y;
  if (occ.isEdgeWall(floor, axis, ex, ey, "move")) return undefined;
  return occ.edgeBlockersAt(floor, axis, ex, ey, "move")[0];
}
