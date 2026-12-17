import { UNITS_PER_TILE, clamp, distSq, floorDiv, isqrt, truncDiv, type Units } from "@llmstealth/core";
import { circleHitsSeg, segContact, type Seg } from "./segments.js";

export type TileBlocked = (tx: number, ty: number) => boolean;

// Closed box in units. Tiles, tile solids, edge walls and edge solids all collide as boxes.
export interface Box {
  x0: Units;
  y0: Units;
  x1: Units;
  y1: Units;
}

// A round blocker (another character), centre and radius in units.
export interface Disc {
  x: Units;
  y: Units;
  r: Units;
}

// Every blocking box (and disc) that may touch the closed rect [x0, x1] x [y0, y1], in a fixed order. Extra ones are
// harmless: every test is exact.
export interface BoxQuery {
  boxes(x0: Units, y0: Units, x1: Units, y1: Units): Box[];
  discs?(x0: Units, y0: Units, x1: Units, y1: Units): Disc[];
  // Angled walls (map segments) whose capsule may touch the rect.
  segs?(x0: Units, y0: Units, x1: Units, y1: Units): Seg[];
}

interface Shapes {
  boxes: Box[];
  discs: Disc[];
  segs: Seg[];
}

export type Blockers = TileBlocked | BoxQuery;

// Half the thickness of an edge wall: the line +-16 units is 1/8 tile, and ends extend by the same amount so two
// edges meeting at a grid point close the corner.
export const EDGE_HALF: Units = UNITS_PER_TILE / 16;

export function tileBox(tx: number, ty: number): Box {
  return { x0: tx * UNITS_PER_TILE, y0: ty * UNITS_PER_TILE, x1: (tx + 1) * UNITS_PER_TILE, y1: (ty + 1) * UNITS_PER_TILE };
}

// An "h" unit edge lies on grid line y from x to x+1, a "v" one on grid line x from y to y+1.
export function edgeBox(axis: "h" | "v", x: number, y: number): Box {
  const lx = x * UNITS_PER_TILE;
  const ly = y * UNITS_PER_TILE;
  return axis === "h"
    ? { x0: lx - EDGE_HALF, y0: ly - EDGE_HALF, x1: lx + UNITS_PER_TILE + EDGE_HALF, y1: ly + EDGE_HALF }
    : { x0: lx - EDGE_HALF, y0: ly - EDGE_HALF, x1: lx + EDGE_HALF, y1: ly + UNITS_PER_TILE + EDGE_HALF };
}

export function tileBoxes(blocked: TileBlocked): BoxQuery {
  return {
    boxes(x0, y0, x1, y1) {
      const out: Box[] = [];
      const tx1 = floorDiv(x1, UNITS_PER_TILE);
      const ty1 = floorDiv(y1, UNITS_PER_TILE);
      for (let ty = floorDiv(y0, UNITS_PER_TILE); ty <= ty1; ty++) {
        for (let tx = floorDiv(x0, UNITS_PER_TILE); tx <= tx1; tx++) if (blocked(tx, ty)) out.push(tileBox(tx, ty));
      }
      return out;
    },
  };
}

const asQuery = (b: Blockers): BoxQuery => (typeof b === "function" ? tileBoxes(b) : b);

// Touching a box side is not a hit (strict <), so a mover can rest flush against a wall and sliding along it never
// reports a hit it did not make.
export function circleHitsBox(cx: Units, cy: Units, r: Units, b: Box): boolean {
  return distSq(cx, cy, clamp(cx, b.x0, b.x1), clamp(cy, b.y0, b.y1)) < r * r;
}

export function circleHitsTile(cx: Units, cy: Units, r: Units, tx: number, ty: number): boolean {
  return circleHitsBox(cx, cy, r, tileBox(tx, ty));
}

// Strict < like circleHitsBox, so two characters can rest exactly r1 + r2 apart.
export function circleHitsDisc(cx: Units, cy: Units, r: Units, d: Disc): boolean {
  const s = r + d.r;
  return distSq(cx, cy, d.x, d.y) < s * s;
}

function hitsAny(cx: Units, cy: Units, r: Units, shapes: Shapes): boolean {
  for (const b of shapes.boxes) if (circleHitsBox(cx, cy, r, b)) return true;
  for (const d of shapes.discs) if (circleHitsDisc(cx, cy, r, d)) return true;
  for (const s of shapes.segs) if (circleHitsSeg(cx, cy, r, s)) return true;
  return false;
}

function query(q: BoxQuery, x0: Units, y0: Units, x1: Units, y1: Units): Shapes {
  return { boxes: q.boxes(x0, y0, x1, y1), discs: q.discs ? q.discs(x0, y0, x1, y1) : [], segs: q.segs ? q.segs(x0, y0, x1, y1) : [] };
}

export function circleBlocked(cx: Units, cy: Units, r: Units, blockers: Blockers): boolean {
  return hitsAny(cx, cy, r, query(asQuery(blockers), cx - r, cy - r, cx + r, cy + r));
}

// Blockers for every position on the segment (x, y) to (x+dx, y+dy) and its bounding rect, plus one unit of corner reach.
function sweep(q: BoxQuery, x: Units, y: Units, dx: Units, dy: Units, r: Units): Shapes {
  const p = r + 1;
  return query(q, Math.min(x, x + dx) - p, Math.min(y, y + dy) - p, Math.max(x, x + dx) + p, Math.max(y, y + dy) + p);
}

export interface MoveResult {
  x: Units;
  y: Units;
  hitX: boolean;
  hitY: boolean;
}

// Advances one axis in sub-steps no longer than the radius. Every blocked region in move space is at least the
// thinnest box (an edge, 32 units) plus the radius on each side (a disc: 2 * (r + its radius)), so a sub-step can never jump over it and "free at the
// start, blocked at the target" always means one contiguous free run to the contact point, which a binary search over
// integer units finds exactly.
function moveAxis(pos: Units, delta: Units, r: Units, isBlockedAt: (p: Units) => boolean): { pos: Units; hit: boolean } {
  if (delta === 0) return { pos, hit: false };
  const n = floorDiv(Math.abs(delta) + r - 1, r);
  const start = pos;
  let cur = pos;
  for (let i = 1; i <= n; i++) {
    const target = start + truncDiv(delta * i, n);
    if (!isBlockedAt(target)) {
      cur = target;
      continue;
    }
    let lo = cur;
    let hi = target;
    while (hi - lo > 1 || lo - hi > 1) {
      const mid = floorDiv(lo + hi, 2);
      if (isBlockedAt(mid)) hi = mid;
      else lo = mid;
    }
    return { pos: lo, hit: true };
  }
  return { pos: cur, hit: false };
}

// Straight move along (dx, dy) in sub-steps of at most r units on the longer axis, with the same contact search as
// moveAxis. Used for the tangent leg, which axis-separated moves would push into the corner.
function moveLine(x: Units, y: Units, dx: Units, dy: Units, r: Units, shapes: Shapes): { x: Units; y: Units; hit: boolean } {
  const len = Math.max(Math.abs(dx), Math.abs(dy));
  if (len === 0) return { x, y, hit: false };
  const at = (j: number) => ({ x: x + truncDiv(dx * j, len), y: y + truncDiv(dy * j, len) });
  const isBlockedAt = (j: number) => {
    const p = at(j);
    return hitsAny(p.x, p.y, r, shapes);
  };
  let cur = 0;
  while (cur < len) {
    const target = Math.min(len, cur + r);
    if (!isBlockedAt(target)) {
      cur = target;
      continue;
    }
    let lo = cur;
    let hi = target;
    while (hi - lo > 1) {
      const mid = floorDiv(lo + hi, 2);
      if (isBlockedAt(mid)) hi = mid;
      else lo = mid;
    }
    return { ...at(lo), hit: true };
  }
  return { ...at(len), hit: false };
}

function axisMoves(x: Units, y: Units, dx: Units, dy: Units, r: Units, shapes: Shapes): MoveResult {
  const mx = moveAxis(x, dx, r, (p) => hitsAny(p, y, r, shapes));
  const my = moveAxis(y, dy, r, (p) => hitsAny(mx.pos, p, r, shapes));
  return { x: mx.pos, y: my.pos, hitX: mx.hit, hitY: my.hit };
}

// Vector from the nearest box point to the circle centre, when that point is a box corner rather than a flat side.
// Axis-separated moves handle flat sides exactly but jam on a corner: each axis alone pushes into the corner's rounded
// contact, so a diagonal move against it would stop dead. Overlapping boxes (edge ends, T-junctions) need no special
// case: a corner buried in another box is never nearer than that box's own side. Ties keep the first box in query order.
// A disc is round everywhere, so it always counts as a corner, even hit dead on along an axis: two characters meeting
// head-on then step aside by the fixed rule below instead of standing nose to nose.
// An angled wall's flat side also counts (its normal has both components), marked `flat` so a push straight into it
// stops instead of picking a side; its round ends count like a disc.
function cornerNormal(cx: Units, cy: Units, r: Units, shapes: Shapes): { nx: number; ny: number; flat?: boolean } | undefined {
  let best: { nx: number; ny: number; d: number; round: boolean; flat?: boolean } | undefined;
  const reach = r + 1;
  for (const b of shapes.boxes) {
    const px = clamp(cx, b.x0, b.x1);
    const py = clamp(cy, b.y0, b.y1);
    const d = distSq(cx, cy, px, py);
    if (d > reach * reach || (best && d >= best.d)) continue;
    best = { nx: cx - px, ny: cy - py, d, round: false };
  }
  for (const c of shapes.discs) {
    const dc = distSq(cx, cy, c.x, c.y);
    const far = reach + c.r;
    if (dc > far * far || dc === 0) continue;
    // Squared gap to the disc's rim, comparable with a box's squared distance; isqrt rounding only shifts ties.
    const gap = Math.max(0, isqrt(dc) - c.r);
    const d = gap * gap;
    if (best && d >= best.d) continue;
    best = { nx: cx - c.x, ny: cy - c.y, d, round: true };
  }
  for (const s of shapes.segs) {
    const c = segContact(cx, cy, s);
    if (!c || c.d > reach * reach || (best && c.d >= best.d)) continue;
    best = c.end ? { nx: c.nx, ny: c.ny, d: c.d, round: true } : { nx: c.nx, ny: c.ny, d: c.d, round: false, flat: true };
  }
  // A flat-side contact has a zero component along one axis.
  return best && (best.round || (best.nx !== 0 && best.ny !== 0)) ? best : undefined;
}

// x first, then y, each against the true circle, so the component along a wall always survives and the position is
// valid after every call (no push-out step, hence no jitter). When that leaves motion unspent against a corner, the
// rest is projected onto the corner's tangent and tried once more, so a diagonal push rolls round the corner instead
// of jamming. The fixed x-then-y order decides nothing visible and replays identically.
// A start position that is already inside a box can only leave by a move whose end is free.
// Boxes and discs are gathered once per straight leg, over the rect that leg can reach, so a test never queries the grid.
export function moveCircle(x: Units, y: Units, dx: Units, dy: Units, r: Units, blockers: Blockers): MoveResult {
  const q = asQuery(blockers);
  let shapes = sweep(q, x, y, dx, dy, r);
  let res = axisMoves(x, y, dx, dy, r, shapes);
  let rx = dx - (res.x - x);
  let ry = dy - (res.y - y);
  for (let pass = 0; pass < 2 && (res.hitX || res.hitY) && (rx !== 0 || ry !== 0); pass++) {
    const n = cornerNormal(res.x, res.y, r, shapes);
    if (!n) break;
    const dot = rx * n.nx + ry * n.ny;
    if (dot >= 0) break;
    const nn = n.nx * n.nx + n.ny * n.ny;
    let tx = rx - truncDiv(n.nx * dot, nn);
    let ty = ry - truncDiv(n.ny * dot, nn);
    if (Math.abs(tx) <= 1 && Math.abs(ty) <= 1) {
      if (n.flat) break;
      // Pushing straight at the corner: the tangent part is within rounding noise, so pick a side by a fixed rule (+x, else +y) instead of
      // balancing on the corner forever.
      const len = isqrt(nn);
      const amt = Math.abs(rx) + Math.abs(ry);
      const sign = n.ny < 0 ? 1 : -1;
      tx = truncDiv(-n.ny * sign * amt, len);
      ty = truncDiv(n.nx * sign * amt, len);
    }
    // Integer truncation can aim a unit inside the corner's circle, which would block the whole leg; one unit outward
    // along the normal is invisible and keeps the leg on the free side.
    tx += Math.sign(n.nx);
    ty += Math.sign(n.ny);
    shapes = sweep(q, res.x, res.y, tx, ty, r);
    const next = moveLine(res.x, res.y, tx, ty, r, shapes);
    if (next.x === res.x && next.y === res.y) break;
    rx = tx - (next.x - res.x);
    ry = ty - (next.y - res.y);
    res = { x: next.x, y: next.y, hitX: res.hitX, hitY: res.hitY };
  }
  return res;
}
