import { UNITS_PER_TILE as U, floorDiv, type EntityId, type Units } from "@llmstealth/core";
import type { BlockKind, Occupancy } from "./occupancy.js";

// A step of the walk: entering tile (tx, ty) across the unit edge (axis, ex, ey).
export type EdgeTest = (axis: "h" | "v", ex: number, ey: number) => boolean;
export type TileTest = (tx: number, ty: number) => boolean;

// The one shared line walk for sight, sound, light and fire.
// Integer grid walk (Amanatides-Woo with cross-multiplied crossings) from (x0, y0) to (x1, y1) in units. Returns true
// when some crossed edge or entered tile tests blocked; the start tile is never tested, so an eye on a wall tile or a
// lamp over a prop still sees out. A segment through an exact grid corner is blocked only when both L-shaped ways
// round the corner are, so a ray grazing the end of a single wall slips past it but a closed wall corner stops it.
export function walkBlocked(x0: number, y0: number, x1: number, y1: number, edge: EdgeTest, tile: TileTest): boolean {
  let tx = floorDiv(x0, U);
  let ty = floorDiv(y0, U);
  const tx1 = floorDiv(x1, U);
  const ty1 = floorDiv(y1, U);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const sx = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  const sy = dy > 0 ? 1 : dy < 0 ? -1 : 0;
  const adx = dx < 0 ? -dx : dx;
  const ady = dy < 0 ? -dy : dy;
  const vLine = (cx: number) => (sx > 0 ? cx + 1 : cx);
  const hLine = (cy: number) => (sy > 0 ? cy + 1 : cy);
  let guard = (tx1 - tx < 0 ? tx - tx1 : tx1 - tx) + (ty1 - ty < 0 ? ty - ty1 : ty1 - ty) + 2;
  while ((tx !== tx1 || ty !== ty1) && guard-- > 0) {
    // Distance to the next v and h grid lines, compared as nx/adx vs ny/ady without dividing.
    const nx = sx === 0 ? -1 : Math.abs(vLine(tx) * U - x0);
    const ny = sy === 0 ? -1 : Math.abs(hLine(ty) * U - y0);
    const cmp = sx === 0 ? 1 : sy === 0 ? -1 : nx * ady - ny * adx;
    if (cmp < 0) {
      if (edge("v", vLine(tx), ty)) return true;
      tx += sx;
    } else if (cmp > 0) {
      if (edge("h", tx, hLine(ty))) return true;
      ty += sy;
    } else {
      const viaX = edge("v", vLine(tx), ty) || tile(tx + sx, ty) || edge("h", tx + sx, hLine(ty));
      const viaY = edge("h", tx, hLine(ty)) || tile(tx, ty + sy) || edge("v", vLine(tx), ty + sy);
      if (viaX && viaY) return true;
      tx += sx;
      ty += sy;
    }
    if (tile(tx, ty)) return true;
  }
  return false;
}

export type EdgeCost = (axis: "h" | "v", ex: number, ey: number) => number;
export type TileCost = (tx: number, ty: number) => number;

// The same walk as walkBlocked, summing costs instead of stopping at the first block. Through an exact grid corner the
// cheaper L-shaped way counts, matching walkBlocked's "blocked only if both ways are". Stops once the sum reaches
// `limit`, since callers only need to know it is out of budget.
export function walkCost(x0: number, y0: number, x1: number, y1: number, edge: EdgeCost, tile: TileCost, limit: number): number {
  let tx = floorDiv(x0, U);
  let ty = floorDiv(y0, U);
  const tx1 = floorDiv(x1, U);
  const ty1 = floorDiv(y1, U);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const sx = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  const sy = dy > 0 ? 1 : dy < 0 ? -1 : 0;
  const adx = dx < 0 ? -dx : dx;
  const ady = dy < 0 ? -dy : dy;
  const vLine = (cx: number) => (sx > 0 ? cx + 1 : cx);
  const hLine = (cy: number) => (sy > 0 ? cy + 1 : cy);
  let guard = (tx1 - tx < 0 ? tx - tx1 : tx1 - tx) + (ty1 - ty < 0 ? ty - ty1 : ty1 - ty) + 2;
  let sum = 0;
  while ((tx !== tx1 || ty !== ty1) && guard-- > 0 && sum < limit) {
    const nx = sx === 0 ? -1 : Math.abs(vLine(tx) * U - x0);
    const ny = sy === 0 ? -1 : Math.abs(hLine(ty) * U - y0);
    const cmp = sx === 0 ? 1 : sy === 0 ? -1 : nx * ady - ny * adx;
    if (cmp < 0) {
      sum += edge("v", vLine(tx), ty);
      tx += sx;
    } else if (cmp > 0) {
      sum += edge("h", tx, hLine(ty));
      ty += sy;
    } else {
      const viaX = edge("v", vLine(tx), ty) + tile(tx + sx, ty) + edge("h", tx + sx, hLine(ty));
      const viaY = edge("h", tx, hLine(ty)) + tile(tx, ty + sy) + edge("v", vLine(tx), ty + sy);
      sum += viaX < viaY ? viaX : viaY;
      tx += sx;
      ty += sy;
    }
    sum += tile(tx, ty);
  }
  return sum;
}

// Grid edges (walls and edge solids), blocks, tile solids that pass `solid` and angled walls, all of the kind. The
// grid walk skips the start tile; angled walls are tested on the true line, so an eye in a tile a wall cuts through
// still cannot see across it.
export function lineBlocked(occ: Occupancy, floor: number, x0: Units, y0: Units, x1: Units, y1: Units, kind: BlockKind, solid: (e: EntityId) => boolean = () => true): boolean {
  return (
    walkBlocked(
      x0,
      y0,
      x1,
      y1,
      (axis, ex, ey) => occ.edgeBlocked(floor, axis, ex, ey, kind),
      (tx, ty) => occ.isBlock(floor, tx, ty) || occ.blockersAt(floor, tx, ty, kind).some(solid),
    ) || occ.segmentBlocks(floor, x0, y0, x1, y1, kind)
  );
}
