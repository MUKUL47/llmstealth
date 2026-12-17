import { tileToUnits, type EntityId, type EventBus, type Scheduler, type World } from "@llmstealth/core";
import { Interactable, Light, Lockable, Transform } from "@llmstealth/gameplay-base";
import { Circuit, Fuse } from "@llmstealth/world-rules";
import { Brain, npcOrderPort } from "@llmstealth/npc";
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
  // Targets whose use is a hold (actions use_hold), e.g. a key objective you unlatch.
  holds?: Array<{ entity: string; ticks: number }>;
}

export type LevelResult = { ok: true; level: LevelDef } | { ok: false; errors: string[] };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const fill = (text: string, params: unknown) =>
  text.replace(/\{(\w+)\}/g, (m, k: string) => (isObj(params) && params[k] !== undefined ? String(params[k]) : m));

export function mergeLevel(src: LevelSources): LevelResult {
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

function wiringOf(design: Obj): Pick<LevelDef, "circuits" | "fuseBoxes" | "onObjective" | "props" | "holds"> {
  return {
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
      })),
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
export function wireLevel(session: { world: World; byName(name: string): EntityId | undefined; sched?: Scheduler }, level: LevelDef): string[] {
  const w = session.world;
  const errors: string[] = [];
  errors.push(...wireHooks(session, level));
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
  }
  return errors;
}

const TICK_RATE = 20;
const HEADINGS: Record<number, { x: number; y: number }> = { 0: { x: 1, y: 0 }, 90: { x: 0, y: 1 }, 180: { x: -1, y: 0 }, 270: { x: 0, y: -1 } };

// Hooks listen to missions' objective_done, so they only run where missions.basic is installed (the demo, soaks).
function wireHooks(session: { world: World; byName(name: string): EntityId | undefined; sched?: Scheduler }, level: LevelDef): string[] {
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
  // Release ticks of posted guards; a tiny system lets them go back to their routes.
  const releases: Array<{ guard: EntityId; at: number }> = [];
  // A post waits while its guard finishes what he is doing (closing a door, a glance) and lapses with its hold time.
  const queued: Array<{ guard: EntityId; x: number; y: number; face: { x: number; y: number }; seconds: number; until: number; hurry: boolean }> = [];
  bus.on("objective_done", (e) => {
    const id = (e.payload as { id?: string }).id;
    for (const h of hooks) {
      if (h.objective !== id) continue;
      if (h.do === "disable") {
        const it = w.get(session.byName(h.target)!, Interactable);
        if (it) it.enabled = false;
      } else {
        const g = session.byName(h.guard)!;
        const spot = h.options.length > 0 ? h.options[w.rng.stream("level.hooks").int(h.options.length)]! : h;
        const x = tileToUnits(spot.at.x + 0.5);
        const y = tileToUnits(spot.at.y + 0.5);
        const d = HEADINGS[spot.face] ?? HEADINGS[0]!;
        queued.push({ guard: g, x, y, face: { x: x + d.x * 256, y: y + d.y * 256 }, seconds: h.seconds, until: e.tick + h.seconds * TICK_RATE, hurry: h.hurry });
      }
    }
  });
  if (hooks.some((h) => h.do === "guard_post")) {
    session.sched.addSystem({
      id: `level.hooks.${level.id}`,
      phase: "react",
      run: (ctx) => {
        for (let i = queued.length - 1; i >= 0; i--) {
          const q = queued[i]!;
          // A radio call outranks a door check or a look round, not a chase or a lure he is answering.
          const st = ctx.world.isAlive(q.guard) ? ctx.world.get(q.guard, Brain)?.state : undefined;
          if (ctx.tick >= q.until) queued.splice(i, 1);
          else if ((st === "patrol" || st === "return" || st === "search" || st === "curious") && npcOrderPort.assign(ctx.world, q.guard, { kind: "post", x: q.x, y: q.y, face: q.face, hurry: q.hurry }, ctx.tick)) {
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
  }
  return errors;
}

const DOOR_REQUEST = "door_request";

function wireProps(session: { world: World; byName(name: string): EntityId | undefined; sched?: Scheduler }, level: LevelDef): string[] {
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
