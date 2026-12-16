import { migrateToLatest, type FileKind } from "./migrate.js";

// Code-unit order, same in every locale and engine.
export const compareStrings = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

type Obj = Record<string, unknown>;

// Missing optional lists/objects that mean the same as an empty one; "*" walks every array element.
// Only add a default here when absent and default behave identically everywhere.
const DEFAULTS: Record<FileKind, Array<{ path: string[]; value: () => unknown }>> = {
  map: [
    { path: ["routes"], value: () => [] },
    { path: ["connectors"], value: () => [] },
    { path: ["connectors", "*", "tags"], value: () => [] },
    { path: ["connectors", "*", "oneWay"], value: () => false },
    { path: ["floors", "*", "zones"], value: () => [] },
    { path: ["floors", "*", "edges"], value: () => [] },
    { path: ["floors", "*", "edges", "*", "blocks"], value: () => "both" },
    { path: ["floors", "*", "entities"], value: () => [] },
    { path: ["floors", "*", "entities", "*", "overrides"], value: () => ({}) },
  ],
  level: [{ path: ["difficulty"], value: () => ({}) }],
  campaign: [{ path: ["chapters", "*", "unlock", "requiresLevels"], value: () => [] }],
  recording: [],
  save: [
    { path: ["unlockedGadgets"], value: () => [] },
    { path: ["loadout"], value: () => [] },
    { path: ["settings"], value: () => ({}) },
  ],
  asset: [
    { path: ["components"], value: () => ({}) },
    { path: ["actions"], value: () => [] },
    { path: ["tags"], value: () => [] },
    { path: ["actionsReplace"], value: () => false },
  ],
};

// Top-level keys left out of the hash. A recording hash pins the header (what is being replayed), not the bulk,
// so it stays cheap on long runs and does not move when startedAt metadata or later-added answers change.
const HASH_EXCLUDE: Partial<Record<FileKind, string[]>> = {
  recording: ["startedAt", "commands", "checkpoints", "final", "answers"],
};

function fill(node: unknown, path: string[], value: () => unknown): void {
  if (typeof node !== "object" || node === null) return;
  const [head, ...rest] = path;
  if (head === "*") {
    if (Array.isArray(node)) for (const el of node) fill(el, rest, value);
    return;
  }
  if (Array.isArray(node)) return;
  const o = node as Obj;
  if (rest.length === 0) {
    if (o[head!] === undefined) o[head!] = value();
  } else fill(o[head!], rest, value);
}

function clone(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(clone);
  if (typeof v !== "object" || v === null) return v;
  const out: Obj = {};
  for (const [k, x] of Object.entries(v as Obj)) if (x !== undefined) out[k] = clone(x);
  return out;
}

export function canonicalize(v: unknown): string {
  if (v === null || typeof v !== "object") {
    if (typeof v === "number" && !Number.isFinite(v)) throw new Error("non-finite number in content");
    // JSON.stringify prints -0 as 0, so the two hash alike.
    return JSON.stringify(v) ?? "null";
  }
  if (Array.isArray(v)) return `[${v.map(canonicalize).join(",")}]`;
  const o = v as Obj;
  const keys = Object.keys(o).filter((k) => o[k] !== undefined).sort(compareStrings);
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalize(o[k])}`).join(",")}}`;
}

function fnv32(s: string, seed: number): number {
  let h = seed;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// Same two-pass FNV as the core state hash: a change detector for pinning files, not cryptographic.
export function hashString(s: string): string {
  return fnv32(s, 0x811c9dc5).toString(16).padStart(8, "0") + fnv32(s, 0x9747b28c).toString(16).padStart(8, "0");
}

// Migrates first, so an old file and its upgraded form hash alike; the hash still moves when the latest schema version does.
export function contentHash(kind: FileKind, file: unknown): string {
  const migrated = migrateToLatest(kind, file);
  const copy = clone(migrated) as Obj;
  for (const k of HASH_EXCLUDE[kind] ?? []) delete copy[k];
  for (const d of DEFAULTS[kind]) fill(copy, d.path, d.value);
  return hashString(`${kind}:${canonicalize(copy)}`);
}
