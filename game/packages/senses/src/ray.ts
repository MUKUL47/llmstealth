import { UNITS_PER_TILE as U, floorDiv, isqrt, truncDiv, type EntityId, type World } from "@llmstealth/core";
import { Solid, lineBlocked, walkBlocked, type Occupancy } from "@llmstealth/gameplay-base";

// The walk moved to gameplay-base so every line test shares it; re-exported for existing importers.
export { walkBlocked, walkCost, type EdgeCost, type EdgeTest, type TileCost, type TileTest } from "@llmstealth/gameplay-base";

// Walls, blocks, closed doors and tall solids: anything the occupancy grid says blocks sight.
export function sightBlocked(occ: Occupancy | undefined, floor: number, x0: number, y0: number, x1: number, y1: number): boolean {
  return !!occ && lineBlocked(occ, floor, x0, y0, x1, y1, "sight");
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
