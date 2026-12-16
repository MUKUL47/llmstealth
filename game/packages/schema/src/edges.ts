import { EDGE_BLOCKS, type EdgeRun, type TileRect } from "./map.js";
import type { AssetLookup } from "./entities.js";

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);

// Unit edges of one floor, keyed "x,y" per axis, valued with the index of the run that covers them.
export interface FloorEdges {
  h: Map<string, number>;
  v: Map<string, number>;
  // Off-map tiles count as solid, as the occupancy grid reads them.
  solid: (tx: number, ty: number) => boolean;
}

export function blockGrid(size: { w: number; h: number }, blocks: readonly TileRect[]): (tx: number, ty: number) => boolean {
  const grid = new Uint8Array(size.w * size.h);
  if (size.w > 0)
    for (const r of blocks)
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) grid[y * size.w + x] = 1;
  return (tx, ty) => tx < 0 || ty < 0 || tx >= size.w || ty >= size.h || grid[ty * size.w + tx] === 1;
}

// The two tiles a unit edge separates: above/below for "h", left/right for "v".
const sides = (axis: "h" | "v", x: number, y: number): [number, number, number, number] =>
  axis === "h" ? [x, y - 1, x, y] : [x - 1, y, x, y];

function units(axis: "h" | "v", x: number, y: number, len: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < len; i++) out.push(axis === "h" ? [x + i, y] : [x, y + i]);
  return out;
}

export function checkEdges(
  list: unknown,
  path: string,
  size: { w: number; h: number },
  blocks: readonly TileRect[],
  err: (path: string, msg: string) => void,
  warn: (path: string, msg: string) => void,
): FloorEdges {
  const solid = blockGrid(size, blocks);
  const out: FloorEdges = { h: new Map(), v: new Map(), solid };
  if (list === undefined) return out;
  if (!Array.isArray(list)) {
    err(path, "must be an array");
    return out;
  }
  const kinds: Array<string | undefined> = [];
  list.forEach((e: unknown, i) => {
    const ep = `${path}[${i}]`;
    if (!isObj(e)) return err(ep, "must be an object");
    if (!isInt(e.x) || !isInt(e.y) || !isInt(e.len)) return err(ep, "must be { x, y, len, axis } with integer grid values");
    if (e.axis !== "h" && e.axis !== "v") return err(`${ep}.axis`, `must be "h" or "v", got ${JSON.stringify(e.axis)}`);
    if (e.blocks !== undefined && !(EDGE_BLOCKS as readonly unknown[]).includes(e.blocks))
      return err(`${ep}.blocks`, `must be one of ${EDGE_BLOCKS.join(", ")} when given, got ${JSON.stringify(e.blocks)}`);
    if (e.len < 1) return err(`${ep}.len`, `must be at least 1, got ${e.len}`);
    const { x, y, len, axis } = e as unknown as EdgeRun;
    if (size.w > 0) {
      const inside =
        axis === "h" ? y >= 0 && y <= size.h && x >= 0 && x + len <= size.w : x >= 0 && x <= size.w && y >= 0 && y + len <= size.h;
      if (!inside) return err(ep, `${axis} edge ${x},${y} len ${len} leaves the ${size.w}x${size.h} map (grid lines 0..${size.w} and 0..${size.h})`);
    }
    const seen = out[axis];
    let overlapped = -1;
    let buried: [number, number] | undefined;
    for (const [ux, uy] of units(axis, x, y, len)) {
      const k = `${ux},${uy}`;
      const prev = seen.get(k);
      if (prev !== undefined && overlapped < 0) overlapped = prev;
      if (prev === undefined) seen.set(k, i);
      const [ax, ay, bx, by] = sides(axis, ux, uy);
      if (!buried && solid(ax, ay) && solid(bx, by)) buried = [ux, uy];
    }
    if (overlapped >= 0) err(ep, `overlaps edge ${overlapped} on the same ${axis} line`);
    if (buried) err(ep, `unit at ${buried[0]},${buried[1]} lies between two solid tiles (blocks or map border), where it does nothing`);
    kinds[i] = e.blocks === undefined ? "both" : (e.blocks as string);
  });

  // Same-kind runs that touch end to end are legal but the editor would have saved them as one run.
  list.forEach((e: unknown, i) => {
    if (kinds[i] === undefined) return;
    const { x, y, len, axis } = e as EdgeRun;
    const next = out[axis].get(axis === "h" ? `${x + len},${y}` : `${x},${y + len}`);
    if (next !== undefined && next !== i && kinds[next] === kinds[i])
      warn(`${path}[${i}]`, `meets edge ${next} end to end with the same kind; merge them into one run`);
  });
  return out;
}

const ROT_SWAP = (rot: unknown) => rot === 90 || rot === 270;

// Needs the asset lookup to know which assets snap to edges and their footprint, so it only runs when one is given.
export function checkPlacement(
  list: unknown,
  path: string,
  size: { w: number; h: number },
  edges: FloorEdges,
  lookup: AssetLookup,
  err: (path: string, msg: string) => void,
): void {
  if (!Array.isArray(list) || size.w < 1) return;
  list.forEach((e: unknown, i) => {
    if (!isObj(e) || typeof e.asset !== "string" || !isObj(e.at) || !isInt(e.at.x) || !isInt(e.at.y)) return;
    const ed = lookup(e.asset)?.editor;
    if (!ed) return;
    const ep = `${path}[${i}]`;
    const { x, y } = e.at;
    const swap = ROT_SWAP(e.rot);
    if (ed.snap === "edge") {
      // rot 0/180 sits on the h line at the top of tile `at`, rot 90/270 on the v line at its left; w runs along it.
      const axis = swap ? "v" : "h";
      const span = ed.footprint.w;
      if (axis === "h" ? x + span > size.w : y + span > size.h)
        return err(`${ep}.at`, `edge entity ${e.asset} of width ${span} at ${x},${y} runs off the map`);
      for (const [ux, uy] of units(axis, x, y, span)) {
        const wall = edges[axis].get(`${ux},${uy}`);
        if (wall !== undefined)
          return err(`${ep}.at`, `${e.asset} sits on ${axis} edge ${wall} at ${ux},${uy}; leave a gap in the wall run for it`);
        const [ax, ay, bx, by] = sides(axis, ux, uy);
        if (edges.solid(ax, ay) && edges.solid(bx, by))
          return err(`${ep}.at`, `${e.asset} at ${ux},${uy} sits between two solid tiles, with no floor on either side`);
      }
      return;
    }
    const [fw, fh] = swap ? [ed.footprint.h, ed.footprint.w] : [ed.footprint.w, ed.footprint.h];
    for (let ly = y + 1; ly < y + fh; ly++)
      for (let lx = x; lx < x + fw; lx++) {
        const wall = edges.h.get(`${lx},${ly}`);
        if (wall !== undefined) return err(`${ep}.at`, `${e.asset} straddles h edge ${wall} at ${lx},${ly}`);
      }
    for (let lx = x + 1; lx < x + fw; lx++)
      for (let ly = y; ly < y + fh; ly++) {
        const wall = edges.v.get(`${lx},${ly}`);
        if (wall !== undefined) return err(`${ep}.at`, `${e.asset} straddles v edge ${wall} at ${lx},${ly}`);
      }
  });
}
