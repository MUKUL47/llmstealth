import { type EntityId, type World } from "@llmstealth/core";
import { Interactable, Lockable, Mover, Solid, Transform } from "@llmstealth/gameplay-base";
import type { Action } from "./action.js";
import type { ActionsConfig } from "./config.js";
import { ForceProgress } from "./state.js";
import { centreOf, findInteractTarget, inReach, INTERACT_EVENT, type InteractEvent } from "./interact.js";

export const FORCE_ACTION = "force";
export const FORCE_NOISE_SOURCE = "door.force";

export interface ForceArgs {
  target?: EntityId;
}

function stuckShut(world: World, e: EntityId): boolean {
  const s = world.get(e, Solid);
  const l = world.get(e, Lockable);
  return !!s && s.shape === "edge" && s.active && !!l && l.locked && l.stuck === true;
}

function valid(world: World, actor: EntityId, door: EntityId): boolean {
  const it = world.isAlive(door) ? world.get(door, Interactable) : undefined;
  return !!it && it.enabled && stuckShut(world, door) && inReach(world, actor, door, it);
}

export function forceTarget(world: World, actor: EntityId, config: ActionsConfig, want?: EntityId): EntityId | undefined {
  if (want !== undefined) return valid(world, actor, want) ? want : undefined;
  const accept = (e: EntityId) => stuckShut(world, e);
  return findInteractTarget(world, actor, config.interact.facingCos, config.interact.wideCos, accept, config.doorUnderUnits)?.target;
}

// A hold on a stuck door: when it completes the lock gives, a scrape goes out as a noise, and the door opens through
// the ordinary interact path (world rules), so door memory and NPC checks treat it like any opened door. Any move
// command interrupts it, as for every interruptible action.
// Progress already on the door, faded for the time since it was left; written back at start so duration stays fixed.
function carried(world: World, door: EntityId, now: number, config: ActionsConfig): number {
  const p = world.componentType(ForceProgress.id) && world.isAlive(door) ? world.get(door, ForceProgress) : undefined;
  if (!p || config.force.decayEvery <= 0) return 0;
  return Math.max(0, p.done - Math.floor((now - p.tick) / config.force.decayEvery));
}

export function forceAction(config: ActionsConfig): Action<ForceArgs> {
  return {
    id: FORCE_ACTION,
    duration: (slot, world) => {
      const p = world && slot.target && world.componentType(ForceProgress.id) && world.isAlive(slot.target) ? world.get(slot.target, ForceProgress) : undefined;
      return Math.max(1, config.force.ticks - (p?.done ?? 0));
    },
    interruptible: true,
    parse(p) {
      const t = (p as Record<string, unknown> | null | undefined)?.target;
      if (t === undefined) return {};
      return typeof t === "number" && Number.isInteger(t) && t > 0 ? { target: t } : { refused: "bad_target" };
    },
    canStart: (world, actor, args) => (forceTarget(world, actor, config, args.target) !== undefined ? true : { refused: "no_door" }),
    start(ctx, actor, args, slot) {
      slot.target = forceTarget(ctx.world, actor, config, args.target)!;
      slot.verb = FORCE_ACTION;
      const done = carried(ctx.world, slot.target, ctx.tick, config);
      const p = ctx.world.get(slot.target, ForceProgress);
      if (p) Object.assign(p, { done, tick: ctx.tick });
      else if (done > 0) ctx.world.add(slot.target, ForceProgress, { done, tick: ctx.tick });
      const m = ctx.world.get(actor, Mover);
      if (m) m.moving = false;
    },
    tick: (ctx, actor, slot) => (valid(ctx.world, actor, slot.target) ? "running" : "failed"),
    end(ctx, actor, slot, why) {
      const w = ctx.world;
      if (why !== "done") {
        if (config.force.decayEvery <= 0 || !w.isAlive(slot.target)) return;
        const prev = w.get(slot.target, ForceProgress);
        const done = Math.min(config.force.ticks - 1, (prev?.done ?? 0) + slot.elapsed);
        if (prev) Object.assign(prev, { done, tick: ctx.tick });
        else w.add(slot.target, ForceProgress, { done, tick: ctx.tick });
        return;
      }
      if (w.has(slot.target, ForceProgress)) w.remove(slot.target, ForceProgress);
      const lock = w.get(slot.target, Lockable)!;
      lock.locked = false;
      lock.stuck = false;
      const c = centreOf(w, slot.target)!;
      const floor = w.get(slot.target, Transform)!.floor;
      const n = config.force.noise;
      ctx.bus.emit("noise", { x: c.x, y: c.y, level: n.level, radius: n.radius, source: FORCE_NOISE_SOURCE, actor, floor, tick: ctx.tick });
      ctx.bus.emit<InteractEvent>(INTERACT_EVENT, { actor, target: slot.target, verb: "open", tick: ctx.tick });
    },
  };
}
