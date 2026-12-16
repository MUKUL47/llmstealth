import { tileToUnits, type ComponentType, type EntityId, type World } from "@llmstealth/core";
import { Lockable, Role, Solid, Transform, circleHitsBox, edgeBox, solidEdges } from "@llmstealth/gameplay-base";
import { WORLD_EVENTS as EV, type DoorEvent, type DoorLockedEvent, type DoorRefusedEvent } from "./events.js";
import { Hidden } from "./components.js";
import { canUnlock, emit, moverType, resync, type RulesCtx } from "./ctx.js";

// Used when a character has neither a mover nor a circle solid.
const DEFAULT_CHARACTER_RADIUS = 90;

// Lowest id of a visible character whose body overlaps the door's edge band, or undefined.
export function doorBlocker(w: World, door: EntityId): EntityId | undefined {
  const dt = w.get(door, Transform);
  const ds = w.get(door, Solid);
  if (!dt || !ds) return undefined;
  const boxes = solidEdges(dt, { ...ds, shape: "edge" }).map(([a, x, y]) => edgeBox(a, x, y));
  const mt = moverType(w);
  for (const e of w.query(Role as ComponentType<unknown>, Transform as ComponentType<unknown>)) {
    if (e === door || w.has(e, Hidden)) continue;
    const t = w.get(e, Transform)!;
    if (t.floor !== dt.floor) continue;
    const sol = w.get(e, Solid);
    const r = (mt && w.get(e, mt)?.radius) || (sol?.shape === "circle" ? sol.radius : DEFAULT_CHARACTER_RADIUS);
    const cx = tileToUnits(t.x);
    const cy = tileToUnits(t.y);
    if (boxes.some((b) => circleHitsBox(cx, cy, r, b))) return e;
  }
  return undefined;
}

export function openDoor(c: RulesCtx, actor: EntityId, door: EntityId): boolean {
  const w = c.world;
  const s = w.get(door, Solid)!;
  const lock = w.get(door, Lockable)!;
  if (!s.active) return false;
  if (lock.locked) {
    if (!canUnlock(c, actor, door, lock.key)) {
      emit<DoorLockedEvent>(c, EV.doorLocked, { door, actor, key: lock.key });
      return false;
    }
    lock.locked = false;
    emit<DoorEvent>(c, EV.doorUnlocked, { door, actor });
  }
  s.active = false;
  resync(w);
  emit<DoorEvent>(c, EV.doorOpened, { door, actor });
  return true;
}

export function closeDoor(c: RulesCtx, actor: EntityId, door: EntityId): boolean {
  const w = c.world;
  const s = w.get(door, Solid)!;
  if (s.active) return false;
  const blocker = doorBlocker(w, door);
  if (blocker !== undefined) {
    emit<DoorRefusedEvent>(c, EV.doorRefused, { door, actor, blocker });
    return false;
  }
  s.active = true;
  resync(w);
  emit<DoorEvent>(c, EV.doorClosed, { door, actor });
  return true;
}

function lockVerb(c: RulesCtx, actor: EntityId, door: EntityId, lockIt: boolean): void {
  const w = c.world;
  const lock = w.get(door, Lockable)!;
  if (lock.locked === lockIt) return;
  if (!canUnlock(c, actor, door, lock.key)) {
    if (!lockIt) emit<DoorLockedEvent>(c, EV.doorLocked, { door, actor, key: lock.key });
    return;
  }
  // Locking an open door would leave it locked open; close first, which can itself be refused.
  if (lockIt && !w.get(door, Solid)!.active && !closeDoor(c, actor, door)) return;
  lock.locked = lockIt;
  if (!lockIt) emit<DoorEvent>(c, EV.doorUnlocked, { door, actor });
}

export function doorVerb(c: RulesCtx, actor: EntityId, door: EntityId, verb: string): void {
  const open = !c.world.get(door, Solid)!.active;
  if (verb === "open") openDoor(c, actor, door);
  else if (verb === "close") closeDoor(c, actor, door);
  else if (verb === "lock" || verb === "unlock") lockVerb(c, actor, door, verb === "lock");
  // peek is the senses chapter's; any other verb (toggle, use) flips the door.
  else if (verb !== "peek") void (open ? closeDoor(c, actor, door) : openDoor(c, actor, door));
}
