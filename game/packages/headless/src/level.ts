import type { EntityId, World } from "@llmstealth/core";
import { Interactable, Light } from "@llmstealth/gameplay-base";
import { Circuit, Fuse } from "@llmstealth/world-rules";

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
}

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
        circuits: [],
        fuseBoxes: [],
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
        })),
    },
  };
}

// Adds what the map format cannot carry yet: circuit membership and fuse boxes (a stand-in prop gets the fuse). Call
// after the session spawned and before the first step. Returns errors for names the map does not have.
export function wireLevel(session: { world: World; byName(name: string): EntityId | undefined }, level: LevelDef): string[] {
  const w = session.world;
  const errors: string[] = [];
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
    w.add(e, Fuse, { circuit: f.circuit, powered: true, also: f.also.join(","), autoRestoreTicks: f.autoRestoreTicks, ...(first !== undefined ? { checkFirst: first } : {}) });
    const it = w.get(e, Interactable);
    if (it) it.actions = [...f.interactable];
    else w.add(e, Interactable, { actions: [...f.interactable] });
  }
  return errors;
}
