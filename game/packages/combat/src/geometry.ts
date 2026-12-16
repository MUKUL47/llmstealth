import { DIR_X, DIR_Y, HEADINGS, UNITS_PER_TILE as U, floorDiv, isqrt, normalizeHeading, tileToUnits, type ComponentType, type EntityId, type World } from "@llmstealth/core";
import { Health, Mover, Role, Solid, Transform, type Occupancy } from "@llmstealth/gameplay-base";
import { ActorAction } from "@llmstealth/actions";
import { Body } from "./state.js";

export interface Pt {
  x: number;
  y: number;
}

export function posOf(world: World, e: EntityId): (Pt & { floor: number }) | undefined {
  const t = world.get(e, Transform);
  return t ? { x: tileToUnits(t.x), y: tileToUnits(t.y), floor: t.floor } : undefined;
}

// Where a victim lies and what it was, for takedown and down events.
export function victimOf(world: World, e: EntityId): { x: number; y: number; role: string } {
  const p = posOf(world, e);
  return { x: p?.x ?? 0, y: p?.y ?? 0, role: world.get(e, Role)?.kind ?? "" };
}

export function radiusOf(world: World, e: EntityId, fallback: number): number {
  const m = world.get(e, Mover);
  if (m) return m.radius;
  const s = world.get(e, Solid);
  return s && s.shape === "circle" ? s.radius : fallback;
}

// Same rule as interact: the last non-zero move intent, else the mover's heading.
export function actorFacing(world: World, e: EntityId): Pt {
  const slot = world.get(e, ActorAction);
  if (slot && (slot.fx !== 0 || slot.fy !== 0)) return { x: slot.fx, y: slot.fy };
  const h = world.get(e, Mover)?.heading ?? 0;
  return { x: DIR_X[h]!, y: DIR_Y[h]! };
}

// NPCs face where transform.rot points (degrees, clockwise like the DIR tables); vision reads the same field.
export function bodyFacing(world: World, e: EntityId): Pt {
  const rot = world.get(e, Transform)?.rot ?? 0;
  const h = normalizeHeading(Math.round((rot * HEADINGS) / 360));
  return { x: DIR_X[h]!, y: DIR_Y[h]! };
}

// cos(f, d) >= cosPermille, without dividing. A zero d counts as inside.
export function inCone(f: Pt, d: Pt, cosPermille: number): boolean {
  const d2 = d.x * d.x + d.y * d.y;
  if (d2 === 0) return true;
  return (f.x * d.x + f.y * d.y) * 1000 >= cosPermille * isqrt(f.x * f.x + f.y * f.y) * isqrt(d2);
}

export function isDown(world: World, e: EntityId): boolean {
  const h = world.get(e, Health);
  return !!h && h.state !== "alive";
}

export function isStowed(world: World, e: EntityId): boolean {
  const b = world.get(e, Body);
  return !!b && (b.hidden || b.carrier !== 0);
}

// Characters are anything with health. Nearest in reach and in the actor's facing cone that passes `ok`; ties go to
// the lower id because query() is ascending and only a strictly nearer one replaces the best.
export function nearestCharacter(world: World, actor: EntityId, reach: number, facingCos: number, ok: (e: EntityId) => boolean): EntityId | undefined {
  const a = posOf(world, actor);
  if (!a) return undefined;
  const f = actorFacing(world, actor);
  let best: EntityId | undefined;
  let bestD = 0;
  for (const e of world.query(Health as ComponentType<unknown>, Transform as ComponentType<unknown>)) {
    if (e === actor || !ok(e)) continue;
    const p = posOf(world, e)!;
    if (p.floor !== a.floor) continue;
    const d = { x: p.x - a.x, y: p.y - a.y };
    const d2 = d.x * d.x + d.y * d.y;
    if (d2 > reach * reach || !inCone(f, d, facingCos)) continue;
    if (best === undefined || d2 < bestD) {
      best = e;
      bestD = d2;
    }
  }
  return best;
}

// Integer grid walk from (x0, y0) to (x1, y1) in units, true when a crossed edge or entered tile is blocked; the start
// tile is not tested. A copy of the senses walk (combat does not depend on senses): a segment through an exact grid
// corner is blocked only when both ways round the corner are.
export function walkBlocked(x0: number, y0: number, x1: number, y1: number, edge: (axis: "h" | "v", ex: number, ey: number) => boolean, tile: (tx: number, ty: number) => boolean): boolean {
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
  let guard = Math.abs(tx1 - tx) + Math.abs(ty1 - ty) + 2;
  while ((tx !== tx1 || ty !== ty1) && guard-- > 0) {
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

// Line of fire stops where sight stops: walls, closed doors and tall props. Desks and other low props let shots by.
export function fireBlocked(occ: Occupancy | undefined, floor: number, x0: number, y0: number, x1: number, y1: number): boolean {
  if (!occ) return false;
  return walkBlocked(
    x0,
    y0,
    x1,
    y1,
    (axis, ex, ey) => occ.edgeBlocked(floor, axis, ex, ey, "sight"),
    // Characters are circle solids; the shot test handles them itself, so they never stop the line here.
    (tx, ty) => occ.isBlock(floor, tx, ty) || occ.blockersAt(floor, tx, ty, "sight").some((e) => !occ.isDisc(e)),
  );
}
