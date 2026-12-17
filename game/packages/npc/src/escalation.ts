import type { EntityId, GameEvent, World } from "@llmstealth/core";
import { Interactable, Inventory, Role, Routine, Transform, lookupOf } from "@llmstealth/gameplay-base";
import type { Awareness } from "@llmstealth/senses";
import { Brain, investigate, type Ctx } from "./brain.js";
import { NpcMark, isAlive, isCarriedBody, sq, standTile, tileCentre, tileOfUnits, unitsOf } from "./common.js";
import { npcOrderPort } from "./orders.js";
import { awarenessOf, setAwarenessTo } from "./senses-adapter.js";

// Critic round 2: the escalation clock's effect on guards, radio check-ins and the exit guard. The tier itself lives in
// world-rules (component "alarm"), read by id so npc never imports world-rules.
export const ESCALATION_LISTENS = ["alarm_level"] as const;

export const GUARD_MISSING_EVENT = "guard_missing";
export interface GuardMissingEvent {
  // The partner who noticed.
  npc: EntityId;
  missing: EntityId;
  // The missing guard's last route point, units.
  x: number;
  y: number;
  tick: number;
}

// A guard answered his routine check-in (audio plays the radio blip at his position).
export const RADIO_CHECK_EVENT = "radio_check";
export interface RadioCheckEvent {
  npc: EntityId;
  x: number;
  y: number;
  tick: number;
}

export type AlarmTier = "calm" | "alert" | "lockdown";

export function alarmTier(world: World): AlarmTier {
  const t = world.componentType("alarm");
  const e = t ? world.query(t)[0] : undefined;
  const level = e !== undefined ? (world.get(e, t!) as { level?: unknown } | undefined)?.level : undefined;
  return level === "alert" || level === "lockdown" ? level : "calm";
}

const RANK: Record<Awareness, number> = { calm: 0, wary: 1, searching: 2 };

// A guard on its route: its own lasting wariness or the alarm tier's floor, whichever is higher.
export function alarmFloor(c: Ctx, b: Brain): Awareness {
  const own: Awareness = b.wary ? "wary" : "calm";
  const tier = c.spec.alarm.awareness[alarmTier(c.world)];
  return RANK[tier] > RANK[own] ? tier : own;
}

export function escalate(c: Ctx, guards: readonly EntityId[], senses: readonly GameEvent[], box: readonly GameEvent[]): void {
  const { world } = c;
  for (const ev of box) {
    const p = ev.payload as { level?: string; prev?: string };
    if (ev.type === "alarm_level" && p.level !== p.prev && c.spec.alarm.postExitOn.includes(p.level ?? "") && c.player !== undefined) {
      postAtExit(c, guards, c.player, 0);
    }
  }
  for (const ev of senses) {
    if (ev.type !== "spot") continue;
    const p = ev.payload as { observer: EntityId; target: EntityId };
    const kind = world.isAlive(p.observer) ? world.get(p.observer, Role)?.kind : undefined;
    if ((kind === "guard" || kind === "captain") && carriesObjective(c, p.target)) postAtExit(c, guards, p.target, p.observer);
  }
  for (const g of guards) {
    const b = world.get(g, Brain)!;
    if (b.state !== "patrol" || b.down) continue;
    const want = alarmFloor(c, b);
    if (awarenessOf(world, g) !== want) setAwarenessTo(world, g, want);
  }
}

function carriesObjective(c: Ctx, e: EntityId): boolean {
  const inv = c.world.isAlive(e) ? c.world.get(e, Inventory) : undefined;
  return !!inv && inv.items.some((i) => c.env.objectiveItems.includes(i));
}

// The usable exit nearest the target gets the nearest free guard (not the caller) posted at it, facing back toward
// the target. One guard per exit: a second call while one already holds it adds nobody.
export function postAtExit(c: Ctx, guards: readonly EntityId[], target: EntityId, exclude: EntityId): EntityId | undefined {
  const { world } = c;
  const tt = world.get(target, Transform);
  const look = lookupOf(world);
  if (!tt || !look) return undefined;
  const at = unitsOf(tt);
  let exit: { x: number; y: number } | undefined;
  let best = Infinity;
  for (const x of look.withTag("exit")) {
    const xt = world.isAlive(x) ? world.get(x, Transform) : undefined;
    if (!xt || xt.floor !== tt.floor || world.get(x, Interactable)?.enabled === false) continue;
    const stand = standTile(c.pf, xt.floor, { x: Math.floor(xt.x), y: Math.floor(xt.y) }, tileOfUnits(at.x, at.y));
    if (!stand) continue;
    const u = { x: tileCentre(stand.x), y: tileCentre(stand.y) };
    const d = sq(u.x - at.x) + sq(u.y - at.y);
    if (d < best) {
      best = d;
      exit = u;
    }
  }
  if (!exit) return undefined;
  const held = guards.some((g) => {
    const b = world.get(g, Brain)!;
    return b.order === "post" && b.orderPts[0] === exit!.x && b.orderPts[1] === exit!.y;
  });
  if (held) return undefined;
  let pick: EntityId | undefined;
  best = Infinity;
  for (const g of guards) {
    const b = world.get(g, Brain)!;
    const t = world.get(g, Transform)!;
    if (g === exclude || b.down || b.order || !isAlive(world, g) || t.floor !== tt.floor || b.state === "chase" || b.state === "detain") continue;
    const u = unitsOf(t);
    const d = sq(u.x - exit.x) + sq(u.y - exit.y);
    if (d < best) {
      best = d;
      pick = g;
    }
  }
  if (pick === undefined || !npcOrderPort.assign(world, pick, { kind: "post", x: exit.x, y: exit.y, face: at }, c.tick)) return undefined;
  return pick;
}

function interval(c: Ctx): number {
  const ci = c.spec.checkIn;
  const j = ci.jitterTicks > 0 ? c.world.rng.stream("npc.radio").int(2 * ci.jitterTicks + 1) - ci.jitterTicks : 0;
  const base = alarmTier(c.world) === "calm" ? ci.everyTicks : Math.trunc((ci.everyTicks * ci.alertPermille) / 1000);
  return Math.max(1, base + j);
}

// Radio check-ins: a guard that is down when its check-in comes due misses it; graceTicks later the nearest partner
// reports it missing and goes to search its last route point. A body already found needs no report.
export function radioChecks(c: Ctx, guards: readonly EntityId[]): void {
  const { world } = c;
  const ci = c.spec.checkIn;
  if (ci.everyTicks <= 0) return;
  for (const g of guards) {
    const b = world.get(g, Brain)!;
    if (b.checkAt === 0) {
      b.checkAt = c.tick + interval(c);
      continue;
    }
    if (c.tick < b.checkAt) continue;
    const down = !isAlive(world, g) || isCarriedBody(world, g);
    if (!down) {
      b.missed = false;
      b.reported = false;
      b.checkAt = c.tick + interval(c);
      const u = unitsOf(world.get(g, Transform)!);
      c.bus.emit(RADIO_CHECK_EVENT, { npc: g, x: u.x, y: u.y, tick: c.tick } satisfies RadioCheckEvent);
      continue;
    }
    if (!b.missed) {
      b.missed = true;
      b.checkAt = c.tick + Math.max(1, ci.graceTicks);
      continue;
    }
    b.checkAt = c.tick + interval(c);
    if (b.reported || world.get(g, NpcMark)?.found) continue;
    const partner = nearestPartner(c, guards, g);
    if (partner === undefined) continue;
    b.reported = true;
    const at = lastRoutePoint(c, g, b);
    const ev = c.bus.emit(GUARD_MISSING_EVENT, { npc: partner, missing: g, x: at.x, y: at.y, tick: c.tick } satisfies GuardMissingEvent);
    const pb = world.get(partner, Brain)!;
    pb.wary = true;
    if (investigate(c, partner, pb, at.x, at.y, ev)) setAwarenessTo(world, partner, "searching");
  }
}

function nearestPartner(c: Ctx, guards: readonly EntityId[], missing: EntityId): EntityId | undefined {
  const { world } = c;
  const mt = world.get(missing, Transform)!;
  const at = unitsOf(mt);
  let best: EntityId | undefined;
  let bestD = Infinity;
  for (const g of guards) {
    const t = world.get(g, Transform)!;
    if (g === missing || t.floor !== mt.floor || !isAlive(world, g) || world.get(g, Brain)!.down) continue;
    const u = unitsOf(t);
    const d = sq(u.x - at.x) + sq(u.y - at.y);
    if (d < bestD) {
      bestD = d;
      best = g;
    }
  }
  return best;
}

// The waypoint the guard was walking to when it went quiet, else where it started.
function lastRoutePoint(c: Ctx, g: EntityId, b: Brain): { x: number; y: number } {
  const id = c.world.get(g, Routine)?.route;
  const w = id ? c.env.routes.get(id)?.waypoints[b.wp] : undefined;
  return w ? { x: tileCentre(w.at.x), y: tileCentre(w.at.y) } : { x: b.homeX, y: b.homeY };
}
