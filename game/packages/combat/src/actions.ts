import { isqrt, type EntityId, type World } from "@llmstealth/core";
import { Container, Health, Inventory, Mover, Solid, Transform, occupancyOf } from "@llmstealth/gameplay-base";
import { centreOf, type Action, type ActorAction, type Refusal } from "@llmstealth/actions";
import type { CombatConfig, WeaponSpec } from "./config.js";
import { canStowIn, dropCarried, emitNoise, putDown } from "./body.js";
import { actorFacing, bodyFacing, fireBlocked, inCone, isDown, isStowed, nearestCharacter, posOf, radiusOf, victimOf } from "./geometry.js";
import { Body, COMBAT_EVENTS as EV, Carrying, Grabbed, type BodyEvent, type ShotEvent, type TakedownEvent, type TakedownKindId } from "./state.js";

export const COMBAT_ACTIONS = { subdue: "subdue", kill: "kill", shoot: "shoot", drag: "drag", drop: "drop" } as const;

// An explicit target is for NPCs and the director; the player's input sends none and gets the nearest in front.
export interface TargetArgs {
  target?: number;
}

function parseTarget(p: unknown): TargetArgs | Refusal {
  if (p === undefined || p === null) return {};
  const t = (p as Record<string, unknown>).target;
  if (t === undefined) return {};
  return typeof t === "number" && Number.isInteger(t) && t > 0 ? { target: t } : { refused: "bad_target" };
}

function stopMover(world: World, e: EntityId): void {
  const m = world.get(e, Mover);
  if (m) m.moving = false;
}

function alive(world: World, e: EntityId): boolean {
  return world.isAlive(e) && world.get(e, Health)?.state === "alive";
}

// ---- take-downs ----

export function behindOf(world: World, actor: EntityId, target: EntityId, behindCos: number): boolean {
  const a = posOf(world, actor);
  const t = posOf(world, target);
  if (!a || !t) return false;
  const back = bodyFacing(world, target);
  return inCone({ x: -back.x, y: -back.y }, { x: a.x - t.x, y: a.y - t.y }, behindCos);
}

function inReach(world: World, actor: EntityId, target: EntityId, reach: number): boolean {
  const a = posOf(world, actor);
  const t = posOf(world, target);
  if (!a || !t || a.floor !== t.floor) return false;
  const dx = t.x - a.x;
  const dy = t.y - a.y;
  return dx * dx + dy * dy <= reach * reach;
}

// Read by id so combat never imports senses: an observer other than the target with the attacker in sight right now.
export function seenByOther(world: World, actor: EntityId, target: EntityId): boolean {
  const dt = world.componentType("detection");
  if (!dt) return false;
  for (const e of world.query(dt)) {
    if (e === target || e === actor) continue;
    const d = world.get(e, dt) as { inSight?: unknown; target?: unknown };
    if (d.inSight === true && d.target === actor) return true;
  }
  return false;
}

function holdTarget(world: World, target: EntityId): void {
  const g = world.get(target, Grabbed);
  const t = world.get(target, Transform);
  const m = world.get(target, Mover);
  if (!g) return;
  if (t) t.rot = g.rot;
  if (m) m.heading = g.heading;
}

function takedownTarget(world: World, actor: EntityId, args: TargetArgs, c: CombatConfig): EntityId | Refusal {
  const td = c.takedown;
  const ok = (e: EntityId) => alive(world, e);
  const target = args.target ?? nearestCharacter(world, actor, td.reach, td.facingCos, ok);
  if (target === undefined) return { refused: "no_target" };
  if (target === actor || !ok(target) || !inReach(world, actor, target, td.reach)) return { refused: "no_target" };
  // Struggle (a front take-down that can go either way) is deferred: from the front it is simply refused.
  if (!behindOf(world, actor, target, td.behindCos)) return { refused: "not_behind" };
  return target;
}

export function takedownAction(kind: TakedownKindId, c: CombatConfig): Action<TargetArgs> {
  const spec = c.takedown[kind];
  return {
    id: COMBAT_ACTIONS[kind],
    duration: () => spec.holdTicks,
    interruptible: true,
    parse: parseTarget,
    canStart(world, actor, args) {
      if (world.has(actor, Carrying)) return { refused: "carrying" };
      const t = takedownTarget(world, actor, args, c);
      return typeof t === "number" ? true : t;
    },
    start(ctx, actor, args, slot) {
      const w = ctx.world;
      slot.target = takedownTarget(w, actor, args, c) as number;
      slot.verb = kind;
      stopMover(w, actor);
      if (c.takedown.grab && !w.has(slot.target, Grabbed)) {
        w.add(slot.target, Grabbed, { by: actor, rot: w.get(slot.target, Transform)?.rot ?? 0, heading: w.get(slot.target, Mover)?.heading ?? 0 });
      }
    },
    // Facing is not rechecked for the attacker. Without the grab, the target turning round (it noticed) breaks it; with
    // it, only a third party seeing the attacker does. Getting out of reach always does.
    tick(ctx, actor, slot) {
      const w = ctx.world;
      const t = slot.target;
      if (c.takedown.grab) holdTarget(w, t);
      if (!alive(w, t) || !inReach(w, actor, t, c.takedown.reach)) return "failed";
      if (c.takedown.grab ? seenByOther(w, actor, t) : !behindOf(w, actor, t, c.takedown.behindCos)) return "failed";
      stopMover(w, actor);
      if (c.takedown.freezeTarget || c.takedown.grab) stopMover(w, t);
      return "running";
    },
    end(ctx, actor, slot, why) {
      // Unconditional: an add made at start this same phase is still pending and the ops apply in order.
      if (c.takedown.grab) ctx.world.remove(slot.target, Grabbed);
      if (why !== "done") return;
      ctx.bus.emit<TakedownEvent>(EV.takedown, { actor, target: slot.target, kind, ...victimOf(ctx.world, slot.target), tick: ctx.tick });
      putDown(ctx, actor, slot.target, kind, kind === "kill", 0, c.drag.dropNoise);
      emitNoise(ctx, actor, spec.noise, kind);
    },
  };
}

// ---- shooting ----

export interface ShootArgs {
  weapon?: string;
}

function count(items: readonly string[], id: string): number {
  let n = 0;
  for (const it of items) if (it === id) n++;
  return n;
}

// The requested weapon, else the first carried weapon (inventory order) that has ammo.
export function pickWeapon(world: World, actor: EntityId, c: CombatConfig, want?: string): { id: string; spec: WeaponSpec } | Refusal {
  const inv = world.get(actor, Inventory);
  if (!inv) return { refused: "no_weapon" };
  const ids = want !== undefined ? [want] : inv.items.filter((id) => c.weapons[id] !== undefined);
  let sawWeapon = false;
  for (const id of ids) {
    const spec = c.weapons[id];
    if (!spec || !inv.items.includes(id)) continue;
    sawWeapon = true;
    if (count(inv.items, spec.ammoItem) > 0) return { id, spec };
  }
  return { refused: sawWeapon ? "no_ammo" : "no_weapon" };
}

// First living, unstowed character whose circle the ray along the shooter's facing passes through, by distance along
// the ray then lower id; then the line to it must be clear, else the shot hits the wall. All integer: with f the
// facing vector, along = d.f and off = |d x f| are both scaled by |f|.
export function resolveShot(world: World, actor: EntityId, range: number, fallbackRadius: number): { target: EntityId; blocked: boolean } | undefined {
  const a = posOf(world, actor);
  if (!a) return undefined;
  const f = actorFacing(world, actor);
  const flen = Math.max(1, isqrt(f.x * f.x + f.y * f.y));
  let best: EntityId | undefined;
  let bestAlong = 0;
  for (const e of world.query(Health, Transform)) {
    if (e === actor || !alive(world, e) || isStowed(world, e)) continue;
    const p = posOf(world, e)!;
    if (p.floor !== a.floor) continue;
    const dx = p.x - a.x;
    const dy = p.y - a.y;
    const along = dx * f.x + dy * f.y;
    if (along <= 0 || along > range * flen) continue;
    const cross = dx * f.y - dy * f.x;
    const r = radiusOf(world, e, fallbackRadius);
    if (Math.abs(cross) > r * flen) continue;
    if (best === undefined || along < bestAlong) {
      best = e;
      bestAlong = along;
    }
  }
  if (best === undefined) return undefined;
  const p = posOf(world, best)!;
  return { target: best, blocked: fireBlocked(occupancyOf(world), a.floor, a.x, a.y, p.x, p.y) };
}

export function shootAction(c: CombatConfig): Action<ShootArgs> {
  const weaponOf = (slot: ActorAction) => c.weapons[slot.verb];
  return {
    id: COMBAT_ACTIONS.shoot,
    duration: (slot) => weaponOf(slot)?.aimTicks ?? 1,
    interruptible: true,
    parse(p) {
      if (p === undefined || p === null) return {};
      const w = (p as Record<string, unknown>).weapon;
      if (w === undefined) return {};
      return typeof w === "string" && w !== "" ? { weapon: w } : { refused: "bad_weapon" };
    },
    canStart(world, actor, args) {
      if (world.has(actor, Carrying)) return { refused: "carrying" };
      const w = pickWeapon(world, actor, c, args.weapon);
      return "refused" in w ? w : true;
    },
    start(ctx, actor, args, slot) {
      slot.verb = (pickWeapon(ctx.world, actor, c, args.weapon) as { id: string }).id;
      slot.target = 0;
      stopMover(ctx.world, actor);
    },
    tick: (ctx, _actor, slot) => (weaponOf(slot) ? "running" : "failed"),
    end(ctx, actor, slot, why) {
      if (why !== "done") return;
      const w = ctx.world;
      const spec = weaponOf(slot)!;
      const inv = w.get(actor, Inventory);
      const i = inv ? inv.items.indexOf(spec.ammoItem) : -1;
      if (!inv || i < 0) return;
      inv.items.splice(i, 1);
      const r = resolveShot(w, actor, spec.range, c.characterRadius);
      const hit = !!r && !r.blocked;
      const target = hit ? r.target : 0;
      ctx.bus.emit<ShotEvent>(EV.shot, { actor, target, hit, lethal: spec.lethal, weapon: slot.verb, tick: ctx.tick });
      if (hit) putDown(ctx, actor, target, "shot", spec.lethal, spec.koTicks, c.drag.dropNoise);
      emitNoise(ctx, actor, spec.noise, slot.verb);
    },
  };
}

// ---- bodies ----

function dragTarget(world: World, actor: EntityId, args: TargetArgs, c: CombatConfig): EntityId | Refusal {
  const ok = (e: EntityId) => world.isAlive(e) && isDown(world, e) && !isStowed(world, e);
  const target = args.target ?? nearestCharacter(world, actor, c.drag.reach, c.drag.facingCos, ok);
  if (target === undefined || target === actor || !ok(target) || !inReach(world, actor, target, c.drag.reach)) return { refused: "no_body" };
  return target;
}

export function dragAction(c: CombatConfig): Action<TargetArgs> {
  return {
    id: COMBAT_ACTIONS.drag,
    duration: () => c.drag.pickupTicks,
    interruptible: true,
    parse: parseTarget,
    canStart(world, actor, args) {
      if (world.has(actor, Carrying)) return { refused: "carrying" };
      const t = dragTarget(world, actor, args, c);
      return typeof t === "number" ? true : t;
    },
    start(ctx, actor, args, slot) {
      slot.target = dragTarget(ctx.world, actor, args, c) as number;
      slot.verb = "drag";
      stopMover(ctx.world, actor);
    },
    tick(ctx, actor, slot) {
      const ok = typeof dragTarget(ctx.world, actor, { target: slot.target }, c) === "number";
      return ok ? "running" : "failed";
    },
    end(ctx, actor, slot, why) {
      if (why !== "done") return;
      const w = ctx.world;
      // A body put down by something other than combat (a gadget) has no body component yet.
      const sol = w.get(slot.target, Solid);
      const b = w.get(slot.target, Body) ?? w.add(slot.target, Body, { solid: sol?.active ?? false });
      if (sol) sol.active = false;
      b.carrier = actor;
      w.add(actor, Carrying, { body: slot.target });
      const p = posOf(w, slot.target)!;
      ctx.bus.emit<BodyEvent>(EV.bodyDragged, { actor, body: slot.target, x: p.x, y: p.y, container: 0, tick: ctx.tick });
    },
  };
}

// Nearest container in reach and in front that can take another body; ties to the lower id.
export function stowTarget(world: World, actor: EntityId, c: CombatConfig): EntityId | undefined {
  const a = posOf(world, actor);
  if (!a) return undefined;
  const f = actorFacing(world, actor);
  let best: EntityId | undefined;
  let bestD = 0;
  for (const e of world.query(Container, Transform)) {
    const ct = centreOf(world, e);
    if (!ct || world.get(e, Transform)!.floor !== a.floor || !canStowIn(world, actor, e)) continue;
    const d = { x: ct.x - a.x, y: ct.y - a.y };
    const d2 = d.x * d.x + d.y * d.y;
    if (d2 > c.drag.reach * c.drag.reach || !inCone(f, d, c.drag.facingCos)) continue;
    if (best === undefined || d2 < bestD) {
      best = e;
      bestD = d2;
    }
  }
  return best;
}

export function dropAction(c: CombatConfig): Action<Record<string, never>> {
  return {
    id: COMBAT_ACTIONS.drop,
    duration: (slot) => (slot.target !== 0 ? c.drag.hideTicks : c.drag.dropTicks),
    interruptible: true,
    parse: () => ({}),
    canStart: (world, actor) => (world.has(actor, Carrying) ? true : { refused: "not_carrying" }),
    start(ctx, actor, _args, slot) {
      slot.target = stowTarget(ctx.world, actor, c) ?? 0;
      slot.verb = slot.target !== 0 ? "hide" : "drop";
      stopMover(ctx.world, actor);
    },
    tick(ctx, actor, slot) {
      if (!ctx.world.has(actor, Carrying)) return "failed";
      return slot.target === 0 || canStowIn(ctx.world, actor, slot.target) ? "running" : "failed";
    },
    end(ctx, actor, slot, why) {
      if (why === "done") dropCarried(ctx, actor, slot.target, c.drag.dropNoise);
    },
  };
}
