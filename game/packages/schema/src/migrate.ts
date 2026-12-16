export type FileKind = "map" | "level" | "campaign" | "recording" | "save" | "asset";

type Obj = Record<string, unknown>;

export interface MigrationStep {
  from: number;
  to: number;
  // Must return a new object and leave its input untouched.
  migrate(obj: Obj): Obj;
}

export interface KindSpec {
  // Old files may carry the version under another key; it only counts as schema version 1.
  legacyVersionKey?: string;
  steps: MigrationStep[];
}

export type MigrationTable = Record<FileKind, KindSpec>;

export class MigrationError extends Error {
  // `detail` is the message without the path, for callers that format "path: message" themselves.
  constructor(readonly path: string, readonly detail: string) {
    super(`${path}: ${detail}`);
    this.name = "MigrationError";
  }
}

// To add a version: append one step to the kind's list, bump nothing else. Latest is derived from the last step.
export const MIGRATIONS: MigrationTable = {
  map: {
    legacyVersionKey: "version",
    steps: [
      {
        // Maps were the only kind that said `version`; level and campaign already said `schemaVersion`.
        from: 1,
        to: 2,
        migrate(obj) {
          const { version: _legacy, ...rest } = obj;
          return { ...rest, schemaVersion: 2 };
        },
      },
      {
        // Tile walls become solid `blocks` unchanged; no edges are derived, because collapsing one-tile walls onto
        // grid lines would move rooms.
        from: 2,
        to: 3,
        migrate(obj) {
          if (!Array.isArray(obj.floors)) return { ...obj, schemaVersion: 3 };
          const floors = obj.floors.map((f: unknown) => {
            if (typeof f !== "object" || f === null || Array.isArray(f) || !("walls" in f)) return f;
            const { walls, ...rest } = f as Obj;
            return { ...rest, blocks: walls };
          });
          return { ...obj, schemaVersion: 3, floors };
        },
      },
    ],
  },
  level: { steps: [] },
  campaign: { steps: [] },
  recording: { steps: [] },
  save: { steps: [] },
  asset: { steps: [] },
};

export function latestVersion(kind: FileKind, table: MigrationTable = MIGRATIONS): number {
  const steps = table[kind].steps;
  return steps.length === 0 ? 1 : steps[steps.length - 1]!.to;
}

function readVersion(spec: KindSpec, obj: Obj): { key: string; value: unknown } {
  if ("schemaVersion" in obj) return { key: "schemaVersion", value: obj.schemaVersion };
  const legacy = spec.legacyVersionKey;
  if (legacy !== undefined && legacy in obj) return { key: legacy, value: obj[legacy] };
  return { key: "schemaVersion", value: undefined };
}

export function migrateToLatest(kind: FileKind, raw: unknown, table: MigrationTable = MIGRATIONS): Obj {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new MigrationError(kind, "must be an object");
  const spec = table[kind];
  const latest = latestVersion(kind, table);
  const { key, value } = readVersion(spec, raw as Obj);
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1)
    throw new MigrationError(key, `must be a positive integer schema version, got ${JSON.stringify(value)}`);
  if (key !== "schemaVersion" && value !== 1)
    throw new MigrationError(key, `legacy key only exists in schema version 1, got ${value}`);
  if (value > latest)
    throw new MigrationError(key, `${kind} schema version ${value} is newer than this build supports (latest ${latest}); update the game`);

  let cur = raw as Obj;
  let v = value;
  while (v < latest) {
    const step = spec.steps.find((s) => s.from === v);
    if (!step) throw new MigrationError(key, `no ${kind} migration from version ${v}`);
    cur = step.migrate(cur);
    v = step.to;
  }
  return cur;
}
