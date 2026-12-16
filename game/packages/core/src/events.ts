import type { GameEvent } from "./bus.js";
import { byId } from "./order.js";

export const EVENT_CATEGORIES = ["action", "rule", "sense", "npc", "combat", "mission", "stimulus", "ui", "debug"] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

// Every sim payload is integers, ids and short strings (positions are integer units), so there is no float kind.
export const EVENT_FIELD_TYPES = ["int", "entity", "string", "bool", "enum", "entities", "strings"] as const;
export type EventFieldType = (typeof EVENT_FIELD_TYPES)[number];

export interface EventField {
  type: EventFieldType;
  // Only for "enum".
  values?: readonly string[];
  optional?: boolean;
  doc?: string;
}

export interface EventDecl {
  name: string;
  // Bumped when a field is renamed, removed or changes type; adding an optional field keeps it.
  version: number;
  category: EventCategory;
  description: string;
  payload: Readonly<Record<string, EventField>>;
}

export interface PluginEvents {
  emits?: readonly string[];
  listens?: readonly string[];
}

export type EventIssueCode = "unknown_event" | "bad_payload" | "undeclared_emit" | "no_consumer" | "no_producer";

export interface EventIssue {
  level: "error" | "warning";
  code: EventIssueCode;
  event: string;
  plugin?: string;
  message: string;
}

export const EVENT_NAME_RE = /^[a-z][a-z0-9_]*$/;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const show = (v: unknown): string => (Array.isArray(v) ? "array" : v === null ? "null" : typeof v === "string" ? JSON.stringify(v) : typeof v);
const isEntity = (v: unknown): boolean => Number.isInteger(v) && (v as number) >= 0;

export function checkEventDecl(raw: unknown, path = "event"): string[] {
  const errors: string[] = [];
  const err = (p: string, m: string) => errors.push(`${p}: ${m}`);
  if (!isObj(raw)) return [`${path}: must be an object`];
  for (const k of Object.keys(raw)) if (!["name", "version", "category", "description", "payload"].includes(k)) err(`${path}.${k}`, "unknown field");
  if (typeof raw.name !== "string" || !EVENT_NAME_RE.test(raw.name)) err(`${path}.name`, `must be snake_case, got ${show(raw.name)}`);
  if (!Number.isInteger(raw.version) || (raw.version as number) < 1) err(`${path}.version`, `must be an integer >= 1, got ${show(raw.version)}`);
  if (!(EVENT_CATEGORIES as readonly unknown[]).includes(raw.category)) err(`${path}.category`, `must be one of ${EVENT_CATEGORIES.join(", ")}, got ${show(raw.category)}`);
  if (typeof raw.description !== "string" || raw.description === "") err(`${path}.description`, "must be a non-empty string");
  if (!isObj(raw.payload)) err(`${path}.payload`, "must be an object of field name to {type}");
  else {
    for (const [f, spec] of Object.entries(raw.payload)) {
      const p = `${path}.payload.${f}`;
      if (!isObj(spec)) {
        err(p, "must be an object {type}");
        continue;
      }
      if (!(EVENT_FIELD_TYPES as readonly unknown[]).includes(spec.type)) err(`${p}.type`, `must be one of ${EVENT_FIELD_TYPES.join(", ")}, got ${show(spec.type)}`);
      if (spec.type === "enum") {
        if (!Array.isArray(spec.values) || spec.values.length === 0 || spec.values.some((v) => typeof v !== "string")) err(`${p}.values`, "enum needs a non-empty list of strings");
      } else if (spec.values !== undefined) err(`${p}.values`, "only enum fields take values");
    }
  }
  return errors;
}

function checkField(spec: EventField, v: unknown, p: string, err: (m: string) => void): void {
  switch (spec.type) {
    case "int":
      if (!Number.isInteger(v)) err(`${p}: must be an integer, got ${show(v)}`);
      break;
    case "entity":
      if (!isEntity(v)) err(`${p}: must be an entity id, got ${show(v)}`);
      break;
    case "string":
      if (typeof v !== "string") err(`${p}: must be a string, got ${show(v)}`);
      break;
    case "bool":
      if (typeof v !== "boolean") err(`${p}: must be a boolean, got ${show(v)}`);
      break;
    case "enum":
      if (typeof v !== "string" || !spec.values!.includes(v)) err(`${p}: must be one of ${spec.values!.join(", ")}, got ${show(v)}`);
      break;
    case "entities":
      if (!Array.isArray(v) || !v.every(isEntity)) err(`${p}: must be a list of entity ids, got ${show(v)}`);
      break;
    case "strings":
      if (!Array.isArray(v) || !v.every((x) => typeof x === "string")) err(`${p}: must be a list of strings, got ${show(v)}`);
      break;
  }
}

export function checkEventPayload(decl: EventDecl, payload: unknown): string[] {
  const errors: string[] = [];
  const err = (m: string) => errors.push(m);
  if (!isObj(payload)) return [`${decl.name}: payload must be an object, got ${show(payload)}`];
  for (const [f, spec] of Object.entries(decl.payload)) {
    const v = payload[f];
    if (v === undefined) {
      if (!spec.optional) err(`${decl.name}.${f}: missing`);
    } else checkField(spec, v, `${decl.name}.${f}`, err);
  }
  // Strict on extra fields: a renamed field shows up as one missing and one unknown, which is the drift we hunt.
  for (const f of Object.keys(payload)) if (!Object.hasOwn(decl.payload, f)) err(`${decl.name}.${f}: not declared`);
  return errors;
}

export type CatalogResult = { ok: true; catalog: EventCatalog } | { ok: false; errors: string[] };

export class EventCatalog {
  private readonly byName: ReadonlyMap<string, EventDecl>;

  private constructor(decls: readonly EventDecl[]) {
    this.byName = new Map([...decls].sort((a, b) => byId(a.name, b.name)).map((d) => [d.name, d]));
  }

  static build(decls: readonly unknown[]): CatalogResult {
    const errors: string[] = [];
    const seen = new Set<string>();
    decls.forEach((d, i) => {
      const e = checkEventDecl(d, `events[${i}]`);
      errors.push(...e);
      const name = isObj(d) ? d.name : undefined;
      if (typeof name === "string") {
        if (seen.has(name)) errors.push(`events[${i}]: event "${name}" is declared twice`);
        seen.add(name);
      }
    });
    return errors.length > 0 ? { ok: false, errors } : { ok: true, catalog: new EventCatalog(decls as EventDecl[]) };
  }

  get(name: string): EventDecl | undefined {
    return this.byName.get(name);
  }

  list(): EventDecl[] {
    return [...this.byName.values()];
  }

  check(name: string, payload: unknown): string[] {
    const d = this.byName.get(name);
    return d ? checkEventPayload(d, payload) : [`unknown event "${name}"`];
  }
}

// Boot-time wiring check over the installed plugins: names must be in the catalog; an emitted event nobody installed
// listens to, or a listened event nobody installed emits, is a warning (often a later chapter, sometimes a typo).
export function checkEventWiring(catalog: EventCatalog, plugins: ReadonlyArray<{ id: string; events: PluginEvents }>): EventIssue[] {
  const issues: EventIssue[] = [];
  const producers = new Map<string, string[]>();
  const consumers = new Map<string, string[]>();
  for (const { id, events } of [...plugins].sort((a, b) => byId(a.id, b.id))) {
    for (const [list, into, verb] of [
      [events.emits, producers, "emits"],
      [events.listens, consumers, "listens to"],
    ] as const) {
      for (const name of list ?? []) {
        if (!catalog.get(name)) issues.push({ level: "error", code: "unknown_event", event: name, plugin: id, message: `${id} ${verb} "${name}", which is not in the event catalog` });
        else into.set(name, [...(into.get(name) ?? []), id]);
      }
    }
  }
  for (const [name, by] of [...producers].sort((a, b) => byId(a[0], b[0]))) {
    if (!consumers.has(name)) issues.push({ level: "warning", code: "no_consumer", event: name, message: `"${name}" is emitted by ${by.join(", ")} but no installed plugin listens to it` });
  }
  for (const [name, by] of [...consumers].sort((a, b) => byId(a[0], b[0]))) {
    if (!producers.has(name)) issues.push({ level: "warning", code: "no_producer", event: name, message: `${by.join(", ")} listens to "${name}" but no installed plugin emits it` });
  }
  return issues;
}

export interface EmitCheckOptions {
  catalog: EventCatalog;
  // System id to the plugin that registered it; undefined for host systems and listener-time emits, which skip the
  // declared-emitter check.
  pluginOf(systemId: string): string | undefined;
  emitsOf(pluginId: string): ReadonlySet<string>;
  report(issue: EventIssue): void;
}

// Dev-mode hook for EventBus.check. It only reads the event, so attaching it cannot change the state hash.
export function createEmitCheck(o: EmitCheckOptions): (e: GameEvent, source: string | undefined) => void {
  return (e, source) => {
    const decl = o.catalog.get(e.type);
    const plugin = source === undefined ? undefined : o.pluginOf(source);
    if (!decl) {
      o.report({ level: "error", code: "unknown_event", event: e.type, plugin, message: `unknown event "${e.type}" emitted at tick ${e.tick}${source ? ` by system ${source}` : ""}` });
      return;
    }
    for (const m of checkEventPayload(decl, e.payload)) o.report({ level: "error", code: "bad_payload", event: e.type, plugin, message: `${m} (tick ${e.tick})` });
    if (plugin !== undefined && !o.emitsOf(plugin).has(e.type)) {
      o.report({ level: "error", code: "undeclared_emit", event: e.type, plugin, message: `${plugin} emitted "${e.type}" without declaring it in emits` });
    }
  };
}
