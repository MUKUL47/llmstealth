import { INTENT_MAX, Mover, Transform, type Occupancy } from "@llmstealth/gameplay-base";
import { headingOf, isqrt, scale, type EntityId, type EventBus, type World } from "@llmstealth/core";
import { keysOf, type PathFinder, type Tile } from "./path.js";
import { sq, tileCentre, tileOfUnits, unitsOf } from "./common.js";

// The plain walker for NPCs without the guard brain (civilians, drones): a path to one tile, doors asked for on the
// way through door_request like guards do.
export interface Walk {
  path: number[];
  gx: number;
  gy: number;
  goal: boolean;
  doorWait: number;
}

export const WALK_DEFAULTS = (): Walk => ({ path: [], gx: 0, gy: 0, goal: false, doorWait: 0 });
const int = { kind: "number", int: true } as const;
export const WALK_SCHEMA = {
  path: { kind: "list", of: int, maxLength: 4096 },
  gx: int,
  gy: int,
  goal: { kind: "bool" },
  doorWait: { ...int, min: 0 },
} as const;

export interface WalkCtx {
  world: World;
  bus: EventBus;
  tick: number;
  occ: Occupancy;
  pf: PathFinder;
}

const ARRIVE_UNITS = 4;
const DOOR_WAIT = 40;

export type WalkResult = "moving" | "arrived" | "blocked";

export function resetWalk(w: Walk): void {
  w.path = [];
  w.goal = false;
  w.doorWait = 0;
}

export function walkTo(c: WalkCtx, e: EntityId, w: Walk, goal: Tile, speed: number): WalkResult {
  const t = c.world.get(e, Transform)!;
  const m = c.world.get(e, Mover)!;
  const here = unitsOf(t);
  const ht = tileOfUnits(here.x, here.y);
  if (!w.goal || w.gx !== goal.x || w.gy !== goal.y) {
    const p = c.pf.find(t.floor, ht, goal, { openDoors: true, keys: keysOf(c.world, e) });
    w.goal = true;
    w.gx = goal.x;
    w.gy = goal.y;
    w.doorWait = 0;
    w.path = p ? p.flatMap((s) => [s.x, s.y]) : [];
    if (!p) {
      halt(m);
      return "blocked";
    }
  }
  while (w.path.length >= 2 && sq(tileCentre(w.path[0]!) - here.x) + sq(tileCentre(w.path[1]!) - here.y) <= sq(ARRIVE_UNITS)) w.path.splice(0, 2);
  if (w.path.length < 2) {
    halt(m);
    return "arrived";
  }
  const nx = w.path[0]!;
  const ny = w.path[1]!;
  if (Math.abs(nx - ht.x) + Math.abs(ny - ht.y) === 1) {
    const doors = nx !== ht.x ? c.pf.closedDoors(t.floor, "v", Math.max(nx, ht.x), ht.y) : c.pf.closedDoors(t.floor, "h", ht.x, Math.max(ny, ht.y));
    if (doors.length > 0) {
      halt(m);
      if (w.doorWait === 0) for (const door of doors) c.bus.emit("door_request", { npc: e, door, tick: c.tick });
      if (++w.doorWait >= DOOR_WAIT) {
        resetWalk(w);
        return "blocked";
      }
      return "moving";
    }
  }
  w.doorWait = 0;
  const dx = tileCentre(nx) - here.x;
  const dy = tileCentre(ny) - here.y;
  const n = dx * dx + dy * dy;
  const r = isqrt(n);
  const len = r * r < n ? r + 1 : r;
  m.speed = Math.min(speed, len);
  m.ix = scale(dx, INTENT_MAX, len);
  m.iy = scale(dy, INTENT_MAX, len);
  m.moving = true;
  m.heading = headingOf(dx, dy);
  t.rot = (m.heading * 45) / 2;
  return "moving";
}

export function halt(m: Mover): void {
  m.moving = false;
  m.ix = 0;
  m.iy = 0;
}
