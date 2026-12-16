import type { ComponentType, EntityId, TickContext, World } from "@llmstealth/core";
import { Container, Health, Inventory, Mover, Solid, Transform, occupancyOf } from "@llmstealth/gameplay-base";
import { DEFAULT_COMBAT_CONFIG, type NoiseSpec } from "./config.js";
import { posOf, victimOf } from "./geometry.js";
import { Body, COMBAT_EVENTS as EV, Carrying, type BodyEvent, type DownEvent, type NoiseEvent } from "./state.js";

export function emitNoise(ctx: TickContext, actor: EntityId, n: NoiseSpec, source: string): void {
  const p = posOf(ctx.world, actor);
  if (!p || n.radius === 0) return;
  ctx.bus.emit<NoiseEvent>(EV.noise, { x: p.x, y: p.y, level: n.level, radius: n.radius, source, actor, tick: ctx.tick });
}

// Bodies lie flat, so their circle stops blocking movement until they get up again.
export function putDown(ctx: TickContext, actor: EntityId, target: EntityId, source: DownEvent["source"], lethal: boolean, koTicks: number, dropNoise?: NoiseSpec): void {
  const w = ctx.world;
  const h = w.get(target, Health);
  if (!h || h.state === "dead") return;
  if (lethal) {
    h.state = "dead";
    h.wakeIn = 0;
  } else {
    h.state = "knockedOut";
    h.wakeIn = koTicks > 0 ? koTicks : h.koTicks;
  }
  const m = w.get(target, Mover);
  if (m) m.moving = false;
  const sol = w.get(target, Solid);
  if (!w.has(target, Body)) w.add(target, Body, { solid: sol?.active ?? false });
  if (sol) sol.active = false;
  dropCarried(ctx, target, 0, dropNoise);
  occupancyOf(w)?.sync(w);
  ctx.bus.emit<DownEvent>(lethal ? EV.kill : EV.knockedOut, { actor, target, source, ...victimOf(w, target), tick: ctx.tick });
}

function hiddenType(w: World): ComponentType<Record<string, unknown>> | undefined {
  return w.componentType("hidden") as ComponentType<Record<string, unknown>> | undefined;
}

export function occupantsOf(w: World, box: EntityId): number {
  const ht = hiddenType(w);
  // World-rules' hidden component covers people and the bodies stowed while it is installed; without it only bodies.
  if (ht) return w.query(ht).filter((e) => w.get(e, ht)!.container === box).length;
  return w.query(Body as ComponentType<unknown>).filter((e) => w.get(e, Body)!.container === box).length;
}

export function canStowIn(w: World, actor: EntityId, box: EntityId): boolean {
  const c = w.get(box, Container);
  if (!c || !c.hidesBody) return false;
  if (c.key !== "" && !w.get(actor, Inventory)?.keys.includes(c.key)) return false;
  return occupantsOf(w, box) < c.capacity;
}

// Drops whatever `carrier` holds where the carrier stands, or into `box` when one is given.
export function dropCarried(ctx: TickContext, carrier: EntityId, box: EntityId = 0, n: NoiseSpec = DEFAULT_COMBAT_CONFIG.drag.dropNoise): EntityId {
  const w = ctx.world;
  const c = w.get(carrier, Carrying);
  if (!c) return 0;
  const body = c.body;
  w.remove(carrier, Carrying);
  const b = w.get(body, Body);
  const at = w.get(carrier, Transform);
  const bt = w.get(body, Transform);
  if (!b || !at || !bt || !w.isAlive(body)) return 0;
  b.carrier = 0;
  bt.x = at.x;
  bt.y = at.y;
  bt.floor = at.floor;
  const ev = { actor: carrier, body, x: 0, y: 0, container: 0, tick: ctx.tick };
  const ct = box ? w.get(box, Transform) : undefined;
  if (box && ct) {
    b.hidden = true;
    b.container = box;
    const ht = hiddenType(w);
    if (ht) w.add(body, ht, { container: box, x: at.x, y: at.y, solid: b.solid });
    // Same parking spot world-rules uses for a hiding player: the centre of the container's anchor tile.
    bt.x = Math.floor(ct.x) + 0.5;
    bt.y = Math.floor(ct.y) + 0.5;
    bt.floor = ct.floor;
    const p = posOf(w, body)!;
    ctx.bus.emit<BodyEvent>(EV.bodyHidden, { ...ev, x: p.x, y: p.y, container: box });
    return body;
  }
  const p = posOf(w, body)!;
  ctx.bus.emit<BodyEvent>(EV.bodyDropped, { ...ev, x: p.x, y: p.y });
  if (n.radius > 0) ctx.bus.emit<NoiseEvent>(EV.noise, { x: p.x, y: p.y, level: n.level, radius: n.radius, source: "body.drop", actor: carrier, tick: ctx.tick });
  return body;
}
