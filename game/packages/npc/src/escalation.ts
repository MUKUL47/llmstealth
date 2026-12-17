import type { ComponentType, EntityId, GameEvent, World } from "@llmstealth/core";
import { Interactable, Inventory, Role, Routine, Transform, lookupOf } from "@llmstealth/gameplay-base";
import { Observer, type Awareness } from "@llmstealth/senses";
import { Brain, investigate, type Ctx } from "./brain.js";
import { NpcMark, clearLine, isAlive, isCarriedBody, sq, standTile, tileCentre, tileOfUnits, unitsOf } from "./common.js";
import { npcOrderPort } from "./orders.js";
import { awarenessOf, setAwarenessTo } from "./senses-adapter.js";

// Critic round 2: the escalation clock's effect on guards, radio check-ins and the exit guard. The tier itself lives in
// world-rules (component "alarm"), read by id so npc never imports world-rules.
export const ESCALATION_LISTENS = ["alarm_level", "takedown", "door_closed"] as const;

// Critic round 3 tuning, here rather than in BrainSpec because escalation alone reads it.
export const ESCALATION_SPEC = {
  // G3-3: one observer noticing the player again within this many ticks is the same notice.
  noticeMergeTicks: 100,
  // Every this many counted notices the alarm takes half a step (one spot's worth).
  noticesPerHalfStep: 2,
  // G3-7 / GI-4: a door the player shuts in a chaser's face holds him this long (a second beat), so he can lose track.
  slamTicks: 20,
  // How near the door the chaser must be for the slam to catch him.
  slamUnits: 640,
  // Control calls the guards in turn this far apart in a roll call.
  rollCallStaggerTicks: 50,
};

// The player's notice count (G3-3), kept on the player so it saves and hashes with the run. log holds observer, tick
// pairs of the last counted notice per observer, for the merge window.
export interface Noticed {
  count: number;
  log: number[];
}
export const Noticed: ComponentType<Noticed> = {
  id: "noticed",
  defaults: () => ({ count: 0, log: [] }),
  schema: { count: { kind: "number", int: true, min: 0 }, log: { kind: "list", of: { kind: "number", int: true, min: 0 }, maxLength: 128 } },
};

export const NOTICED_EVENT = "noticed";
export interface NoticedEvent {
  npc: EntityId;
  target: EntityId;
  // Counted notices so far this run, this one included.
  count: number;
  tick: number;
}

// Half an alarm step for world-rules (it counts as one spot towards spotsToAlarm, never merged with a real spot).
export const ALARM_NUDGE_EVENT = "alarm_nudge";
export interface AlarmNudgeEvent {
  cause: "notices" | "reflex";
  actor: EntityId;
  tick: number;
}

// A guard was sent to hold an exit (lockdown or a spot with the objective); the HUD can name it.
export const EXIT_POST_EVENT = "exit_post";
export interface ExitPostEvent {
  npc: EntityId;
  x: number;
  y: number;
  tick: number;
}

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
  // The guard is down: his radio calls unanswered at the body.
  missed?: boolean;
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
    if (ev.type === "takedown" && (ev.payload as { reflex?: boolean }).reflex === true) {
      c.bus.emit(ALARM_NUDGE_EVENT, { cause: "reflex", actor: (ev.payload as { actor: EntityId }).actor, tick: c.tick } satisfies AlarmNudgeEvent);
    }
    if (ev.type === "door_closed") slamDoor(c, guards, ev.payload as { door: EntityId; actor?: EntityId });
  }
  for (const ev of senses) if (ev.type === "notice") countNotice(c, ev.payload as { observer: EntityId; target: EntityId });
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
    // A director order gives way to the exit post (critic round 3 G3-4); another exit post does not.
    if (g === exclude || b.down || b.order === "post" || isPostGuard(c, g) || !isAlive(world, g) || t.floor !== tt.floor || b.state === "chase" || b.state === "detain") continue;
    const u = unitsOf(t);
    const d = sq(u.x - exit.x) + sq(u.y - exit.y);
    if (d < best) {
      best = d;
      pick = g;
    }
  }
  if (pick === undefined) return undefined;
  if (world.get(pick, Brain)!.order) npcOrderPort.release(world, pick);
  if (!npcOrderPort.assign(world, pick, { kind: "post", x: exit.x, y: exit.y, face: at }, c.tick)) return undefined;
  c.bus.emit(EXIT_POST_EVENT, { npc: pick, x: exit.x, y: exit.y, tick: c.tick } satisfies ExitPostEvent);
  return pick;
}

function interval(c: Ctx): number {
  const ci = c.spec.checkIn;
  const j = ci.jitterTicks > 0 ? c.world.rng.stream("npc.radio").int(2 * ci.jitterTicks + 1) - ci.jitterTicks : 0;
  const base = alarmTier(c.world) === "calm" ? ci.everyTicks : Math.trunc((ci.everyTicks * ci.alertPermille) / 1000);
  return Math.max(1, base + j);
}

// Radio check-ins as one net-wide roll call (audio SI-10): every interval control calls each guard in turn,
// rollCallStaggerTicks apart. A guard who is down misses his call (radio_check with missed, at his body); graceTicks
// later the nearest partner reports him missing and goes to search his last route point, unless the body was found or
// he was reported already. checkAt 0 is unscheduled; ROLL_DONE waits for the next roll call.
const ROLL_DONE = 1 << 30;

export function radioChecks(c: Ctx, guards: readonly EntityId[]): void {
  const { world } = c;
  const ci = c.spec.checkIn;
  if (guards.length === 0) return;
  // A facility clock that runs roll calls owns their timing (startRollCall); only its calls are scheduled then.
  const auto = ci.everyTicks > 0 && !c.env.clockRollCalls;
  const brains = guards.map((g) => world.get(g, Brain)!);
  if (brains.every((b) => b.checkAt === 0 || b.checkAt === ROLL_DONE)) {
    if (!auto) return;
    const base = c.tick + interval(c);
    brains.forEach((b, i) => (b.checkAt = base + i * ESCALATION_SPEC.rollCallStaggerTicks));
    return;
  }
  guards.forEach((g, i) => {
    const b = brains[i]!;
    if (b.checkAt === 0) b.checkAt = ROLL_DONE;
    if (c.tick < b.checkAt) return;
    const down = !isAlive(world, g) || isCarriedBody(world, g);
    const u = unitsOf(world.get(g, Transform)!);
    if (!down) {
      b.missed = false;
      b.reported = false;
      b.checkAt = ROLL_DONE;
      c.bus.emit(RADIO_CHECK_EVENT, { npc: g, x: u.x, y: u.y, tick: c.tick } satisfies RadioCheckEvent);
      return;
    }
    if (!b.missed) {
      b.missed = true;
      b.checkAt = c.tick + Math.max(1, ci.graceTicks);
      c.bus.emit(RADIO_CHECK_EVENT, { npc: g, x: u.x, y: u.y, missed: true, tick: c.tick } satisfies RadioCheckEvent);
      return;
    }
    b.missed = false;
    b.checkAt = ROLL_DONE;
    // On a clock level the roll call is the facility's count, so a body already found is still named missing there
    // (art A4-18: the clock's stair lock keys on guard_missing).
    if (b.reported || (!c.env.clockRollCalls && world.get(g, NpcMark)?.found)) return;
    const partner = nearestPartner(c, guards, g, true) ?? nearestPartner(c, guards, g, false);
    if (partner === undefined) return;
    b.reported = true;
    const at = lastRoutePoint(c, g, b);
    const ev = c.bus.emit(GUARD_MISSING_EVENT, { npc: partner, missing: g, x: at.x, y: at.y, tick: c.tick } satisfies GuardMissingEvent);
    const pb = world.get(partner, Brain)!;
    pb.wary = true;
    // A post guard radios it in and keeps his post (critic round 3 G3-4: the report must never open his room).
    if (isPostGuard(c, partner)) setAwarenessTo(world, partner, "searching");
    else if (investigate(c, partner, pb, at.x, at.y, ev)) setAwarenessTo(world, partner, "searching");
  });
}

function nearestPartner(c: Ctx, guards: readonly EntityId[], missing: EntityId, skipPost: boolean): EntityId | undefined {
  const { world } = c;
  const mt = world.get(missing, Transform)!;
  const at = unitsOf(mt);
  let best: EntityId | undefined;
  let bestD = Infinity;
  for (const g of guards) {
    const t = world.get(g, Transform)!;
    if (g === missing || t.floor !== mt.floor || !isAlive(world, g) || world.get(g, Brain)!.down || (skipPost && isPostGuard(c, g))) continue;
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

// G3-3: a guard or camera noticing the player counts, so letting a post guard see you is no longer a free lure.
function countNotice(c: Ctx, p: { observer: EntityId; target: EntityId }): void {
  const { world } = c;
  if (!world.isAlive(p.target) || world.get(p.target, Role)?.kind !== "player" || !world.isAlive(p.observer)) return;
  const kind = world.componentType(Observer.id) ? world.get(p.observer, Observer)?.kind : undefined;
  if (kind !== "guard" && kind !== "captain" && kind !== "camera") return;
  const n = world.get(p.target, Noticed) ?? world.add(p.target, Noticed);
  const log = n.log;
  for (let i = 0; i < log.length; i += 2) {
    if (log[i] !== p.observer) continue;
    if (c.tick - log[i + 1]! < ESCALATION_SPEC.noticeMergeTicks) return;
    log.splice(i, 2);
    break;
  }
  log.push(p.observer, c.tick);
  if (log.length > 64) log.splice(0, 2);
  n.count++;
  c.bus.emit(NOTICED_EVENT, { npc: p.observer, target: p.target, count: n.count, tick: c.tick } satisfies NoticedEvent);
  if (n.count % ESCALATION_SPEC.noticesPerHalfStep === 0) c.bus.emit(ALARM_NUDGE_EVENT, { cause: "notices", actor: p.target, tick: c.tick } satisfies AlarmNudgeEvent);
}

// G3-7 / GI-4: the player shut a door with a chaser right behind it. The chaser stands a beat at the door, which is
// about how long senses needs to lose track of someone out of sight, so a well-timed slam can break a chase.
function slamDoor(c: Ctx, guards: readonly EntityId[], p: { door: EntityId; actor?: EntityId }): void {
  const { world } = c;
  const actor = p.actor ?? 0;
  if (!actor || !world.isAlive(actor) || world.get(actor, Role)?.kind !== "player" || !world.isAlive(p.door)) return;
  const dt = world.get(p.door, Transform);
  const at = world.get(actor, Transform);
  if (!dt || !at) return;
  const door = unitsOf(dt);
  const pu = unitsOf(at);
  for (const g of guards) {
    const b = world.get(g, Brain)!;
    const t = world.get(g, Transform)!;
    if (b.state !== "chase" || b.target !== actor || b.down || t.floor !== at.floor) continue;
    const gu = unitsOf(t);
    if (sq(gu.x - door.x) + sq(gu.y - door.y) > sq(ESCALATION_SPEC.slamUnits)) continue;
    if (clearLine(c.occ, t.floor, gu.x, gu.y, pu.x, pu.y)) continue;
    b.react = Math.max(b.react, c.tick + ESCALATION_SPEC.slamTicks);
  }
}

// A post guard (route with a leash) holds the room he watches; escalation never pulls him off it.
export function isPostGuard(c: Ctx, g: EntityId): boolean {
  const id = c.world.get(g, Routine)?.route;
  return (id ? (c.env.routes.get(id)?.leash ?? 0) : 0) > 0;
}

// The facility clock's roll call: control calls every guard now, rollCallStaggerTicks apart in the brain system's
// guard order. A guard still inside a missed call's grace keeps it.
export function startRollCall(world: World, tick: number): void {
  let i = 0;
  for (const g of world.query(Role, Transform)) {
    const b = world.get(g, Brain);
    if (!b || b.missed) continue;
    b.checkAt = tick + i++ * ESCALATION_SPEC.rollCallStaggerTicks;
  }
}
