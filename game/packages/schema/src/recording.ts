import { migrateToLatest, MigrationError } from "./migrate.js";
import type { Difficulty } from "./level.js";

export interface RecordedCommand {
  tick: number;
  cmd: string;
  args?: unknown;
}

export interface RecordingCheckpoint {
  tick: number;
  stateHash: string;
}

export interface RecordingFinal {
  tick: number;
  stateHash: string;
  outcome: string;
  stars: string[];
}

// Reserved for LLM replies in later layers; validated for shape, never produced or consumed yet.
export interface RecordedAnswer {
  tick: number;
  requestId: string;
  text: string;
}

export interface RecordingData {
  schemaVersion: 1;
  kind: "recording";
  engineVersion: string;
  map: { id: string; contentHash: string };
  level: { id: string; contentHash: string };
  seed: number;
  tickRate: number;
  difficulty: Difficulty;
  // Wall-clock metadata: excluded from contentHash, never read by the simulation.
  startedAt?: string;
  commands: RecordedCommand[];
  checkpoints?: RecordingCheckpoint[];
  final?: RecordingFinal;
  answers?: RecordedAnswer[];
}

export type RecordingResult =
  | { ok: true; recording: RecordingData; warnings: string[] }
  | { ok: false; errors: string[]; warnings: string[] };

export class RecordingError extends Error {
  constructor(readonly problems: string[]) {
    super(`invalid recording:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    this.name = "RecordingError";
  }
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isId = (v: unknown): v is string => typeof v === "string" && v !== "" && !/\s/.test(v);
const isTick = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;
const isHash = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{16}$/.test(v);

const MAX_ARGS_DEPTH = 16;

// Returns the path of the first value that would not survive a JSON round trip, or undefined.
function jsonUnsafe(v: unknown, path: string, depth = 0): string | undefined {
  if (v === null || typeof v === "string" || typeof v === "boolean") return undefined;
  if (typeof v === "number") return Number.isFinite(v) ? undefined : path;
  if (depth >= MAX_ARGS_DEPTH) return path;
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) {
      const bad = jsonUnsafe(v[i], `${path}[${i}]`, depth + 1);
      if (bad) return bad;
    }
    return undefined;
  }
  if (isObj(v) && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null)) {
    for (const [k, x] of Object.entries(v)) {
      const bad = jsonUnsafe(x, `${path}.${k}`, depth + 1);
      if (bad) return bad;
    }
    return undefined;
  }
  return path;
}

const DIFFICULTIES = ["easy", "normal", "hard"];

export function validateRecording(raw: unknown): RecordingResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const err = (path: string, msg: string) => errors.push(`${path}: ${msg}`);

  if (!isObj(raw)) return { ok: false, errors: ["recording: must be an object"], warnings };
  let input: Record<string, unknown> = raw;
  try {
    input = migrateToLatest("recording", raw);
  } catch (e) {
    if (!(e instanceof MigrationError)) throw e;
    err(e.path, e.detail);
  }
  if (input.kind !== "recording") err("kind", `must be "recording", got ${JSON.stringify(input.kind)}`);
  if (typeof input.engineVersion !== "string" || input.engineVersion === "") err("engineVersion", "must be a non-empty string");
  for (const k of ["map", "level"] as const) {
    const ref = input[k];
    if (!isObj(ref)) err(k, "must be { id, contentHash }");
    else {
      if (!isId(ref.id)) err(`${k}.id`, "must be a non-empty string without spaces");
      if (!isHash(ref.contentHash)) err(`${k}.contentHash`, "must be 16 lowercase hex characters");
    }
  }
  if (typeof input.seed !== "number" || !Number.isInteger(input.seed)) err("seed", "must be an integer");
  if (typeof input.tickRate !== "number" || !Number.isInteger(input.tickRate) || input.tickRate < 1)
    err("tickRate", "must be a positive integer");
  if (typeof input.difficulty !== "string" || !DIFFICULTIES.includes(input.difficulty))
    err("difficulty", `must be one of ${DIFFICULTIES.join(", ")}`);
  if (input.startedAt !== undefined && (typeof input.startedAt !== "string" || Number.isNaN(Date.parse(input.startedAt))))
    err("startedAt", "must be an ISO date string when given");

  // Ticks must not go backwards, otherwise replay order would depend on sorting rules.
  const checkTicks = (list: unknown, path: string, strict: boolean, each: (e: Record<string, unknown>, p: string) => void) => {
    if (!Array.isArray(list)) return err(path, "must be an array");
    let prev = -1;
    list.forEach((e: unknown, i) => {
      const ep = `${path}[${i}]`;
      if (!isObj(e)) return err(ep, "must be an object");
      if (!isTick(e.tick)) err(`${ep}.tick`, "must be a non-negative integer");
      else {
        if (e.tick < prev || (strict && e.tick === prev))
          err(`${ep}.tick`, `${strict ? "must increase" : "must not go backwards"}: ${e.tick} after ${prev}`);
        prev = e.tick;
      }
      each(e, ep);
    });
  };

  checkTicks(input.commands, "commands", false, (c, p) => {
    if (typeof c.cmd !== "string" || c.cmd === "") err(`${p}.cmd`, "must be a non-empty string");
    if (c.args !== undefined) {
      const bad = jsonUnsafe(c.args, `${p}.args`);
      if (bad) err(bad, "args must be JSON-safe (null, boolean, finite number, string, array, plain object)");
    }
  });
  if (input.checkpoints !== undefined)
    checkTicks(input.checkpoints, "checkpoints", true, (c, p) => {
      if (!isHash(c.stateHash)) err(`${p}.stateHash`, "must be 16 lowercase hex characters");
    });
  if (input.answers !== undefined)
    checkTicks(input.answers, "answers", false, (a, p) => {
      if (!isId(a.requestId)) err(`${p}.requestId`, "must be a non-empty string without spaces");
      if (typeof a.text !== "string") err(`${p}.text`, "must be a string");
    });

  const fin = input.final;
  if (fin !== undefined) {
    if (!isObj(fin)) err("final", "must be { tick, stateHash, outcome, stars }");
    else {
      if (!isTick(fin.tick)) err("final.tick", "must be a non-negative integer");
      if (!isHash(fin.stateHash)) err("final.stateHash", "must be 16 lowercase hex characters");
      if (typeof fin.outcome !== "string" || fin.outcome === "") err("final.outcome", "must be a non-empty string");
      if (!Array.isArray(fin.stars) || fin.stars.some((s) => !isId(s))) err("final.stars", "must be an array of star ids");
      else if (new Set(fin.stars).size !== fin.stars.length) err("final.stars", "must not repeat a star id");
      if (isTick(fin.tick)) {
        for (const k of ["commands", "checkpoints", "answers"] as const) {
          const list = input[k];
          if (!Array.isArray(list)) continue;
          list.forEach((e: unknown, i) => {
            if (isObj(e) && isTick(e.tick) && e.tick > (fin.tick as number))
              err(`${k}[${i}].tick`, `${e.tick} is after final.tick ${fin.tick}`);
          });
        }
      }
    }
  }

  return errors.length > 0
    ? { ok: false, errors, warnings }
    : { ok: true, recording: input as unknown as RecordingData, warnings };
}

export function parseRecording(input: unknown): RecordingData {
  const r = validateRecording(input);
  if (!r.ok) throw new RecordingError(r.errors);
  return r.recording;
}
