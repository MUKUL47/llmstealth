import { migrateToLatest, MigrationError } from "./migrate.js";
import type { MapData } from "./map.js";
import { checkObjectives, type ObjectiveData } from "./objectives.js";
import { buildMapIndex, checkParams, type ParamTable } from "./params.js";

export type StarKind = "ghost" | "nonLethal" | "time" | "noAlarm" | "allOptional";

export interface StarData {
  id: string;
  kind: StarKind;
  params: Record<string, unknown>;
}

export type Difficulty = "easy" | "normal" | "hard";

export interface LevelData {
  schemaVersion: 1;
  id: string;
  title: string;
  // Map id (file name without extension), resolved by the loader; a map can serve several levels.
  map: string;
  objectives: ObjectiveData[];
  parTimeSeconds: number;
  stars: StarData[];
  issuedGadgets: string[];
  unlocks: string[];
  // Flat dotted-key overrides per mode, same shape as entity overrides.
  difficulty?: Partial<Record<Difficulty, Record<string, string | number | boolean>>>;
}

export const STAR_KINDS: ParamTable = {
  ghost: {},
  nonLethal: {},
  time: { seconds: { kind: "int", min: 1 } },
  noAlarm: {},
  allOptional: {},
  // No spot and no civilian witness.
  unseen: {},
};

export interface LevelContext {
  // Without the map, only the shape is checked; with it, entity, zone and floor refs are too.
  map?: MapData;
  // Without it, gadget ids are only checked for shape.
  gadgetLookup?: (gadgetId: string) => boolean;
}

export type LevelResult =
  | { ok: true; level: LevelData; warnings: string[] }
  | { ok: false; errors: string[]; warnings: string[] };

export class LevelError extends Error {
  constructor(readonly problems: string[]) {
    super(`invalid level:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    this.name = "LevelError";
  }
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isId = (v: unknown): v is string => typeof v === "string" && v !== "" && !/\s/.test(v);

const DIFFICULTIES = ["easy", "normal", "hard"];
const OVERRIDE_KEY = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)+$/;

export function validateLevel(raw: unknown, ctx: LevelContext = {}): LevelResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const err = (path: string, msg: string) => errors.push(`${path}: ${msg}`);
  const warn = (path: string, msg: string) => warnings.push(`${path}: ${msg}`);

  if (!isObj(raw)) return { ok: false, errors: ["level: must be an object"], warnings };

  let input: Record<string, unknown> = raw;
  try {
    input = migrateToLatest("level", raw);
  } catch (e) {
    if (!(e instanceof MigrationError)) throw e;
    err(e.path, e.detail);
  }
  if (!isId(input.id)) err("id", "must be a non-empty string without spaces");
  if (typeof input.title !== "string" || input.title === "") err("title", "must be a non-empty string");
  if (!isId(input.map)) err("map", "must be a map id string without spaces");
  if (typeof input.parTimeSeconds !== "number" || !Number.isInteger(input.parTimeSeconds) || input.parTimeSeconds < 1)
    err("parTimeSeconds", `must be a positive integer, got ${JSON.stringify(input.parTimeSeconds)}`);

  const index = ctx.map ? buildMapIndex(ctx.map) : undefined;
  checkObjectives(input.objectives, "objectives", err, warn, index);

  if (!Array.isArray(input.stars)) err("stars", "must be an array");
  else {
    const seen = new Set<string>();
    input.stars.forEach((s: unknown, i) => {
      const sp = `stars[${i}]`;
      if (!isObj(s)) return err(sp, "must be an object");
      if (!isId(s.id)) err(`${sp}.id`, "must be a non-empty string without spaces");
      else if (seen.has(s.id)) err(`${sp}.id`, `duplicate star id "${s.id}"`);
      else seen.add(s.id);
      if (typeof s.kind !== "string" || !(s.kind in STAR_KINDS))
        err(`${sp}.kind`, `unknown star kind ${JSON.stringify(s.kind)} (known: ${Object.keys(STAR_KINDS).join(", ")})`);
      else checkParams(s.params, `${sp}.params`, STAR_KINDS[s.kind]!, err);
    });
    if (input.stars.length > 3) warn("stars", `${input.stars.length} stars given; a level shows at most 3`);
  }

  for (const key of ["issuedGadgets", "unlocks"] as const) {
    const v = input[key];
    if (!Array.isArray(v) || v.some((x) => !isId(x))) err(key, "must be an array of ids without spaces");
    else {
      if (new Set(v).size !== v.length) err(key, "has duplicate ids");
      if (key === "issuedGadgets" && ctx.gadgetLookup)
        v.forEach((g: string, i) => {
          if (!ctx.gadgetLookup!(g)) err(`${key}[${i}]`, `unknown gadget "${g}"`);
        });
    }
  }

  if (input.difficulty !== undefined) {
    if (!isObj(input.difficulty)) err("difficulty", "must be an object keyed by easy, normal or hard");
    else
      for (const [mode, ov] of Object.entries(input.difficulty)) {
        const dp = `difficulty.${mode}`;
        if (!DIFFICULTIES.includes(mode)) err(dp, `unknown mode (allowed: ${DIFFICULTIES.join(", ")})`);
        else if (!isObj(ov)) err(dp, "must be an object of dotted keys");
        else
          for (const [k, v] of Object.entries(ov)) {
            if (!OVERRIDE_KEY.test(k)) err(`${dp}["${k}"]`, 'key must be dotted like "component.field"');
            if (!(typeof v === "string" || typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v))))
              err(`${dp}["${k}"]`, "value must be a string, finite number or boolean");
          }
      }
  }

  return errors.length > 0 ? { ok: false, errors, warnings } : { ok: true, level: input as unknown as LevelData, warnings };
}

export function parseLevel(input: unknown, ctx?: LevelContext): LevelData {
  const r = validateLevel(input, ctx);
  if (!r.ok) throw new LevelError(r.errors);
  return r.level;
}
