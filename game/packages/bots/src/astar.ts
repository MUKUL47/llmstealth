import { isqrt } from "@llmstealth/core";
import type { Grid } from "./grid.js";

export interface Tile {
  x: number;
  y: number;
}

export interface PathQuery {
  from: Tile;
  // Goal test on a tile; the heuristic aims at `towards`.
  isGoal: (x: number, y: number) => boolean;
  // Heuristic target; absent makes the search a plain nearest-goal Dijkstra.
  towards?: Tile;
  keys: readonly string[];
  ignoreLocks?: boolean;
  // Extra cost of entering a tile, >= 0.
  tileCost?: (x: number, y: number) => number;
  maxExpansions?: number;
}

const ORTH = 10;
const DIAG = 14;
const DOOR = 20;
const NEIGHBOURS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

// Min-heap of [f, tie, index]; the tie counter makes pop order independent of insertion details, so paths are stable.
class Heap {
  private a: number[] = [];
  get size(): number {
    return this.a.length / 3;
  }
  push(f: number, tie: number, i: number): void {
    const a = this.a;
    a.push(f, tie, i);
    let c = a.length / 3 - 1;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (!less(a, c, p)) break;
      swap(a, c, p);
      c = p;
    }
  }
  pop(): number {
    const a = this.a;
    const top = a[2]!;
    const n = a.length / 3 - 1;
    swap(a, 0, n);
    a.length = n * 3;
    let p = 0;
    for (;;) {
      const l = 2 * p + 1;
      const r = l + 1;
      let m = p;
      if (l < n && less(a, l, m)) m = l;
      if (r < n && less(a, r, m)) m = r;
      if (m === p) break;
      swap(a, p, m);
      p = m;
    }
    return top;
  }
}
const less = (a: number[], i: number, j: number) => a[i * 3]! < a[j * 3]! || (a[i * 3] === a[j * 3] && a[i * 3 + 1]! < a[j * 3 + 1]!);
function swap(a: number[], i: number, j: number): void {
  for (let k = 0; k < 3; k++) {
    const t = a[i * 3 + k]!;
    a[i * 3 + k] = a[j * 3 + k]!;
    a[j * 3 + k] = t;
  }
}

function heuristic(x: number, y: number, t: Tile | undefined): number {
  if (!t) return 0;
  const dx = Math.abs(x - t.x);
  const dy = Math.abs(y - t.y);
  return ORTH * Math.max(dx, dy) + (DIAG - ORTH) * Math.min(dx, dy);
}

// Tiles from the first step to the goal (the start is not included); undefined when no goal is reachable.
export function findPath(grid: Grid, q: PathQuery): Tile[] | undefined {
  return findRoute(grid, q)?.path;
}

export function findRoute(grid: Grid, q: PathQuery): { path: Tile[]; cost: number } | undefined {
  const w = grid.w;
  const n = w * grid.h;
  const g = new Int32Array(n).fill(-1);
  const from = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const heap = new Heap();
  const start = q.from.y * w + q.from.x;
  g[start] = 0;
  heap.push(heuristic(q.from.x, q.from.y, q.towards), 0, start);
  let tie = 1;
  let expansions = 0;
  const max = q.maxExpansions ?? n * 4;
  while (heap.size > 0) {
    const i = heap.pop();
    if (closed[i]) continue;
    closed[i] = 1;
    const x = i % w;
    const y = (i - x) / w;
    if (q.isGoal(x, y)) {
      const out: Tile[] = [];
      for (let c = i; c !== start; c = from[c]!) out.push({ x: c % w, y: (c - (c % w)) / w });
      return { path: out.reverse(), cost: g[i]! };
    }
    if (++expansions > max) return undefined;
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx;
      const ny = y + dy;
      if (!grid.inside(nx, ny)) continue;
      const ni = ny * w + nx;
      if (closed[ni]) continue;
      const s = grid.step(x, y, dx, dy, q.keys, q.ignoreLocks ?? false);
      if (!s.ok) continue;
      const cost = g[i]! + (dx !== 0 && dy !== 0 ? DIAG : ORTH) + (s.doors.length > 0 ? DOOR : 0) + (q.tileCost ? q.tileCost(nx, ny) : 0);
      if (g[ni] !== -1 && cost >= g[ni]!) continue;
      g[ni] = cost;
      from[ni] = i;
      heap.push(cost + heuristic(nx, ny, q.towards), tie++, ni);
    }
  }
  return undefined;
}

export const tileDist = (ax: number, ay: number, bx: number, by: number): number => isqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));
