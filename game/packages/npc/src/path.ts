import { UNITS_PER_TILE as U, floorDiv, type EntityId, type World } from "@llmstealth/core";
import {
  EDGE_HALF,
  Inventory,
  Lockable,
  Solid,
  Transform,
  circleHitsSeg,
  lineMeetsSeg,
  solidEdges,
  type EdgeAxis,
  type Occupancy,
  type Seg,
} from "@llmstealth/gameplay-base";

export interface Tile {
  x: number;
  y: number;
}

export interface PathRules {
  // Closed unlocked doors count as passable; locked ones only with a matching key in `keys`.
  openDoors: boolean;
  keys: readonly string[];
}

export const ORTH_COST = 10;
export const DIAG_COST = 14;
export const MAX_EXPANSIONS = 20000;

// Angled walls only (floors without segments plan exactly as before, so old maps keep their hashes).
// A guard's disc (77 units) plus a little: a planned move never grazes a wall it would then slide along.
export const PATH_RADIUS = 80;
// Extra room kept off angled walls where there is space: tiles closer than this cost more, and a smoothed line keeps it.
export const WALL_CLEARANCE = 24;
const TIGHT_COST = 6;
const PARTIAL_COST = 3;
// Path entries one smoothed line may skip; bounds the work per path and the size of every cross product.
const SMOOTH_WINDOW = 10;
// A grid wall is a box, not a capsule: its corners reach this much past the round end.
const BOX_CORNER = 8;

// Per tile on a floor with angled walls: 0 free, 1 cut by a wall but roomy, 2 tight, 3 a guard cannot stand there.
const FREE = 0;
const PARTIAL = 1;
const TIGHT = 2;
const NO_FIT = 3;

// Fixed neighbour order (E, S, W, N, then diagonals) is part of the tie-break, so it must never change.
const NEIGHBOURS: ReadonlyArray<readonly [number, number]> = [
  [1, 0], [0, 1], [-1, 0], [0, -1],
  [1, 1], [-1, 1], [-1, -1], [1, -1],
];

const KEY_SPAN = 65536;
const keyOf = (x: number, y: number): number => y * KEY_SPAN + x;

// A* on the tile grid. Same diagonal rule as Occupancy.canStep (both L-shaped paths open), but character solids
// (circles) are ignored because they move and the target itself stands on its tile, and closed doors follow the rules.
// A diagonal never crosses a closed door even when it may be opened, so the walker only meets doors on straight steps.
export class PathFinder {
  private cache = new Map<string, Tile[] | null>();
  private epoch = "";
  private readonly fits = new Map<number, Map<number, number>>();
  private doors = new Map<number, Set<string>>();
  readonly maxCache = 512;

  constructor(
    private readonly world: World,
    private readonly occ: Occupancy,
  ) {}

  // Door states are the only grid change the cache cares about; furniture is static in a level.
  setEpoch(sig: string): void {
    if (sig === this.epoch) return;
    this.epoch = sig;
    this.cache.clear();
    this.doors = new Map();
  }

  get cacheSize(): number {
    return this.cache.size;
  }

  // Tiles from the start (included) to the goal (included); null when unreachable.
  find(floor: number, from: Tile, to: Tile, rules: PathRules): Tile[] | null {
    const k = `${floor}:${from.x},${from.y}>${to.x},${to.y}:${rules.openDoors ? 1 : 0}:${[...rules.keys].sort(cmpStr).join(",")}`;
    const hit = this.cache.get(k);
    if (hit !== undefined) return hit && hit.map((t) => ({ ...t }));
    const res = this.search(floor, from, to, rules);
    if (this.cache.size >= this.maxCache) this.cache.clear();
    this.cache.set(k, res);
    return res && res.map((t) => ({ ...t }));
  }

  // Somewhere a guard can stand: no block or tile solid, and its centre clear of angled walls.
  tilePassable(floor: number, x: number, y: number): boolean {
    return this.gridPassable(floor, x, y) && this.fitClass(floor, x, y) !== NO_FIT;
  }

  private gridPassable(floor: number, x: number, y: number): boolean {
    if (this.occ.isBlock(floor, x, y)) return false;
    return !this.occ.blockersAt(floor, x, y, "move").some((e) => this.world.get(e, Solid)?.shape !== "circle");
  }

  private hasSegs(floor: number): boolean {
    return this.occ.segmentsOf(floor).length > 0;
  }

  private fitClass(floor: number, x: number, y: number): number {
    if (!this.hasSegs(floor) || this.occ.isBlock(floor, x, y)) return FREE;
    let grid = this.fits.get(floor);
    if (!grid) this.fits.set(floor, (grid = new Map()));
    const i = keyOf(x, y);
    let cls = grid.get(i);
    if (cls === undefined) {
      const cx = x * U + U / 2;
      const cy = y * U + U / 2;
      cls = !this.occ.discFits(floor, cx, cy, PATH_RADIUS)
        ? NO_FIT
        : !this.occ.discFits(floor, cx, cy, PATH_RADIUS + WALL_CLEARANCE)
          ? TIGHT
          : this.occ.isPartlyBlocked(floor, x, y)
            ? PARTIAL
            : FREE;
      grid.set(i, cls);
    }
    return cls;
  }

  // A disc of radius r moved in a straight line from a to b misses every angled wall. The closest approach of two
  // segments that do not cross is at an end of one of them, so four end tests and one crossing test are exact.
  private segSweepClear(floor: number, ax: number, ay: number, bx: number, by: number, r: number): boolean {
    for (const s of this.occ.segmentsIn(floor, Math.min(ax, bx) - r, Math.min(ay, by) - r, Math.max(ax, bx) + r, Math.max(ay, by) + r, "move")) {
      if (sweepHits(ax, ay, bx, by, r, s)) return false;
    }
    return true;
  }

  // The same sweep against grid walls, every door edge (open or shut, so the walker still meets each door on a
  // straight step), blocks and tile solids. Only smoothing asks this; A* steps keep the grid rules.
  private gridSweepClear(floor: number, ax: number, ay: number, bx: number, by: number, r: number): boolean {
    const R = r + BOX_CORNER;
    const tx0 = floorDiv(Math.min(ax, bx) - R, U);
    const ty0 = floorDiv(Math.min(ay, by) - R, U);
    const tx1 = floorDiv(Math.max(ax, bx) + R, U);
    const ty1 = floorDiv(Math.max(ay, by) + R, U);
    const doors = this.doorEdges(floor);
    const hit = (x0: number, y0: number, x1: number, y1: number, half: number) => sweepHits(ax, ay, bx, by, R, { ax: x0, ay: y0, bx: x1, by: y1, half });
    for (let ty = ty0; ty <= ty1 + 1; ty++) {
      for (let tx = tx0; tx <= tx1 + 1; tx++) {
        if (tx <= tx1 && ty <= ty1 && !this.gridPassable(floor, tx, ty)) {
          const x0 = tx * U;
          const y0 = ty * U;
          if (hit(x0, y0, x0 + U, y0, 0) || hit(x0, y0, x0, y0 + U, 0) || hit(x0 + U, y0, x0 + U, y0 + U, 0) || hit(x0, y0 + U, x0 + U, y0 + U, 0)) return false;
        }
        if (tx <= tx1 && (this.occ.isEdgeWall(floor, "h", tx, ty, "move") || doors.has(edgeKey("h", tx, ty))) && hit(tx * U, ty * U, (tx + 1) * U, ty * U, EDGE_HALF)) return false;
        if (ty <= ty1 && (this.occ.isEdgeWall(floor, "v", tx, ty, "move") || doors.has(edgeKey("v", tx, ty))) && hit(tx * U, ty * U, tx * U, (ty + 1) * U, EDGE_HALF)) return false;
      }
    }
    return true;
  }

  private doorEdges(floor: number): Set<string> {
    let set = this.doors.get(floor);
    if (set) return set;
    set = new Set();
    for (const e of this.world.query(Solid, Transform)) {
      const t = this.world.get(e, Transform)!;
      const s = this.world.get(e, Solid)!;
      if (t.floor !== floor || s.shape !== "edge") continue;
      for (const [axis, x, y] of solidEdges(t, s)) set.add(edgeKey(axis, x, y));
    }
    this.doors.set(floor, set);
    return set;
  }

  // String pulling: from each kept tile, the farthest later one (within the window) a guard can walk to in a straight
  // line with clearance off angled walls. Door crossings are never skipped (door edges count as walls here).
  private smooth(floor: number, path: Tile[]): Tile[] {
    const out = [path[0]!];
    const c = (t: Tile) => [t.x * U + U / 2, t.y * U + U / 2] as const;
    let i = 0;
    while (i < path.length - 1) {
      let j = Math.min(path.length - 1, i + SMOOTH_WINDOW);
      const [ax, ay] = c(path[i]!);
      for (; j > i + 1; j--) {
        const [bx, by] = c(path[j]!);
        if (this.segSweepClear(floor, ax, ay, bx, by, PATH_RADIUS + WALL_CLEARANCE) && this.gridSweepClear(floor, ax, ay, bx, by, PATH_RADIUS)) break;
      }
      out.push(path[j]!);
      i = j;
    }
    return out;
  }

  // Doors on the crossed edge that are closed right now, ascending id.
  closedDoors(floor: number, axis: EdgeAxis, x: number, y: number): EntityId[] {
    return this.occ.edgeBlockersAt(floor, axis, x, y, "move");
  }

  edgePassable(floor: number, axis: EdgeAxis, x: number, y: number, rules: PathRules, strict: boolean): boolean {
    if (this.occ.isEdgeWall(floor, axis, x, y, "move")) return false;
    const doors = this.closedDoors(floor, axis, x, y);
    if (doors.length === 0) return true;
    if (strict || !rules.openDoors) return false;
    return doors.every((d) => this.canOpen(d, rules));
  }

  canOpen(door: EntityId, rules: PathRules): boolean {
    const lock = this.world.get(door, Lockable);
    if (!lock || !lock.locked) return rules.openDoors;
    return rules.openDoors && lock.kind === "key" && lock.key !== "" && rules.keys.includes(lock.key);
  }

  // On angled-wall floors a step also needs the target centre to fit and the move between centres to miss every angled
  // wall. The L-shaped tiles of a diagonal are held to the grid rules only: a guard walking a 45-degree corridor
  // passes their corners, never their centres. `loose` is for leaving a tile the guard was pushed into: only the
  // centre line is checked, since the guard's disc already overlaps a wall there.
  stepOpen(floor: number, x: number, y: number, dx: number, dy: number, rules: PathRules, loose = false): boolean {
    const grid =
      dx === 0 || dy === 0
        ? this.orth(floor, x, y, dx, dy, rules, false)
        : this.orth(floor, x, y, dx, 0, rules, true) &&
          this.orth(floor, x + dx, y, 0, dy, rules, true) &&
          this.orth(floor, x, y, 0, dy, rules, true) &&
          this.orth(floor, x, y + dy, dx, 0, rules, true);
    if (!grid || !this.hasSegs(floor)) return grid;
    if (this.fitClass(floor, x + dx, y + dy) === NO_FIT) return false;
    const ax = x * U + U / 2;
    const ay = y * U + U / 2;
    const bx = ax + dx * U;
    const by = ay + dy * U;
    return loose ? !this.occ.segmentBlocks(floor, ax, ay, bx, by, "move") : this.segSweepClear(floor, ax, ay, bx, by, PATH_RADIUS);
  }

  private orth(floor: number, x: number, y: number, dx: number, dy: number, rules: PathRules, strict: boolean): boolean {
    if (!this.gridPassable(floor, x + dx, y + dy)) return false;
    return dx !== 0
      ? this.edgePassable(floor, "v", x + Math.max(dx, 0), y, rules, strict)
      : this.edgePassable(floor, "h", x, y + Math.max(dy, 0), rules, strict);
  }

  private search(floor: number, from: Tile, want: Tile, rules: PathRules): Tile[] | null {
    const to = this.reachableGoal(floor, want);
    if (!to) return null;
    const path = this.astar(floor, from, to, rules);
    if (!path || !this.hasSegs(floor)) return path;
    const smoothed = this.smooth(floor, path);
    // A guard pushed into a tile it cannot stand in heads straight for the next one instead of into the wall.
    if (smoothed.length > 1 && this.fitClass(floor, from.x, from.y) === NO_FIT) smoothed.shift();
    return smoothed;
  }

  // A goal tile an angled wall fills (the player pressed against it) is swapped for the first neighbour on the same
  // side of the wall that a guard fits on.
  private reachableGoal(floor: number, to: Tile): Tile | undefined {
    if (!this.gridPassable(floor, to.x, to.y)) return undefined;
    if (this.fitClass(floor, to.x, to.y) !== NO_FIT) return to;
    const cx = to.x * U + U / 2;
    const cy = to.y * U + U / 2;
    for (const [dx, dy] of NEIGHBOURS) {
      const n = { x: to.x + dx, y: to.y + dy };
      if (this.tilePassable(floor, n.x, n.y) && !this.occ.segmentBlocks(floor, cx, cy, cx + dx * U, cy + dy * U, "move")) return n;
    }
    return undefined;
  }

  private astar(floor: number, from: Tile, to: Tile, rules: PathRules): Tile[] | null {
    const start = keyOf(from.x, from.y);
    const looseStart = this.fitClass(floor, from.x, from.y) === NO_FIT;
    const goal = keyOf(to.x, to.y);
    if (start === goal) return [{ ...from }];
    const g = new Map<number, number>([[start, 0]]);
    const parent = new Map<number, number>();
    const closed = new Set<number>();
    const heap = new Heap();
    heap.push(h(from, to), h(from, to), start);
    let expansions = 0;
    while (heap.size > 0) {
      const cur = heap.pop();
      if (closed.has(cur)) continue;
      if (cur === goal) return rebuild(parent, start, goal);
      closed.add(cur);
      if (++expansions > MAX_EXPANSIONS) return null;
      const cx = cur % KEY_SPAN;
      const cy = (cur - cx) / KEY_SPAN;
      const cg = g.get(cur)!;
      for (const [dx, dy] of NEIGHBOURS) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0) continue;
        const nk = keyOf(nx, ny);
        if (closed.has(nk) || !this.stepOpen(floor, cx, cy, dx, dy, rules, looseStart && cur === start)) continue;
        const cls = this.fitClass(floor, nx, ny);
        const ng = cg + (dx !== 0 && dy !== 0 ? DIAG_COST : ORTH_COST) + (cls === TIGHT ? TIGHT_COST : cls === PARTIAL ? PARTIAL_COST : 0);
        const old = g.get(nk);
        if (old !== undefined && old <= ng) continue;
        g.set(nk, ng);
        parent.set(nk, cur);
        const nh = h({ x: nx, y: ny }, to);
        heap.push(ng + nh, nh, nk);
      }
    }
    return null;
  }
}

const cmpStr = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

const edgeKey = (axis: EdgeAxis, x: number, y: number): string => `${axis}${x},${y}`;

function sweepHits(ax: number, ay: number, bx: number, by: number, r: number, s: Seg): boolean {
  if (lineMeetsSeg(ax, ay, bx, by, s)) return true;
  if (circleHitsSeg(ax, ay, r, s) || circleHitsSeg(bx, by, r, s)) return true;
  const line: Seg = { ax, ay, bx, by, half: 0 };
  return circleHitsSeg(s.ax, s.ay, r + s.half, line) || circleHitsSeg(s.bx, s.by, r + s.half, line);
}

// Octile distance: admissible with costs 10 and 14.
function h(a: Tile, b: Tile): number {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  return ORTH_COST * Math.max(dx, dy) + (DIAG_COST - ORTH_COST) * Math.min(dx, dy);
}

function rebuild(parent: Map<number, number>, start: number, goal: number): Tile[] {
  const out: Tile[] = [];
  for (let k = goal; ; k = parent.get(k)!) {
    const x = k % KEY_SPAN;
    out.push({ x, y: (k - x) / KEY_SPAN });
    if (k === start) break;
  }
  return out.reverse();
}

// Min-heap ordered by (f, h, key): the key tie-break makes the expansion order, and so the path, fully deterministic.
class Heap {
  private f: number[] = [];
  private hh: number[] = [];
  private k: number[] = [];

  get size(): number {
    return this.k.length;
  }

  push(f: number, h: number, k: number): void {
    this.f.push(f);
    this.hh.push(h);
    this.k.push(k);
    let i = this.k.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(i, p)) break;
      this.swap(i, p);
      i = p;
    }
  }

  pop(): number {
    const top = this.k[0]!;
    const last = this.k.length - 1;
    this.swap(0, last);
    this.f.pop();
    this.hh.pop();
    this.k.pop();
    let i = 0;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let m = i;
      if (l < this.k.length && this.less(l, m)) m = l;
      if (r < this.k.length && this.less(r, m)) m = r;
      if (m === i) break;
      this.swap(i, m);
      i = m;
    }
    return top;
  }

  private less(a: number, b: number): boolean {
    return (this.f[a]! - this.f[b]! || this.hh[a]! - this.hh[b]! || this.k[a]! - this.k[b]!) < 0;
  }

  private swap(a: number, b: number): void {
    [this.f[a], this.f[b]] = [this.f[b]!, this.f[a]!];
    [this.hh[a], this.hh[b]] = [this.hh[b]!, this.hh[a]!];
    [this.k[a], this.k[b]] = [this.k[b]!, this.k[a]!];
  }
}

const finders = new WeakMap<World, PathFinder>();

// Derived per-world resource like the occupancy grid: never hashed, always rebuildable.
export function pathFinderOf(world: World, occ: Occupancy): PathFinder {
  let pf = finders.get(world);
  if (!pf) {
    pf = new PathFinder(world, occ);
    finders.set(world, pf);
  }
  return pf;
}

export function doorSignature(world: World): string {
  const parts: string[] = [];
  for (const e of world.query(Solid, Transform)) {
    const s = world.get(e, Solid)!;
    if (s.shape !== "edge") continue;
    parts.push(`${e}${s.active ? "c" : "o"}${world.get(e, Lockable)?.locked ? "l" : ""}`);
  }
  return parts.join(",");
}

export function keysOf(world: World, e: EntityId): readonly string[] {
  return world.get(e, Inventory)?.keys ?? [];
}
