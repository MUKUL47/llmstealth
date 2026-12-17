import { applyDiff, tileToUnits, type EntityId, type EventBus, type Scheduler, type World } from "@llmstealth/core";
import { Interactable, Light, Lockable, Routine, Transform } from "@llmstealth/gameplay-base";
import { Circuit, Fuse, wireClock, type ClockFx, type ClockRun, type ClockRunStep } from "@llmstealth/world-rules";
import { Brain, alarmTier, expectState, npcOrderPort, setClockRollCalls, startRollCall, swapRoute } from "@llmstealth/npc";
import { validateClock, type AssetRegistry, type ClockConsequence, type ClockDef } from "@llmstealth/schema";
import { UseHold } from "@llmstealth/actions";

// One playable level from its data files. Browser-safe: callers hand in parsed JSON (Node reads it with loadLevel,
// the web app imports it raw).
//
// Two shapes exist. A full mission file (content/story/missions/<id>.json, harbour-4) is used as it is. A chapter
// level is split in two: the story file (content/story/levels/<id>.json: title, texts, stars, contract) and the level
// designer's sidecar (tools/maps/<id>.design.json: objective params, circuits, fuse boxes, par time).
export interface LevelSources {
  id: string;
  map: unknown;
  mission?: unknown;
  story?: unknown;
  design?: unknown;
}

export interface CircuitDef {
  id: string;
  members: string[];
}
export interface FuseBoxDef {
  standIn: string;
  circuit: string;
  interactable: string[];
  // Breaker extras (world-rules fuse): more circuits, self-reset after ticks, and the entity a fixer checks first.
  also: string[];
  autoRestoreTicks: number;
  checkFirst: string;
  // The guard whose job the fix is (fuse.fixer); empty: the nearest guard who hears it.
  fixer: string;
  // Clock route set -> fixer: when a clock step swaps every guard to that set, the job passes to this guard (c1-l3:
  // Lowell fixes the stacks breaker before the 03:55 shift change, Teague after).
  fixerBySet: Record<string, string>;
}

// A guard who will not sit in the dark (c1-l3 Lowell): while he is on `route` and `light` is off he walks `to`
// instead, and goes back once the light is on again.
export interface DarkRetreat {
  guard: string;
  light: string;
  route: string;
  to: string;
}

// A guard who props a stuck door open when he leaves his post for a fix (prologue: Kestle and the side door): once he
// is off on a fix (a light, a device, an order) and more than `tiles` from the door, it is unjammed and opened,
// silently. A glimpse or a coin never does it, since his leash keeps him at the door for those.
export interface DoorProp {
  guard: string;
  door: string;
  tiles: number;
}

// A change the level makes when an objective completes (sidecar `onObjective`): `disable` turns off an entity's
// interactable (an exit that locks behind you), `guard_post` sends a guard to stand at a tile for some seconds. A post
// with `options` picks one of them per run (seeded), so the exit read changes from run to run; `hurry` runs there.
export interface PostSpot {
  at: { x: number; y: number };
  face: number;
}
export type ObjectiveHook =
  | { objective: string; do: "disable"; target: string }
  | { objective: string; do: "guard_post"; guard: string; at: { x: number; y: number }; face: number; seconds: number; options: PostSpot[]; hurry: boolean };

export interface LevelDef {
  id: string;
  map: unknown;
  // Raw mission for missions.basic (parseMission shape).
  mission: Record<string, unknown>;
  // Text or a strings/en.json dot path; hosts resolve keys and show anything else as written.
  title: string;
  location: string;
  briefing: string[];
  parTimeSeconds: number | null;
  circuits: CircuitDef[];
  fuseBoxes: FuseBoxDef[];
  onObjective: ObjectiveHook[];
  props: DoorProp[];
  darkRetreat?: DarkRetreat[];
  // Targets whose use is a hold (actions use_hold), e.g. a key objective you unlatch.
  holds?: Array<{ entity: string; ticks: number }>;
  // The facility clock (E1), from the sidecar's `clock` block.
  clock?: ClockDef;
  // Sidecar `checkpoints`: forced on regardless of par, and the clock steps that save when hidden and unseen.
  checkpoints?: { enabled: boolean; steps: string[] };
}

export type LevelResult = { ok: true; level: LevelDef } | { ok: false; errors: string[] };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const fill = (text: string, params: unknown) =>
  text.replace(/\{(\w+)\}/g, (m, k: string) => (isObj(params) && params[k] !== undefined ? String(params[k]) : m));

export function mergeLevel(src: LevelSources): LevelResult {
  if (isObj(src.design) && src.design.clock !== undefined) {
    const c = validateClock(src.design.clock);
    if (!c.ok) return { ok: false, errors: c.errors.map((e) => `level ${src.id}: ${e}`) };
  }
  if (isObj(src.mission)) {
    const m = src.mission;
    return {
      ok: true,
      level: {
        id: src.id,
        map: src.map,
        mission: m,
        title: str(m.title, src.id),
        location: str(m.location),
        briefing: strs(m.briefing),
        parTimeSeconds: typeof m.parTimeSeconds === "number" ? m.parTimeSeconds : null,
        // A mission file can still take the played map's sidecar for its wiring (the prologue: harbour-4b's props).
        ...wiringOf(isObj(src.design) ? src.design : {}),
      },
    };
  }
  const errors: string[] = [];
  if (!isObj(src.story)) errors.push(`level ${src.id}: no mission file and no story level file`);
  if (!isObj(src.design)) errors.push(`level ${src.id}: no design sidecar (tools/maps/${src.id}.design.json)`);
  if (!isObj(src.story) || !isObj(src.design)) return { ok: false, errors };
  const story = src.story;
  const design = src.design;
  if (story.id !== undefined && story.id !== src.id) errors.push(`level ${src.id}: story file id is ${JSON.stringify(story.id)}`);
  if (design.level !== undefined && design.level !== src.id) errors.push(`level ${src.id}: design sidecar level is ${JSON.stringify(design.level)}`);
  const dm = isObj(design.mission) ? design.mission : {};
  if (!Array.isArray(dm.objectives)) errors.push(`level ${src.id}: design sidecar has no mission.objectives`);
  if (errors.length > 0) return { ok: false, errors };

  const texts: Obj = { ...(isObj(story.objectivesText) ? story.objectivesText : {}), ...(isObj(story.optionalText) ? story.optionalText : {}) };
  const objectives = (dm.objectives as unknown[]).filter(isObj).map((o) => {
    const t = texts[str(o.id)];
    // The {count} in an optional text comes from the objective's own params.
    return typeof t === "string" && o.text === undefined ? { ...o, text: fill(t, o.params) } : o;
  });
  const stars = (Array.isArray(story.stars) ? story.stars : []).filter(isObj).map((s) => (typeof s.text === "string" ? { ...s, text: fill(s.text, s.params) } : s));
  const par = isObj(design.par) && typeof design.par.seconds === "number" ? design.par.seconds : null;
  const mission: Obj = {
    schemaVersion: 1,
    id: src.id,
    map: str(design.map, src.id),
    title: str(story.title, src.id),
    objectives,
    stars,
    ...(story.contract !== undefined ? { contract: story.contract } : {}),
  };
  return {
    ok: true,
    level: {
      id: src.id,
      map: src.map,
      mission,
      title: str(story.title, src.id),
      location: str(story.location),
      briefing: strs(story.briefing),
      parTimeSeconds: par,
      ...wiringOf(design),
    },
  };
}

function wiringOf(design: Obj): Pick<LevelDef, "circuits" | "fuseBoxes" | "onObjective" | "props" | "holds" | "clock" | "darkRetreat" | "checkpoints"> {
  const clock = design.clock === undefined ? undefined : validateClock(design.clock);
  return {
    ...checkpointsOf(design.checkpoints),
    ...(clock?.ok ? { clock: clock.clock } : {}),
    holds: (Array.isArray(design.holds) ? design.holds : []).filter(isObj).map((h) => ({ entity: str(h.entity), ticks: Number(h.ticks ?? 30) })),
    circuits: (Array.isArray(design.circuits) ? design.circuits : []).filter(isObj).map((c) => ({ id: str(c.id), members: strs(c.members) })),
    fuseBoxes: (Array.isArray(design.fuseBoxes) ? design.fuseBoxes : [])
      .filter(isObj)
      .map((f) => ({
        standIn: str(f.standIn),
        circuit: str(f.circuit),
        interactable: strs(f.interactable),
        also: strs(f.also),
        autoRestoreTicks: Number.isInteger(f.autoRestoreTicks) && (f.autoRestoreTicks as number) > 0 ? (f.autoRestoreTicks as number) : 0,
        checkFirst: str(f.checkFirst),
        fixer: str(f.fixer),
        fixerBySet: isObj(f.fixerBySet) ? Object.fromEntries(Object.entries(f.fixerBySet).filter((e): e is [string, string] => typeof e[1] === "string")) : {},
      })),
    darkRetreat: (Array.isArray(design.darkRetreat) ? design.darkRetreat : []).filter(isObj).map((d) => ({ guard: str(d.guard), light: str(d.light), route: str(d.route), to: str(d.to) })),
    onObjective: parseHooks(design.onObjective),
    props: (Array.isArray(design.props) ? design.props : []).filter(isObj).map((p) => ({ guard: str(p.guard), door: str(p.door), tiles: Number(p.tiles ?? 3) })),
  };
}

function parseHooks(raw: unknown): ObjectiveHook[] {
  const out: ObjectiveHook[] = [];
  for (const h of Array.isArray(raw) ? raw.filter(isObj) : []) {
    const objective = str(h.objective);
    if (h.do === "disable") out.push({ objective, do: "disable", target: str(h.target) });
    else if (h.do === "guard_post" && isObj(h.at)) {
      const options = (Array.isArray(h.options) ? h.options : []).filter(isObj).filter((o) => isObj(o.at)).map((o) => ({ at: { x: Number((o.at as Obj).x), y: Number((o.at as Obj).y) }, face: Number(o.face ?? 0) }));
      out.push({ objective, do: "guard_post", guard: str(h.guard), at: { x: Number(h.at.x), y: Number(h.at.y) }, face: Number(h.face ?? 0), seconds: Number(h.seconds ?? 30), options, hurry: h.hurry === true });
    }
  }
  return out;
}

// Adds what the map format cannot carry yet: circuit membership and fuse boxes (a stand-in prop gets the fuse). Call
// after the session spawned and before the first step. Returns errors for names the map does not have.
export function wireLevel(session: WireSession, level: LevelDef): string[] {
  const w = session.world;
  const errors: string[] = [];
  errors.push(...wireHooks(session, level));
  errors.push(...wireClockLevel(session, level));
  errors.push(...wireProps(session, level));
  for (const h of level.holds ?? []) {
    const e = session.byName(h.entity);
    if (e === undefined) errors.push(`level ${level.id}: hold names unknown entity ${h.entity}`);
    else if (!w.componentType(UseHold.id)) errors.push(`level ${level.id}: holds need base.actions in the profile`);
    else w.add(e, UseHold, { ticks: h.ticks });
  }
  if (level.circuits.length + level.fuseBoxes.length > 0 && (!w.componentType(Circuit.id) || !w.componentType(Fuse.id))) {
    return [`level ${level.id}: circuits need rules.facility in the profile`];
  }
  for (const c of level.circuits)
    for (const m of c.members) {
      const e = session.byName(m);
      if (e === undefined) {
        errors.push(`level ${level.id}: circuit ${c.id} names unknown entity ${m}`);
        continue;
      }
      const light = w.get(e, Light);
      w.add(e, Circuit, { id: c.id, powered: true, lightOn: light ? light.on : true });
    }
  for (const f of level.fuseBoxes) {
    const e = session.byName(f.standIn);
    if (e === undefined) {
      errors.push(`level ${level.id}: fuse box stand-in ${f.standIn} not in the map`);
      continue;
    }
    const first = f.checkFirst ? session.byName(f.checkFirst) : undefined;
    if (f.checkFirst && first === undefined) errors.push(`level ${level.id}: fuse box ${f.standIn} checkFirst names unknown entity ${f.checkFirst}`);
    const fixer = f.fixer ? session.byName(f.fixer) : undefined;
    if (f.fixer && fixer === undefined) errors.push(`level ${level.id}: fuse box ${f.standIn} fixer names unknown entity ${f.fixer}`);
    w.add(e, Fuse, { circuit: f.circuit, powered: true, also: f.also.join(","), autoRestoreTicks: f.autoRestoreTicks, ...(first !== undefined ? { checkFirst: first } : {}), ...(fixer !== undefined ? { fixer } : {}) });
    const it = w.get(e, Interactable);
    if (it) it.actions = [...f.interactable];
    else w.add(e, Interactable, { actions: [...f.interactable] });
    errors.push(...wireFixerSets(session, level, e, f));
  }
  errors.push(...wireDarkRetreat(session, level));
  return errors;
}

function wireFixerSets(session: WireSession, level: LevelDef, box: EntityId, f: FuseBoxDef): string[] {
  const sets = Object.entries(f.fixerBySet ?? {});
  if (sets.length === 0) return [];
  const errors: string[] = [];
  const who = new Map<string, EntityId>();
  for (const [set, name] of sets) {
    const g = session.byName(name);
    if (g === undefined) errors.push(`level ${level.id}: fuse box ${f.standIn} fixerBySet names unknown entity ${name}`);
    else who.set(set, g);
  }
  // Only whole-set swaps hand the job over; a swap of named guards (Lowell to the desk at 04:00:15) does not.
  const setOfStep = new Map((level.clock?.steps ?? []).filter((st) => st.do === "swap_routes" && st.guards === undefined && st.set !== undefined).map((st) => [st.id, st.set!]));
  if (!session.sched || errors.length > 0) return errors;
  const w = session.world;
  session.sched.bus.on("clock_step", (e) => {
    const set = setOfStep.get((e.payload as { step?: string }).step ?? "");
    const g = set === undefined ? undefined : who.get(set);
    const fuse = g === undefined ? undefined : w.get(box, Fuse);
    if (fuse) fuse.fixer = g;
  });
  return errors;
}

function wireDarkRetreat(session: WireSession, level: LevelDef): string[] {
  const list = level.darkRetreat ?? [];
  if (list.length === 0) return [];
  const errors: string[] = [];
  for (const d of list) for (const n of [d.guard, d.light]) if (session.byName(n) === undefined) errors.push(`level ${level.id}: darkRetreat names unknown entity ${n}`);
  if (!session.sched) return [...errors, `level ${level.id}: darkRetreat needs the session scheduler`];
  if (errors.length > 0) return errors;
  const live = list.map((d) => ({ ...d, g: session.byName(d.guard)!, l: session.byName(d.light)!, away: false }));
  session.sched.addSystem({
    id: `level.dark.${level.id}`,
    phase: "react",
    run: (ctx) => {
      const w = ctx.world;
      for (const d of live) {
        const r = w.isAlive(d.g) ? w.get(d.g, Routine) : undefined;
        const on = w.isAlive(d.l) ? (w.get(d.l, Light)?.on ?? true) : true;
        if (!r) continue;
        if (!d.away && !on && r.route === d.route) d.away = swapRoute(w, d.g, d.to);
        else if (d.away && (r.route !== d.to || on)) {
          // A clock swap that moved him elsewhere meanwhile wins; only his own retreat is undone.
          if (r.route === d.to) swapRoute(w, d.g, d.route);
          d.away = false;
        }
      }
    },
  });
  return [];
}

const TICK_RATE = 20;
const HEADINGS: Record<number, { x: number; y: number }> = { 0: { x: 1, y: 0 }, 90: { x: 0, y: 1 }, 180: { x: -1, y: 0 }, 270: { x: 0, y: -1 } };

type WireSession = { world: World; byName(name: string): EntityId | undefined; sched?: Scheduler; registry?: AssetRegistry };

interface QueuedPost {
  guard: EntityId;
  // A clock `check` order instead of a post: the hiding places he opens in turn.
  check?: EntityId[];
  x: number;
  y: number;
  face: { x: number; y: number };
  seconds: number;
  until: number;
  hurry: boolean;
}

// Guard posts from onObjective hooks and clock steps share one queue and one system per level.
const postQueues = new WeakMap<Scheduler, QueuedPost[]>();

function postQueue(sched: Scheduler, levelId: string): QueuedPost[] {
  const hit = postQueues.get(sched);
  if (hit) return hit;
  // Release ticks of posted guards; a tiny system lets them go back to their routes.
  const releases: Array<{ guard: EntityId; at: number }> = [];
  // A post waits while its guard finishes what he is doing (closing a door, a glance) and lapses with its hold time.
  const queued: QueuedPost[] = [];
  postQueues.set(sched, queued);
  sched.addSystem({
    id: `level.hooks.${levelId}`,
    phase: "react",
    run: (ctx) => {
      for (let i = queued.length - 1; i >= 0; i--) {
        const q = queued[i]!;
        // A radio call outranks a door check or a look round, not a chase or a lure he is answering. An alarm's search
        // outranks the routine too (critic round 4 G4-12): the post waits, and lapses if the search outlasts it.
        const st = ctx.world.isAlive(q.guard) ? ctx.world.get(q.guard, Brain)?.state : undefined;
        const searchOk = st === "search" && alarmTier(ctx.world) === "calm";
        if (ctx.tick >= q.until) queued.splice(i, 1);
        else if ((st === "patrol" || st === "return" || searchOk || st === "curious") && npcOrderPort.assign(ctx.world, q.guard, q.check ? { kind: "check", room: "", targets: q.check } : { kind: "post", x: q.x, y: q.y, face: q.face, hurry: q.hurry }, ctx.tick)) {
          releases.push({ guard: q.guard, at: ctx.tick + q.seconds * TICK_RATE });
          queued.splice(i, 1);
        }
      }
      for (let i = releases.length - 1; i >= 0; i--) {
        if (ctx.tick < releases[i]!.at) continue;
        npcOrderPort.release(ctx.world, releases[i]!.guard);
        releases.splice(i, 1);
      }
    },
  });
  return queued;
}

function queuePost(world: World, queue: QueuedPost[], guard: EntityId, spot: PostSpot, options: readonly PostSpot[], seconds: number, hurry: boolean, tick: number, stream: string): void {
  const pick = options.length > 0 ? options[world.rng.stream(stream).int(options.length)]! : spot;
  const x = tileToUnits(pick.at.x + 0.5);
  const y = tileToUnits(pick.at.y + 0.5);
  const d = HEADINGS[pick.face] ?? HEADINGS[0]!;
  queue.push({ guard, x, y, face: { x: x + d.x * 256, y: y + d.y * 256 }, seconds, until: tick + seconds * TICK_RATE, hurry });
}

// Hooks listen to missions' objective_done, so they only run where missions.basic is installed (the demo, soaks).
// The old onObjective key stays as it is; a clock step `on: {event: "objective_done"}` does the same.
function wireHooks(session: WireSession, level: LevelDef): string[] {
  const hooks = level.onObjective ?? [];
  if (hooks.length === 0) return [];
  const errors: string[] = [];
  for (const h of hooks) {
    const name = h.do === "disable" ? h.target : h.guard;
    if (session.byName(name) === undefined) errors.push(`level ${level.id}: onObjective ${h.objective} names unknown entity ${name}`);
  }
  if (!session.sched) return [...errors, `level ${level.id}: onObjective hooks need the session scheduler`];
  if (errors.length > 0) return errors;
  const w = session.world;
  const bus: EventBus = session.sched.bus;
  const sched = session.sched;
  let queue: QueuedPost[] | undefined;
  bus.on("objective_done", (e) => {
    const id = (e.payload as { id?: string }).id;
    for (const h of hooks) {
      if (h.objective !== id) continue;
      if (h.do === "disable") {
        const it = w.get(session.byName(h.target)!, Interactable);
        if (it) it.enabled = false;
      } else queuePost(w, queue!, session.byName(h.guard)!, h, h.options, h.seconds, h.hurry, e.tick, "level.hooks");
    }
  });
  if (hooks.some((h) => h.do === "guard_post")) queue = postQueue(sched, level.id);
  return errors;
}

// ---- facility clock (E1)

// Payload fields of the trigger events that hold entities; a filter names the entity and is matched by id.
const ENTITY_FIELDS = new Set(["npc", "missing", "body", "box", "actor", "target", "camera", "observer"]);

interface PostHost {
  guard: EntityId;
  spot: PostSpot;
  options: PostSpot[];
  seconds: number;
  hurry: boolean;
}
interface CheckHost {
  guard: EntityId;
  targets: EntityId[];
  seconds: number;
}
interface SpawnHost {
  asset: string;
  x: number;
  y: number;
  floor: number;
  face: number;
  route: string;
}

function wireClockLevel(session: WireSession, level: LevelDef): string[] {
  const def = level.clock;
  if (!def) return [];
  if (!session.sched) return [`level ${level.id}: the clock needs the session scheduler`];
  const sched = session.sched;
  const w = session.world;
  const errors: string[] = [];
  const err = (m: string) => errors.push(`level ${level.id}: clock ${m}`);
  const tickOf = (facilitySeconds: number) => Math.trunc((facilitySeconds * def.ticksPerMinute) / 60);
  const entity = (name: string, where: string): EntityId => {
    const e = session.byName(name);
    if (e === undefined) err(`${where} names unknown entity ${name}`);
    return e ?? 0;
  };
  const routes = new Set(((level.map as { routes?: Array<{ id: string }> })?.routes ?? []).map((r) => r.id));
  let posts = false;
  const fxOf = (c: ClockConsequence, where: string): ClockFx => {
    const fx: ClockFx = { do: c.do, target: 0, open: c.open === true, restore: c.restore === true, circuit: c.circuit ?? "", to: c.to ?? 0, ticks: (c.seconds ?? 0) * TICK_RATE, lights: c.lights ?? "", cue: c.cue ?? "" };
    if (c.target !== undefined) fx.target = entity(c.target, where);
    if (c.do === "swap_routes") {
      const set = def.routeSets[c.set ?? ""] ?? {};
      const names = c.guards ?? Object.keys(set).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      const pairs: Array<[EntityId, string]> = [];
      for (const n of names) {
        const route = set[n];
        if (route === undefined) err(`${where} guard ${n} has no route in set ${c.set}`);
        else if (routes.size > 0 && !routes.has(route)) err(`${where} route ${route} is not in the map`);
        else pairs.push([entity(n, where), route]);
      }
      fx.host = pairs;
    } else if (c.do === "guard_post") {
      posts = true;
      const at = (sp: { x: number; y: number; face: number }): PostSpot => ({ at: { x: sp.x, y: sp.y }, face: sp.face });
      fx.host = { guard: entity(c.guard!, where), spot: at(c.spot!), options: (c.options ?? []).map(at), seconds: c.seconds ?? 30, hurry: c.hurry === true } satisfies PostHost;
    } else if (c.do === "check") {
      posts = true;
      fx.host = { guard: entity(c.guard!, where), targets: (c.targets ?? []).map((n) => entity(n, where)), seconds: c.seconds ?? 30 } satisfies CheckHost;
    } else if (c.do === "spawn") {
      if (!session.registry?.get(c.asset!)) err(`${where} spawns unknown asset ${c.asset}`);
      if (c.route !== undefined && routes.size > 0 && !routes.has(c.route)) err(`${where} route ${c.route} is not in the map`);
      fx.host = { asset: c.asset!, x: c.spot!.x, y: c.spot!.y, floor: c.floor ?? 0, face: c.spot!.face, route: c.route ?? "" } satisfies SpawnHost;
    }
    return fx;
  };
  const steps: ClockRunStep[] = def.steps.map((s) => {
    const where = `step ${s.id}`;
    const fx = [s, ...s.then].map((c) => fxOf(c, where));
    const match: Record<string, string | number | boolean> = {};
    for (const [k, v] of Object.entries(s.on?.match ?? {})) match[k] = ENTITY_FIELDS.has(k) && typeof v === "string" ? entity(v, `${where} on.${k}`) : v;
    const at = s.at === undefined ? -1 : tickOf(s.at - def.start);
    let warnLead = -1;
    if (s.warnAt !== undefined && s.at !== undefined) warnLead = tickOf(s.at - def.start) - tickOf(s.warnAt - def.start);
    else if (s.warnSeconds !== undefined) warnLead = s.warnSeconds * TICK_RATE;
    else if (s.label !== undefined) warnLead = def.hud.warnSeconds * TICK_RATE;
    const ref = s.if?.fired ?? s.if?.notFired;
    return {
      ...(ref !== undefined ? { cond: { step: def.steps.findIndex((o) => o.id === ref), fired: s.if!.fired !== undefined } } : {}),
      id: s.id,
      label: s.label ?? "",
      at,
      every: tickOf(s.every),
      until: s.at === undefined ? -1 : tickOf(s.until - def.start),
      ...(s.on ? { on: { event: s.on.event, match, ...(s.on.minTier ? { minTier: s.on.minTier } : {}) } } : {}),
      delay: tickOf(s.delay),
      once: s.once,
      fx,
      warnLead,
      exchange: s.exchange?.id ?? "",
      ...(s.holdOnAlert ? { holdOnAlert: true } : {}),
    };
  });
  if (errors.length > 0) return errors;
  const queue = posts ? postQueue(sched, level.id) : undefined;
  if (def.steps.some((s) => [s, ...s.then].some((c) => c.do === "roll_call"))) setClockRollCalls(w, true);
  const registry = session.registry;
  const run: ClockRun = {
    id: level.id,
    start: def.start,
    ticksPerMinute: def.ticksPerMinute,
    show: def.hud.show,
    steps,
    ports: {
      expect: expectState,
      npc: (world, fx, tick) => {
        if (fx.do === "roll_call") {
          startRollCall(world, tick);
          return true;
        }
        if (fx.do === "swap_routes") return (fx.host as Array<[EntityId, string]>).map(([g, r]) => swapRoute(world, g, r)).some(Boolean);
        if (fx.do === "guard_post") {
          const p = fx.host as PostHost;
          queuePost(world, queue!, p.guard, p.spot, p.options, p.seconds, p.hurry, tick, "level.clock");
          return true;
        }
        if (fx.do === "check") {
          const h = fx.host as CheckHost;
          queue!.push({ guard: h.guard, check: h.targets, x: 0, y: 0, face: { x: 0, y: 0 }, seconds: h.seconds, until: tick + h.seconds * TICK_RATE, hurry: false });
          return true;
        }
        if (fx.do === "spawn" && registry) return spawnNpc(world, registry, fx.host as SpawnHost);
        return false;
      },
    },
  };
  wireClock(w, sched, run);
  return [];
}

// A wave NPC from its asset, on a tile centre like the map's characters; the npc systems attach its brain.
function spawnNpc(world: World, registry: AssetRegistry, h: SpawnHost): boolean {
  const asset = registry.get(h.asset);
  if (!asset) return false;
  const e = world.create();
  for (const [cid, diff] of Object.entries(asset.components).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))) {
    const type = world.componentType(cid);
    if (!type) continue;
    const r = applyDiff(type, diff);
    if (r.ok) world.add(e, type, r.value as Partial<unknown>);
  }
  world.add(e, Transform, { x: h.x + 0.5, y: h.y + 0.5, floor: h.floor, rot: h.face });
  if (h.route !== "") world.add(e, Routine, { route: h.route });
  return true;
}

const DOOR_REQUEST = "door_request";

function wireProps(session: WireSession, level: LevelDef): string[] {
  const props = level.props ?? [];
  if (props.length === 0) return [];
  const errors: string[] = [];
  for (const p of props) for (const n of [p.guard, p.door]) if (session.byName(n) === undefined) errors.push(`level ${level.id}: props names unknown entity ${n}`);
  if (!session.sched) return [...errors, `level ${level.id}: props need the session scheduler`];
  if (errors.length > 0) return errors;
  const pending = props.map((p) => ({ guard: session.byName(p.guard)!, door: session.byName(p.door)!, reach: tileToUnits(p.tiles) }));
  session.sched.addSystem({
    id: `level.props.${level.id}`,
    phase: "react",
    run: (ctx) => {
      for (let i = pending.length - 1; i >= 0; i--) {
        const p = pending[i]!;
        const w = ctx.world;
        const gt = w.isAlive(p.guard) ? w.get(p.guard, Transform) : undefined;
        const dt = w.isAlive(p.door) ? w.get(p.door, Transform) : undefined;
        const b = gt ? w.get(p.guard, Brain) : undefined;
        if (!gt || !dt || !b) continue;
        const onFix = b.order !== "" || b.task === "lights" || (b.task === "reset" && b.taskVerb !== "pickup");
        if (!onFix) continue;
        if (Math.hypot(tileToUnits(gt.x) - tileToUnits(dt.x), tileToUnits(gt.y) - tileToUnits(dt.y)) <= p.reach) continue;
        const lock = w.get(p.door, Lockable);
        if (lock) {
          lock.locked = false;
          lock.stuck = false;
        }
        // Opened as his own door use, so nobody reads the open door as tampering.
        ctx.bus.emit(DOOR_REQUEST, { npc: p.guard, door: p.door, tick: ctx.tick });
        pending.splice(i, 1);
      }
    },
  });
  return [];
}

function checkpointsOf(raw: unknown): Pick<LevelDef, "checkpoints"> {
  if (!isObj(raw)) return {};
  return { checkpoints: { enabled: raw.enabled === true, steps: strs(raw.steps) } };
}
