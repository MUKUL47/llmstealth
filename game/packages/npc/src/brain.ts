import {
  UNITS_PER_TILE,
  floorDiv,
  headingOf,
  isqrt,
  normalizeHeading,
  scale,
  tileToUnits,
  type ComponentType,
  type EntityId,
  type EventBus,
  type GameEvent,
  type System,
  type World,
} from "@llmstealth/core";
import { Health, INTENT_MAX, Mover, Role, Routine, Solid, Transform, MAX_MOVER_RADIUS, occupancyOf, type Occupancy } from "@llmstealth/gameplay-base";
import { doorSignature, keysOf, pathFinderOf, type PathFinder, type PathRules, type Tile } from "./path.js";
import { GUARD_STATES, type BrainSpec, type GuardState } from "./spec.js";
import type { DetectionConfig, HeardEvent, LostSightEvent, NoticeEvent } from "@llmstealth/senses";
import { BRAIN_LISTENS, awareness, ensureObserver, readDetection } from "./senses-adapter.js";
import { sq, takeInbox, tileCentre } from "./common.js";
import { WORLD_LISTENS, perceive, worldEvents } from "./reactions.js";
import { STIMULUS_LISTENS, routeStimuli, type NpcStimulusDef } from "./stimulus.js";

export const NPC_EVENTS = {
  state: "state",
  caught: "caught",
  doorRequest: "door_request",
  use: "npc_use",
  bodyFound: "body_found",
  radioCall: "radio_call",
  report: "report",
  alarmRaised: "alarm_raised",
} as const;

export const TASKS = ["", "lights", "door", "reset"] as const;
export type Task = (typeof TASKS)[number];

// For world rules: the NPC uses `target` as if it had interacted with it (switch: toggle its group, door: the verb).
export interface NpcUseEvent {
  npc: EntityId;
  target: EntityId;
  verb: string;
  tick: number;
}

export interface StateEvent {
  npc: EntityId;
  from: GuardState;
  to: GuardState;
  tick: number;
}
export interface CaughtEvent {
  npc: EntityId;
  target: EntityId;
  tick: number;
}
export interface DoorRequestEvent {
  npc: EntityId;
  door: EntityId;
  tick: number;
}

// Runtime state, kept in a component so it is hashed and saved; the path is derived but stored too, so a loaded game
// walks on exactly as the original would.
export interface Brain {
  state: GuardState;
  since: number;
  timer: number;
  // 0 = none.
  target: number;
  seen: boolean;
  // Stimulus point (last seen, noticed, search centre), units.
  px: number;
  py: number;
  goal: boolean;
  gx: number;
  gy: number;
  // Remaining tiles as x, y pairs, next first.
  path: number[];
  pathTick: number;
  hold: number;
  holdHeading: number;
  sweep: boolean;
  arrived: boolean;
  wp: number;
  wpDir: number;
  homeX: number;
  homeY: number;
  homeHeading: number;
  grace: number;
  gap: number;
  stuck: number;
  lastX: number;
  lastY: number;
  doorWait: number;
  noDoors: boolean;
  down: boolean;
  // A fix on the way (relight, close a door): the thing to use on arrival at the investigate point.
  task: Task;
  taskTarget: number;
  // A distraction reset: the verb used on taskTarget, and the state after it ("" = the default after-fix state).
  taskVerb: string;
  taskNext: GuardState | "";
  // Ticks the reset takes once the guard stands at the source (stimulus reset.ticks), and whether it is at it now.
  taskTicks: number;
  working: boolean;
  // Lasting after a found body: calm becomes wary for the rest of the level.
  wary: boolean;
  // The stop-and-look short of an investigate point is done.
  approached: boolean;
}

const int = { kind: "number", int: true } as const;
export const Brain: ComponentType<Brain> = {
  id: "brain",
  defaults: () => ({
    state: "patrol", since: 0, timer: 0, target: 0, seen: false, px: 0, py: 0, goal: false, gx: 0, gy: 0, path: [], pathTick: 0,
    hold: 0, holdHeading: 0, sweep: false, arrived: false, wp: 0, wpDir: 1, homeX: 0, homeY: 0, homeHeading: 0,
    grace: 0, gap: 0, stuck: 0, lastX: 0, lastY: 0, doorWait: 0, noDoors: false, down: false,
    task: "", taskTarget: 0, taskVerb: "", taskNext: "", taskTicks: 0, working: false, wary: false, approached: false,
  }),
  schema: {
    state: { kind: "string", enum: GUARD_STATES },
    since: int, timer: int, target: { ...int, min: 0 }, seen: { kind: "bool" }, px: int, py: int,
    goal: { kind: "bool" }, gx: int, gy: int, path: { kind: "list", of: int, maxLength: 4096 }, pathTick: int,
    hold: int, holdHeading: { ...int, min: 0, max: 15 }, sweep: { kind: "bool" }, arrived: { kind: "bool" },
    wp: { ...int, min: 0 }, wpDir: { ...int, min: -1, max: 1 }, homeX: int, homeY: int, homeHeading: { ...int, min: 0, max: 15 },
    grace: { ...int, min: 0 }, gap: { ...int, min: 0 }, stuck: { ...int, min: 0 }, lastX: int, lastY: int,
    doorWait: { ...int, min: 0 }, noDoors: { kind: "bool" }, down: { kind: "bool" },
    task: { kind: "string", enum: TASKS }, taskTarget: { ...int, min: 0 },
    taskVerb: { kind: "string" }, taskNext: { kind: "string", enum: ["", ...GUARD_STATES] },
    taskTicks: { ...int, min: 0 }, working: { kind: "bool" }, wary: { kind: "bool" }, approached: { kind: "bool" },
  },
};

export interface NpcWaypoint {
  floor: number;
  at: { x: number; y: number };
  pause?: number;
  face?: number;
}
export interface NpcRoute {
  id: string;
  mode: "loop" | "pingpong";
  waypoints: readonly NpcWaypoint[];
}
export interface NpcEnv {
  routes: Map<string, NpcRoute>;
  detection?: DetectionConfig;
  stimuli?: Readonly<Record<string, NpcStimulusDef>>;
}

const envs = new WeakMap<World, NpcEnv>();
export const envOf = (world: World): NpcEnv => envs.get(world) ?? { routes: new Map() };

// Routes come from the map, which components cannot see, so the host binds them per world next to bindOccupancy.
// The detection config is optional: without it (or without the senses plugin), "in sight" follows the senses events alone.
// Without a stimulus table, distractions reach guards only as sounds (hearing).
export function bindNpcWorld(world: World, opts: { routes?: readonly NpcRoute[]; detection?: DetectionConfig; stimuli?: Readonly<Record<string, NpcStimulusDef>> }): void {
  envs.set(world, { routes: new Map((opts.routes ?? []).map((r) => [r.id, r])), detection: opts.detection, stimuli: opts.stimuli });
}

const ARRIVE_UNITS = 4;
const SWEEP = [0, 2, 4, 2, 0, -2, -4, -2];
const rotToHeading = (rot: number): number => normalizeHeading(Math.round((rot * 16) / 360));
const headingToRot = (h: number): number => (h * 45) / 2;

export interface Ctx {
  world: World;
  bus: EventBus;
  tick: number;
  spec: BrainSpec;
  occ: Occupancy;
  pf: PathFinder;
  env: NpcEnv;
}

export function brainSystem(spec: BrainSpec): System {
  return {
    id: "npc.brain",
    phase: "intent",
    run: ({ world, bus, tick }) => {
      const occ = occupancyOf(world);
      const inbox = takeInbox(bus, "npc.brain", BRAIN_LISTENS);
      const worldBox = takeInbox(bus, "npc.brain.world", WORLD_LISTENS);
      const stimBox = takeInbox(bus, "npc.brain.stimulus", STIMULUS_LISTENS);
      if (!occ) return;
      const pf = pathFinderOf(world, occ);
      pf.setEpoch(doorSignature(world));
      const env = envOf(world);
      const byObserver = new Map<number, GameEvent[]>();
      for (const ev of inbox) {
        const o = (ev.payload as { observer?: number }).observer;
        if (typeof o !== "number") continue;
        const list = byObserver.get(o) ?? [];
        list.push(ev);
        byObserver.set(o, list);
      }
      const c: Ctx = { world, bus, tick, spec, occ, pf, env };
      const guards: EntityId[] = [];
      for (const e of world.query(Role, Transform)) {
        if (!spec.roles.includes(world.get(e, Role)!.kind)) continue;
        if (!world.has(e, Brain) || !world.has(e, Mover)) {
          attach(c, e);
          continue;
        }
        guards.push(e);
      }
      // Radio calls and reports land before each guard thinks, so they act on them this tick.
      worldEvents(c, guards, inbox, worldBox);
      routeStimuli(c, guards, stimBox);
      for (const e of guards) think(c, e, byObserver.get(e) ?? []);
    },
  };
}

function attach(c: Ctx, e: EntityId): void {
  const { world } = c;
  const t = world.get(e, Transform)!;
  if (!world.has(e, Mover)) {
    const r = world.get(e, Solid)?.shape === "circle" ? world.get(e, Solid)!.radius : 77;
    world.add(e, Mover, { radius: Math.min(r, MAX_MOVER_RADIUS), heading: rotToHeading(t.rot) });
  }
  const kind = world.get(e, Role)!.kind;
  ensureObserver(c.env.detection, world, e, kind === "captain" ? "captain" : "guard");
  if (world.has(e, Brain)) return;
  const ux = tileToUnits(t.x);
  const uy = tileToUnits(t.y);
  const route = routeOf(c, e);
  let wp = 0;
  if (route) {
    let best = Infinity;
    route.waypoints.forEach((w, i) => {
      const d = sq(tileCentre(w.at.x) - ux) + sq(tileCentre(w.at.y) - uy);
      if (d < best) {
        best = d;
        wp = i;
      }
    });
  }
  const h = rotToHeading(t.rot);
  world.add(e, Brain, { since: c.tick, homeX: ux, homeY: uy, homeHeading: h, holdHeading: h, wp, lastX: ux, lastY: uy });
}


function routeOf(c: Ctx, e: EntityId): NpcRoute | undefined {
  const id = c.world.get(e, Routine)?.route;
  return id ? c.env.routes.get(id) : undefined;
}

export function enter(c: Ctx, e: EntityId, b: Brain, to: GuardState, parent?: GameEvent): void {
  const from = b.state;
  b.state = to;
  b.since = c.tick;
  b.timer = c.spec.states[to].ticks;
  clearGoal(b);
  b.hold = 0;
  b.sweep = false;
  b.arrived = false;
  b.grace = 0;
  b.gap = 0;
  b.task = "";
  b.taskTarget = 0;
  b.taskVerb = "";
  b.taskNext = "";
  b.approached = false;
  // Searching makes the meter fill faster (DETECTION.md awareness); back on the route it is calm again, or wary once a
  // body has been found.
  if (to === "search") awareness(c.world, e, "searching");
  else if (to === "patrol") awareness(c.world, e, b.wary ? "wary" : "calm");
  const payload: StateEvent = { npc: e, from, to, tick: c.tick };
  c.bus.emit(NPC_EVENTS.state, payload, parent);
}

// Collision radius in units: the circle solid other movers stop against, else the mover's own.
function bodyRadius(world: World, e: EntityId): number {
  const s = world.get(e, Solid);
  if (s?.shape === "circle") return s.radius;
  return world.get(e, Mover)?.radius ?? 0;
}

function clearGoal(b: Brain): void {
  b.goal = false;
  b.path = [];
  b.stuck = 0;
  b.doorWait = 0;
  b.noDoors = false;
}

function onEvent(c: Ctx, e: EntityId, b: Brain, ev: GameEvent): void {
  if (b.state === "detain") return;
  if (ev.type === "heard") return onHeard(c, e, b, ev);
  const p = ev.payload as NoticeEvent & LostSightEvent;
  b.target = p.target;
  if (ev.type === "lost_sight") {
    b.seen = false;
    b.px = p.lastX;
    b.py = p.lastY;
  } else {
    b.seen = true;
    if (ev.type !== "sight") {
      b.px = p.x;
      b.py = p.y;
    }
  }
  const to = c.spec.on[ev.type];
  if (!to || c.spec.states[to].rank < c.spec.states[b.state].rank) return;
  if (to === "curious") {
    const tt = c.world.get(p.target, Transform);
    if (tt) {
      b.px = tileToUnits(tt.x);
      b.py = tileToUnits(tt.y);
    }
  }
  if (to === b.state) {
    b.timer = c.spec.states[to].ticks;
    if (to !== "chase") {
      clearGoal(b);
      b.hold = 0;
      b.arrived = false;
      b.task = "";
      b.taskTarget = 0;
    }
  } else enter(c, e, b, to, ev);
  if (to === "investigate") startApproach(c, e, b);
}

// Senses has already raised the meter for the sound; the brain only decides where to look. A loud sound sends the guard
// to its source, a faint one only turns its head (curious), never cutting short anything higher.
function onHeard(c: Ctx, e: EntityId, b: Brain, ev: GameEvent): void {
  const p = ev.payload as HeardEvent;
  // On the way to put a distraction back, its own sound (and lesser ones) must not turn the errand into a plain look.
  if (b.state === "investigate" && b.task === "reset") return;
  if (p.investigate) {
    investigate(c, e, b, p.x, p.y, ev);
    return;
  }
  const { states } = c.spec;
  if (states[b.state].rank > states.curious.rank) return;
  if (b.state === "curious") b.timer = states.curious.ticks;
  else enter(c, e, b, "curious", ev);
  b.px = p.x;
  b.py = p.y;
}

// The first beat of an investigation: stand and look at the point before walking over.
function startApproach(c: Ctx, e: EntityId, b: Brain): void {
  const t = c.world.get(e, Transform)!;
  b.hold = c.spec.approach.holdTicks;
  b.sweep = false;
  b.holdHeading = headingOf(b.px - tileToUnits(t.x), b.py - tileToUnits(t.y));
}

// Send a guard to look at a point (noise, report, radio, a fix). Higher states (chase, detain) are never cut short.
export function investigate(c: Ctx, e: EntityId, b: Brain, x: number, y: number, parent?: GameEvent, task?: { kind: Task; target: EntityId }): boolean {
  if (b.down || c.spec.states[b.state].rank > c.spec.states.investigate.rank) return false;
  if (b.state === "investigate") {
    b.timer = c.spec.states.investigate.ticks;
    clearGoal(b);
    b.hold = 0;
    b.arrived = false;
    b.approached = false;
  } else enter(c, e, b, "investigate", parent);
  b.px = x;
  b.py = y;
  b.task = task?.kind ?? "";
  b.taskTarget = task?.target ?? 0;
  b.taskTicks = 0;
  b.working = false;
  if (!task) startApproach(c, e, b);
  return true;
}

function think(c: Ctx, e: EntityId, events: readonly GameEvent[]): void {
  const { world, spec } = c;
  const b = world.get(e, Brain)!;
  const m = world.get(e, Mover)!;
  const t = world.get(e, Transform)!;
  const health = world.get(e, Health);
  if (health && health.state !== "alive") {
    b.down = true;
    stop(m);
    return;
  }
  if (b.down) {
    // Waking up from a knock-out: look around where it fell before going back to the route.
    b.down = false;
    b.px = tileToUnits(t.x);
    b.py = tileToUnits(t.y);
    enter(c, e, b, "search");
  }
  for (const ev of events) onEvent(c, e, b, ev);
  perceive(c, e, b, t, m.heading);
  const d = b.target ? readDetection(c.env.detection, world, e) : undefined;
  if (d) {
    b.seen = d.inSight;
    if (d.inSight && d.lastSeen) {
      b.px = d.lastSeen.x;
      b.py = d.lastSeen.y;
    }
  }

  if (b.state === "chase" && b.target) {
    const tt = world.get(b.target, Transform);
    if (b.seen && tt) {
      b.timer = spec.states.chase.ticks;
      b.px = tileToUnits(tt.x);
      b.py = tileToUnits(tt.y);
    }
    if (b.seen) {
      b.grace++;
      b.gap = 0;
    } else if (++b.gap >= spec.graceGapTicks) b.grace = 0;
    const reach = (world.get(e, Mover)?.radius ?? 0) + bodyRadius(world, b.target) + spec.touchMarginUnits;
    const touch = tt ? sq(tileToUnits(tt.x) - tileToUnits(t.x)) + sq(tileToUnits(tt.y) - tileToUnits(t.y)) <= sq(reach) : false;
    const ready = c.tick - b.since >= spec.catchMinTicks;
    if (touch || (ready && b.seen && b.grace >= spec.graceTicks)) {
      const payload: CaughtEvent = { npc: e, target: b.target, tick: c.tick };
      c.bus.emit(NPC_EVENTS.caught, payload);
      enter(c, e, b, "detain");
    }
  }

  // Live sight keeps a curious or investigating guard engaged: no decay while it still sees something, and a searcher
  // that sees it again goes back to investigating that point.
  const watching = !!d?.inSight && (b.state === "curious" || b.state === "investigate" || b.state === "search");
  if (watching && b.state === "search") enter(c, e, b, "investigate");
  if (watching) {
    b.timer = spec.states[b.state].ticks;
    b.arrived = false;
  }

  const st = spec.states[b.state];
  if (st.ticks > 0 && --b.timer <= 0) enter(c, e, b, st.next);

  act(c, e, b, m, t);
  // DETECTION.md: a suspicious or alerting observer keeps facing what it sees, so the meter can keep filling while it
  // walks or looks around. Only a real meter read sets this; event-only worlds have no live sight.
  if (d?.inSight && b.state !== "patrol" && b.state !== "return") {
    const h = headingOf(b.px - tileToUnits(t.x), b.py - tileToUnits(t.y));
    m.heading = h;
    t.rot = headingToRot(h);
  }
}

function act(c: Ctx, e: EntityId, b: Brain, m: Mover, t: Transform): void {
  const { spec } = c;
  if (b.hold > 0) {
    b.hold--;
    stop(m);
    if (b.working) {
      if (b.hold === 0) {
        b.working = false;
        useTask(c, e, b);
      }
      return;
    }
    const i = floorDiv(spec.lookTicks - b.hold, 5) % SWEEP.length;
    const off = b.sweep ? SWEEP[i < 0 ? i + SWEEP.length : i]! : 0;
    turnToward(c, m, t, normalizeHeading(b.holdHeading + off));
    return;
  }
  if (b.state === "curious" || b.state === "detain") {
    stop(m);
    turnToward(c, m, t, headingOf(b.px - tileToUnits(t.x), b.py - tileToUnits(t.y)));
    return;
  }
  if (!b.goal && !pickGoal(c, e, b, t)) {
    stop(m);
    if (!b.goal && b.state === "patrol" && !routeOf(c, e)) turnToward(c, m, t, b.homeHeading);
    return;
  }
  follow(c, e, b, m, t);
}

function pickGoal(c: Ctx, e: EntityId, b: Brain, t: Transform): boolean {
  const route = routeOf(c, e);
  const here: Tile = { x: floorDiv(tileToUnits(t.x), UNITS_PER_TILE), y: floorDiv(tileToUnits(t.y), UNITS_PER_TILE) };
  const ptile = (ux: number, uy: number): Tile => ({ x: floorDiv(ux, UNITS_PER_TILE), y: floorDiv(uy, UNITS_PER_TILE) });
  let goal: Tile | undefined;
  switch (b.state) {
    case "patrol":
    case "return": {
      const w = route?.waypoints[b.wp];
      if (w) goal = { x: w.at.x, y: w.at.y };
      else {
        const home = ptile(b.homeX, b.homeY);
        if (b.state === "return" || home.x !== here.x || home.y !== here.y) goal = home;
        if (b.state === "patrol" && !goal) return false;
      }
      break;
    }
    case "investigate":
      if (b.arrived) {
        enter(c, e, b, "search");
        return false;
      }
      goal = ptile(b.px, b.py);
      break;
    case "chase":
      goal = ptile(b.px, b.py);
      break;
    case "search": {
      const rng = c.world.rng.stream("npc.search");
      const centre = ptile(b.px, b.py);
      const r = c.spec.searchRadius;
      for (let i = 0; i < c.spec.searchTries && !goal; i++) {
        const g = { x: centre.x + rng.int(2 * r + 1) - r, y: centre.y + rng.int(2 * r + 1) - r };
        if ((g.x === here.x && g.y === here.y) || !c.pf.tilePassable(t.floor, g.x, g.y)) continue;
        if (c.pf.find(t.floor, here, g, rules(c, e, b))) goal = g;
      }
      if (!goal) {
        startLook(c, b, c.world.get(e, Mover)!.heading);
        return false;
      }
      break;
    }
    default:
      return false;
  }
  if (!goal) return false;
  const path = c.pf.find(t.floor, here, goal, rules(c, e, b));
  b.goal = true;
  b.gx = goal.x;
  b.gy = goal.y;
  b.pathTick = c.tick;
  b.path = path ? path.flatMap((p) => [p.x, p.y]) : [];
  if (!path) {
    arrive(c, e, b, c.world.get(e, Mover)!);
    return false;
  }
  return true;
}

function rules(c: Ctx, e: EntityId, b: Brain): PathRules {
  return { openDoors: c.spec.openDoors && !b.noDoors, keys: keysOf(c.world, e) };
}

function follow(c: Ctx, e: EntityId, b: Brain, m: Mover, t: Transform): void {
  const { spec } = c;
  // A seen chase target moves: re-plan toward it every few ticks instead of chasing a stale tile. An investigation
  // walks to the point it was given and does not track the live target; tracking let a guard close in on a slow gait.
  if (b.state === "chase" && b.seen && c.tick - b.pathTick >= spec.repathTicks) {
    const g = { x: floorDiv(b.px, UNITS_PER_TILE), y: floorDiv(b.py, UNITS_PER_TILE) };
    if (g.x !== b.gx || g.y !== b.gy) {
      clearGoal(b);
      if (!pickGoal(c, e, b, t)) return stop(m);
    }
  }
  const ux = tileToUnits(t.x);
  const uy = tileToUnits(t.y);
  if (b.state === "investigate" && !b.task && !b.approached && sq(tileCentre(b.gx) - ux) + sq(tileCentre(b.gy) - uy) <= sq(spec.approach.stopUnits)) {
    b.approached = true;
    stop(m);
    startLook(c, b, headingOf(tileCentre(b.gx) - ux, tileCentre(b.gy) - uy), spec.approach.lookTicks);
    return;
  }
  while (b.path.length >= 2 && sq(tileCentre(b.path[0]!) - ux) + sq(tileCentre(b.path[1]!) - uy) <= sq(ARRIVE_UNITS)) b.path.splice(0, 2);
  if (b.path.length < 2) return arrive(c, e, b, m);

  const nx = b.path[0]!;
  const ny = b.path[1]!;
  const hx = floorDiv(ux, UNITS_PER_TILE);
  const hy = floorDiv(uy, UNITS_PER_TILE);
  if (Math.abs(nx - hx) + Math.abs(ny - hy) === 1) {
    const doors = nx !== hx ? c.pf.closedDoors(t.floor, "v", Math.max(nx, hx), hy) : c.pf.closedDoors(t.floor, "h", hx, Math.max(ny, hy));
    if (doors.length > 0) {
      stop(m);
      const r = rules(c, e, b);
      if (!doors.every((d) => c.pf.canOpen(d, r)) || b.doorWait >= spec.doorWaitTicks) {
        // The door closed after planning, or nobody opened it: plan again without doors.
        clearGoal(b);
        b.noDoors = true;
        return;
      }
      if (b.doorWait === 0) for (const door of doors) c.bus.emit(NPC_EVENTS.doorRequest, { npc: e, door, tick: c.tick } satisfies DoorRequestEvent);
      b.doorWait++;
      return;
    }
  }
  b.doorWait = 0;

  if (ux === b.lastX && uy === b.lastY && m.moving) {
    if (++b.stuck >= spec.stuckTicks) {
      b.stuck = 0;
      return arrive(c, e, b, m);
    }
  } else b.stuck = 0;
  b.lastX = ux;
  b.lastY = uy;

  const dx = tileCentre(nx) - ux;
  const dy = tileCentre(ny) - uy;
  const n = dx * dx + dy * dy;
  const r = isqrt(n);
  const len = r * r < n ? r + 1 : r;
  const pace = spec.states[b.state].speed;
  const want = pace === "run" ? spec.runSpeed : pace === "cautious" && !b.task ? spec.cautiousSpeed : spec.walkSpeed;
  m.speed = Math.min(want, len);
  m.ix = scale(dx, INTENT_MAX, len);
  m.iy = scale(dy, INTENT_MAX, len);
  m.moving = true;
  m.heading = headingOf(dx, dy);
  t.rot = headingToRot(m.heading);
}

function arrive(c: Ctx, e: EntityId, b: Brain, m: Mover): void {
  stop(m);
  b.goal = false;
  b.path = [];
  b.stuck = 0;
  b.noDoors = false;
  switch (b.state) {
    case "patrol": {
      const route = routeOf(c, e);
      if (!route) return;
      const w = route.waypoints[b.wp]!;
      b.hold = w.pause ?? 0;
      b.sweep = false;
      b.holdHeading = w.face !== undefined ? rotToHeading(w.face) : m.heading;
      advance(route, b);
      return;
    }
    case "return":
      enter(c, e, b, "patrol");
      return;
    case "investigate":
      if (b.task) {
        // arrive() also runs when the guard gives up on a blocked path; a fix only happens within reach of the thing.
        if (!nearTask(c, e, b)) {
          b.task = "";
          b.taskTarget = 0;
          b.arrived = true;
          startLook(c, b, m.heading);
          return;
        }
        if (b.task === "reset" && b.taskTicks > 0) {
          // The reset takes time on the spot (rewiring a fuse box, pocketing a coin), so a distraction buys time.
          b.working = true;
          b.hold = b.taskTicks;
          b.sweep = false;
          const tt = c.world.get(b.taskTarget, Transform);
          const t = c.world.get(e, Transform)!;
          b.holdHeading = tt ? headingOf(tileToUnits(tt.x) - tileToUnits(t.x), tileToUnits(tt.y) - tileToUnits(t.y)) : m.heading;
          return;
        }
        useTask(c, e, b);
        return;
      }
      b.arrived = true;
      startLook(c, b, m.heading);
      return;
    case "search":
    case "chase":
      startLook(c, b, m.heading);
      return;
    default:
      return;
  }
}

// Within two tiles of the task target, or the target has no position.
const TASK_REACH = 2 * UNITS_PER_TILE;
function nearTask(c: Ctx, e: EntityId, b: Brain): boolean {
  const tt = c.world.isAlive(b.taskTarget) ? c.world.get(b.taskTarget, Transform) : undefined;
  if (!tt) return true;
  const t = c.world.get(e, Transform)!;
  return sq(tileToUnits(tt.x) - tileToUnits(t.x)) + sq(tileToUnits(tt.y) - tileToUnits(t.y)) <= sq(TASK_REACH);
}

function useTask(c: Ctx, e: EntityId, b: Brain): void {
  if (b.task === "reset") {
    c.bus.emit(NPC_EVENTS.use, { npc: e, target: b.taskTarget, verb: b.taskVerb, tick: c.tick } satisfies NpcUseEvent);
    enter(c, e, b, b.taskNext || "return");
    return;
  }
  const verb = b.task === "door" ? "close" : "switch";
  const next = c.spec.reactions.afterFix[b.task === "door" ? "door" : "lights"];
  c.bus.emit(NPC_EVENTS.use, { npc: e, target: b.taskTarget, verb, tick: c.tick } satisfies NpcUseEvent);
  enter(c, e, b, next);
}

function startLook(c: Ctx, b: Brain, heading: number, ticks = c.spec.lookTicks): void {
  b.hold = ticks;
  b.sweep = true;
  b.holdHeading = heading;
}

function advance(route: NpcRoute, b: Brain): void {
  const n = route.waypoints.length;
  if (route.mode === "loop") {
    b.wp = (b.wp + 1) % n;
    return;
  }
  if (b.wp + b.wpDir < 0 || b.wp + b.wpDir >= n) b.wpDir = -b.wpDir;
  b.wp += b.wpDir;
}

function stop(m: Mover): void {
  m.moving = false;
  m.ix = 0;
  m.iy = 0;
}

// One heading step every turnTicks, the short way round, so cones sweep instead of snapping.
function turnToward(c: Ctx, m: Mover, t: Transform, want: number): void {
  if (m.heading === want || c.tick % c.spec.turnTicks !== 0) return;
  const diff = normalizeHeading(want - m.heading);
  m.heading = normalizeHeading(m.heading + (diff <= 8 ? 1 : -1));
  t.rot = headingToRot(m.heading);
}
