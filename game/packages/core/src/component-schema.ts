import { byId } from "./order.js";
export type FieldKind = "number" | "bool" | "string" | "entityRef" | "vec2" | "list";

interface FieldBase {
  // An optional field may be absent; its default should then be absent too, since a diff cannot express "removed".
  optional?: boolean;
}
export type FieldSpec = FieldBase &
  (
    | { kind: "number"; min?: number; max?: number; int?: boolean }
    | { kind: "bool" }
    | { kind: "string"; enum?: readonly string[] }
    | { kind: "entityRef" }
    | { kind: "vec2" }
    | { kind: "list"; of: FieldSpec; maxLength?: number }
  );

export type ComponentSchema = Readonly<Record<string, FieldSpec>>;

export interface SchemaComponent {
  id: string;
  defaults: () => unknown;
  schema: ComponentSchema;
}
export type ComponentLookup = (id: string) => SchemaComponent | undefined;

type Err = (path: string, msg: string) => void;
interface KindHandler<K extends FieldKind> {
  check(spec: Extract<FieldSpec, { kind: K }>, v: unknown, path: string, err: Err): void;
  // Flat kinds can be set by a map override ("component.field": value); structured ones cannot.
  flat: boolean;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const show = (v: unknown): string => (typeof v === "object" ? (Array.isArray(v) ? "array" : v === null ? "null" : "object") : JSON.stringify(v) ?? typeof v);

// Adding a field kind means adding one entry here and one member to FieldSpec.
const KINDS: { [K in FieldKind]: KindHandler<K> } = {
  number: {
    flat: true,
    check(s, v, p, err) {
      if (typeof v !== "number" || !Number.isFinite(v)) return err(p, `must be a finite number, got ${show(v)}`);
      if (s.int && !Number.isInteger(v)) err(p, `must be an integer, got ${v}`);
      if (s.min !== undefined && v < s.min) err(p, `must be >= ${s.min}, got ${v}`);
      if (s.max !== undefined && v > s.max) err(p, `must be <= ${s.max}, got ${v}`);
    },
  },
  bool: {
    flat: true,
    check: (_s, v, p, err) => {
      if (typeof v !== "boolean") err(p, `must be a boolean, got ${show(v)}`);
    },
  },
  string: {
    flat: true,
    check(s, v, p, err) {
      if (typeof v !== "string") return err(p, `must be a string, got ${show(v)}`);
      if (s.enum && !s.enum.includes(v)) err(p, `must be one of ${s.enum.map((e) => JSON.stringify(e)).join(", ")}, got ${JSON.stringify(v)}`);
    },
  },
  // A map entity id (non-empty string) before the map is loaded, a runtime EntityId (integer >= 1) after.
  entityRef: {
    flat: true,
    check(_s, v, p, err) {
      const ok = (typeof v === "string" && v !== "") || (typeof v === "number" && Number.isInteger(v) && v >= 1);
      if (!ok) err(p, `must be an entity id (non-empty string or integer >= 1), got ${show(v)}`);
    },
  },
  vec2: {
    flat: false,
    check(_s, v, p, err) {
      if (!isObj(v)) return err(p, `must be { x, y }, got ${show(v)}`);
      for (const k of Object.keys(v)) if (k !== "x" && k !== "y") err(`${p}.${k}`, "unknown field");
      for (const k of ["x", "y"]) if (typeof v[k] !== "number" || !Number.isFinite(v[k])) err(`${p}.${k}`, `must be a finite number, got ${show(v[k])}`);
    },
  },
  list: {
    flat: false,
    check(s, v, p, err) {
      if (!Array.isArray(v)) return err(p, `must be an array, got ${show(v)}`);
      if (s.maxLength !== undefined && v.length > s.maxLength) err(p, `must have at most ${s.maxLength} items, got ${v.length}`);
      v.forEach((item, i) => checkField(s.of, item, `${p}[${i}]`, err));
    },
  },
};

function checkField(spec: FieldSpec, v: unknown, path: string, err: Err): void {
  const handler = KINDS[spec.kind] as KindHandler<FieldKind> | undefined;
  if (!handler) return err(path, `unknown field kind ${JSON.stringify((spec as { kind: unknown }).kind)}`);
  if (v === undefined) {
    if (!spec.optional) err(path, "is required");
    return;
  }
  handler.check(spec as never, v, path, err);
}

export function isFlatKind(kind: FieldKind): boolean {
  return KINDS[kind]?.flat ?? false;
}

const COMPONENT_ID = /^[a-z][A-Za-z0-9_]*$/;

export function checkSchema(schema: unknown, path: string, err: Err): void {
  if (!isObj(schema)) return err(path, "must be an object of field name to field spec");
  for (const [name, spec] of Object.entries(schema)) checkSpec(spec, `${path}.${name}`, err);
}

function checkSpec(spec: unknown, path: string, err: Err): void {
  if (!isObj(spec) || typeof spec.kind !== "string" || !(spec.kind in KINDS)) {
    return err(path, `kind must be one of ${Object.keys(KINDS).join(", ")}`);
  }
  if (spec.kind === "list") checkSpec(spec.of, `${path}.of`, err);
  if (spec.kind === "number" && typeof spec.min === "number" && typeof spec.max === "number" && spec.min > spec.max) err(path, "min is greater than max");
}

// Flat ids only: override keys are "component.field", so a dot in the id would make the key ambiguous.
// Defaults must pass their own schema, so a bad default is caught when the type is registered, not at first use.
export function checkComponentType(type: unknown): string[] {
  const errors: string[] = [];
  const err: Err = (p, m) => errors.push(`${p}: ${m}`);
  if (!isObj(type)) return ["component: must be an object { id, defaults, schema }"];
  const id = type.id;
  if (typeof id !== "string" || !COMPONENT_ID.test(id)) err("component.id", `${show(id)} must be a flat id like "transform" (no dots)`);
  const label = typeof id === "string" ? id : "component";
  if (typeof type.defaults !== "function") err(`${label}.defaults`, "must be a function");
  if (type.schema === undefined) err(`${label}.schema`, "is required");
  else {
    const n = errors.length;
    checkSchema(type.schema, `${label}.schema`, err);
    if (errors.length === n && typeof type.defaults === "function") {
      errors.push(...validateValue(type as unknown as SchemaComponent, (type.defaults as () => unknown)()).map((e) => `${label}.defaults: ${e}`));
    }
  }
  return errors;
}

// Errors are "id.field: message"; unknown fields are errors so a typo in an asset is not silently dropped.
export function validateValue(type: SchemaComponent, value: unknown): string[] {
  const errors: string[] = [];
  const err: Err = (p, m) => errors.push(`${p}: ${m}`);
  if (!isObj(value)) return [`${type.id}: must be an object, got ${show(value)}`];
  for (const k of Object.keys(value)) if (!(k in type.schema)) err(`${type.id}.${k}`, "unknown field");
  for (const [name, spec] of Object.entries(type.schema)) checkField(spec, value[name], `${type.id}.${name}`, err);
  return errors;
}

export function validate(lookup: ComponentLookup, componentId: string, value: unknown): string[] {
  const type = lookup(componentId);
  if (!type) return [`unknown component ${JSON.stringify(componentId)}`];
  return validateValue(type, value);
}

export function validateOverride(lookup: ComponentLookup, key: string, value: unknown): string[] {
  const dot = key.indexOf(".");
  const [cid, field] = dot < 0 ? [key, ""] : [key.slice(0, dot), key.slice(dot + 1)];
  const type = lookup(cid);
  if (!type) return [`${key}: unknown component ${JSON.stringify(cid)}`];
  const spec = type.schema[field];
  if (!spec) return [`${key}: component "${cid}" has no field "${field}"`];
  if (!KINDS[spec.kind].flat) return [`${key}: field of kind ${spec.kind} cannot be overridden (overrides are flat)`];
  const errors: string[] = [];
  checkField(spec, value, key, (p, m) => errors.push(`${p}: ${m}`));
  return errors;
}

export function overrideKeys(lookup: ComponentLookup, componentIds: readonly string[]): Set<string> {
  const keys = new Set<string>();
  for (const cid of componentIds) {
    const type = lookup(cid);
    if (!type) throw new Error(`unknown component ${JSON.stringify(cid)}`);
    for (const [name, spec] of Object.entries(type.schema)) if (KINDS[spec.kind].flat) keys.add(`${cid}.${name}`);
  }
  return keys;
}

// What an editor param needs to know about the field it edits; structurally the schema package's FieldLookup result.
export interface OverrideFieldInfo {
  kind: FieldKind;
  enum?: readonly string[];
  min?: number;
  max?: number;
  int?: boolean;
}

// Same rules as validateOverride, but describes the field instead of checking a value. An { error } result means
// the key could never be a map override.
export function overrideFieldFor(lookup: ComponentLookup): (key: string) => OverrideFieldInfo | { error: string } {
  return (key) => {
    const dot = key.indexOf(".");
    const [cid, field] = dot < 0 ? [key, ""] : [key.slice(0, dot), key.slice(dot + 1)];
    const type = lookup(cid);
    if (!type) return { error: `unknown component ${JSON.stringify(cid)}` };
    const spec = type.schema[field];
    if (!spec) return { error: `component "${cid}" has no field "${field}"` };
    if (!KINDS[spec.kind].flat) return { error: `field of kind ${spec.kind} cannot be overridden (overrides are flat)` };
    const info: OverrideFieldInfo = { kind: spec.kind };
    if (spec.kind === "string" && spec.enum) info.enum = spec.enum;
    if (spec.kind === "number") {
      if (spec.min !== undefined) info.min = spec.min;
      if (spec.max !== undefined) info.max = spec.max;
      if (spec.int) info.int = true;
    }
    return info;
  };
}

// Structurally the same as the map validator's AssetLookup; core cannot import schema, so the shape is repeated.
// `abstractIds` are assets that exist but may not be placed (editor.placeable false).
export function assetLookupFor(
  assets: ReadonlyMap<string, readonly string[]>,
  lookup: ComponentLookup,
  abstractIds: ReadonlySet<string> = new Set(),
): (assetId: string) => { overrideKeys: ReadonlySet<string>; placeable?: boolean } | undefined {
  return (assetId) => {
    const comps = assets.get(assetId);
    if (!comps) return undefined;
    const info = { overrideKeys: overrideKeys(lookup, comps) };
    return abstractIds.has(assetId) ? { ...info, placeable: false } : info;
  };
}

function clone<T>(v: T): T {
  if (Array.isArray(v)) return v.map(clone) as T;
  if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)])) as T;
  return v;
}

function same(a: unknown, b: unknown): boolean {
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (isObj(a)) {
    if (!isObj(b)) return false;
    const ka = Object.keys(a).filter((k) => a[k] !== undefined);
    const kb = Object.keys(b).filter((k) => b[k] !== undefined);
    return ka.length === kb.length && ka.every((k) => same(a[k], b[k]));
  }
  return Object.is(a, b);
}

export function diffFromDefaults(type: SchemaComponent, value: Record<string, unknown>): Record<string, unknown> {
  const defaults = type.defaults() as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(value).sort(byId)) {
    if (value[k] !== undefined && !same(value[k], defaults[k])) out[k] = clone(value[k]);
  }
  return out;
}

export type ApplyResult = { ok: true; value: unknown } | { ok: false; errors: string[] };

// The merged value is validated, so a diff from a stale save or a hand-written asset cannot produce an invalid component.
export function applyDiff(type: SchemaComponent, diff: unknown): ApplyResult {
  if (!isObj(diff)) return { ok: false, errors: [`${type.id}: diff must be an object, got ${show(diff)}`] };
  const value = { ...(type.defaults() as Record<string, unknown>), ...clone(diff) };
  const errors = validateValue(type, value);
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value };
}

// Adapter for the asset loader (schema package): partial values are checked as a diff over the defaults.
export function componentCheckFor(lookup: ComponentLookup): (componentId: string, diff: unknown) => string[] {
  return (cid, diff) => {
    const type = lookup(cid);
    if (!type) return [`${cid}: unknown component ${JSON.stringify(cid)}`];
    const r = applyDiff(type, diff);
    return r.ok ? [] : r.errors;
  };
}
