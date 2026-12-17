import { DIR_X, DIR_Y, UNITS_PER_TILE, distSq, floorDiv, isqrt, tileToUnits, truncDiv, type EntityId, type World } from "@llmstealth/core";
import { Interactable, Lockable, Mover, Solid, Transform } from "@llmstealth/gameplay-base";
import type { Action } from "./action.js";
import type { ActionsConfig } from "./config.js";
import { ActorAction, UseHold } from "./state.js";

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

// The enabled interactable in reach that lies in front (facingCos) and closest to the facing ray; when none does, the
// one in the wider wideCos cone closest to the ray. Closest to the ray rather than nearest (critic round 2 G9): with the
// cursor on a cabinet, a switch beside it at the same range lost to nothing but distance. Ties go to the nearer, then
// the lower entity id. A target under the actor (centre within half a tile, or a door within doorUnder) counts as in
// front whatever the facing. Integer only: cos >= c is tested as dot * 1000 >= c * |f| * |d|.
export function findInteractTarget(world: World, actor: EntityId, facingCos: number, wideCos = facingCos, accept?: (e: EntityId, it: Interactable) => boolean, doorUnder = 0): InteractPrompt | undefined {
  const a = world.get(actor, Transform);
  if (!a) return undefined;
  const ax = tileToUnits(a.x);
  const ay = tileToUnits(a.y);
  const { fx, fy } = facingOf(world, actor);
  const flen = Math.max(1, isqrt(fx * fx + fy * fy));
  const wide = Math.min(facingCos, wideCos);
  let best: InteractPrompt | undefined;
  let bestOff = 0;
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
    const edge = world.get(e, Solid)?.shape === "edge";
    const under = d2 < HALF * HALF || (edge && d2 <= doorUnder * doorUnder);
    if (!under && dot1000 < wide * scale) continue;
    const front = under || dot1000 >= facingCos * scale;
    // Distance from the facing ray, in units; a target behind the actor (only ever an under one) uses its distance.
    const off = fx * dx + fy * dy <= 0 ? isqrt(d2) : truncDiv(Math.abs(dx * fy - dy * fx), flen);
    // query() is in ascending id order, so strict comparisons keep the lower id on a full tie.
    const better = !best || (front && !bestFront) || (front === bestFront && (off < bestOff || (off === bestOff && d2 < bestD)));
    if (better) {
      best = { target: e, verb: it.actions[0]! };
      bestOff = off;
      bestD = d2;
      bestFront = front;
    }
  }
  return best;
}

// Critic round 4 G4-4: a body in your arms leaves no hand free, so only doors work; hiding, pick-ups, devices and exits
// wait until it is put down or stowed. Combat's component is read by id so actions never imports combat.
export function carryingBody(world: World, actor: EntityId): boolean {
  const t = world.componentType("carrying");
  return t !== undefined && world.has(actor, t);
}

const isDoorLike = (world: World, e: EntityId) => world.has(e, Solid) && world.has(e, Lockable);

export function interactAction(config: ActionsConfig): Action<InteractArgs> {
  const pick = (world: World, actor: EntityId, args: InteractArgs): InteractPrompt | undefined => {
    if (args.target === undefined) return findInteractTarget(world, actor, config.interact.facingCos, config.interact.wideCos, undefined, config.doorUnderUnits);
    const it = usable(world, actor, args.target);
    return it && inReach(world, actor, args.target, it) ? { target: args.target, verb: it.actions[0]! } : undefined;
  };
  const ticksFor = (verb: string) => config.interact.ticks[verb] ?? config.interact.defaultTicks;
  const holdOf = (world: World | undefined, target: EntityId) => (world && target && world.componentType(UseHold.id) && world.isAlive(target) ? world.get(target, UseHold)?.ticks : undefined);
  return {
    id: INTERACT_ACTION,
    duration: (slot, world) => holdOf(world, slot.target) ?? ticksFor(slot.verb),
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
      if (carryingBody(world, actor) && !isDoorLike(world, found.target)) return { refused: "carrying" };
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

export function refreshPrompt(world: World, actor: EntityId, slot: ActorAction, facingCos: number, wideCos = facingCos, doorUnder = 0): void {
  const p = findInteractTarget(world, actor, facingCos, wideCos, undefined, doorUnder);
  slot.promptTarget = p ? p.target : 0;
  slot.promptVerb = p ? p.verb : "";
}

// Ticks a use of this target takes, for prompts that show the hold.
export function useTicks(world: World, config: ActionsConfig, target: EntityId, verb: string): number {
  return (world.componentType(UseHold.id) && world.isAlive(target) ? world.get(target, UseHold)?.ticks : undefined) ?? config.interact.ticks[verb] ?? config.interact.defaultTicks;
}

// The usable target in reach nearest a world point (the mouse cursor), within `radius` units of its centre (critic
// round 2/3 G9: with two devices side by side the facing ray could not tell them apart). Ties go to the lower id.
// The client shows its prompt for this target and sends it as interact { target }.
export function pickAt(world: World, actor: EntityId, x: number, y: number, radius = HALF + HALF / 2): InteractPrompt | undefined {
  let best: InteractPrompt | undefined;
  let bestD = 0;
  for (const e of world.query(Interactable, Transform)) {
    const it = usable(world, actor, e);
    if (!it || !inReach(world, actor, e, it)) continue;
    const c = centreOf(world, e)!;
    const d2 = (c.x - x) * (c.x - x) + (c.y - y) * (c.y - y);
    if (d2 > radius * radius || (best && d2 >= bestD)) continue;
    best = { target: e, verb: it.actions[0]! };
    bestD = d2;
  }
  return best;
}
