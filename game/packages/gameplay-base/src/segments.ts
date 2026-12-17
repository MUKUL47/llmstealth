import { UNITS_PER_TILE, distSq, floorDiv, isqrt, truncDiv, type Units } from "@llmstealth/core";

// Map segment coordinates are sixteenths of a tile; one sixteenth is this many units.
export const SEG_UNITS = UNITS_PER_TILE / 16;
export const SEG_THICKNESS_DEFAULT = 2;
// Long walls are cut into pieces no longer than this on either axis, which keeps every cross product in the capsule
// test far below 2^53 even against a mover sweeping at top speed.
export const SEG_PIECE_MAX: Units = 2 * UNITS_PER_TILE;

// An angled wall in units: the centre line a-b, swept by a disc of radius `half` (a capsule).
export interface Seg {
  ax: Units;
  ay: Units;
  bx: Units;
  by: Units;
  half: Units;
}

export interface SegmentInput {
  a: readonly [number, number];
  b: readonly [number, number];
  thickness?: number;
}

// Sixteenths to units, cut into pieces of at most SEG_PIECE_MAX per axis. Piece ends are computed by index, so the
// pieces of one wall share exact end points.
export function segmentPieces(s: SegmentInput): Seg[] {
  const ax = s.a[0] * SEG_UNITS;
  const ay = s.a[1] * SEG_UNITS;
  const dx = s.b[0] * SEG_UNITS - ax;
  const dy = s.b[1] * SEG_UNITS - ay;
  const half = ((s.thickness ?? SEG_THICKNESS_DEFAULT) * SEG_UNITS) / 2;
  const span = Math.max(Math.abs(dx), Math.abs(dy));
  const n = Math.max(1, floorDiv(span + SEG_PIECE_MAX - 1, SEG_PIECE_MAX));
  const out: Seg[] = [];
  for (let i = 0; i < n; i++) {
    out.push({
      ax: ax + truncDiv(dx * i, n),
      ay: ay + truncDiv(dy * i, n),
      bx: ax + truncDiv(dx * (i + 1), n),
      by: ay + truncDiv(dy * (i + 1), n),
      half,
    });
  }
  return out;
}

// Strict < like circleHitsBox, so a mover can rest flush against the wall. Exact in integers: the perpendicular case
// compares cross^2 with R^2 * |d|^2 instead of dividing.
export function circleHitsSeg(cx: Units, cy: Units, r: Units, s: Seg): boolean {
  const R = r + s.half;
  const dx = s.bx - s.ax;
  const dy = s.by - s.ay;
  const t = (cx - s.ax) * dx + (cy - s.ay) * dy;
  const l2 = dx * dx + dy * dy;
  if (t <= 0) return distSq(cx, cy, s.ax, s.ay) < R * R;
  if (t >= l2) return distSq(cx, cy, s.bx, s.by) < R * R;
  const cross = dx * (cy - s.ay) - dy * (cx - s.ax);
  const ac = cross < 0 ? -cross : cross;
  // Cheap reject that also keeps the square below 2^53 for far-off points.
  if (ac >= R * (isqrt(l2) + 1)) return false;
  return ac * ac < R * R * l2;
}

// Nearest contact with the capsule: squared gap to its surface and the outward normal (not unit length). `end` is
// true off the ends, where the capsule is round like a disc; between them the side is flat.
export function segContact(cx: Units, cy: Units, s: Seg): { d: number; nx: number; ny: number; end: boolean } | undefined {
  const dx = s.bx - s.ax;
  const dy = s.by - s.ay;
  const t = (cx - s.ax) * dx + (cy - s.ay) * dy;
  const l2 = dx * dx + dy * dy;
  if (t <= 0 || t >= l2) {
    const px = t <= 0 ? s.ax : s.bx;
    const py = t <= 0 ? s.ay : s.by;
    const d2 = distSq(cx, cy, px, py);
    if (d2 === 0) return undefined;
    const gap = Math.max(0, isqrt(d2) - s.half);
    return { d: gap * gap, nx: cx - px, ny: cy - py, end: true };
  }
  const cross = dx * (cy - s.ay) - dy * (cx - s.ax);
  if (cross === 0) return undefined;
  const ac = cross < 0 ? -cross : cross;
  const gap = Math.max(0, truncDiv(ac, isqrt(l2)) - s.half);
  const sign = cross > 0 ? 1 : -1;
  return { d: gap * gap, nx: -dy * sign, ny: dx * sign, end: false };
}

const sgn = (v: number) => (v > 0 ? 1 : v < 0 ? -1 : 0);

// Whether the segment (x0, y0)-(x1, y1) meets the wall's centre line, ends included, so a ray through the shared end
// of two arc pieces is stopped. With `skipA`, a meeting exactly at the wall's `a` end does not count: a chain's
// pieces then count a ray through a joint once, which hearing needs and blocking does not.
export function lineMeetsSeg(x0: Units, y0: Units, x1: Units, y1: Units, s: Seg, skipA = false): boolean {
  const sdx = s.bx - s.ax;
  const sdy = s.by - s.ay;
  const rdx = x1 - x0;
  const rdy = y1 - y0;
  const o1 = sgn(sdx * (y0 - s.ay) - sdy * (x0 - s.ax));
  const o2 = sgn(sdx * (y1 - s.ay) - sdy * (x1 - s.ax));
  const o3 = sgn(rdx * (s.ay - y0) - rdy * (s.ax - x0));
  const o4 = sgn(rdx * (s.by - y0) - rdy * (s.bx - x0));
  if (o1 === 0 && o2 === 0) {
    // Collinear: overlap of the two spans, projected on the wall's direction.
    const p0 = (x0 - s.ax) * sdx + (y0 - s.ay) * sdy;
    const p1 = (x1 - s.ax) * sdx + (y1 - s.ay) * sdy;
    const l2 = sdx * sdx + sdy * sdy;
    const lo = p0 < p1 ? p0 : p1;
    const hi = p0 < p1 ? p1 : p0;
    return skipA ? hi > 0 && lo <= l2 : hi >= 0 && lo <= l2;
  }
  if (o1 * o2 > 0 || o3 * o4 > 0) return false;
  return !(skipA && o3 === 0);
}

// Closed tile rect against the centre line, exact: the boxes overlap and the tile's corners are not all strictly on
// one side. A wall lying on a grid line cuts the tiles on both sides.
export function segCutsTile(s: Seg, tx: number, ty: number): boolean {
  const x0 = tx * UNITS_PER_TILE;
  const y0 = ty * UNITS_PER_TILE;
  const x1 = x0 + UNITS_PER_TILE;
  const y1 = y0 + UNITS_PER_TILE;
  if (Math.max(s.ax, s.bx) < x0 || Math.min(s.ax, s.bx) > x1 || Math.max(s.ay, s.by) < y0 || Math.min(s.ay, s.by) > y1) return false;
  const dx = s.bx - s.ax;
  const dy = s.by - s.ay;
  let pos = false;
  let neg = false;
  for (const [cx, cy] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]] as const) {
    const c = dx * (cy - s.ay) - dy * (cx - s.ax);
    if (c >= 0) pos = true;
    if (c <= 0) neg = true;
  }
  return pos && neg;
}

// Tiles whose closed rect the centre line meets, row by row.
export function segTiles(s: Seg): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const ty1 = floorDiv(Math.max(s.ay, s.by), UNITS_PER_TILE);
  const tx1 = floorDiv(Math.max(s.ax, s.bx), UNITS_PER_TILE);
  for (let ty = floorDiv(Math.min(s.ay, s.by), UNITS_PER_TILE) - 1; ty <= ty1; ty++)
    for (let tx = floorDiv(Math.min(s.ax, s.bx), UNITS_PER_TILE) - 1; tx <= tx1; tx++) if (segCutsTile(s, tx, ty)) out.push([tx, ty]);
  return out;
}
