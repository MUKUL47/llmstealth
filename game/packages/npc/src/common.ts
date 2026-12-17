import { DIR_SCALE, DIR_X, DIR_Y, UNITS_PER_TILE, floorDiv, isqrt, tileToUnits, type ComponentType, type EntityId, type EventBus, type GameEvent, type World } from "@llmstealth/core";
import { Health, Lockable, Role, Solid, Transform, type Occupancy } from "@llmstealth/gameplay-base";
import { sightBlocked } from "@llmstealth/senses";
import type { PathFinder, Tile } from "./path.js";

// What the NPC package remembers about world objects, kept on them so it is hashed and saved.
export interface NpcMark {
  // Door: closed at level start. Light: on at level start. Unused on bodies.
  start: boolean;
  // Door or light last changed by an NPC, so nobody treats it as tampering.
  byNpc: boolean;
  // The guard on its way to fix this (door or switch); 0 = none.
  claim: number;
  // Body: some guard has found it (one body gives one alarm).
  found: boolean;
}
export const NpcMark: ComponentType<NpcMark> = {
  id: "npcMark",
  defaults: () => ({ start: false, byNpc: false, claim: 0, found: false }),
  schema: { start: { kind: "bool" }, byNpc: { kind: "bool" }, claim: { kind: "number", int: true, min: 0 }, found: { kind: "bool" } },
};

const inboxes = new WeakMap<EventBus, Map<string, GameEvent[]>>();

// Listeners can only be added once a bus exists, which install() never sees; the first run subscribes. Events emitted
// in tick T are flushed at its end, so a system reacts at the start of T+1. Each system keeps its own box.
export function takeInbox(bus: EventBus, key: string, types: readonly string[]): GameEvent[] {
  let boxes = inboxes.get(bus);
  if (!boxes) inboxes.set(bus, (boxes = new Map()));
  const box = boxes.get(key);
  if (!box) {
    const b: GameEvent[] = [];
    for (const type of types) bus.on(type, (e) => void b.push(e));
    boxes.set(key, b);
    return [];
  }
  return box.splice(0, box.length);
}

export const sq = (v: number): number => v * v;
export const tileCentre = (t: number): number => t * UNITS_PER_TILE + UNITS_PER_TILE / 2;
export const unitsOf = (t: Transform) => ({ x: tileToUnits(t.x), y: tileToUnits(t.y) });
export const tileOfUnits = (x: number, y: number): Tile => ({ x: floorDiv(x, UNITS_PER_TILE), y: floorDiv(y, UNITS_PER_TILE) });

export const isAlive = (world: World, e: EntityId): boolean => world.isAlive(e) && (world.get(e, Health)?.state ?? "alive") === "alive";

// Mirrors world-rules' isBodyVisible (down, not hidden in a container, not hidden or carried as a combat body), by
// component id because npc does not depend on world-rules yet.
export function isBodyVisible(world: World, e: EntityId): boolean {
  const h = world.get(e, Health);
  if (!h || h.state === "alive" || !world.isAlive(e)) return false;
  const hidden = world.componentType("hidden");
  if (hidden && world.has(e, hidden)) return false;
  const bodyType = world.componentType("body") as ComponentType<{ hidden?: boolean; carrier?: number }> | undefined;
  const body = bodyType && world.has(e, bodyType) ? world.get(e, bodyType) : undefined;
  return !(body?.hidden || (body?.carrier ?? 0) !== 0);
}

export const isNpc = (world: World, e: EntityId): boolean => world.isAlive(e) && !!world.get(e, Role) && world.get(e, Role)!.kind !== "player";

export const isDoor = (world: World, e: EntityId): boolean => world.get(e, Solid)?.shape === "edge" && world.has(e, Lockable);

export function markOf(world: World, e: EntityId, start: () => boolean): NpcMark {
  return world.get(e, NpcMark) ?? world.add(e, NpcMark, { start: start() });
}

// Point (units) inside a cone from the eye at `heading`, within range, with a clear line.
export function sees(occ: Occupancy, floor: number, ex: number, ey: number, heading: number, x: number, y: number, range: number, cosHalf: number): boolean {
  const dx = x - ex;
  const dy = y - ey;
  const n = dx * dx + dy * dy;
  if (n > range * range) return false;
  const d = isqrt(n);
  if (d > 0 && (dx * DIR_X[heading]! + dy * DIR_Y[heading]!) * 1000 < cosHalf * DIR_SCALE * d) return false;
  return !sightBlocked(occ, floor, ex, ey, x, y);
}

export function clearLine(occ: Occupancy, floor: number, ex: number, ey: number, x: number, y: number): boolean {
  return !sightBlocked(occ, floor, ex, ey, x, y);
}


// Where to stand to use something at tile t: the tile itself if walkable, else the walkable neighbour nearest to
// `from`. A tile centre is half a tile from any edge, so standing there never blocks a door from closing.
export function standTile(pf: PathFinder, floor: number, t: Tile, from: Tile): Tile | undefined {
  if (pf.tilePassable(floor, t.x, t.y)) return t;
  let best: Tile | undefined;
  let bestD = Infinity;
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
    const n = { x: t.x + dx, y: t.y + dy };
    if (!pf.tilePassable(floor, n.x, n.y)) continue;
    const d = sq(n.x - from.x) + sq(n.y - from.y);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

// Combat's take-down hold (component "grabbed"), read by id because npc does not depend on combat.
export function grabbedSet(world: World): Set<EntityId> {
  const grab = world.componentType("grabbed");
  return new Set(grab ? world.query(grab) : []);
}

// Being carried (combat body.carrier) leaves an NPC doing nothing, even if it is somehow awake.
export function isCarriedBody(world: World, e: EntityId): boolean {
  const bodyType = world.componentType("body") as ComponentType<{ carrier?: number }> | undefined;
  return !!bodyType && world.has(e, bodyType) && (world.get(e, bodyType)!.carrier ?? 0) !== 0;
}

// Route pause scaled by a seeded factor in [1 - permille/1000, 1 + permille/1000]. No draw when it cannot change
// anything, so runs without jitter keep the rng state (and the state hash) they had before.
export function jitterTicks(world: World, base: number, permille: number): number {
  if (base <= 0 || permille <= 0) return base;
  const r = world.rng.stream("npc.routine").int(2 * permille + 1) - permille;
  return Math.max(0, base + Math.trunc((base * r) / 1000));
}
