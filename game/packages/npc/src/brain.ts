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
import { Health, INTENT_MAX, Mover, Pickup, Role, Routine, Solid, Transform, MAX_MOVER_RADIUS, occupancyOf, type Occupancy } from "@llmstealth/gameplay-base";
import { doorSignature, keysOf, pathFinderOf, type PathFinder, type PathRules, type Tile } from "./path.js";
import { GUARD_STATES, MEMORY_CAUSES, type BrainSpec, type GuardState, type MemoryCause } from "./spec.js";
import type { DetectionConfig, HeardEvent, HideSeenEvent, LostSightEvent, LostTrackEvent, NoticeEvent } from "@llmstealth/senses";
import { BRAIN_LISTENS, awareness, bump, ensureObserver, readDetection } from "./senses-adapter.js";
import { grabbedSet, isCarriedBody, jitterTicks, sq, standTile, takeInbox, tileCentre, tileOfUnits } from "./common.js";
import { ESCALATION_LISTENS, alarmFloor, escalate, radioChecks } from "./escalation.js";
import { WORLD_LISTENS, perceive, recordClues, remember, reportWake, worldEvents } from "./reactions.js";
import { ORDER_KINDS, ORDER_STATUSES, interruptOrder, orderArrive, orderGoal, startOrder, type OrderKind, type OrderState } from "./orders.js";
import { checkContainer, planSearch } from "./search.js";
import { STIMULUS_LISTENS, routeStimuli, type NpcStimulusDef } from "./stimulus.js";

export const NPC_EVENTS = {
  state: "state",
  caught: "caught",
  grab: "grab",
  grabMissed: "grab_missed",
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
// A chaser starts its grab: it lands at tick + ticks if the target is still within reach (the client's tell).
export interface GrabEvent {
  npc: EntityId;
  target: EntityId;
  ticks: number;
  tick: number;
}
export interface GrabMissedEvent {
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
  // The search follows a chase: it leaves the guard wary.
  hunted: boolean;
  // Container the guard saw the target get into (senses hide_seen): the search opens it first. 0 = none.
  pull: number;
  // Search points still to visit as x, y, container triples (tiles; container 0 = only look round).
  plan: number[];
  // Length of the next search when > 0 (a memory detour is shorter than a hunt).
  nextSearch: number;
  // Memory causes that already earned their one checking detour this mission.
  memo: MemoryCause[];
  // Watched pickups as id, x, y, floor quads (units), noticed when gone or moved.
  clues: number[];
  // The look-around before a reset (pocketing a coin) is done.
  looked: boolean;
  // Director order held (NpcOrderPort); see orders.ts.
  order: OrderKind | "";
  orderStatus: OrderState;
  // Units, x, y pairs: the post or hold point, sweep points, the restore spot, container spots.
  orderPts: number[];
  orderIds: number[];
  orderFace: number;
  // A post called in on the radio is run to, not walked (absent: walk), so the post lands before the intruder does.
  orderHurry?: boolean;
  // Next point; -1 = assigned, not yet taken over by the brain.
  orderStep: number;
  // Tick the reaction beat that opens a chase ends; before it, no moving and no catching.
  react: number;
  // Grab (spec.grab): ticks the target has stayed within reach, and the tick a started wind-up ends (0 = none).
  near: number;
  grabAt: number;
  // Radio check-in: tick the next one is due (0 = not scheduled yet), whether the last one was missed, and whether
  // a partner already reported this guard missing.
  checkAt: number;
  missed: boolean;
  reported: boolean;
  // Timed leave from the route (route.errand): tick it is next due (0 = not scheduled yet) and whether it is on it.
  errandAt: number;
  errand: boolean;
  // A fix that checks another spot first (fuse.checkFirst): that entity, 0 once looked at.
  via: number;
}

const int = { kind: "number", int: true } as const;
export const Brain: ComponentType<Brain> = {
  id: "brain",
  defaults: () => ({
    state: "patrol", since: 0, timer: 0, target: 0, seen: false, px: 0, py: 0, goal: false, gx: 0, gy: 0, path: [], pathTick: 0,
    hold: 0, holdHeading: 0, sweep: false, arrived: false, wp: 0, wpDir: 1, homeX: 0, homeY: 0, homeHeading: 0,
    stuck: 0, lastX: 0, lastY: 0, doorWait: 0, noDoors: false, down: false,
    task: "", taskTarget: 0, taskVerb: "", taskNext: "", taskTicks: 0, working: false, wary: false, approached: false,
    hunted: false, pull: 0, plan: [], nextSearch: 0, memo: [], clues: [], looked: false,
    order: "", orderStatus: "idle", orderPts: [], orderIds: [], orderFace: 0, orderStep: 0,
    react: 0, near: 0, grabAt: 0, checkAt: 0, missed: false, reported: false, errandAt: 0, errand: false, via: 0,
  }),
  schema: {
    state: { kind: "string", enum: GUARD_STATES },
    since: int, timer: int, target: { ...int, min: 0 }, seen: { kind: "bool" }, px: int, py: int,
    goal: { kind: "bool" }, gx: int, gy: int, path: { kind: "list", of: int, maxLength: 4096 }, pathTick: int,
    hold: int, holdHeading: { ...int, min: 0, max: 15 }, sweep: { kind: "bool" }, arrived: { kind: "bool" },
    wp: { ...int, min: 0 }, wpDir: { ...int, min: -1, max: 1 }, homeX: int, homeY: int, homeHeading: { ...int, min: 0, max: 15 },
    stuck: { ...int, min: 0 }, lastX: int, lastY: int,
    doorWait: { ...int, min: 0 }, noDoors: { kind: "bool" }, down: { kind: "bool" },
    task: { kind: "string", enum: TASKS }, taskTarget: { ...int, min: 0 },
    taskVerb: { kind: "string" }, taskNext: { kind: "string", enum: ["", ...GUARD_STATES] },
    taskTicks: { ...int, min: 0 }, working: { kind: "bool" }, wary: { kind: "bool" }, approached: { kind: "bool" },
    hunted: { kind: "bool" }, pull: { ...int, min: 0 }, plan: { kind: "list", of: int, maxLength: 96 }, nextSearch: { ...int, min: 0 },
    memo: { kind: "list", of: { kind: "string", enum: MEMORY_CAUSES }, maxLength: 8 }, clues: { kind: "list", of: int, maxLength: 1024 },
    looked: { kind: "bool" }, order: { kind: "string", enum: ["", ...ORDER_KINDS] }, orderStatus: { kind: "string", enum: ORDER_STATUSES },
    orderPts: { kind: "list", of: int, maxLength: 256 }, orderIds: { kind: "list", of: { ...int, min: 0 }, maxLength: 64 },
    orderFace: { ...int, min: 0, max: 15 }, orderHurry: { kind: "bool", optional: true }, orderStep: { ...int, min: -1 },
    react: { ...int, min: 0 }, near: { ...int, min: 0 }, grabAt: { ...int, min: 0 }, checkAt: { ...int, min: 0 }, missed: { kind: "bool" }, reported: { kind: "bool" },
    errandAt: { ...int, min: 0 }, errand: { kind: "bool" }, via: { ...int, min: 0 },
  },
};

export interface NpcWaypoint {
  floor: number;
  at: { x: number; y: number };
  pause?: number;
  face?: number;
}
// A timed leave from the route (harbour-4 Kestle's kettle run): every everyTicks the guard walks to `at`, stays
// stayTicks facing `face`, then picks his route up where he left it. Both times take the routine pause jitter.
export interface NpcErrand {
  at: { x: number; y: number };
  everyTicks: number;
  stayTicks: number;
  face?: number;
}
export interface NpcRoute {
  id: string;
  mode: "loop" | "pingpong";
  waypoints: readonly NpcWaypoint[];
  errand?: NpcErrand;
  // A post guard's leash in tiles from his nearest waypoint (0 or absent: none). Glimpses, noises, coins and radio
  // calls make him stare from inside it; only a device or light that needs fixing, an order or a chase takes him out.
  leash?: number;
}
export interface NpcEnv {
  routes: Map<string, NpcRoute>;
  detection?: DetectionConfig;
  stimuli?: Readonly<Record<string, NpcStimulusDef>>;
  // Inventory items that make a spotted player "carrying the objective" (a guard then heads for the exit).
  objectiveItems: readonly string[];
  // A facility clock runs the roll calls (schedule.ts setClockRollCalls).
  clockRollCalls?: boolean;
}

const envs = new WeakMap<World, NpcEnv>();
export const envOf = (world: World): NpcEnv => envs.get(world) ?? { routes: new Map(), objectiveItems: [] };

// Routes come from the map, which components cannot see, so the host binds them per world next to bindOccupancy.
// The detection config is optional: without it (or without the senses plugin), "in sight" follows the senses events alone.
// Without a stimulus table, distractions reach guards only as sounds (hearing).
// Without objectiveItems, documents and intel lying in the world at bind time count as the objective.
export function bindNpcWorld(world: World, opts: { routes?: readonly NpcRoute[]; detection?: DetectionConfig; stimuli?: Readonly<Record<string, NpcStimulusDef>>; objectiveItems?: readonly string[] }): void {
  const objectiveItems = opts.objectiveItems ?? (world.componentType(Pickup.id) ? world.query(Pickup as ComponentType<unknown>).map((e) => world.get(e, Pickup)!).filter((p) => p.kind === "document" || p.kind === "intel").map((p) => p.item) : []);
  envs.set(world, { routes: new Map((opts.routes ?? []).map((r) => [r.id, r])), detection: opts.detection, stimuli: opts.stimuli, objectiveItems });
}

const ARRIVE_UNITS = 4;
const STUCK_UNITS = 64;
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
  // Characters held in a take-down this tick: they keep no routine and do not turn.
  grabbed: ReadonlySet<EntityId>;
  player?: EntityId;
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
      const escBox = takeInbox(bus, "npc.brain.escalation", ESCALATION_LISTENS);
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
      const c: Ctx = { world, bus, tick, spec, occ, pf, env, grabbed: grabbedSet(world) };
      const guards: EntityId[] = [];
      for (const e of world.query(Role, Transform)) {
        const kind = world.get(e, Role)!.kind;
        if (kind === "player" && c.player === undefined) c.player = e;
        if (!spec.roles.includes(kind)) continue;
        if (!world.has(e, Brain) || !world.has(e, Mover)) {
          attach(c, e);
          continue;
        }
        guards.push(e);
      }
      // Radio calls and reports land before each guard thinks, so they act on them this tick.
      worldEvents(c, guards, inbox, worldBox);
      routeStimuli(c, guards, stimBox);
      escalate(c, guards, inbox, escBox);
      radioChecks(c, guards);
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
  const b = world.add(e, Brain, { since: c.tick, homeX: ux, homeY: uy, homeHeading: h, holdHeading: h, wp, lastX: ux, lastY: uy });
  // Start phase: guards on the same loop drift apart per seed instead of starting in lockstep every run.
  const phase = c.spec.routine.startPhaseTicks;
  if (route && phase > 0) b.hold = c.world.rng.stream("npc.routine").int(phase + 1);
  recordClues(c, b);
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
  if (to === "search" && b.nextSearch > 0) b.timer = b.nextSearch;
  if (to !== "investigate") b.nextSearch = 0;
  b.looked = false;
  clearGoal(b);
  b.hold = 0;
  b.sweep = false;
  b.arrived = false;
  b.task = "";
  b.taskTarget = 0;
  b.taskVerb = "";
  b.taskNext = "";
  b.approached = false;
  b.plan = [];
  b.react = 0;
  b.near = 0;
  b.grabAt = 0;
  b.via = 0;
  if (to !== "patrol" && to !== "return" && b.errand) {
    b.errand = false;
    b.errandAt = 0;
  }
  if (to === "search") {
    b.hunted = from === "chase";
    // A guard that lost a chase never goes fully calm again this mission.
    if (b.hunted) b.wary = true;
    planSearch(c, e, b);
  }
  // Searching makes the meter fill faster (DETECTION.md awareness); back on the route it is calm again, or wary once a
  // body has been found, never below what the alarm tier asks.
  if (to === "search") awareness(c.world, e, "searching");
  else if (to === "patrol") awareness(c.world, e, alarmFloor(c, b));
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
  if (ev.type === "heard") {
    // A run the guard is sent to check is evidence of the intruder (critic round 3 G3-2: a director sweep made rushers
    // inaudible), so it breaks an order like a notice does; other sounds leave the order be.
    const h = ev.payload as HeardEvent;
    if (b.order && !(h.investigate && h.source === "footstep.run")) return;
    if (b.order) interruptOrder(b);
    return onHeard(c, e, b, ev);
  }
  // Only real evidence of the intruder breaks an order; a glimpse turns the head and the order goes on.
  if (b.order && (ev.type === "notice" || ev.type === "spot" || ev.type === "hide_seen")) interruptOrder(b);
  if (ev.type === "lost_track") return onLostTrack(c, e, b, ev);
  if (ev.type === "hide_seen") return onHideSeen(c, e, b, ev);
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
  } else {
    enter(c, e, b, to, ev);
    if (to === "chase") b.react = c.tick + beatFor(c, e, b.target);
  }
  if (to === "investigate") startApproach(c, e, b);
}

// Out of sight long enough (senses decides, about 1 s): the chase becomes a search from the last-seen point.
function onLostTrack(c: Ctx, e: EntityId, b: Brain, ev: GameEvent): void {
  if (b.state !== "chase") return;
  const p = ev.payload as LostTrackEvent;
  b.seen = false;
  b.px = p.x;
  b.py = p.y;
  enter(c, e, b, "search", ev);
}

// The guard saw the target get into a container: the one case a hidden player can be caught. The search opens that
// container first and pulls the player out.
function onHideSeen(c: Ctx, e: EntityId, b: Brain, ev: GameEvent): void {
  const p = ev.payload as HideSeenEvent;
  b.target = p.target;
  b.seen = false;
  b.px = p.x;
  b.py = p.y;
  b.pull = p.container;
  enter(c, e, b, "search", ev);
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
  if (b.down || b.order || c.spec.states[b.state].rank > c.spec.states.investigate.rank) return false;
  b.nextSearch = 0;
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
  if ((health && health.state !== "alive") || isCarriedBody(world, e)) {
    b.down = true;
    stop(m);
    return;
  }
  if (b.down) {
    // Waking up from a knock-out: radio the nearest guard, then look around where it fell.
    b.down = false;
    b.order = "";
    b.px = tileToUnits(t.x);
    b.py = tileToUnits(t.y);
    b.wary = true;
    reportWake(c, e, b.px, b.py);
    enter(c, e, b, "search");
  }
  // Held from behind: no routine, no turning, and what it hears or sees waits until it is free.
  if (c.grabbed.has(e)) {
    stop(m);
    return;
  }
  if (b.order && b.orderStep < 0) startOrder(c, e, b);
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

  // The reaction beat: frozen, facing the target, so a spot is always a beat the player can act on.
  if (b.state === "chase" && c.tick < b.react) {
    stop(m);
    face(m, t, b.px, b.py);
    return;
  }
  if (b.state === "chase" && b.target) {
    const tt = world.get(b.target, Transform);
    if (b.seen && tt) {
      b.timer = spec.states.chase.ticks;
      b.px = tileToUnits(tt.x);
      b.py = tileToUnits(tt.y);
    }
    // Close range only (owner, critic round 1): seeing from afar never catches, so breaking line of sight can save a run.
    grabStep(c, e, b);
  } else if (b.state !== "detain" && c.player !== undefined && touching(c, e, c.player, c.spec.bumpMarginUnits)) {
    // Owner (critic round 2, G1): a guard that has not spotted cannot catch; contact makes it spot instead.
    bumped(c, e, b, m, t, c.player);
    return;
  }
  if (b.state === "patrol" && !b.order) scheduleErrand(c, e, b);

  // Live sight keeps a curious or investigating guard engaged: no decay while it still sees something, and a searcher
  // that sees it again goes back to investigating that point.
  const watching = !!d?.inSight && (b.state === "curious" || b.state === "investigate" || b.state === "search");
  if (watching && b.state === "search") enter(c, e, b, "investigate");
  if (watching) {
    b.timer = spec.states[b.state].ticks;
    b.arrived = false;
  }

  const st = spec.states[b.state];
  // A fix errand (fuse box, switch, door, coin) has no time-out: a long walk plus a long reset outlasted it and the
  // guard left the power off. A blocked errand still ends, through arrive() dropping the task.
  const errand = b.state === "investigate" && b.task !== "";
  if (st.ticks > 0 && !errand && --b.timer <= 0) enter(c, e, b, st.next);

  act(c, e, b, m, t);
  // DETECTION.md: a suspicious or alerting observer keeps facing what it sees, so the meter can keep filling while it
  // walks or looks around. Only a real meter read sets this; event-only worlds have no live sight.
  if (d?.inSight && b.state !== "patrol" && b.state !== "return") {
    const h = headingOf(b.px - tileToUnits(t.x), b.py - tileToUnits(t.y));
    m.heading = h;
    t.rot = headingToRot(h);
  }
}

function face(m: Mover, t: Transform, x: number, y: number): void {
  const h = headingOf(x - tileToUnits(t.x), y - tileToUnits(t.y));
  m.heading = h;
  t.rot = headingToRot(h);
}

// Turned round at once by the touch; with senses the spot follows from its own eyes next tick (one path for every
// spot: events, alarm, radio); without senses the chase starts here, beat first.
function bumped(c: Ctx, e: EntityId, b: Brain, m: Mover, t: Transform, player: EntityId): void {
  const pt = c.world.get(player, Transform)!;
  b.target = player;
  b.px = tileToUnits(pt.x);
  b.py = tileToUnits(pt.y);
  face(m, t, b.px, b.py);
  stop(m);
  if (readDetection(c.env.detection, c.world, e)) {
    if (!bump(c.env.detection!, c.world, e, player)) return;
    if (c.spec.states[b.state].rank < c.spec.states.curious.rank) enter(c, e, b, "curious");
    else b.hold = 0;
    return;
  }
  enter(c, e, b, "chase");
  b.react = c.tick + beatFor(c, e, player);
}

function beatFor(c: Ctx, e: EntityId, target: EntityId): number {
  const r = c.spec.reaction;
  const tt = target && c.world.isAlive(target) ? c.world.get(target, Transform) : undefined;
  const t = c.world.get(e, Transform);
  if (!tt || !t || tt.floor !== t.floor) return r.beatTicks;
  const close = sq(tileToUnits(tt.x) - tileToUnits(t.x)) + sq(tileToUnits(tt.y) - tileToUnits(t.y)) <= sq(r.closeUnits);
  return r.beatTicks + (close ? r.closeStaggerTicks : 0);
}

function grabStep(c: Ctx, e: EntityId, b: Brain): void {
  const g = c.spec.grab;
  // Sight stands in for a clear line, so a target one tile away through a wall is out of reach; touch needs no line.
  const reach = (b.seen && within(c, e, b.target, g.reachUnits)) || touching(c, e, b.target);
  if (b.grabAt > 0) {
    if (c.tick < b.grabAt) return;
    b.grabAt = 0;
    b.near = 0;
    if (reach) return catchTarget(c, e, b);
    c.bus.emit(NPC_EVENTS.grabMissed, { npc: e, target: b.target, tick: c.tick } satisfies GrabMissedEvent);
    return;
  }
  if (!reach) {
    b.near = 0;
    return;
  }
  if (++b.near < g.closeTicks) return;
  b.grabAt = c.tick + g.windupTicks;
  c.bus.emit(NPC_EVENTS.grab, { npc: e, target: b.target, ticks: g.windupTicks, tick: c.tick } satisfies GrabEvent);
}

function within(c: Ctx, e: EntityId, target: EntityId, units: number): boolean {
  const { world } = c;
  const hidden = world.componentType("hidden");
  if (!world.isAlive(target) || (hidden && world.has(target, hidden))) return false;
  const tt = world.get(target, Transform);
  const t = world.get(e, Transform)!;
  if (!tt || tt.floor !== t.floor) return false;
  return sq(tileToUnits(tt.x) - tileToUnits(t.x)) + sq(tileToUnits(tt.y) - tileToUnits(t.y)) <= sq(units);
}

function catchTarget(c: Ctx, e: EntityId, b: Brain): void {
  c.bus.emit(NPC_EVENTS.caught, { npc: e, target: b.target, tick: c.tick } satisfies CaughtEvent);
  enter(c, e, b, "detain");
}

// Contact with a target that is out in the open (not hidden in a container).
function touching(c: Ctx, e: EntityId, target: EntityId, margin = c.spec.touchMarginUnits): boolean {
  const { world } = c;
  const hidden = world.componentType("hidden");
  if (!world.isAlive(target) || (hidden && world.has(target, hidden))) return false;
  const tt = world.get(target, Transform);
  const t = world.get(e, Transform)!;
  if (!tt || tt.floor !== t.floor) return false;
  const reach = (world.get(e, Mover)?.radius ?? 0) + bodyRadius(world, target) + margin;
  return sq(tileToUnits(tt.x) - tileToUnits(t.x)) + sq(tileToUnits(tt.y) - tileToUnits(t.y)) <= sq(reach);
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
      if (b.order) {
        goal = orderGoal(c, e, b, here);
        if (!goal) return false;
        break;
      }
      const w = route?.waypoints[b.wp];
      if (b.errand && route?.errand) goal = { x: route.errand.at.x, y: route.errand.at.y };
      else if (w) goal = { x: w.at.x, y: w.at.y };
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
      // A player pressed against a desk can stand on a tile the grid marks blocked; head for the free tile next to
      // him, or the path fails and the chaser freezes in place (ux round 3: Kestle "after you" at 0.8 tiles for 20 s).
      goal = ptile(b.px, b.py);
      goal = standTile(c.pf, t.floor, goal, here) ?? goal;
      break;
    case "search": {
      goal = nextSearchPoint(c, e, b, here, t.floor);
      if (goal) break;
      if (b.plan.length >= 3) {
        arrive(c, e, b, c.world.get(e, Mover)!);
        return false;
      }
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
  if ((b.state === "investigate" || b.state === "search") && beyondLeash(c, e, b, goal)) {
    // Stares at the disturbance from his post (two cone sweeps) instead of walking off it.
    if (b.state === "investigate") b.arrived = true;
    startLook(c, b, headingOf(tileCentre(goal.x) - tileToUnits(t.x), tileCentre(goal.y) - tileToUnits(t.y)), 2 * c.spec.lookTicks);
    return false;
  }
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
  // A chase re-plans mid-stride, and a path starts at the chaser's own tile. Already past that tile's centre, walking
  // back to it first made him rock in place while the target ran off (loop 2 S1). The next tile is a neighbour whose
  // step is open, so the straight line to it stays on open floor.
  if (b.state === "chase" && b.path.length >= 4) {
    const ux = tileToUnits(t.x);
    const uy = tileToUnits(t.y);
    const cx = tileCentre(b.path[0]!);
    const cy = tileCentre(b.path[1]!);
    if ((ux - cx) * (tileCentre(b.path[2]!) - cx) + (uy - cy) * (tileCentre(b.path[3]!) - cy) > 0) b.path.splice(0, 2);
  }
  return true;
}

function rules(c: Ctx, e: EntityId, b: Brain): PathRules {
  return { openDoors: (c.spec.openDoors || powerErrand(c, b)) && !b.noDoors, keys: keysOf(c.world, e) };
}

// Guards keep to open doors, except to put the power back: a fixer walks through doors to the fuse box (critic
// round 3 L3-5: a fixer that could not path restored the breaker from the other side of a wall).
function powerErrand(c: Ctx, b: Brain): boolean {
  if (b.order === "restore") return true;
  if (b.task !== "reset") return false;
  const fuse = c.world.componentType("fuse");
  return !!fuse && c.world.isAlive(b.taskTarget) && c.world.has(b.taskTarget, fuse);
}

// Only a device or light that needs fixing (a reset that is not a pocketed coin, a dark room) slips the leash.
function beyondLeash(c: Ctx, e: EntityId, b: Brain, goal: Tile): boolean {
  const route = routeOf(c, e);
  const leash = route?.leash ?? 0;
  if (!route || leash <= 0 || b.order || b.task === "lights" || (b.task === "reset" && b.taskVerb !== "pickup")) return false;
  return !route.waypoints.some((w) => Math.max(Math.abs(w.at.x - goal.x), Math.abs(w.at.y - goal.y)) <= leash);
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
  // A chaser that would stop short on a tile centre this tick aims at the next one instead: clamping each step to the
  // centre cost a partial tick per tile, about 9% of the chase speed (loop 3 S5).
  if (b.state === "chase" && b.path.length >= 4 && sq(tileCentre(b.path[0]!) - ux) + sq(tileCentre(b.path[1]!) - uy) < sq(spec.chaseSpeed)) b.path.splice(0, 2);
  // Within two tiles of a seen target the chaser runs straight at him. Steering via tile centres, re-planned to the
  // target's tile every few ticks, left him trailing a walker one step behind (loop 3 S4); a path that ends a tile
  // short of a player pressed against a desk needs the same last stretch.
  if (b.state === "chase" && b.seen && b.path.length <= 4 && sq(b.px - ux) + sq(b.py - uy) <= sq(2 * UNITS_PER_TILE)) {
    const dx = b.px - ux;
    const dy = b.py - uy;
    const len = Math.max(1, isqrt(dx * dx + dy * dy));
    m.speed = Math.min(spec.chaseSpeed, len);
    m.ix = scale(dx, INTENT_MAX, len);
    m.iy = scale(dy, INTENT_MAX, len);
    m.moving = true;
    m.heading = headingOf(dx, dy);
    t.rot = headingToRot(m.heading);
    return;
  }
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

  // Progress is measured from an anchor, so a guard jittering in place against a solid it cannot pass (a body on the
  // path) still counts as stuck.
  if (m.moving && sq(ux - b.lastX) + sq(uy - b.lastY) <= sq(STUCK_UNITS)) {
    if (++b.stuck >= spec.stuckTicks) {
      b.stuck = 0;
      return arrive(c, e, b, m);
    }
  } else {
    b.stuck = 0;
    b.lastX = ux;
    b.lastY = uy;
  }

  const dx = tileCentre(nx) - ux;
  const dy = tileCentre(ny) - uy;
  const n = dx * dx + dy * dy;
  const r = isqrt(n);
  const len = r * r < n ? r + 1 : r;
  const pace = spec.states[b.state].speed;
  const want = b.state === "chase" ? spec.chaseSpeed : pace === "run" || (b.order && b.orderHurry) ? spec.runSpeed : pace === "cautious" && !b.task ? spec.cautiousSpeed : spec.walkSpeed;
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
  if (b.order && (b.state === "patrol" || b.state === "return")) return orderArrive(c, e, b, m);
  switch (b.state) {
    case "patrol": {
      const route = routeOf(c, e);
      if (!route) return;
      if (b.errand && route.errand) {
        const er = route.errand;
        const stay = jitterTicks(c.world, er.stayTicks, c.spec.routine.pauseJitterPermille);
        b.hold = stay;
        b.sweep = false;
        b.holdHeading = er.face !== undefined ? rotToHeading(er.face) : m.heading;
        b.errand = false;
        b.errandAt = c.tick + stay + Math.max(1, jitterTicks(c.world, er.everyTicks, c.spec.routine.pauseJitterPermille));
        return;
      }
      const w = route.waypoints[b.wp]!;
      b.hold = jitterTicks(c.world, w.pause ?? 0, c.spec.routine.pauseJitterPermille);
      b.sweep = false;
      b.holdHeading = w.face !== undefined ? rotToHeading(w.face) : m.heading;
      advance(route, b);
      return;
    }
    case "return":
      enter(c, e, b, "patrol");
      return;
    case "investigate":
      if (b.task && b.via) {
        // Looked at the wrong panel first; now on to the real one.
        b.via = 0;
        const tt = c.world.isAlive(b.taskTarget) ? c.world.get(b.taskTarget, Transform) : undefined;
        const t = c.world.get(e, Transform)!;
        const stand = tt && standTile(c.pf, tt.floor, tileOfUnits(tileToUnits(tt.x), tileToUnits(tt.y)), tileOfUnits(tileToUnits(t.x), tileToUnits(t.y)));
        if (stand) {
          b.px = tileCentre(stand.x);
          b.py = tileCentre(stand.y);
        }
        startLook(c, b, m.heading);
        return;
      }
      if (b.task) {
        // arrive() also runs when the guard gives up on a blocked path; a fix only happens within reach of the thing.
        const look = b.task === "reset" ? c.spec.resetLook[b.taskVerb] : undefined;
        if (!nearTask(c, e, b, look?.reachUnits)) {
          b.task = "";
          b.taskTarget = 0;
          b.arrived = true;
          startLook(c, b, m.heading);
          return;
        }
        if (look && !b.looked) {
          // Look round the spot before resetting, so a coin buys a few seconds of a guard facing away.
          b.looked = true;
          startLook(c, b, m.heading, look.lookTicks);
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
      if (b.plan.length >= 3) {
        const k = b.plan[2]!;
        b.plan.splice(0, 3);
        if (k && checkContainer(c, e, b, k)) return;
      }
      startLook(c, b, m.heading);
      return;
    case "chase":
      startLook(c, b, m.heading);
      return;
    default:
      return;
  }
}

// Within reach (two tiles unless the reset verb says otherwise) of the task target, or the target has no position.
const TASK_REACH = 2 * UNITS_PER_TILE;
function nearTask(c: Ctx, e: EntityId, b: Brain, reach = TASK_REACH): boolean {
  const tt = c.world.isAlive(b.taskTarget) ? c.world.get(b.taskTarget, Transform) : undefined;
  if (!tt) return true;
  const t = c.world.get(e, Transform)!;
  return sq(tileToUnits(tt.x) - tileToUnits(t.x)) + sq(tileToUnits(tt.y) - tileToUnits(t.y)) <= sq(reach);
}

function useTask(c: Ctx, e: EntityId, b: Brain): void {
  if (b.task === "reset") {
    c.bus.emit(NPC_EVENTS.use, { npc: e, target: b.taskTarget, verb: b.taskVerb, tick: c.tick } satisfies NpcUseEvent);
    // Lights put out by someone are tampering whichever way the guard learned of it.
    if (b.taskVerb === "relight") remember(c, e, b, "lights");
    enter(c, e, b, b.taskNext || "return");
    return;
  }
  const verb = b.task === "door" ? "close" : "switch";
  c.bus.emit(NPC_EVENTS.use, { npc: e, target: b.taskTarget, verb, tick: c.tick } satisfies NpcUseEvent);
  // The first door or light of the mission earns a short checking search; later ones only the fix.
  const first = remember(c, e, b, b.task === "door" ? "door" : "lights");
  if (first) b.nextSearch = c.spec.memory.detourTicks;
  enter(c, e, b, first ? "search" : "return");
}

// The next planned search point the guard can walk to; points it cannot reach are dropped. Undefined with points
// left means it already stands on the head one.
function nextSearchPoint(c: Ctx, e: EntityId, b: Brain, here: Tile, floor: number): Tile | undefined {
  while (b.plan.length >= 3) {
    const g = { x: b.plan[0]!, y: b.plan[1]! };
    if (g.x === here.x && g.y === here.y) return undefined;
    if (c.pf.tilePassable(floor, g.x, g.y) && c.pf.find(floor, here, g, rules(c, e, b))) return g;
    b.plan.splice(0, 3);
  }
  return undefined;
}

export function startLook(c: Ctx, b: Brain, heading: number, ticks = c.spec.lookTicks): void {
  b.hold = ticks;
  b.sweep = true;
  b.holdHeading = heading;
}

// First due time is a jittered interval after the guard is first on its route, so two posts never leave together.
function scheduleErrand(c: Ctx, e: EntityId, b: Brain): void {
  const er = routeOf(c, e)?.errand;
  if (!er || b.errand) return;
  if (b.errandAt === 0) {
    b.errandAt = c.tick + Math.max(1, jitterTicks(c.world, er.everyTicks, c.spec.routine.pauseJitterPermille));
    return;
  }
  if (c.tick < b.errandAt || b.hold > 0) return;
  b.errand = true;
  clearGoal(b);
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

export function stop(m: Mover): void {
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
