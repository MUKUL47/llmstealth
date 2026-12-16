import type { System } from "./scheduler.js";
import { checkComponentType } from "./component-schema.js";
import type { ComponentType } from "./world.js";
import { byId } from "./order.js";
import { EVENT_NAME_RE } from "./events.js";
import { isValidRange, isValidVersion, satisfies } from "./semver.js";

export const PLUGIN_KINDS = ["gameplay", "content", "render", "input", "ui", "audio", "director"] as const;
export type PluginKind = (typeof PLUGIN_KINDS)[number];

// provides.components, provides.systems and provides.assets are checked against what install() registers; actions are declared only for now.
export interface PluginProvides {
  components?: string[];
  systems?: string[];
  actions?: string[];
  assets?: string[];
}

export interface PluginManifest {
  id: string;
  version: string;
  requires?: Record<string, string>;
  provides?: PluginProvides;
  kind?: PluginKind;
  // Event names from the catalog; optional so manifests written before the catalog still load.
  emits?: string[];
  listens?: string[];
}

// Parsed asset JSON by file name. Core never reads files: the content package hands over data it already holds.
export type AssetFiles = Readonly<Record<string, unknown>>;

export interface PluginContext {
  readonly pluginId: string;
  registerComponent<T>(type: ComponentType<T>): void;
  registerSystem(system: System): void;
  registerAssets(files: AssetFiles): void;
}

export interface PluginHost {
  registerComponent<T>(type: ComponentType<T>): void;
  // Lets the manager reject an id the host already has before anything is committed.
  hasComponent?(id: string): boolean;
  // `order` is the plugin's install position, the first tie-break when resolving system order.
  registerSystem(system: System, order: number): void;
  // Core cannot parse AssetDefs (schema depends on core), so the host validates them. Called once per install, after the
  // manager checked component references, with this install's files under "<pluginId>/<file>" keys. Return errors to abort.
  validateAssets?(files: AssetFiles, componentType: (id: string) => ComponentType<unknown> | undefined): string[];
  // `files` keys are "<pluginId>/<file>"; called only after every check passed.
  registerAssets?(files: AssetFiles): void;
}

export interface Plugin {
  manifest: PluginManifest;
  install(ctx: PluginContext): void | (() => void);
}

export type ManifestResult = { ok: true; manifest: PluginManifest } | { ok: false; errors: string[] };

const ID_RE = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/;
const PROVIDES_KEYS = ["components", "systems", "actions", "assets"] as const;
const MANIFEST_KEYS = ["id", "version", "requires", "provides", "kind", "emits", "listens"];

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const show = (v: unknown): string => (typeof v === "string" ? JSON.stringify(v) : typeof v);

export function validateManifest(raw: unknown, path = "manifest"): ManifestResult {
  const errors: string[] = [];
  const err = (p: string, msg: string) => errors.push(`${p}: ${msg}`);
  if (!isObj(raw)) return { ok: false, errors: [`${path}: must be an object`] };

  for (const k of Object.keys(raw)) if (!MANIFEST_KEYS.includes(k)) err(`${path}.${k}`, "unknown field");

  if (typeof raw.id !== "string") err(`${path}.id`, `must be a string, got ${show(raw.id)}`);
  else if (!ID_RE.test(raw.id)) err(`${path}.id`, `${JSON.stringify(raw.id)} must be namespaced lowercase like "base.doors"`);

  if (typeof raw.version !== "string") err(`${path}.version`, `must be a string, got ${show(raw.version)}`);
  else if (!isValidVersion(raw.version)) err(`${path}.version`, `${JSON.stringify(raw.version)} is not a semver version like "1.2.0"`);

  if (raw.requires !== undefined) {
    if (!isObj(raw.requires)) err(`${path}.requires`, "must be an object of plugin id to semver range");
    else {
      for (const [dep, range] of Object.entries(raw.requires)) {
        const p = `${path}.requires.${dep}`;
        if (!ID_RE.test(dep)) err(p, "dependency id must be namespaced lowercase like \"base.core\"");
        if (typeof range !== "string") err(p, `range must be a string, got ${show(range)}`);
        else if (!isValidRange(range)) err(p, `${JSON.stringify(range)} is not a valid semver range`);
        else if (dep === raw.id) err(p, "a plugin cannot require itself");
      }
    }
  }

  if (raw.provides !== undefined) {
    if (!isObj(raw.provides)) err(`${path}.provides`, "must be an object");
    else {
      for (const [k, list] of Object.entries(raw.provides)) {
        const p = `${path}.provides.${k}`;
        if (!(PROVIDES_KEYS as readonly string[]).includes(k)) err(p, "unknown field");
        else if (!Array.isArray(list)) err(p, "must be an array of ids");
        else {
          const seen = new Set<string>();
          list.forEach((id: unknown, i) => {
            if (typeof id !== "string" || id === "") err(`${p}[${i}]`, "must be a non-empty string id");
            else if (seen.has(id)) err(`${p}[${i}]`, `duplicate id ${JSON.stringify(id)}`);
            else seen.add(id);
          });
        }
      }
    }
  }

  for (const k of ["emits", "listens"] as const) {
    const list = raw[k];
    if (list === undefined) continue;
    if (!Array.isArray(list)) {
      err(`${path}.${k}`, "must be an array of event names");
      continue;
    }
    const seen = new Set<string>();
    list.forEach((n: unknown, i) => {
      if (typeof n !== "string" || !EVENT_NAME_RE.test(n)) err(`${path}.${k}[${i}]`, `must be a snake_case event name, got ${show(n)}`);
      else if (seen.has(n)) err(`${path}.${k}[${i}]`, `duplicate event ${JSON.stringify(n)}`);
      else seen.add(n);
    });
  }

  if (raw.kind !== undefined && !(PLUGIN_KINDS as readonly unknown[]).includes(raw.kind)) {
    err(`${path}.kind`, `must be one of ${PLUGIN_KINDS.join(", ")}, got ${show(raw.kind)}`);
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, manifest: raw as unknown as PluginManifest };
}

export type ResolveResult = { ok: true; order: Plugin[] } | { ok: false; errors: string[] };


// Returns every problem found, never just the first; the order is independent of input order.
export function resolvePlugins(input: readonly unknown[]): ResolveResult {
  const errors: string[] = [];
  const valid = new Map<string, Plugin>();
  const firstSeen = new Map<string, number>();

  input.forEach((raw, i) => {
    const path = `plugins[${i}]`;
    if (!isObj(raw)) {
      errors.push(`${path}: must be an object {manifest, install}`);
      return;
    }
    const m = validateManifest(raw.manifest, `${path}.manifest`);
    if (!m.ok) errors.push(...m.errors);
    if (typeof raw.install !== "function") errors.push(`${path}.install: must be a function`);
    if (!m.ok || typeof raw.install !== "function") return;

    const id = m.manifest.id;
    const first = firstSeen.get(id);
    if (first !== undefined) {
      errors.push(`${path}: duplicate plugin id ${id} (already declared at plugins[${first}])`);
      return;
    }
    firstSeen.set(id, i);
    valid.set(id, raw as unknown as Plugin);
  });

  const ids = [...valid.keys()].sort(byId);
  const deps = new Map<string, string[]>();
  for (const id of ids) {
    const plugin = valid.get(id)!;
    const list: string[] = [];
    for (const dep of Object.keys(plugin.manifest.requires ?? {}).sort(byId)) {
      const range = plugin.manifest.requires![dep]!;
      const target = valid.get(dep);
      if (!target) errors.push(`${id} requires ${dep} ${range}, but ${dep} is not installed`);
      else {
        list.push(dep);
        if (!satisfies(target.manifest.version, range)) {
          errors.push(`${id} requires ${dep} ${range}, found ${target.manifest.version}`);
        }
      }
    }
    deps.set(id, list);
  }

  // Kahn's algorithm; the ready set is kept sorted so ties are broken by id.
  const left = new Map(ids.map((id) => [id, deps.get(id)!.length]));
  const dependents = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const id of ids) for (const d of deps.get(id)!) dependents.get(d)!.push(id);
  const ready = ids.filter((id) => left.get(id) === 0);
  const order: string[] = [];
  while (ready.length > 0) {
    const id = ready.shift()!;
    order.push(id);
    for (const n of dependents.get(id)!) {
      const k = left.get(n)! - 1;
      left.set(n, k);
      if (k === 0) {
        ready.push(n);
        ready.sort(byId);
      }
    }
  }

  if (order.length < ids.length) errors.push(...describeCycles(ids.filter((id) => !order.includes(id)), deps));

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, order: order.map((id) => valid.get(id)!) };
}

// Walks from each stuck node along its first stuck dependency until a node repeats: one readable path per cycle.
// `deps` lists must be sorted so the walk, and therefore the message, is the same for every input order.
export function describeCycles(stuck: string[], deps: Map<string, string[]>, label = "dependency cycle"): string[] {
  const inStuck = new Set(stuck);
  const seen = new Set<string>();
  const out = new Set<string>();
  for (const start of stuck) {
    if (seen.has(start)) continue;
    const path: string[] = [];
    let cur: string | undefined = start;
    while (cur !== undefined && !path.includes(cur)) {
      path.push(cur);
      seen.add(cur);
      cur = deps.get(cur)!.find((d) => inStuck.has(d));
    }
    if (cur === undefined) continue;
    const loop = path.slice(path.indexOf(cur));
    const min = loop.reduce((a, b) => (byId(a, b) <= 0 ? a : b));
    const r = loop.indexOf(min);
    const rotated = [...loop.slice(r), ...loop.slice(0, r)];
    out.add(`${label}: ${[...rotated, min].join(" -> ")}`);
  }
  return [...out];
}

const describeThrown = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export type InstallResult = { ok: true; order: string[] } | { ok: false; errors: string[] };

export class PluginManager {
  private readonly installedIds: string[] = [];
  private readonly disposers: Array<() => void> = [];
  private readonly systemIds = new Set<string>();
  private readonly componentIds = new Set<string>();
  private readonly componentTypes = new Map<string, ComponentType<unknown>>();
  private readonly assetIds = new Set<string>();

  constructor(private readonly host: PluginHost) {}

  get installed(): readonly string[] {
    return this.installedIds;
  }

  // All-or-nothing: nothing is installed if any plugin has a problem.
  install(plugins: readonly unknown[]): InstallResult {
    const r = resolvePlugins(plugins);
    if (!r.ok) return r;
    const taken = r.order.filter((p) => this.installedIds.includes(p.manifest.id));
    if (taken.length > 0) {
      return { ok: false, errors: taken.map((p) => `${p.manifest.id}: already installed`) };
    }
    const base = this.installedIds.length;
    const disposers: Array<() => void> = [];
    const staged: Array<{ system: System; order: number }> = [];
    const stagedIds = new Set<string>();
    const stagedComponents: ComponentType<unknown>[] = [];
    const stagedComponentIds = new Set<string>();
    const stagedAssets: Record<string, unknown> = {};
    const stagedAssetIds = new Map<string, string>();
    const errors: string[] = [];
    for (const [i, plugin] of r.order.entries()) {
      const id = plugin.manifest.id;
      const mine: string[] = [];
      const mineComponents: string[] = [];
      const mineAssets: string[] = [];
      // Staging stops when install() returns, so a plugin holding on to ctx cannot change what gets committed.
      let open = true;
      const ctx: PluginContext = {
        pluginId: id,
        registerComponent: (type) => {
          if (!open) return;
          const cid = (type as { id?: unknown } | null)?.id;
          if (typeof cid === "string") mineComponents.push(cid);
          const bad = checkComponentType(type);
          if (bad.length > 0) errors.push(...bad.map((b) => `${id}: ${b}`));
          else if (this.componentIds.has(cid as string) || stagedComponentIds.has(cid as string) || this.host.hasComponent?.(cid as string)) {
            errors.push(`${id}: duplicate component id ${cid as string}`);
          } else {
            stagedComponentIds.add(cid as string);
            stagedComponents.push(type as ComponentType<unknown>);
          }
        },
        registerAssets: (files) => {
          if (!open) return;
          if (!isObj(files)) return void errors.push(`${id}: registerAssets needs an object of file name to parsed JSON`);
          for (const file of Object.keys(files).sort(byId)) {
            const key = `${id}/${file}`;
            const aid = isObj(files[file]) ? (files[file] as Record<string, unknown>).id : undefined;
            if (typeof aid !== "string" || aid === "") {
              errors.push(`${key}: id: must be a non-empty string`);
              continue;
            }
            mineAssets.push(aid);
            const first = this.assetIds.has(aid) ? "an installed plugin" : stagedAssetIds.get(aid);
            if (first !== undefined) errors.push(`${key}: id: duplicate asset id "${aid}" (first defined in ${first})`);
            else {
              stagedAssetIds.set(aid, key);
              stagedAssets[key] = files[file];
            }
          }
        },
        registerSystem: (system) => {
          if (!open) return;
          // A rejected registration still counts as attempted, so the provides check does not repeat the same problem.
          if (typeof system?.id === "string") mine.push(system.id);
          if (typeof system?.id !== "string" || !ID_RE.test(system.id)) {
            errors.push(`${id}: system id ${show(system?.id)} must be namespaced lowercase like "base.doors"`);
          } else if (this.systemIds.has(system.id) || stagedIds.has(system.id)) {
            errors.push(`${id}: duplicate system id ${system.id}`);
          } else {
            stagedIds.add(system.id);
            staged.push({ system, order: base + i });
          }
        },
      };
      try {
        const dispose = plugin.install(ctx);
        if (typeof dispose === "function") disposers.push(dispose);
      } catch (e) {
        errors.push(`${id}: install threw: ${describeThrown(e)}`);
        break;
      } finally {
        open = false;
      }
      const declaredComponents = plugin.manifest.provides?.components ?? [];
      for (const d of declaredComponents) if (!mineComponents.includes(d)) errors.push(`${id}: provides component ${d} but did not register it`);
      for (const m of mineComponents) if (!declaredComponents.includes(m)) errors.push(`${id}: registered component ${m} but does not declare it in provides.components`);
      const declaredAssets = plugin.manifest.provides?.assets ?? [];
      for (const d of declaredAssets) if (!mineAssets.includes(d)) errors.push(`${id}: provides asset ${d} but did not register it`);
      for (const m of mineAssets) if (!declaredAssets.includes(m)) errors.push(`${id}: registered asset ${m} but does not declare it in provides.assets`);
      const declared = plugin.manifest.provides?.systems ?? [];
      for (const d of declared) if (!mine.includes(d)) errors.push(`${id}: provides system ${d} but did not register it`);
      for (const m of mine) if (!declared.includes(m)) errors.push(`${id}: registered system ${m} but does not declare it in provides.systems`);
    }

    // An asset naming a component nobody registered is the commonest content mistake, so it gets its own plain message.
    // The lookup includes this install's staged components, which the host has not seen yet.
    const known = (cid: string): ComponentType<unknown> | undefined =>
      stagedComponents.find((t) => t.id === cid) ?? this.componentTypes.get(cid);
    for (const key of Object.keys(stagedAssets).sort(byId)) {
      const comps = (stagedAssets[key] as Record<string, unknown>).components;
      if (!isObj(comps)) continue;
      for (const cid of Object.keys(comps).sort(byId)) {
        if (!known(cid) && !this.host.hasComponent?.(cid)) {
          errors.push(`${key}: components.${cid}: no installed plugin registers component "${cid}" (add the plugin that provides it to the install list and to requires)`);
        }
      }
    }
    if (errors.length === 0 && this.host.validateAssets && Object.keys(stagedAssets).length > 0) {
      errors.push(...this.host.validateAssets(stagedAssets, known));
    }

    // Components and systems reach the host only after every plugin passed, so a failed install leaves nothing behind.
    // Only the disposers run on failure, for whatever side effects install() had of its own.
    if (errors.length > 0) {
      // A throwing disposer must not stop the rest from running.
      while (disposers.length > 0) {
        try {
          disposers.pop()!();
        } catch (e) {
          errors.push(`dispose threw during rollback: ${describeThrown(e)}`);
        }
      }
      return { ok: false, errors };
    }
    for (const t of stagedComponents) {
      this.host.registerComponent(t);
      this.componentIds.add(t.id);
    }
    for (const { system, order } of staged) {
      this.host.registerSystem(system, order);
      this.systemIds.add(system.id);
    }
    if (Object.keys(stagedAssets).length > 0) this.host.registerAssets?.(stagedAssets);
    for (const t of stagedComponents) this.componentTypes.set(t.id, t);
    for (const aid of stagedAssetIds.keys()) this.assetIds.add(aid);
    this.disposers.push(...disposers);
    for (const p of r.order) this.installedIds.push(p.manifest.id);
    return { ok: true, order: r.order.map((p) => p.manifest.id) };
  }

  dispose(): void {
    while (this.disposers.length > 0) this.disposers.pop()!();
    this.installedIds.length = 0;
    this.systemIds.clear();
    this.componentIds.clear();
    this.componentTypes.clear();
    this.assetIds.clear();
  }
}
