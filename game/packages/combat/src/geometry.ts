import { DIR_X, DIR_Y, HEADINGS, isqrt, normalizeHeading, tileToUnits, type ComponentType, type EntityId, type World } from "@llmstealth/core";
import { Health, Mover, Role, Solid, Transform, lineBlocked, occupancyOf, walkBlocked, type Occupancy } from "@llmstealth/gameplay-base";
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

// Kept as an export for existing importers; the walk itself is the shared one in gameplay-base.
export { walkBlocked } from "@llmstealth/gameplay-base";

// Line of fire stops where sight stops: walls, closed doors and tall props. Desks and other low props let shots by.
export function fireBlocked(occ: Occupancy | undefined, floor: number, x0: number, y0: number, x1: number, y1: number): boolean {
  // Characters are circle solids; the shot test handles them itself, so they never stop the line here.
  return !!occ && lineBlocked(occ, floor, x0, y0, x1, y1, "sight", (e) => !occ.isDisc(e));
}

// Hands reach where a body could pass: walls, closed doors, glass and angled walls stop it (move kind, critic round 3
// G3-1), and so do tall props (sight kind); desks and chairs do not, a guard leaning over one is still in reach.
export function reachBlocked(world: World, floor: number, a: Pt, b: Pt, ignore: readonly EntityId[] = []): boolean {
  const occ = occupancyOf(world);
  if (!occ) return false;
  const skip = (e: EntityId) => occ.isDisc(e) || ignore.includes(e);
  return (
    walkBlocked(
      a.x,
      a.y,
      b.x,
      b.y,
      (axis, ex, ey) => occ.edgeBlocked(floor, axis, ex, ey, "move"),
      (tx, ty) => occ.isBlock(floor, tx, ty) || occ.blockersAt(floor, tx, ty, "sight").some((e) => !skip(e)),
    ) || occ.segmentBlocks(floor, a.x, a.y, b.x, b.y, "move")
  );
}
