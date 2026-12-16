import { UNITS_PER_TILE as U, floorDiv, isqrt, tileToUnits, truncDiv, type ComponentType, type EntityId, type GameEvent, type TickContext, type World } from "@llmstealth/core";
import { Interactable, Inventory, Mover, Pickup, Transform, occupancyOf } from "@llmstealth/gameplay-base";
import type { Action, Refusal } from "@llmstealth/actions";
import type { DistractionsConfig, ThrowableSpec } from "./config.js";
import { clampToRange, flightTicks, throwEnd } from "./flight.js";
import { countTrick, emitStimulus, lowered } from "./stimulus.js";
import { DISTRACTION_ACTIONS, DISTRACTION_EVENTS as EV, Mark, Projectile, ThrowAim, type LandedEvent, type PocketedEvent, type ThrownEvent } from "./state.js";

// Target point in units; `item` picks which throwable, else the first one in the bag (inventory order).
export interface ThrowArgs {
  x: number;
  y: number;
  item?: string;
}

const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);

function parseThrow(p: unknown): ThrowArgs | Refusal {
  if (p === undefined || p === null || typeof p !== "object") return { refused: "no_target" };
  const r = p as Record<string, unknown>;
  if (!isInt(r.x) || !isInt(r.y)) return { refused: "no_target" };
  if (r.item !== undefined && (typeof r.item !== "string" || r.item === "")) return { refused: "bad_item" };
  return r.item === undefined ? { x: r.x, y: r.y } : { x: r.x, y: r.y, item: r.item };
}

export function pickThrowable(world: World, actor: EntityId, c: DistractionsConfig, want?: string): string | Refusal {
  const inv = world.get(actor, Inventory);
  if (!inv) return { refused: "nothing_to_throw" };
  if (want !== undefined) return c.throwables[want] && inv.items.includes(want) ? want : { refused: "nothing_to_throw" };
  return inv.items.find((id) => c.throwables[id] !== undefined) ?? { refused: "nothing_to_throw" };
}

function posU(world: World, e: EntityId): { x: number; y: number; floor: number } | undefined {
  const t = world.get(e, Transform);
  return t ? { x: tileToUnits(t.x), y: tileToUnits(t.y), floor: t.floor } : undefined;
}

// Where the throw would land and how long it flies, for the aim preview as well as the throw itself.
export function planThrow(world: World, actor: EntityId, spec: ThrowableSpec, tx: number, ty: number, inset: number) {
  const a = posU(world, actor)!;
  const aim = clampToRange(a.x, a.y, tx, ty, spec.range);
  const end = throwEnd(occupancyOf(world), a.floor, a.x, a.y, aim.x, aim.y, inset);
  const dx = end.x - a.x;
  const dy = end.y - a.y;
  const n = flightTicks(isqrt(dx * dx + dy * dy), spec.ticksPerTile, spec.minFlightTicks, spec.maxFlightTicks);
  return { x0: a.x, y0: a.y, x: end.x, y: end.y, floor: a.floor, n, blocked: end.blocked };
}

export function throwAction(c: DistractionsConfig): Action<ThrowArgs> {
  return {
    id: DISTRACTION_ACTIONS.throw,
    duration: () => c.throw.windupTicks,
    interruptible: true,
    parse: parseThrow,
    canStart(world, actor, args) {
      if (!world.has(actor, Transform)) return { refused: "no_target" };
      const item = pickThrowable(world, actor, c, args.item);
      if (typeof item !== "string") return item;
      const a = posU(world, actor)!;
      return a.x === args.x && a.y === args.y ? { refused: "no_target" } : true;
    },
    start(ctx, actor, args, slot) {
      slot.verb = pickThrowable(ctx.world, actor, c, args.item) as string;
      slot.target = 0;
      setAim(ctx.world, actor, args);
      const m = ctx.world.get(actor, Mover);
      if (m) m.moving = false;
    },
    // A new aim during the wind-up moves the target; the item stays the one chosen at the start.
    update(ctx, actor, args) {
      setAim(ctx.world, actor, args);
    },
    tick: (ctx, actor, slot) => (ctx.world.get(actor, Inventory)?.items.includes(slot.verb) ? "running" : "failed"),
    end(ctx, actor, slot, why) {
      const aim = ctx.world.get(actor, ThrowAim);
      if (why !== "done" || !aim) return;
      release(ctx, actor, slot.verb, aim, c);
    },
  };
}

// windupTicks >= 2 (checked), so a ThrowAim added at the start is visible by the time the throw ends.
function setAim(w: World, actor: EntityId, args: ThrowArgs): void {
  const aim = w.get(actor, ThrowAim);
  if (aim) {
    aim.x = args.x;
    aim.y = args.y;
  } else w.add(actor, ThrowAim, { x: args.x, y: args.y });
}

function release(ctx: TickContext, actor: EntityId, item: string, aim: { x: number; y: number }, c: DistractionsConfig): void {
  const w = ctx.world;
  const spec = c.throwables[item];
  const inv = w.get(actor, Inventory);
  const i = inv ? inv.items.indexOf(item) : -1;
  if (!spec || !inv || i < 0) return;
  inv.items.splice(i, 1);
  const p = planThrow(w, actor, spec, aim.x, aim.y, c.throw.landingInset);
  const e = w.create();
  w.add(e, Transform, { x: p.x0 / U, y: p.y0 / U, floor: p.floor, rot: 0 });
  w.add(e, Projectile, { item, actor, x0: p.x0, y0: p.y0, x1: p.x, y1: p.y, floor: p.floor, t: 0, n: p.n, blocked: p.blocked });
  ctx.bus.emit<ThrownEvent>(EV.thrown, { actor, item, projectile: e, x0: p.x0, y0: p.y0, x: p.x, y: p.y, floor: p.floor, flightTicks: p.n, blocked: p.blocked, tick: ctx.tick });
}

// Moves every item in the air one tick along its line; on the last tick it lands.
// An NPC's "pickup" reset on a landed throwable: it pockets it, so the floor is clear and the player cannot reuse it.
export function pocket(ctx: Pick<TickContext, "world" | "bus" | "tick">, c: DistractionsConfig, npc: EntityId, target: EntityId, parent?: GameEvent): boolean {
  const w = ctx.world;
  const pk = w.get(target, Pickup);
  if (!pk || !c.throwables[pk.item] || !w.isAlive(target)) return false;
  w.destroy(target);
  ctx.bus.emit<PocketedEvent>(EV.pocketed, { npc, entity: target, item: pk.item, tick: ctx.tick }, parent);
  return true;
}

export function flyProjectiles(ctx: TickContext, c: DistractionsConfig): void {
  const w = ctx.world;
  for (const e of w.query(Projectile as ComponentType<unknown>)) {
    const p = w.get(e, Projectile)!;
    const tr = w.get(e, Transform);
    p.t++;
    const x = p.x0 + truncDiv((p.x1 - p.x0) * p.t, p.n);
    const y = p.y0 + truncDiv((p.y1 - p.y0) * p.t, p.n);
    if (tr) {
      tr.x = x / U;
      tr.y = y / U;
    }
    if (p.t >= p.n) land(ctx, e, p, c);
  }
}

function land(ctx: TickContext, e: EntityId, p: Projectile, c: DistractionsConfig): void {
  const w = ctx.world;
  const spec = c.throwables[p.item];
  w.remove(e, Projectile);
  if (!spec) return;
  const tr = w.get(e, Transform);
  // Pickups are reached from their tile centre (actions' centreOf), so the landed item is anchored on its tile.
  if (tr) {
    tr.x = floorDiv(p.x1, U);
    tr.y = floorDiv(p.y1, U);
  }
  if (spec.breaks) w.add(e, Mark, { kind: "shards", item: p.item, x: p.x1, y: p.y1, tick: ctx.tick });
  else if (spec.reusable) {
    w.add(e, Pickup, { item: p.item, kind: "gadget" });
    w.add(e, Interactable, { range: c.throw.pickupRange, actions: ["take"], enabled: true });
  } else w.destroy(e);
  ctx.bus.emit<LandedEvent>(EV.landed, { actor: p.actor, item: p.item, entity: spec.breaks || spec.reusable ? e : 0, x: p.x1, y: p.y1, floor: p.floor, broke: spec.breaks, tick: ctx.tick });
  const def = c.stimuli[spec.stimulus]!;
  const repeat = countTrick(w, `${p.actor}:${def.id}`, ctx.tick, c.abuse.windowTicks);
  // Shards stay as the source to look at; an item that neither breaks nor stays leaves none.
  const source = spec.breaks || spec.reusable ? e : 0;
  emitStimulus(ctx, { def, x: p.x1, y: p.y1, floor: p.floor, source, actor: p.actor, repeat, priority: lowered(def.priority, repeat, c.abuse) });
}
