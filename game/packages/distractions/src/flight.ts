import { UNITS_PER_TILE as U, floorDiv, isqrt, truncDiv } from "@llmstealth/core";
import type { Occupancy } from "@llmstealth/gameplay-base";

export interface Pt {
  x: number;
  y: number;
}

// Pulls (x1, y1) back along the line from (x0, y0) so it is at most `range` away.
export function clampToRange(x0: number, y0: number, x1: number, y1: number, range: number): Pt {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const d = isqrt(dx * dx + dy * dy);
  if (d <= range) return { x: x1, y: y1 };
  return { x: x0 + truncDiv(dx * range, d), y: y0 + truncDiv(dy * range, d) };
}

const clampInto = (v: number, tile: number, inset: number) => Math.min(Math.max(v, tile * U + inset), (tile + 1) * U - 1 - inset);

// Where a throw from (x0, y0) to (x1, y1) comes down: the target, or just inside the last open tile before the first
// crossed edge or entered tile that blocks. Same integer grid walk as the sight ray (senses, combat), extended to
// report the crossing point: a segment through an exact grid corner is blocked only when both ways round are.
export function flightEnd(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  inset: number,
  edge: (axis: "h" | "v", ex: number, ey: number) => boolean,
  tile: (tx: number, ty: number) => boolean,
): Pt & { blocked: boolean } {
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
  // The crossing point on a vertical grid line X or a horizontal one Y, from the segment's own equation.
  const atX = (X: number): Pt => ({ x: X, y: y0 + truncDiv(dy * (X - x0), dx) });
  const atY = (Y: number): Pt => ({ x: x0 + truncDiv(dx * (Y - y0), dy), y: Y });
  const stop = (p: Pt) => ({ x: clampInto(p.x, tx, inset), y: clampInto(p.y, ty, inset), blocked: true });
  let guard = Math.abs(tx1 - tx) + Math.abs(ty1 - ty) + 2;
  while ((tx !== tx1 || ty !== ty1) && guard-- > 0) {
    const nx = sx === 0 ? -1 : Math.abs(vLine(tx) * U - x0);
    const ny = sy === 0 ? -1 : Math.abs(hLine(ty) * U - y0);
    const cmp = sx === 0 ? 1 : sy === 0 ? -1 : nx * ady - ny * adx;
    if (cmp < 0) {
      const p = atX(vLine(tx) * U);
      if (edge("v", vLine(tx), ty) || tile(tx + sx, ty)) return stop(p);
      tx += sx;
    } else if (cmp > 0) {
      const p = atY(hLine(ty) * U);
      if (edge("h", tx, hLine(ty)) || tile(tx, ty + sy)) return stop(p);
      ty += sy;
    } else {
      const p = { x: vLine(tx) * U, y: hLine(ty) * U };
      const viaX = edge("v", vLine(tx), ty) || tile(tx + sx, ty) || edge("h", tx + sx, hLine(ty));
      const viaY = edge("h", tx, hLine(ty)) || tile(tx, ty + sy) || edge("v", vLine(tx), ty + sy);
      if ((viaX && viaY) || tile(tx + sx, ty + sy)) return stop(p);
      tx += sx;
      ty += sy;
    }
  }
  return { x: x1, y: y1, blocked: false };
}

// Thrown items fly where sight goes: walls, closed doors and tall props stop them; low props and people do not.
export function throwEnd(occ: Occupancy | undefined, floor: number, x0: number, y0: number, x1: number, y1: number, inset: number): Pt & { blocked: boolean } {
  if (!occ) return { x: x1, y: y1, blocked: false };
  return flightEnd(
    x0,
    y0,
    x1,
    y1,
    inset,
    (axis, ex, ey) => occ.edgeBlocked(floor, axis, ex, ey, "sight"),
    (tx, ty) => occ.isBlock(floor, tx, ty) || occ.blockersAt(floor, tx, ty, "sight").some((e) => !occ.isDisc(e)),
  );
}

// Flight time from distance: ticksPerTile per whole tile, clamped to [min, max].
export function flightTicks(dist: number, ticksPerTile: number, min: number, max: number): number {
  const n = truncDiv(dist * ticksPerTile + U - 1, U);
  return Math.min(Math.max(n, min), max);
}
