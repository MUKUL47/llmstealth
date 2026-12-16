import { MigrationError, migrateToLatest } from "./migrate.js";
import { compareStrings, hashString, contentHash } from "./hash.js";
import type { AssetLookup } from "./entities.js";

type Obj = Record<string, unknown>;

export const ASSET_CATEGORIES = ["structure", "prop", "device", "item", "character"] as const;

export interface AssetVisual {
  tint?: string;
  ambient?: number;
}

export interface AssetArt {
  sprite?: string;
  visual?: AssetVisual;
}

export const PARAM_TYPES = ["number", "string", "bool", "entityRef", "enum"] as const;
export const SNAP_MODES = ["tile", "edge"] as const;
export type ParamType = (typeof PARAM_TYPES)[number];

export interface EditorParam {
  // "component.field", one of the asset's overridable flat fields.
  key: string;
  label: string;
  type: ParamType;
  default?: string | number | boolean;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
  // entityRef only: which entities the picker offers.
  target?: { tag?: string; assetPrefix?: string };
}

export interface EditorDef {
  palette?: { group?: string; order?: number; icon?: string };
  footprint?: { w: number; h: number };
  rotatable?: boolean;
  snap?: (typeof SNAP_MODES)[number];
  placeable?: boolean;
  params?: EditorParam[];
}

export interface ResolvedEditor {
  // Absent when neither the asset nor a parent gives a palette: the asset is not listed in the palette.
  palette?: { group: string; order?: number; icon?: string };
  footprint: { w: number; h: number };
  rotatable: boolean;
  snap: (typeof SNAP_MODES)[number];
  placeable: boolean;
  params: EditorParam[];
}

// What the schema needs to know about a component field to cross-check a param; core's overrideFieldFor fits.
export type FieldInfo = { kind: string; enum?: readonly string[]; min?: number; max?: number; int?: boolean };
export type FieldLookup = (key: string) => FieldInfo | { error: string };

export interface AssetDef {
  schemaVersion: number;
  id: string;
  label?: string;
  category?: (typeof ASSET_CATEGORIES)[number];
  extends?: string;
  // componentId -> values that differ from the component's defaults.
  components: Record<string, Record<string, unknown>>;
  actions?: string[];
  actionsReplace?: boolean;
  tags?: string[];
  art?: AssetArt;
  editor?: EditorDef;
}

// Returns errors as "componentId.field: message" (paths relative to `components`); empty when the values are valid.
export type ComponentCheck = (componentId: string, diff: unknown) => string[];

export interface ResolvedAsset {
  id: string;
  file: string;
  hash: string;
  label: string;
  category?: AssetDef["category"];
  // Ancestors from the direct parent to the root.
  chain: string[];
  components: Record<string, Record<string, unknown>>;
  actions: string[];
  tags: string[];
  art: AssetArt;
  editor: ResolvedEditor;
}

export interface AssetRegistry {
  get(id: string): ResolvedAsset | undefined;
  has(id: string): boolean;
  // Sorted, so iteration order never depends on file order.
  ids(): string[];
  size: number;
  // Shape for core's assetLookupFor.
  componentMap(): Map<string, string[]>;
  hash(): string;
  // Assets with editor.placeable false: they exist to be extended, not placed.
  abstractIds(): ReadonlySet<string>;
}

export type AssetLoadResult = { ok: true; registry: AssetRegistry } | { ok: false; errors: string[] };

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

const ASSET_ID = /^[a-z][a-z0-9_-]*(\.[a-z0-9][a-z0-9_-]*)*$/;
const COMPONENT_ID = /^[a-z][A-Za-z0-9_]*$/;
const NAME = /^\S+$/;
const TINT = /^#[0-9a-fA-F]{6}$/;
const KEYS = ["schemaVersion", "id", "label", "category", "extends", "components", "actions", "actionsReplace", "tags", "art", "editor"];

const show = (v: unknown) => JSON.stringify(v) ?? typeof v;
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);
const PARAM_KEY = /^[a-z][A-Za-z0-9_]*\.[A-Za-z_][A-Za-z0-9_]*$/;
const MAX_FOOTPRINT = 32;

function checkNames(v: unknown, path: string, err: (p: string, m: string) => void): void {
  if (!Array.isArray(v)) return err(path, "must be an array of strings");
  const seen = new Set<string>();
  v.forEach((x, i) => {
    if (typeof x !== "string" || !NAME.test(x)) return err(`${path}[${i}]`, `must be a non-empty string without spaces, got ${show(x)}`);
    if (seen.has(x)) err(`${path}[${i}]`, `duplicate ${show(x)}`);
    seen.add(x);
  });
}

function onlyKeys(o: Obj, allowed: readonly string[], path: string, err: (p: string, m: string) => void): void {
  for (const k of Object.keys(o)) if (!allowed.includes(k)) err(`${path}.${k}`, "unknown field");
}

function checkParam(p: unknown, path: string, err: (p: string, m: string) => void): void {
  if (!isObj(p)) return err(path, "must be an object");
  onlyKeys(p, ["key", "label", "type", "default", "min", "max", "step", "options", "target"], path, err);
  if (typeof p.key !== "string" || !PARAM_KEY.test(p.key)) err(`${path}.key`, `must be "component.field", got ${show(p.key)}`);
  if (typeof p.label !== "string" || p.label.trim() === "") err(`${path}.label`, "must be a non-empty string");
  const type = p.type;
  if (!(PARAM_TYPES as readonly unknown[]).includes(type)) return err(`${path}.type`, `must be one of ${PARAM_TYPES.join(", ")}, got ${show(type)}`);

  const only = (fields: string[], t: ParamType) => {
    for (const f of fields) if (p[f] !== undefined && type !== t) err(`${path}.${f}`, `only applies to type "${t}", not "${type as string}"`);
  };
  only(["min", "max", "step"], "number");
  only(["options"], "enum");
  only(["target"], "entityRef");

  if (type === "number") {
    for (const f of ["min", "max"]) if (p[f] !== undefined && (typeof p[f] !== "number" || !Number.isFinite(p[f]))) err(`${path}.${f}`, `must be a finite number, got ${show(p[f])}`);
    if (p.step !== undefined && (typeof p.step !== "number" || !(p.step > 0) || !Number.isFinite(p.step))) err(`${path}.step`, `must be a number greater than 0, got ${show(p.step)}`);
    if (typeof p.min === "number" && typeof p.max === "number" && p.min > p.max) err(`${path}.min`, `is greater than max (${p.max})`);
    if (p.default !== undefined) {
      if (typeof p.default !== "number" || !Number.isFinite(p.default)) err(`${path}.default`, `must be a finite number, got ${show(p.default)}`);
      else if (typeof p.min === "number" && p.default < p.min) err(`${path}.default`, `must be >= min ${p.min}, got ${p.default}`);
      else if (typeof p.max === "number" && p.default > p.max) err(`${path}.default`, `must be <= max ${p.max}, got ${p.default}`);
    }
  } else if (type === "bool") {
    if (p.default !== undefined && typeof p.default !== "boolean") err(`${path}.default`, `must be a boolean, got ${show(p.default)}`);
  } else if (type === "string") {
    if (p.default !== undefined && typeof p.default !== "string") err(`${path}.default`, `must be a string, got ${show(p.default)}`);
  } else if (type === "enum") {
    const opts = p.options;
    if (!Array.isArray(opts) || opts.length === 0) err(`${path}.options`, "is required and must be a non-empty array of strings");
    else {
      checkNames(opts, `${path}.options`, err);
      if (p.default !== undefined && !opts.includes(p.default)) err(`${path}.default`, `must be one of the options, got ${show(p.default)}`);
    }
    if (p.default !== undefined && typeof p.default !== "string") err(`${path}.default`, `must be a string, got ${show(p.default)}`);
  } else if (type === "entityRef") {
    if (p.default !== undefined) err(`${path}.default`, "an entityRef param cannot have a default (map entity ids are per map)");
    if (p.target !== undefined) {
      const t = p.target;
      if (!isObj(t)) err(`${path}.target`, "must be an object like { tag } or { assetPrefix }");
      else {
        onlyKeys(t, ["tag", "assetPrefix"], `${path}.target`, err);
        if (t.tag === undefined && t.assetPrefix === undefined) err(`${path}.target`, 'needs "tag" or "assetPrefix"');
        for (const f of ["tag", "assetPrefix"]) if (t[f] !== undefined && (typeof t[f] !== "string" || !NAME.test(t[f] as string))) err(`${path}.target.${f}`, `must be a non-empty string without spaces, got ${show(t[f])}`);
      }
    }
  }
}

function checkEditor(e: unknown, err: (p: string, m: string) => void): void {
  if (!isObj(e)) return err("editor", "must be an object");
  onlyKeys(e, ["palette", "footprint", "rotatable", "snap", "placeable", "params"], "editor", err);
  if (e.palette !== undefined) {
    const p = e.palette;
    if (!isObj(p)) err("editor.palette", 'must be an object like { group: "Furniture" }');
    else {
      onlyKeys(p, ["group", "order", "icon"], "editor.palette", err);
      if (p.group !== undefined && (typeof p.group !== "string" || p.group.trim() === "")) err("editor.palette.group", `must be a non-empty string, got ${show(p.group)}`);
      if (p.order !== undefined && !isInt(p.order)) err("editor.palette.order", `must be an integer, got ${show(p.order)}`);
      if (p.icon !== undefined && (typeof p.icon !== "string" || !NAME.test(p.icon))) err("editor.palette.icon", `must be an art icon id without spaces, got ${show(p.icon)}`);
    }
  }
  if (e.footprint !== undefined) {
    const f = e.footprint;
    if (!isObj(f)) err("editor.footprint", "must be { w, h } in tiles");
    else {
      onlyKeys(f, ["w", "h"], "editor.footprint", err);
      for (const k of ["w", "h"]) if (!isInt(f[k]) || (f[k] as number) < 1 || (f[k] as number) > MAX_FOOTPRINT) err(`editor.footprint.${k}`, `must be an integer from 1 to ${MAX_FOOTPRINT}, got ${show(f[k])}`);
    }
  }
  for (const k of ["rotatable", "placeable"]) if (e[k] !== undefined && typeof e[k] !== "boolean") err(`editor.${k}`, `must be a boolean, got ${show(e[k])}`);
  if (e.snap !== undefined && !(SNAP_MODES as readonly unknown[]).includes(e.snap)) err("editor.snap", `must be one of ${SNAP_MODES.join(", ")}, got ${show(e.snap)}`);
  if (e.params !== undefined) {
    if (!Array.isArray(e.params)) return err("editor.params", "must be an array");
    const seen = new Set<string>();
    e.params.forEach((p, i) => {
      checkParam(p, `editor.params[${i}]`, err);
      const k = isObj(p) ? p.key : undefined;
      if (typeof k === "string") {
        if (seen.has(k)) err(`editor.params[${i}].key`, `duplicate param ${show(k)}`);
        seen.add(k);
      }
    });
  }
}

// Params are checked against the asset's merged components, so a key the asset could never accept as a map
// override, or a type the field cannot hold, is a file error here and not a surprise in the editor.
function checkParamFields(params: readonly EditorParam[], components: ResolvedAsset["components"], fields: FieldLookup, err: (p: string, m: string) => void): void {
  params.forEach((p, i) => {
    const path = `editor.params[${i}]`;
    const cid = p.key.slice(0, p.key.indexOf("."));
    if (cid === "transform") return err(`${path}.key`, `${show(p.key)}: transform is set from "at" and "rot" and cannot be a param`);
    if (!(cid in components)) return err(`${path}.key`, `${show(p.key)}: asset has no component "${cid}"`);
    const f = fields(p.key);
    if ("error" in f) return err(`${path}.key`, `${show(p.key)}: ${f.error}`);
    const want: Record<ParamType, string> = { number: "number", string: "string", bool: "bool", entityRef: "entityRef", enum: "string" };
    if (f.kind !== want[p.type]) return err(`${path}.type`, `"${p.type}" does not match ${p.key}, a ${f.kind} field`);
    if (p.type === "string" && f.enum) err(`${path}.type`, `${p.key} only allows ${f.enum.map((e) => show(e)).join(", ")}; use type "enum"`);
    if (p.type === "enum" && f.enum) {
      for (const [oi, o] of (p.options ?? []).entries()) if (!f.enum.includes(o)) err(`${path}.options[${oi}]`, `${show(o)} is not allowed by ${p.key} (${f.enum.map((e) => show(e)).join(", ")})`);
    }
    if (p.type === "number") {
      if (f.min !== undefined && p.min !== undefined && p.min < f.min) err(`${path}.min`, `${p.min} is below the field minimum ${f.min}`);
      if (f.max !== undefined && p.max !== undefined && p.max > f.max) err(`${path}.max`, `${p.max} is above the field maximum ${f.max}`);
      if (f.min !== undefined && p.min === undefined && p.default !== undefined && (p.default as number) < f.min) err(`${path}.default`, `${p.default as number} is below the field minimum ${f.min}`);
      if (f.max !== undefined && p.max === undefined && p.default !== undefined && (p.default as number) > f.max) err(`${path}.default`, `${p.default as number} is above the field maximum ${f.max}`);
      if (f.int) for (const k of ["step", "default", "min", "max"] as const) if (p[k] !== undefined && !Number.isInteger(p[k])) err(`${path}.${k}`, `${p.key} is an integer field, got ${p[k]}`);
    }
  });
}

// Checks one file on its own; whether `extends` resolves is the registry builder's job.
export function validateAssetFile(raw: unknown, check: ComponentCheck): { errors: string[]; asset?: AssetDef } {
  const errors: string[] = [];
  const err = (p: string, m: string) => errors.push(`${p}: ${m}`);
  if (!isObj(raw)) return { errors: ["asset: must be an object"] };

  let a: Obj = raw;
  try {
    a = migrateToLatest("asset", raw);
  } catch (e) {
    if (!(e instanceof MigrationError)) throw e;
    err(e.path, e.detail);
  }

  for (const k of Object.keys(a)) if (!KEYS.includes(k)) err(k, "unknown field");
  if (typeof a.id !== "string" || !ASSET_ID.test(a.id)) err("id", `must be a lowercase dotted id like "door.basic", got ${show(a.id)}`);
  if (a.label !== undefined && (typeof a.label !== "string" || a.label === "")) err("label", "must be a non-empty string");
  if (a.category !== undefined && !(ASSET_CATEGORIES as readonly unknown[]).includes(a.category))
    err("category", `must be one of ${ASSET_CATEGORIES.join(", ")}, got ${show(a.category)}`);
  if (a.extends !== undefined) {
    if (typeof a.extends !== "string" || !ASSET_ID.test(a.extends)) err("extends", `must be an asset id, got ${show(a.extends)}`);
    else if (a.extends === a.id) err("extends", "an asset cannot extend itself");
  }

  if (!isObj(a.components)) err("components", "must be an object of component id to values");
  else {
    for (const [cid, diff] of Object.entries(a.components)) {
      const cp = `components.${cid}`;
      if (!COMPONENT_ID.test(cid)) err(cp, 'component id must be flat like "lockable"');
      else if (!isObj(diff)) err(cp, "must be an object of field values");
      else for (const m of check(cid, diff)) errors.push(`components.${m}`);
    }
  }

  if (a.actions !== undefined) checkNames(a.actions, "actions", err);
  if (a.tags !== undefined) checkNames(a.tags, "tags", err);
  if (a.actionsReplace !== undefined) {
    if (typeof a.actionsReplace !== "boolean") err("actionsReplace", `must be a boolean, got ${show(a.actionsReplace)}`);
    else if (a.extends === undefined) err("actionsReplace", "has no effect without extends");
  }

  if (a.art !== undefined) {
    if (!isObj(a.art)) err("art", "must be an object");
    else {
      for (const k of Object.keys(a.art)) if (k !== "sprite" && k !== "visual") err(`art.${k}`, "unknown field");
      const s = a.art.sprite;
      if (s !== undefined && (typeof s !== "string" || !NAME.test(s))) err("art.sprite", `must be a sprite id string without spaces, got ${show(s)}`);
      const v = a.art.visual;
      if (v !== undefined) {
        if (!isObj(v)) err("art.visual", "must be an object");
        else {
          for (const k of Object.keys(v)) if (k !== "tint" && k !== "ambient") err(`art.visual.${k}`, "unknown field");
          if (v.tint !== undefined && (typeof v.tint !== "string" || !TINT.test(v.tint))) err("art.visual.tint", `must be a #rrggbb colour, got ${show(v.tint)}`);
          if (v.ambient !== undefined && (typeof v.ambient !== "number" || !(v.ambient >= 0 && v.ambient <= 1)))
            err("art.visual.ambient", `must be a number from 0 to 1, got ${show(v.ambient)}`);
        }
      }
    }
  }
  if (a.editor !== undefined) checkEditor(a.editor, err);

  return errors.length > 0 ? { errors } : { errors, asset: a as unknown as AssetDef };
}

// Per field, because each has a different meaning:
// - palette: merged key by key, so a child can keep the parent's group and change only its order or icon.
// - footprint, rotatable, snap: the child's value replaces the parent's whole value; footprint is never merged
//   inside, since a half-inherited width and height is not a shape.
// - params: concatenated by key; the child's entry replaces the parent's in the parent's position, new keys go last,
//   so the form order stays stable down a chain.
// - placeable: NOT inherited. An abstract parent says false; a child that inherited it would need to say true on
//   every concrete asset, which is the opposite of what the flag is for. Absent means true.
function mergeEditor(parent: ResolvedEditor | undefined, own: EditorDef | undefined): ResolvedEditor {
  const palette = { ...(parent?.palette ?? {}), ...(own?.palette ?? {}) };
  const params = [...(parent?.params ?? [])];
  for (const p of own?.params ?? []) {
    const i = params.findIndex((q) => q.key === p.key);
    if (i >= 0) params[i] = p;
    else params.push(p);
  }
  return {
    ...(Object.keys(palette).length > 0 ? { palette: palette as ResolvedEditor["palette"] & object } : {}),
    footprint: own?.footprint ? { ...own.footprint } : parent?.footprint ?? { w: 1, h: 1 },
    rotatable: own?.rotatable ?? parent?.rotatable ?? false,
    snap: own?.snap ?? parent?.snap ?? "tile",
    placeable: own?.placeable ?? true,
    params,
  };
}

const union = (a: readonly string[], b: readonly string[]) => [...new Set([...a, ...b])];

// A field in the child replaces the parent's whole field value (lists and vec2 included), never merges inside it:
// that matches applyDiff, which replaces whole fields over the defaults.
function mergeComponents(parent: ResolvedAsset["components"], child: AssetDef["components"]): ResolvedAsset["components"] {
  const out: ResolvedAsset["components"] = {};
  for (const cid of [...new Set([...Object.keys(parent), ...Object.keys(child)])].sort(compareStrings)) {
    const merged = { ...(parent[cid] ?? {}), ...(child[cid] ?? {}) };
    out[cid] = Object.fromEntries(Object.keys(merged).sort(compareStrings).map((k) => [k, merged[k]]));
  }
  return out;
}

// `files` maps a path (or any name; it only appears in messages) to the parsed JSON. Reading files happens outside.
// Every file is checked and every problem is returned, in sorted file order, so one run lists everything to fix.
export function loadAssets(files: Readonly<Record<string, unknown>>, check: ComponentCheck, fields?: FieldLookup): AssetLoadResult {
  const errors: string[] = [];
  const defs = new Map<string, { def: AssetDef; file: string }>();

  for (const file of Object.keys(files).sort(compareStrings)) {
    const r = validateAssetFile(files[file], check);
    for (const e of r.errors) errors.push(`${file}: ${e}`);
    if (!r.asset) continue;
    const prior = defs.get(r.asset.id);
    if (prior) errors.push(`${file}: id: duplicate asset id "${r.asset.id}" (first defined in ${prior.file})`);
    else defs.set(r.asset.id, { def: r.asset, file });
  }

  const resolved = new Map<string, ResolvedAsset>();
  const failed = new Set<string>();

  // Iterative walk up the chain so a long chain cannot overflow the stack.
  const resolve = (startId: string): void => {
    const stack: string[] = [];
    const onStack = new Set<string>();
    let id: string | undefined = startId as string | undefined;
    while (id !== undefined && !resolved.has(id) && !failed.has(id)) {
      if (onStack.has(id)) {
        const loop = [...stack.slice(stack.indexOf(id)), id];
        errors.push(`${defs.get(id)!.file}: extends: cycle ${loop.join(" -> ")}`);
        for (const s of stack) failed.add(s);
        return;
      }
      stack.push(id);
      onStack.add(id);
      const { def, file }: { def: AssetDef; file: string } = defs.get(id)!;
      if (def.extends !== undefined && !defs.has(def.extends)) {
        errors.push(`${file}: extends: unknown asset ${show(def.extends)}`);
        for (const s of stack) failed.add(s);
        return;
      }
      id = def.extends;
    }
    if (id !== undefined && failed.has(id)) for (const s of stack) failed.add(s);
    else
      for (const sid of stack.reverse()) {
        const { def, file } = defs.get(sid)!;
        const parent = def.extends !== undefined ? resolved.get(def.extends) : undefined;
        resolved.set(sid, build(def, file, parent));
      }
  };

  const build = (def: AssetDef, file: string, parent: ResolvedAsset | undefined): ResolvedAsset => {
    const own = def.actions ?? [];
    return {
      id: def.id,
      file,
      hash: contentHash("asset", def),
      label: def.label ?? parent?.label ?? def.id,
      ...((def.category ?? parent?.category) !== undefined ? { category: (def.category ?? parent?.category)! } : {}),
      chain: parent ? [parent.id, ...parent.chain] : [],
      components: mergeComponents(parent?.components ?? {}, def.components),
      actions: def.actionsReplace === true || !parent ? [...own] : union(parent.actions, own),
      tags: union(parent?.tags ?? [], def.tags ?? []),
      art: {
        ...(parent?.art ?? {}),
        ...(def.art?.sprite !== undefined ? { sprite: def.art.sprite } : {}),
        ...(parent?.art.visual || def.art?.visual ? { visual: { ...(parent?.art.visual ?? {}), ...(def.art?.visual ?? {}) } } : {}),
      },
      editor: mergeEditor(parent?.editor, def.editor),
    };
  };

  for (const id of [...defs.keys()].sort(compareStrings)) resolve(id);

  // Needs the merged components, so it runs after resolution; only an asset's own params are checked, so an
  // inherited problem is reported once, at the file that wrote it.
  const hasEditor = (id: string): boolean => resolved.get(id)!.chain.concat(id).some((x) => defs.get(x)!.def.editor !== undefined);
  for (const id of [...resolved.keys()].sort(compareStrings)) {
    const { def, file } = defs.get(id)!;
    const r = resolved.get(id)!;
    const err = (p: string, m: string) => errors.push(`${file}: ${p}: ${m}`);
    if (fields && def.editor?.params) checkParamFields(def.editor.params, r.components, fields, err);
    if (hasEditor(id) && r.editor.placeable && !r.editor.palette?.group)
      err("editor.palette.group", "a placeable asset needs a palette group (set it here or on a parent, or set placeable to false)");
  }
  if (errors.length > 0) return { ok: false, errors };

  const sorted = [...resolved.keys()].sort(compareStrings);
  return {
    ok: true,
    registry: {
      get: (id) => resolved.get(id),
      has: (id) => resolved.has(id),
      ids: () => [...sorted],
      size: sorted.length,
      componentMap: () => new Map(sorted.map((id) => [id, Object.keys(resolved.get(id)!.components)])),
      abstractIds: () => new Set(sorted.filter((id) => !resolved.get(id)!.editor.placeable)),
      hash: () => hashString(sorted.map((id) => `${id}:${resolved.get(id)!.hash}`).join("\n")),
    },
  };
}

// Adds each asset's snap and footprint to an override lookup (e.g. core's assetLookupFor), so validateMap can check
// that doors sit on edge gaps and tile footprints do not straddle edge walls.
export function withEditorInfo(lookup: AssetLookup, registry: AssetRegistry): AssetLookup {
  return (assetId) => {
    const info = lookup(assetId);
    const a = registry.get(assetId);
    return info && a ? { ...info, editor: { snap: a.editor.snap, footprint: a.editor.footprint } } : info;
  };
}
