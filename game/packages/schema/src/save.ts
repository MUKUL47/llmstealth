import { migrateToLatest, MigrationError } from "./migrate.js";
import type { Difficulty } from "./level.js";

export interface LevelProgress {
  bestStars: string[];
  bestScore: number;
  bestTimeTicks: number;
  completedAt?: string;
}

export interface SaveSettings {
  audio?: Record<string, number>;
  glow?: number;
  inputMode?: string;
  difficulty?: Difficulty;
  language?: string;
  // Keys this build does not know are kept as they are (see validateSave).
  [extra: string]: unknown;
}

// One profile per file; several profiles later means a migration that wraps this object, not a second shape now.
export interface SaveData {
  schemaVersion: 1;
  kind: "save";
  campaignProgress: { campaignId: string; levels: Record<string, LevelProgress> };
  unlockedGadgets: string[];
  loadout: string[];
  settings: SaveSettings;
}

export type SaveResult =
  | { ok: true; save: SaveData; warnings: string[] }
  | { ok: false; errors: string[]; warnings: string[] };

export class SaveError extends Error {
  constructor(readonly problems: string[]) {
    super(`invalid save:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    this.name = "SaveError";
  }
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isId = (v: unknown): v is string => typeof v === "string" && v !== "" && !/\s/.test(v);
const isNonNegInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;
const isUnit = (v: unknown): v is number => typeof v === "number" && v >= 0 && v <= 1;

const KNOWN_SETTINGS = ["audio", "glow", "inputMode", "difficulty", "language"];
const INPUT_MODES = ["keyboard", "gamepad", "touch"];
const DIFFICULTIES = ["easy", "normal", "hard"];

export function validateSave(raw: unknown): SaveResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const err = (path: string, msg: string) => errors.push(`${path}: ${msg}`);
  const warn = (path: string, msg: string) => warnings.push(`${path}: ${msg}`);

  if (!isObj(raw)) return { ok: false, errors: ["save: must be an object"], warnings };
  let input: Record<string, unknown> = raw;
  try {
    input = migrateToLatest("save", raw);
  } catch (e) {
    if (!(e instanceof MigrationError)) throw e;
    err(e.path, e.detail);
  }
  if (input.kind !== "save") err("kind", `must be "save", got ${JSON.stringify(input.kind)}`);

  const cp = input.campaignProgress;
  if (!isObj(cp)) err("campaignProgress", "must be { campaignId, levels }");
  else {
    if (!isId(cp.campaignId)) err("campaignProgress.campaignId", "must be a non-empty string without spaces");
    if (!isObj(cp.levels)) err("campaignProgress.levels", "must be an object keyed by level id");
    else
      for (const [id, p] of Object.entries(cp.levels)) {
        const lp = `campaignProgress.levels.${id}`;
        if (!isId(id)) err(lp, "level id must be a non-empty string without spaces");
        if (!isObj(p)) {
          err(lp, "must be an object");
          continue;
        }
        if (!Array.isArray(p.bestStars) || p.bestStars.some((s) => !isId(s))) err(`${lp}.bestStars`, "must be an array of star ids");
        if (!isNonNegInt(p.bestScore)) err(`${lp}.bestScore`, "must be a non-negative integer");
        if (typeof p.bestTimeTicks !== "number" || !Number.isInteger(p.bestTimeTicks) || p.bestTimeTicks < 1)
          err(`${lp}.bestTimeTicks`, "must be a positive integer");
        if (p.completedAt !== undefined && (typeof p.completedAt !== "string" || Number.isNaN(Date.parse(p.completedAt))))
          err(`${lp}.completedAt`, "must be an ISO date string when given");
      }
  }

  const idList = (v: unknown, path: string): v is string[] => {
    if (!Array.isArray(v) || v.some((x) => !isId(x))) {
      err(path, "must be an array of gadget ids");
      return false;
    }
    if (new Set(v).size !== v.length) err(path, "must not repeat an id");
    return true;
  };
  const unlockedOk = idList(input.unlockedGadgets, "unlockedGadgets");
  if (idList(input.loadout, "loadout") && unlockedOk)
    (input.loadout as string[]).forEach((g, i) => {
      if (!(input.unlockedGadgets as string[]).includes(g)) warn(`loadout[${i}]`, `"${g}" is not in unlockedGadgets`);
    });

  const s = input.settings;
  if (!isObj(s)) err("settings", "must be an object");
  else {
    if (s.audio !== undefined) {
      if (!isObj(s.audio)) err("settings.audio", "must be an object of bus name to volume 0..1");
      else
        for (const [bus, vol] of Object.entries(s.audio))
          if (!isUnit(vol)) err(`settings.audio.${bus}`, `must be a number from 0 to 1, got ${JSON.stringify(vol)}`);
    }
    if (s.glow !== undefined && !isUnit(s.glow)) err("settings.glow", `must be a number from 0 to 1, got ${JSON.stringify(s.glow)}`);
    if (s.inputMode !== undefined && (typeof s.inputMode !== "string" || !INPUT_MODES.includes(s.inputMode)))
      err("settings.inputMode", `must be one of ${INPUT_MODES.join(", ")}`);
    if (s.difficulty !== undefined && (typeof s.difficulty !== "string" || !DIFFICULTIES.includes(s.difficulty)))
      err("settings.difficulty", `must be one of ${DIFFICULTIES.join(", ")}`);
    if (s.language !== undefined && (typeof s.language !== "string" || !/^[a-z]{2,3}(-[A-Za-z0-9]+)*$/.test(s.language)))
      err("settings.language", "must be a language tag such as en or pt-BR");
    // Unknown keys are kept, not rejected: a save written by a newer minor build or a mod must not lose settings on load.
    for (const k of Object.keys(s)) if (!KNOWN_SETTINGS.includes(k)) warn(`settings.${k}`, "unknown setting, kept as is");
  }

  return errors.length > 0
    ? { ok: false, errors, warnings }
    : { ok: true, save: input as unknown as SaveData, warnings };
}

export function parseSave(input: unknown): SaveData {
  const r = validateSave(input);
  if (!r.ok) throw new SaveError(r.errors);
  return r.save;
}
