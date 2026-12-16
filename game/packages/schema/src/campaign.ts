import { migrateToLatest, MigrationError } from "./migrate.js";
export interface ChapterData {
  id: string;
  title: string;
  levels: string[];
  unlock: { requiresStars?: number; requiresLevels?: string[] };
}

export interface CampaignData {
  schemaVersion: 1;
  id: string;
  chapters: ChapterData[];
}

export interface CampaignContext {
  // Resolves a level id against whatever the loader knows; without it only shape and uniqueness are checked.
  levelExists?: (levelId: string) => boolean;
}

export type CampaignResult =
  | { ok: true; campaign: CampaignData; warnings: string[] }
  | { ok: false; errors: string[]; warnings: string[] };

export class CampaignError extends Error {
  constructor(readonly problems: string[]) {
    super(`invalid campaign:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    this.name = "CampaignError";
  }
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isId = (v: unknown): v is string => typeof v === "string" && v !== "" && !/\s/.test(v);

export function validateCampaign(raw: unknown, ctx: CampaignContext = {}): CampaignResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const err = (path: string, msg: string) => errors.push(`${path}: ${msg}`);
  const warn = (path: string, msg: string) => warnings.push(`${path}: ${msg}`);

  if (!isObj(raw)) return { ok: false, errors: ["campaign: must be an object"], warnings };
  let input: Record<string, unknown> = raw;
  try {
    input = migrateToLatest("campaign", raw);
  } catch (e) {
    if (!(e instanceof MigrationError)) throw e;
    err(e.path, e.detail);
  }
  if (!isId(input.id)) err("id", "must be a non-empty string without spaces");

  if (!Array.isArray(input.chapters) || input.chapters.length === 0) {
    err("chapters", "must be a non-empty array");
  } else {
    const chapterIds = new Map<string, string>();
    const levelOwner = new Map<string, string>();
    input.chapters.forEach((c: unknown, ci) => {
      const cp = `chapters[${ci}]`;
      if (!isObj(c)) return err(cp, "must be an object");

      if (!isId(c.id)) err(`${cp}.id`, "must be a non-empty string without spaces");
      else if (chapterIds.has(c.id)) err(`${cp}.id`, `duplicate chapter id "${c.id}" (first used at ${chapterIds.get(c.id)})`);
      else chapterIds.set(c.id, `${cp}.id`);
      if (typeof c.title !== "string" || c.title === "") err(`${cp}.title`, "must be a non-empty string");

      if (!Array.isArray(c.levels) || c.levels.length === 0) err(`${cp}.levels`, "must be a non-empty array of level ids");
      else
        c.levels.forEach((l: unknown, li) => {
          const lp = `${cp}.levels[${li}]`;
          if (!isId(l)) return err(lp, "must be a level id string without spaces");
          if (levelOwner.has(l)) err(lp, `duplicate level id "${l}" (first used at ${levelOwner.get(l)})`);
          else levelOwner.set(l, lp);
          if (ctx.levelExists && !ctx.levelExists(l)) err(lp, `level "${l}" does not resolve`);
        });

      const up = `${cp}.unlock`;
      if (!isObj(c.unlock)) return err(up, "must be an object (use {} for always open)");
      for (const k of Object.keys(c.unlock))
        if (k !== "requiresStars" && k !== "requiresLevels") err(`${up}.${k}`, "unknown key (allowed: requiresStars, requiresLevels)");
      const { requiresStars: rs, requiresLevels: rl } = c.unlock;
      if (rs !== undefined && (typeof rs !== "number" || !Number.isInteger(rs) || rs < 0))
        err(`${up}.requiresStars`, `must be a non-negative integer, got ${JSON.stringify(rs)}`);
      if (rl !== undefined) {
        if (!Array.isArray(rl) || rl.some((x) => !isId(x))) err(`${up}.requiresLevels`, "must be an array of level ids");
        else
          // Only levels of earlier chapters, so an unlock chain can never loop back on itself.
          rl.forEach((l: string, i) => {
            if (!levelOwner.has(l) || levelOwner.get(l)!.startsWith(`${cp}.`))
              err(`${up}.requiresLevels[${i}]`, `level "${l}" is not in an earlier chapter`);
          });
      }
      if (ci === 0 && (rs || (Array.isArray(rl) && rl.length > 0))) warn(up, "the first chapter has unlock requirements, so it can never start");
    });
  }

  return errors.length > 0
    ? { ok: false, errors, warnings }
    : { ok: true, campaign: input as unknown as CampaignData, warnings };
}

export function parseCampaign(input: unknown, ctx?: CampaignContext): CampaignData {
  const r = validateCampaign(input, ctx);
  if (!r.ok) throw new CampaignError(r.errors);
  return r.campaign;
}
