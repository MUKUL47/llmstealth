import type { ComponentType, EntityId, EventBus, GameEvent, System, World } from "@llmstealth/core";
import { Interactable, Light, Lockable, Solid } from "@llmstealth/gameplay-base";
import { WORLD_EVENTS as EV, type DoorEvent, type DoorLockedEvent } from "./events.js";
import { Alarm, Circuit, Fuse, type AlarmLevel } from "./components.js";
import { emit, isDoor, registered, resync, type RulesCtx } from "./ctx.js";
import { closeDoor, openDoor } from "./doors.js";
import { alarmOf, cutPower, raiseAlarm, restorePower, setCircuit } from "./facility.js";

// The facility clock (E1) at run time: ticks and entity ids only. The host resolves a level's clock block (schema
// validateClock) into a ClockRun and wires it with wireClock. Its state sits in a hashed component, so saves, rewind
// replays and checkpoint restores carry it.

export const CLOCK_STEP_EVENT = "clock_step";
export const CLOCK_WARN_EVENT = "clock_warn";

export interface ClockStepEvent {
  clock: string;
  step: string;
  tick: number;
  label?: string;
  // The step's main consequence was already in place (a vault the override opened early).
  skipped?: boolean;
  exchange?: string;
  cue?: string;
}
export const CLOCK_HELD_EVENT = "clock_held";
// A holdOnAlert step came due on alert: it waits for calm (emitted once, on its due tick).
export interface ClockHeldEvent {
  clock: string;
  step: string;
  tick: number;
  label?: string;
}
export interface ClockWarnEvent {
  clock: string;
  step: string;
  tick: number;
  inTicks: number;
  label?: string;
}

export interface ClockFx {
  do: string;
  // Door, exit, NPC or fuse box; 0 when the consequence has none.
  target: EntityId;
  open: boolean;
  restore: boolean;
  circuit: string;
  // light_ramp target intensity and length.
  to: number;
  ticks: number;
  lights: string;
  cue: string;
  // For the host's ports (routes, posts, spawns); opaque here.
  host?: unknown;
}

export interface ClockRunStep {
  id: string;
  label: string;
  // First firing tick, or -1 for a trigger step.
  at: number;
  every: number;
  until: number;
  on?: { event: string; minTier?: AlarmLevel; match: Record<string, string | number | boolean> };
  delay: number;
  once: boolean;
  // fx[0] is the step's own consequence, the rest its `then`.
  fx: ClockFx[];
  // Ticks of warning before each firing; -1 for none.
  warnLead: number;
  exchange: string;
  // Fires only while step `step` has (fired) or has not (!fired) fired; a conditional once step fires a single time.
  cond?: { step: number; fired: boolean };
  // Due while the facility is on alert: waits, and fires on the first calm tick.
  holdOnAlert?: boolean;
}

// The NPC side lives in packages world-rules may not import; the host passes these in.
export interface ClockPorts {
  // Returns false when the consequence changed nothing.
  npc?(world: World, fx: ClockFx, tick: number): boolean;
  // The facility's new normal for a door (value: closed) or a light (value: on), so guards do not undo it.
  expect?(world: World, e: EntityId, value: boolean): void;
}

export interface ClockRun {
  id: string;
  // Facility seconds since midnight at tick 0, and sim ticks per facility minute.
  start: number;
  ticksPerMinute: number;
  // How many upcoming labelled steps the HUD strip shows.
  show: number;
  steps: ClockRunStep[];
  ports: ClockPorts;
}

// Facility seconds since midnight at a tick, for the HUD clock.
export const facilitySeconds = (run: ClockRun, tick: number): number => run.start + Math.trunc((tick * 60) / run.ticksPerMinute);

const runs = new WeakMap<World, ClockRun>();
// The clock a world was wired with; hosts read it for the HUD strip.
export const clockRunOf = (world: World): ClockRun | undefined => runs.get(world);

// next: per step, the tick of its next firing (-1: none). fired: per step, times fired. pending: step, due pairs of
// triggered steps waiting out their delay. ramps: step, fx, start, end, from tuples. shut: doors a lock or close step
// could not shut while someone stood in them, retried each tick.
export interface FacilityClock {
  next: number[];
  fired: number[];
  pending: number[];
  ramps: number[];
  shut: number[];
}
const int = { kind: "number", int: true } as const;
export const FacilityClock: ComponentType<FacilityClock> = {
  id: "facility_clock",
  defaults: () => ({ next: [], fired: [], pending: [], ramps: [], shut: [] }),
  schema: {
    next: { kind: "list", of: { ...int, min: -1 }, maxLength: 256 },
    fired: { kind: "list", of: { ...int, min: 0 }, maxLength: 256 },
    pending: { kind: "list", of: { ...int, min: 0 }, maxLength: 512 },
    ramps: { kind: "list", of: { ...int, min: 0 }, maxLength: 1280 },
    shut: { kind: "list", of: { ...int, min: 1 }, maxLength: 256 },
  },
};

export const CLOCK_SYSTEM = "rules.clock";

export function clockStateOf(world: World): FacilityClock | undefined {
  const t = world.componentType(FacilityClock.id) as ComponentType<FacilityClock> | undefined;
  const e = t ? world.query(t as ComponentType<unknown>)[0] : undefined;
  return e === undefined ? undefined : world.get(e, t!);
}

const TRIGGER_EVENTS = ["guard_missing", "alarm_raised", "objective_done", "body_found", "power_cut", "interact", "witness", "alarm_level"];

// Registers the state component if needed, creates its entity, listens for trigger events and adds the clock system.
// Call once after spawn, before the first step.
export function wireClock(world: World, sched: { bus: EventBus; addSystem(s: System): void; systems: { has(id: string): boolean } }, run: ClockRun): void {
  if (!world.componentType(FacilityClock.id)) world.register(FacilityClock as ComponentType<unknown>);
  runs.set(world, run);
  const e = world.create();
  world.add(e, FacilityClock, { next: run.steps.map((s) => s.at), fired: run.steps.map(() => 0) });
  const box: GameEvent[] = [];
  const wanted = new Set(run.steps.filter((s) => s.on).map((s) => s.on!.event).filter((ev) => TRIGGER_EVENTS.includes(ev)));
  for (const ev of [...wanted].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))) sched.bus.on(ev, (g) => void box.push(g));
  const after = ["rules.world", "rules.facility"].filter((id) => sched.systems.has(id));
  sched.addSystem({
    id: CLOCK_SYSTEM,
    phase: "rules",
    after,
    run: (ctx) => {
      const c: RulesCtx = { world: ctx.world, bus: ctx.bus, opts: { requiredItem: "", exitTag: "exit" }, taken: new Set() };
      const st = ctx.world.get(e, FacilityClock)!;
      stepClock(c, run, st, box.splice(0, box.length), ctx.tick);
    },
  });
}

const RANK: Record<AlarmLevel, number> = { calm: 0, alert: 1, lockdown: 2 };

function matches(world: World, s: ClockRunStep, ev: GameEvent): boolean {
  if (!s.on || s.on.event !== ev.type) return false;
  const p = (ev.payload ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(s.on.match)) if (p[k] !== v) return false;
  if (s.on.minTier && registered(world, Alarm as ComponentType<unknown>) && RANK[alarmOf(world).level] < RANK[s.on.minTier]) return false;
  return true;
}

// Whether a conditional step may fire now.
export function clockCondMet(st: FacilityClock, s: ClockRunStep): boolean {
  return !s.cond || st.fired[s.cond.step]! > 0 === s.cond.fired;
}

export function stepClock(c: RulesCtx, run: ClockRun, st: FacilityClock, events: readonly GameEvent[], tick: number): void {
  const steps = run.steps;
  for (const ev of events)
    steps.forEach((s, i) => {
      if (!matches(c.world, s, ev)) return;
      if (s.once && (st.fired[i]! > 0 || hasPending(st, i))) return;
      st.pending.push(i, ev.tick + s.delay);
    });
  steps.forEach((s, i) => {
    const next = st.next[i]!;
    if (next < 0) return;
    const met = clockCondMet(st, s);
    if (tick >= next && met && heldNow(c.world, s)) {
      if (tick === next) held(c, run, s, tick);
      return;
    }
    if (tick >= next) {
      if (met) fire(c, run, st, i, tick);
      st.next[i] = s.every > 0 && next + s.every <= s.until && !(met && s.cond && s.once) ? next + s.every : -1;
    } else if (met && s.warnLead > 0 && tick === Math.max(0, next - s.warnLead)) warn(c, run, s, next, tick);
  });
  for (let k = 0; k < st.pending.length; ) {
    const i = st.pending[k]!;
    const due = st.pending[k + 1]!;
    const s = steps[i]!;
    if (tick >= due && clockCondMet(st, s) && heldNow(c.world, s)) {
      if (tick === due) held(c, run, s, tick);
      k += 2;
      continue;
    }
    if (tick >= due) {
      st.pending.splice(k, 2);
      if (clockCondMet(st, s)) fire(c, run, st, i, tick);
      continue;
    }
    if (clockCondMet(st, s) && s.warnLead > 0 && tick === Math.max(0, due - s.warnLead)) warn(c, run, s, due, tick);
    k += 2;
  }
  runRamps(c, run, st, tick);
  for (let k = st.shut.length - 1; k >= 0; k--) {
    const d = st.shut[k]!;
    if (!c.world.isAlive(d) || c.world.get(d, Solid)!.active || closeDoor(c, 0, d)) st.shut.splice(k, 1);
  }
}

export function heldNow(w: World, s: ClockRunStep): boolean {
  return !!s.holdOnAlert && registered(w, Alarm as ComponentType<unknown>) && alarmOf(w).level !== "calm";
}

function held(c: RulesCtx, run: ClockRun, s: ClockRunStep, tick: number): void {
  c.bus.emit(CLOCK_HELD_EVENT, { clock: run.id, step: s.id, tick, ...(s.label ? { label: s.label } : {}) } satisfies ClockHeldEvent);
}

function hasPending(st: FacilityClock, i: number): boolean {
  for (let k = 0; k < st.pending.length; k += 2) if (st.pending[k] === i) return true;
  return false;
}

function warn(c: RulesCtx, run: ClockRun, s: ClockRunStep, due: number, tick: number): void {
  c.bus.emit(CLOCK_WARN_EVENT, { clock: run.id, step: s.id, tick, inTicks: due - tick, ...(s.label ? { label: s.label } : {}) } satisfies ClockWarnEvent);
}

function fire(c: RulesCtx, run: ClockRun, st: FacilityClock, i: number, tick: number): void {
  const s = run.steps[i]!;
  st.fired[i] = st.fired[i]! + 1;
  const skipped = reached(c.world, s.fx[0]!);
  const cue = s.fx.find((f) => f.cue !== "")?.cue;
  const parent = c.bus.emit(CLOCK_STEP_EVENT, {
    clock: run.id,
    step: s.id,
    tick,
    ...(s.label ? { label: s.label } : {}),
    ...(skipped ? { skipped: true } : {}),
    ...(s.exchange ? { exchange: s.exchange } : {}),
    ...(cue ? { cue } : {}),
  } satisfies ClockStepEvent);
  const pc = { ...c, parent };
  s.fx.forEach((fx, j) => {
    if (!(j === 0 && skipped)) apply(pc, run, st, i, j, fx, tick);
    if (fx.lights !== "") lightsOn(pc, run, fx.lights);
  });
}

const alive = (w: World, e: EntityId) => e !== 0 && w.isAlive(e);

// Whether a consequence would change nothing. Only state-like consequences can be reached; the rest always act.
export function reached(w: World, fx: ClockFx): boolean {
  const t = fx.target;
  switch (fx.do) {
    case "open":
      return alive(w, t) && isDoor(w, t) && !w.get(t, Solid)!.active;
    case "close":
      return alive(w, t) && isDoor(w, t) && w.get(t, Solid)!.active;
    case "lock":
      return alive(w, t) && isDoor(w, t) && w.get(t, Lockable)!.locked && w.get(t, Solid)!.active;
    case "unlock":
      // The lock is what the step is about: a guard may have shut the early-opened door since.
      return alive(w, t) && isDoor(w, t) && !w.get(t, Lockable)!.locked;
    case "enable":
      return alive(w, t) && w.get(t, Interactable)?.enabled === true;
    case "disable":
      return alive(w, t) && w.get(t, Interactable)?.enabled === false;
    case "remove":
      return !alive(w, t);
    default:
      return false;
  }
}

function unlock(c: RulesCtx, door: EntityId): void {
  const lock = c.world.get(door, Lockable)!;
  if (!lock.locked) return;
  lock.locked = false;
  emit<DoorEvent>(c, EV.doorUnlocked, { door, actor: 0 });
}

function apply(c: RulesCtx, run: ClockRun, st: FacilityClock, i: number, j: number, fx: ClockFx, tick: number): void {
  const w = c.world;
  const t = fx.target;
  const door = alive(w, t) && isDoor(w, t);
  const expect = run.ports.expect;
  switch (fx.do) {
    case "open":
      if (door) {
        unlock(c, t);
        openDoor(c, 0, t);
        expect?.(w, t, false);
      }
      return;
    case "unlock":
      if (door) {
        unlock(c, t);
        if (fx.open) {
          openDoor(c, 0, t);
          expect?.(w, t, false);
        }
      }
      return;
    case "close":
    case "lock":
      if (!door) return;
      expect?.(w, t, true);
      if (!w.get(t, Solid)!.active && !closeDoor(c, 0, t) && !st.shut.includes(t)) st.shut.push(t);
      if (fx.do === "lock" && !w.get(t, Lockable)!.locked) {
        w.get(t, Lockable)!.locked = true;
        emit<DoorLockedEvent>(c, EV.doorLocked, { door: t, actor: 0, key: w.get(t, Lockable)!.key });
      }
      return;
    case "enable":
    case "disable": {
      const it = alive(w, t) ? w.get(t, Interactable) : undefined;
      if (it) it.enabled = fx.do === "enable";
      return;
    }
    case "remove":
      if (alive(w, t)) {
        w.destroy(t);
        resync(w);
      }
      return;
    case "raise_tier": {
      if (!registered(w, Alarm as ComponentType<unknown>)) return;
      const level = alarmOf(w).level;
      if (level !== "lockdown") raiseAlarm(c, "clock", 0, level === "alert");
      return;
    }
    case "cut_zone":
      if (alive(w, t) && registered(w, Fuse as ComponentType<unknown>) && w.has(t, Fuse)) void (fx.restore ? restorePower(c, 0, t) : cutPower(c, 0, t));
      return;
    case "light_ramp": {
      const from = circuitLights(w, fx.circuit).map((l) => w.get(l, Light)!.intensity)[0] ?? 0;
      for (let k = 0; k < st.ramps.length; k += 5)
        if (run.steps[st.ramps[k]!]!.fx[st.ramps[k + 1]!]!.circuit === fx.circuit) {
          st.ramps.splice(k, 5);
          k -= 5;
        }
      st.ramps.push(i, j, tick, tick + Math.max(1, fx.ticks), from);
      return;
    }
    case "swap_routes":
    case "guard_post":
    case "spawn":
    case "roll_call":
    case "check":
      run.ports.npc?.(w, fx, tick);
      return;
    // light_pulse and cue are for the renderer and audio, which read clock_step.
    default:
      return;
  }
}

function circuitLights(w: World, circuit: string): EntityId[] {
  if (!registered(w, Circuit as ComponentType<unknown>)) return [];
  return w.query(Circuit as ComponentType<unknown>, Light as ComponentType<unknown>).filter((e) => w.get(e, Circuit)!.id === circuit);
}

// The circuit's lights come on; on a dead circuit they are only set to come back on with the power.
function lightsOn(c: RulesCtx, run: ClockRun, circuit: string): void {
  const w = c.world;
  for (const e of circuitLights(w, circuit)) {
    run.ports.expect?.(w, e, true);
    const m = w.get(e, Circuit)!;
    m.lightOn = true;
    if (m.powered) w.get(e, Light)!.on = true;
  }
}

function runRamps(c: RulesCtx, run: ClockRun, st: FacilityClock, tick: number): void {
  const w = c.world;
  for (let k = 0; k < st.ramps.length; ) {
    const fx = run.steps[st.ramps[k]!]!.fx[st.ramps[k + 1]!]!;
    const start = st.ramps[k + 2]!;
    const end = st.ramps[k + 3]!;
    const from = st.ramps[k + 4]!;
    const now = Math.min(tick, end);
    const v = from + Math.trunc(((fx.to - from) * (now - start)) / (end - start));
    for (const e of circuitLights(w, fx.circuit)) {
      const l = w.get(e, Light)!;
      l.intensity = v;
      if (v > 0 && !l.on && w.get(e, Circuit)!.powered) {
        l.on = true;
        w.get(e, Circuit)!.lightOn = true;
      }
    }
    if (tick >= end) st.ramps.splice(k, 5);
    else k += 5;
  }
}

// ---- HUD

export interface ClockUpcoming {
  step: string;
  label: string;
  tick: number;
  inTicks: number;
  // Inside the step's warning lead.
  warn: boolean;
  // Overdue and waiting for calm (holdOnAlert); tick is now and inTicks 0 while it waits.
  held?: boolean;
}

// The next labelled firings, soonest first (step order breaks ties); hidden steps never show. Triggered steps show
// once their trigger came and they wait out the delay.
export function clockUpcoming(run: ClockRun, st: FacilityClock, tick: number, count: number, world?: World): ClockUpcoming[] {
  const out: Array<ClockUpcoming & { i: number }> = [];
  const add = (i: number, at: number) => {
    const s = run.steps[i]!;
    if (s.label === "") return;
    if (at < tick || (at === tick && world && heldNow(world, s))) {
      if (world && heldNow(world, s)) out.push({ i, step: s.id, label: s.label, tick, inTicks: 0, warn: true, held: true });
      return;
    }
    out.push({ i, step: s.id, label: s.label, tick: at, inTicks: at - tick, warn: s.warnLead > 0 && at - tick <= s.warnLead });
  };
  run.steps.forEach((s, i) => {
    if (st.next[i]! >= 0 && clockCondMet(st, s)) add(i, st.next[i]!);
  });
  for (let k = 0; k < st.pending.length; k += 2) if (clockCondMet(st, run.steps[st.pending[k]!]!)) add(st.pending[k]!, st.pending[k + 1]!);
  out.sort((a, b) => a.tick - b.tick || a.i - b.i);
  return out.slice(0, Math.max(0, count)).map(({ i: _i, ...u }) => u);
}
