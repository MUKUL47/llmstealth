import { DIR_X, DIR_Y, UNITS_PER_TILE, distSq, floorDiv, isqrt, tileToUnits, type EntityId, type World } from "@llmstealth/core";
import { Interactable, Mover, Solid, Transform } from "@llmstealth/gameplay-base";
import type { Action } from "./action.js";
import type { ActionsConfig } from "./config.js";
import { ActorAction } from "./state.js";

export const INTERACT_ACTION = "interact";
export const INTERACT_EVENT = "interact";

// Emitted once, when a use finishes. What it does (open a door, take a key) is up to whoever listens.
export interface InteractEvent {
  actor: EntityId;
  target: EntityId;
  verb: string;
  tick: number;
}

export interface InteractPrompt {
  target: EntityId;
  verb: string;
}

export interface InteractArgs {
  // Picks one of several verbs a target offers; absent means its first.
  verb?: string;
  // The target the client's prompt shows; absent means whatever findInteractTarget picks this tick. Lets a held
  // prompt (client hysteresis) use what it shows rather than what the facing picks a frame later.
  target?: EntityId;
}

const HALF = UNITS_PER_TILE / 2;

// Units. Tile props are anchored at their top-left corner, so their centre is the footprint centre; movers and circle
// solids are centred on their position; an edge solid (a door) on the middle of its line; anything else without a
// solid (a switch, a pickup) on the centre of its tile.
export function centreOf(world: World, e: EntityId): { x: number; y: number } | undefined {
  const t = world.get(e, Transform);
  if (!t) return undefined;
  const x = tileToUnits(t.x);
  const y = tileToUnits(t.y);
  if (world.has(e, Mover)) return { x, y };
  const s = world.get(e, Solid);
  if (!s) return { x: x + HALF, y: y + HALF };
  const vertical = t.rot % 180 === 90 || t.rot % 180 === -90;
  if (s.shape === "circle") return { x, y };
  if (s.shape === "edge") {
    const ex = floorDiv(x, UNITS_PER_TILE) * UNITS_PER_TILE;
    const ey = floorDiv(y, UNITS_PER_TILE) * UNITS_PER_TILE;
    return vertical ? { x: ex, y: ey + s.w * HALF } : { x: ex + s.w * HALF, y: ey };
  }
  const [w, h] = vertical ? [s.h, s.w] : [s.w, s.h];
  return { x: x + w * HALF, y: y + h * HALF };
}

function facingOf(world: World, actor: EntityId): { fx: number; fy: number } {
  const slot = world.get(actor, ActorAction);
  if (slot && (slot.fx !== 0 || slot.fy !== 0)) return { fx: slot.fx, fy: slot.fy };
  const m = world.get(actor, Mover);
  const h = m ? m.heading : 0;
  return { fx: DIR_X[h]!, fy: DIR_Y[h]! };
}

function usable(world: World, actor: EntityId, target: EntityId): Interactable | undefined {
  if (target === actor || !world.isAlive(target)) return undefined;
  const it = world.get(target, Interactable);
  return it && it.enabled && it.actions.length > 0 ? it : undefined;
}

export function inReach(world: World, actor: EntityId, target: EntityId, it: Interactable): boolean {
  const a = world.get(actor, Transform);
  const t = world.get(target, Transform);
  const c = centreOf(world, target);
  if (!a || !t || !c || a.floor !== t.floor) return false;
  return distSq(tileToUnits(a.x), tileToUnits(a.y), c.x, c.y) <= it.range * it.range;
}

// Nearest enabled interactable in reach that lies in front (facingCos); when none does, the nearest within the wider
// wideCos cone. Ties go to the lower entity id. Integer only: cos >= c
// is tested as dot * 1000 >= c * |f| * |d|.
export function findInteractTarget(world: World, actor: EntityId, facingCos: number, wideCos = facingCos, accept?: (e: EntityId, it: Interactable) => boolean): InteractPrompt | undefined {
  const a = world.get(actor, Transform);
  if (!a) return undefined;
  const ax = tileToUnits(a.x);
  const ay = tileToUnits(a.y);
  const { fx, fy } = facingOf(world, actor);
  const flen = isqrt(fx * fx + fy * fy);
  const wide = Math.min(facingCos, wideCos);
  let best: InteractPrompt | undefined;
  let bestD = 0;
  let bestFront = false;
  for (const e of world.query(Interactable, Transform)) {
    const it = usable(world, actor, e);
    if (!it || !inReach(world, actor, e, it) || (accept && !accept(e, it))) continue;
    const c = centreOf(world, e)!;
    const dx = c.x - ax;
    const dy = c.y - ay;
    const d2 = dx * dx + dy * dy;
    const dot1000 = (fx * dx + fy * dy) * 1000;
    const scale = flen * isqrt(d2);
    // A target under the actor (centre closer than half a tile) counts whatever the facing: notes and switches on the
    // floor the player stands on.
    const under = d2 < HALF * HALF;
    if (!under && dot1000 < wide * scale) continue;
    const front = under || dot1000 >= facingCos * scale;
    // query() is in ascending id order, so a strict < keeps the lower id on a tie.
    if (!best || (front && !bestFront) || (front === bestFront && d2 < bestD)) {
      best = { target: e, verb: it.actions[0]! };
      bestD = d2;
      bestFront = front;
    }
  }
  return best;
}

export function interactAction(config: ActionsConfig): Action<InteractArgs> {
  const pick = (world: World, actor: EntityId, args: InteractArgs): InteractPrompt | undefined => {
    if (args.target === undefined) return findInteractTarget(world, actor, config.interact.facingCos, config.interact.wideCos);
    const it = usable(world, actor, args.target);
    return it && inReach(world, actor, args.target, it) ? { target: args.target, verb: it.actions[0]! } : undefined;
  };
  const ticksFor = (verb: string) => config.interact.ticks[verb] ?? config.interact.defaultTicks;
  return {
    id: INTERACT_ACTION,
    duration: (slot) => ticksFor(slot.verb),
    interruptible: config.interact.interruptible,
    parse(p) {
      if (p === undefined || p === null) return {};
      const verb = (p as Record<string, unknown>).verb;
      const target = (p as Record<string, unknown>).target;
      if (verb !== undefined && (typeof verb !== "string" || verb === "")) return { refused: "bad_verb" };
      if (target !== undefined && (typeof target !== "number" || !Number.isInteger(target) || target <= 0)) return { refused: "bad_target" };
      return { ...(verb === undefined ? {} : { verb }), ...(target === undefined ? {} : { target: target as EntityId }) };
    },
    canStart(world, actor, args) {
      const found = pick(world, actor, args);
      if (!found) return { refused: "no_target" };
      if (args.verb !== undefined && !world.get(found.target, Interactable)!.actions.includes(args.verb)) return { refused: "verb_not_offered" };
      return true;
    },
    start(ctx, actor, args, slot) {
      const found = pick(ctx.world, actor, args)!;
      slot.target = found.target;
      slot.verb = args.verb ?? found.verb;
      const mover = ctx.world.get(actor, Mover);
      if (mover) mover.moving = false;
    },
    // Facing is not rechecked: turning while using a switch should not drop it, walking out of reach should.
    tick(ctx, actor, slot) {
      const it = usable(ctx.world, actor, slot.target);
      return it && it.actions.includes(slot.verb) && inReach(ctx.world, actor, slot.target, it) ? "running" : "failed";
    },
    end(ctx, actor, slot, why) {
      if (why !== "done") return;
      ctx.bus.emit<InteractEvent>(INTERACT_EVENT, { actor, target: slot.target, verb: slot.verb, tick: ctx.tick });
    },
  };
}

export function refreshPrompt(world: World, actor: EntityId, slot: ActorAction, facingCos: number, wideCos = facingCos): void {
  const p = findInteractTarget(world, actor, facingCos, wideCos);
  slot.promptTarget = p ? p.target : 0;
  slot.promptVerb = p ? p.verb : "";
}
