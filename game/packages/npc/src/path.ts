import type { EntityId, World } from "@llmstealth/core";
import { Inventory, Lockable, Solid, Transform, type EdgeAxis, type Occupancy } from "@llmstealth/gameplay-base";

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

  tilePassable(floor: number, x: number, y: number): boolean {
    if (this.occ.isBlock(floor, x, y)) return false;
    return !this.occ.blockersAt(floor, x, y, "move").some((e) => this.world.get(e, Solid)?.shape !== "circle");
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

  stepOpen(floor: number, x: number, y: number, dx: number, dy: number, rules: PathRules): boolean {
    if (dx === 0 || dy === 0) return this.orth(floor, x, y, dx, dy, rules, false);
    return (
      this.orth(floor, x, y, dx, 0, rules, true) &&
      this.orth(floor, x + dx, y, 0, dy, rules, true) &&
      this.orth(floor, x, y, 0, dy, rules, true) &&
      this.orth(floor, x, y + dy, dx, 0, rules, true)
    );
  }

  private orth(floor: number, x: number, y: number, dx: number, dy: number, rules: PathRules, strict: boolean): boolean {
    if (!this.tilePassable(floor, x + dx, y + dy)) return false;
    return dx !== 0
      ? this.edgePassable(floor, "v", x + Math.max(dx, 0), y, rules, strict)
      : this.edgePassable(floor, "h", x, y + Math.max(dy, 0), rules, strict);
  }

  private search(floor: number, from: Tile, to: Tile, rules: PathRules): Tile[] | null {
    if (!this.tilePassable(floor, to.x, to.y)) return null;
    const start = keyOf(from.x, from.y);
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
        if (closed.has(nk) || !this.stepOpen(floor, cx, cy, dx, dy, rules)) continue;
        const ng = cg + (dx !== 0 && dy !== 0 ? DIAG_COST : ORTH_COST);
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
