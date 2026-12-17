import { byId, type Command, type CommandQueue, type ComponentType, type EntityId, type EventBus, type GameEvent, type Plugin, type System, type World } from "@llmstealth/core";
import { rulesBackend, rulesPick, type DirectorBackend } from "./backends.js";
import { DEFAULT_BRAKES, admit, freshBrakes, ready, type BrakeConfig, type BrakeState } from "./brakes.js";
import { DIRECTOR_EMITS, DIRECTOR_EVENTS, DIRECTOR_LISTENS } from "./events.js";
import { buildShortlist } from "./shortlist.js";
import { DEFAULT_TRIGGERS, matchTrigger, type TriggerDef } from "./triggers.js";
import type { Answer, DecidePayload, DecisionRequest, DirectorWorld, NpcOrderPort, OptionKind, OrderOption, OrderTask, RecordedDecision, TriggerHit } from "./types.js";
import { validatePick } from "./validate.js";

export const DECIDE_COMMAND = "director.decide";
export const DIRECTOR_SYSTEM = "director.core";

// Ticks at 20 Hz. Post 60 s, hold 30 s, the rest until done; every order ends by the 90 s cap.
export interface OrderDurations {
  post: number;
  hold: number;
  cap: number;
}
export const DEFAULT_DURATIONS: OrderDurations = { post: 1200, hold: 600, cap: 1800 };

export interface DirectorOptions {
  view: (world: World) => DirectorWorld;
  orders: NpcOrderPort;
  // The scheduler's queue: every answer enters the sim through it as a director.decide command.
  commands: CommandQueue;
  backend?: DirectorBackend;
  // replay: never call a backend; the host has queued the recorded decide commands (replayInto).
  mode?: "live" | "replay";
  // Every decide command the sim received, with its tick. Replaying these gives the same run.
  record?: RecordedDecision[];
  triggers?: readonly TriggerDef[];
  brakes?: BrakeConfig;
  timeoutTicks?: number;
  durations?: OrderDurations;
  // The mission is over: triggers are skipped, nothing new is ordered.
  frozen?: (world: World) => boolean;
  // Host-side note of backend failures that never reach the sim (an async error is still turned into a command).
  onBackendCall?: (req: DecisionRequest) => void;
}

interface Inflight {
  request: string;
  attempt: number;
  deadline: number;
  hit: TriggerHit;
  options: OrderOption[];
  rejected: string[];
}

export interface ActiveOrder {
  guard: EntityId;
  tag: string;
  kind: OptionKind;
  task: OrderTask;
  start: number;
  until: number;
  suspended: boolean;
  request: string;
}

export interface DirectorState {
  seq: number;
  brakes: BrakeState;
  inflight: Inflight | null;
  orders: ActiveOrder[];
  history: string[];
}

// The director's whole state as one canonical JSON string: the component schema has no nested objects, and this keeps
// cooldowns, queue and orders inside the state hash and the save.
export const DirectorStateC: ComponentType<{ json: string }> = { id: "director_state", defaults: () => ({ json: "" }), schema: { json: { kind: "string" } } };

const fresh = (): DirectorState => ({ seq: 0, brakes: freshBrakes(), inflight: null, orders: [], history: [] });

export interface Director {
  system: System;
  stateOf(world: World): DirectorState;
}

export function createDirector(opts: DirectorOptions): Director {
  const backend = opts.backend ?? rulesBackend;
  const mode = opts.mode ?? "live";
  const defs = opts.triggers ?? DEFAULT_TRIGGERS;
  const brakeCfg = opts.brakes ?? DEFAULT_BRAKES;
  const timeout = opts.timeoutTicks ?? 100;
  const dur = opts.durations ?? DEFAULT_DURATIONS;
  const states = new WeakMap<World, DirectorState>();
  const inboxes = new WeakMap<EventBus, GameEvent[]>();
  const holder = new WeakMap<World, EntityId>();

  const stateOf = (world: World): DirectorState => {
    let s = states.get(world);
    if (!s) states.set(world, (s = fresh()));
    return s;
  };

  function inbox(bus: EventBus): GameEvent[] {
    let box = inboxes.get(bus);
    if (!box) {
      const b: GameEvent[] = [];
      for (const t of new Set(defs.map((d) => d.event))) bus.on(t, (e) => void b.push(e));
      inboxes.set(bus, b);
      return [];
    }
    return box.splice(0, box.length);
  }

  function skip(bus: EventBus, hit: TriggerHit, why: string, tick: number) {
    bus.emit(DIRECTOR_EVENTS.skipped, { trigger: hit.kind, cause: hit.cause, why, tick });
  }

  const takenTags = (s: DirectorState) => new Set(s.orders.map((o) => o.tag));
  const ordered = (s: DirectorState) => new Set(s.orders.map((o) => o.guard));

  function launch(world: World, bus: EventBus, s: DirectorState, view: DirectorWorld, hit: TriggerHit, tick: number, attempt: number, rejected: string[], retryReason?: string) {
    if (attempt === 1) {
      s.brakes.causes.push(hit.cause);
      s.brakes.lastCall = tick;
      s.history.push(`${Math.floor(tick / 20)} s: ${hit.text}`);
      if (s.history.length > 6) s.history.shift();
    }
    const options = buildShortlist({ view, hit, takenTags: takenTags(s), ordered: ordered(s) });
    const request = `r${++s.seq}`;
    s.inflight = { request, attempt, deadline: tick + timeout, hit, options, rejected };
    s.brakes.inflight = request;
    if (mode === "replay") return;
    const req: DecisionRequest = { id: request, tick, attempt, hit, options, history: [...s.history], guards: view.guards(), retryReason };
    opts.onBackendCall?.(req);
    const send = (p: Omit<DecidePayload, "request" | "backend">, at: number) =>
      opts.commands.push({ tick: at, source: "director", actor: 0, type: DECIDE_COMMAND, payload: { request, backend: backend.name, ...p } satisfies DecidePayload });
    const fail = (e: unknown) => ({ pick: "", radio: "", reason: "", error: e instanceof Error ? e.message : String(e) });
    if (backend.sync) {
      let a: Answer | undefined;
      try {
        a = backend.decide(req);
      } catch (e) {
        send(fail(e), tick + 1);
        return;
      }
      // A sync answer still waits for the next tick, so live and replay apply it at the same point.
      if (a) send(a, tick + 1);
      return;
    }
    // Lands as a command stamped with whatever tick is next when the answer arrives; the record makes that replayable.
    backend.decide(req).then(
      (a) => send(a, world.tick),
      (e) => send(fail(e), world.tick),
    );
  }

  function finish(world: World, bus: EventBus, s: DirectorState, view: DirectorWorld, tick: number, option: OrderOption | undefined, a: Answer, source: string) {
    const f = s.inflight!;
    s.inflight = null;
    s.brakes.inflight = "";
    const guards: EntityId[] = [];
    if (option) {
      for (const as of option.assignments) {
        const prev = s.orders.findIndex((o) => o.guard === as.guard);
        if (prev >= 0) s.orders.splice(prev, 1);
        if (!opts.orders.assign(world, as.guard, as.task, tick)) continue;
        guards.push(as.guard);
        const life = as.task.kind === "post" ? dur.post : as.task.kind === "hold" ? dur.hold : dur.cap;
        s.orders.push({ guard: as.guard, tag: option.tag, kind: option.kind, task: as.task, start: tick, until: tick + Math.min(life, dur.cap), suspended: false, request: f.request });
      }
      s.orders.sort((x, y) => x.guard - y.guard);
    }
    bus.emit(DIRECTOR_EVENTS.decision, {
      request: f.request,
      trigger: f.hit.kind,
      cause: f.hit.cause,
      kind: option?.kind ?? "none",
      backend: source,
      guards,
      radio: a.radio,
      reason: a.reason,
      rejected: f.rejected,
      tick,
    });
  }

  // The hard-coded default: the rule pick, re-checked; if even that cannot run, no order (base rules only).
  function fallback(world: World, bus: EventBus, s: DirectorState, view: DirectorWorld, tick: number, why: string) {
    const f = s.inflight!;
    f.rejected = [...f.rejected, why];
    const tags = takenTags(s);
    const rule = rulesPick(f);
    const tries = [rule.pick, ...f.options.map((o) => o.id)];
    for (const id of tries) {
      const v = validatePick(view, id, f.options, tags);
      if (v.option) return finish(world, bus, s, view, tick, v.option, { pick: id, radio: rule.radio, reason: `fallback: ${why}` }, "fallback");
    }
    finish(world, bus, s, view, tick, undefined, { pick: "", radio: "", reason: `fallback: ${why}` }, "fallback");
  }

  function onDecide(world: World, bus: EventBus, s: DirectorState, view: DirectorWorld, tick: number, p: DecidePayload) {
    const f = s.inflight;
    // Late (after the timeout) or for an old request: dropped the same way in live and replay.
    if (!f || f.request !== p.request) return;
    if (p.error || !p.pick) return fallback(world, bus, s, view, tick, `backend failed: ${p.error ?? "no pick"}`);
    const v = validatePick(view, p.pick, f.options, takenTags(s));
    if (v.option) return finish(world, bus, s, view, tick, v.option, p, p.backend);
    if (f.attempt >= 2) return fallback(world, bus, s, view, tick, `second pick rejected: ${v.why}`);
    launch(world, bus, s, view, f.hit, tick, 2, [...f.rejected, v.why], `${p.pick} was rejected: ${v.why}`);
  }

  function tickOrders(world: World, s: DirectorState, tick: number) {
    const keep: ActiveOrder[] = [];
    for (const o of s.orders) {
      const st = opts.orders.status(world, o.guard);
      if (st === "down") continue;
      if (st === "done" || tick >= o.until) {
        opts.orders.release(world, o.guard);
        continue;
      }
      // Only the intruder in sight or a new body interrupt (npc decides); the clock keeps running, the order resumes.
      if (st === "interrupted") o.suspended = true;
      else if (st === "idle" && opts.orders.assign(world, o.guard, o.task, tick)) o.suspended = false;
      keep.push(o);
    }
    s.orders = keep;
  }

  const system: System = {
    id: DIRECTOR_SYSTEM,
    phase: "react",
    run: ({ world, bus, tick, commands }) => {
      const events = inbox(bus);
      const s = stateOf(world);
      const view = opts.view(world);
      const decides = commands.filter((c: Command) => c.type === DECIDE_COMMAND);
      for (const c of decides) {
        const p = c.payload as DecidePayload;
        opts.record?.push({ tick, payload: p });
        onDecide(world, bus, s, view, tick, p);
      }
      if (s.inflight && tick >= s.inflight.deadline) fallback(world, bus, s, view, tick, `no answer within ${timeout} ticks`);
      const over = opts.frozen?.(world) ?? false;
      for (const ev of events) {
        const hit = matchTrigger(defs, ev, view);
        if (!hit) continue;
        if (over) {
          s.brakes.causes.push(hit.cause);
          skip(bus, hit, "mission is over", tick);
          continue;
        }
        const v = admit(s.brakes, brakeCfg, defs, hit, tick);
        if (v.go) launch(world, bus, s, view, hit, tick, 1, []);
        else {
          if (!v.queued) skip(bus, hit, v.why, tick);
          if (v.dropped) skip(bus, v.dropped.hit, v.dropped.why, tick);
        }
      }
      while (s.brakes.pending.length > 0 && ready(s.brakes, brakeCfg, tick)) {
        const p = s.brakes.pending.shift()!;
        const why = over ? "mission is over" : tick - p.tick > brakeCfg.pendingMaxAgeTicks ? `stale after ${tick - p.tick} ticks in the queue` : view.stillRelevant && !view.stillRelevant(p) ? "resolved before its turn" : "";
        if (why) skip(bus, p, why, tick);
        else launch(world, bus, s, view, p, tick, 1, []);
      }
      tickOrders(world, s, tick);
      mirror(world, s);
    },
  };

  function mirror(world: World, s: DirectorState) {
    const json = JSON.stringify(s);
    const e = holder.get(world);
    if (e === undefined) {
      const id = world.create();
      holder.set(world, id);
      world.add(id, DirectorStateC, { json });
      return;
    }
    // add() is deferred to the end of the phase, so on the first ticks the component may not be readable yet.
    const c = world.get(e, DirectorStateC);
    if (c) c.json = json;
    else world.add(e, DirectorStateC, { json });
  }

  return { system, stateOf };
}

export const DIRECTOR_MANIFEST = {
  id: "director.core",
  version: "0.1.0",
  kind: "director" as const,
  provides: { components: [DirectorStateC.id], systems: [DIRECTOR_SYSTEM] },
  emits: [...DIRECTOR_EMITS].sort(byId),
  listens: [...new Set(DIRECTOR_LISTENS)].sort(byId),
};

export function createDirectorPlugin(opts: DirectorOptions): { plugin: Plugin; director: Director } {
  const director = createDirector(opts);
  const plugin: Plugin = {
    manifest: { ...DIRECTOR_MANIFEST, provides: { components: [...DIRECTOR_MANIFEST.provides.components], systems: [...DIRECTOR_MANIFEST.provides.systems] }, emits: [...DIRECTOR_MANIFEST.emits], listens: [...DIRECTOR_MANIFEST.listens] },
    install: (ctx) => {
      ctx.registerComponent(DirectorStateC as ComponentType<unknown>);
      ctx.registerSystem(director.system);
    },
  };
  return { plugin, director };
}

// Puts a recorded run's decisions back into a fresh queue before the replay starts.
export function replayInto(queue: CommandQueue, record: readonly RecordedDecision[]): void {
  for (const r of record) queue.push({ tick: r.tick, source: "director", actor: 0, type: DECIDE_COMMAND, payload: r.payload });
}
