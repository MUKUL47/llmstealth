import { UNITS_PER_TILE as U, floorDiv, isqrt, truncDiv, type EntityId, type World } from "@llmstealth/core";
import { Solid, type Occupancy } from "@llmstealth/gameplay-base";

// A step of the walk: entering tile (tx, ty) across the unit edge (axis, ex, ey).
export type EdgeTest = (axis: "h" | "v", ex: number, ey: number) => boolean;
export type TileTest = (tx: number, ty: number) => boolean;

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

// Walls, blocks, closed doors and tall solids: anything the occupancy grid says blocks sight.
export function sightBlocked(occ: Occupancy | undefined, floor: number, x0: number, y0: number, x1: number, y1: number): boolean {
  if (!occ) return false;
  return walkBlocked(
    x0,
    y0,
    x1,
    y1,
    (axis, ex, ey) => occ.edgeBlocked(floor, axis, ex, ey, "sight"),
    (tx, ty) => occ.isBlock(floor, tx, ty) || occ.blockersAt(floor, tx, ty, "sight").length > 0,
  );
}

// Centre ray and two shoulder rays, the shoulders offset by `radius` perpendicular to the sight line.
export function clearRays(occ: Occupancy | undefined, floor: number, ex: number, ey: number, tx: number, ty: number, radius: number): number {
  const dx = tx - ex;
  const dy = ty - ey;
  const d2 = dx * dx + dy * dy;
  if (d2 === 0) return 3;
  const d = isqrt(d2);
  const ox = truncDiv(-dy * radius, d);
  const oy = truncDiv(dx * radius, d);
  let n = 0;
  if (!sightBlocked(occ, floor, ex, ey, tx, ty)) n++;
  if (!sightBlocked(occ, floor, ex, ey, tx + ox, ty + oy)) n++;
  if (!sightBlocked(occ, floor, ex, ey, tx - ox, ty - oy)) n++;
  return n;
}

// Low prop = a solid that blocks movement only and is not a character.
function isLowProp(world: World, e: EntityId, ignore: readonly EntityId[]): boolean {
  if (ignore.includes(e)) return false;
  const s = world.get(e, Solid);
  return !!s && s.blocks === "move" && s.shape !== "circle";
}

function lowWalkFrom(world: World, occ: Occupancy, floor: number, x0: number, y0: number, x1: number, y1: number, ignore: readonly EntityId[]): boolean {
  const isLow = (e: EntityId) => isLowProp(world, e, ignore);
  return walkBlocked(
    x0,
    y0,
    x1,
    y1,
    (axis, ex2, ey2) => occ.edgeBlockersAt(floor, axis, ex2, ey2, "move").some(isLow),
    (cx, cy) => occ.blockersAt(floor, cx, cy, "move").some(isLow),
  );
}

function lowWalk(world: World, occ: Occupancy, floor: number, x0: number, y0: number, x1: number, y1: number, ignore: readonly EntityId[]): boolean {
  // The walker never tests its start tile, so that one is checked here.
  if (occ.blockersAt(floor, floorDiv(x0, U), floorDiv(y0, U), "move").some((e) => isLowProp(world, e, ignore))) return true;
  return lowWalkFrom(world, occ, floor, x0, y0, x1, y1, ignore);
}

// A low prop on the last `reach` units of the centre ray.
export function lowPropOnRay(world: World, occ: Occupancy | undefined, floor: number, ex: number, ey: number, tx: number, ty: number, reach: number, ignore: readonly EntityId[]): boolean {
  if (!occ || !world.componentType(Solid.id)) return false;
  const dx = tx - ex;
  const dy = ty - ey;
  const d2 = dx * dx + dy * dy;
  if (d2 === 0) return false;
  const d = isqrt(d2);
  const r = reach < d ? reach : d;
  return lowWalk(world, occ, floor, tx - truncDiv(dx * r, d), ty - truncDiv(dy * r, d), tx, ty, ignore);
}

// The same three rays as clearRays: `clear` misses walls, closed doors and tall props; `low` of those also cross a low
// prop somewhere between eye and target. The observer's own tile is skipped, so a guard leaning on a desk still sees.
export function rayCounts(world: World, occ: Occupancy | undefined, floor: number, ex: number, ey: number, tx: number, ty: number, radius: number, ignore: readonly EntityId[]): { clear: number; low: number } {
  const dx = tx - ex;
  const dy = ty - ey;
  const d2 = dx * dx + dy * dy;
  if (d2 === 0) return { clear: 3, low: 0 };
  const d = isqrt(d2);
  const ox = truncDiv(-dy * radius, d);
  const oy = truncDiv(dx * radius, d);
  const lowOk = !!occ && !!world.componentType(Solid.id);
  let clear = 0;
  let low = 0;
  for (const [px, py] of [[tx, ty], [tx + ox, ty + oy], [tx - ox, ty - oy]] as const) {
    if (sightBlocked(occ, floor, ex, ey, px, py)) continue;
    clear++;
    if (lowOk && lowWalkFrom(world, occ!, floor, ex, ey, px, py, ignore)) low++;
  }
  return { clear, low };
}
