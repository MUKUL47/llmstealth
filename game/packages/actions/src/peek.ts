import { tileToUnits, type EntityId, type World } from "@llmstealth/core";
import { Interactable, Inventory, Lockable, Mover, Solid, Transform } from "@llmstealth/gameplay-base";
import type { Action } from "./action.js";
import type { ActionsConfig } from "./config.js";
import { centreOf, findInteractTarget, inReach } from "./interact.js";

export const PEEK_ACTION = "peek";
export const PEEK_EVENT = "peek";

// Which side of the door the actor stands on; the view goes to the other side.
export type PeekSide = "north" | "south" | "east" | "west";

// Emitted when a peek starts; it lasts `ticks` unless the actor moves or does something else first.
export interface PeekEvent {
  actor: EntityId;
  door: EntityId;
  side: PeekSide;
  ticks: number;
  tick: number;
}

// Closed means its edge solid still blocks; an open door is a doorway and needs no peek.
function closedDoor(world: World, e: EntityId): boolean {
  const s = world.get(e, Solid);
  return !!s && s.shape === "edge" && s.active;
}

export function peekTarget(world: World, actor: EntityId, config: ActionsConfig): EntityId | undefined {
  const accept = (e: EntityId, it: { actions: string[] }) => it.actions.includes(config.peek.verb) && closedDoor(world, e);
  return findInteractTarget(world, actor, config.interact.facingCos, config.interact.wideCos, accept, config.doorUnderUnits)?.target;
}

export function peekSide(world: World, actor: EntityId, door: EntityId): PeekSide {
  const a = world.get(actor, Transform)!;
  const t = world.get(door, Transform)!;
  const c = centreOf(world, door)!;
  const vertical = t.rot % 180 === 90 || t.rot % 180 === -90;
  if (vertical) return tileToUnits(a.x) < c.x ? "west" : "east";
  return tileToUnits(a.y) < c.y ? "north" : "south";
}

export function peekAction(config: ActionsConfig): Action<Record<string, never>> {
  const valid = (world: World, actor: EntityId, door: EntityId) => {
    const it = world.get(door, Interactable);
    return !!it && it.enabled && closedDoor(world, door) && inReach(world, actor, door, it);
  };
  return {
    id: PEEK_ACTION,
    duration: () => config.peek.ticks,
    interruptible: true,
    parse: () => ({}),
    canStart: (world, actor) => (peekTarget(world, actor, config) !== undefined ? true : { refused: "no_door" }),
    start(ctx, actor, _args, slot) {
      const door = peekTarget(ctx.world, actor, config)!;
      slot.target = door;
      slot.verb = PEEK_ACTION;
      const m = ctx.world.get(actor, Mover);
      if (m) m.moving = false;
      ctx.bus.emit<PeekEvent>(PEEK_EVENT, { actor, door, side: peekSide(ctx.world, actor, door), ticks: config.peek.ticks, tick: ctx.tick });
    },
    // Someone opening the door, or the actor leaving its reach, ends the peek early.
    tick: (ctx, actor, slot) => (valid(ctx.world, actor, slot.target) ? "running" : "failed"),
    end() {},
  };
}

// What the use key does at a door, so the client never guesses (critic round 2 G7: a hold peeked where the prompt
// said Unlock, and the door stayed shut in a guard's view). `peek` says where the peek goes: on a hold of the use key
// when its tap is a plain open, else on the second key, because a tap that unlocks or a hold that forces must not
// turn into a peek half way.
export type DoorPrimary = "open" | "close" | "unlock" | "force" | "locked";
export interface DoorUse {
  primary: DoorPrimary;
  peek: "hold" | "secondary" | "none";
}

export function doorUse(world: World, actor: EntityId, door: EntityId, config: ActionsConfig): DoorUse | undefined {
  const sol = world.get(door, Solid);
  const it = world.get(door, Interactable);
  const lock = world.get(door, Lockable);
  if (!sol || sol.shape !== "edge" || !it || !lock) return undefined;
  if (!sol.active) return { primary: "close", peek: "none" };
  const peekable = it.actions.includes(config.peek.verb);
  if (!lock.locked) return { primary: "open", peek: peekable ? "hold" : "none" };
  const keys = world.get(actor, Inventory)?.keys ?? [];
  const primary: DoorPrimary = lock.key !== "" && keys.includes(lock.key) ? "unlock" : lock.stuck ? "force" : "locked";
  return { primary, peek: !peekable ? "none" : primary === "locked" ? "hold" : "secondary" };
}
