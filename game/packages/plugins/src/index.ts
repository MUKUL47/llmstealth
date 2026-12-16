import { byId, type Plugin } from "@llmstealth/core";
import { actorsPlugin, basePlugin, furniturePlugin, lookupPlugin, moverPlugin, objectsPlugin, solidPlugin } from "@llmstealth/gameplay-base";
import { contentBasePlugin } from "@llmstealth/content-base";
import { createActionsPlugin } from "@llmstealth/actions";
import { worldRulesPlugin } from "@llmstealth/world-rules";
import { createSensesPlugin, type DetectionConfig } from "@llmstealth/senses";
import { npcPlugin } from "@llmstealth/npc";
import { renderEventsDoc } from "./events.js";

// Design data a host reads from content/design and hands in; this package never touches files, so Node and the
// browser load it their own way.
export interface HostData {
  detection?: DetectionConfig;
}

// Plugins built from host data. Without the data the id is still known, so a profile naming it fails with a clear
// "needs" error instead of "unknown plugin".
const DATA_PLUGINS: Readonly<Record<string, { needs: keyof HostData; build: (d: HostData) => Plugin | undefined }>> = {
  "senses.vision": { needs: "detection", build: (d) => (d.detection ? createSensesPlugin(d.detection) : undefined) },
};

const STATIC_PLUGINS: readonly Plugin[] = [
    basePlugin,
    furniturePlugin,
    solidPlugin,
    actorsPlugin,
    objectsPlugin,
    contentBasePlugin,
    lookupPlugin,
    moverPlugin,
    // Default tuning; a host that wants other speeds or extra verbs builds its own with createActionsPlugin.
    createActionsPlugin().plugin,
    worldRulesPlugin,
    npcPlugin,
];

// The one place that knows which plugin objects exist. Plugin packages never import each other; the install list
// (config/plugins.json) names ids and this table turns them into code, for Node and the browser alike.
export function knownPlugins(data: HostData = {}): Record<string, Plugin> {
  const out: Record<string, Plugin> = Object.fromEntries(STATIC_PLUGINS.map((p) => [p.manifest.id, p]));
  for (const [id, f] of Object.entries(DATA_PLUGINS)) {
    const p = f.build(data);
    if (p) out[id] = p;
  }
  return out;
}

// Only the plugins that need no host data.
export const KNOWN_PLUGINS: Readonly<Record<string, Plugin>> = knownPlugins();

export const KNOWN_PLUGIN_IDS: readonly string[] = [...STATIC_PLUGINS.map((p) => p.manifest.id), ...Object.keys(DATA_PLUGINS)].sort(byId);

export interface InstallConfig {
  profiles: Readonly<Record<string, readonly string[]>>;
}

export type ConfigResult = { ok: true; config: InstallConfig } | { ok: false; errors: string[] };
export type ProfileResult = { ok: true; profile: string; ids: string[]; plugins: Plugin[] } | { ok: false; errors: string[] };

export const DEFAULT_PROFILE = "default";

export function parseInstallConfig(raw: unknown): ConfigResult {
  const errors: string[] = [];
  const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
  if (!isObj(raw)) return { ok: false, errors: ["plugins config: must be an object"] };
  for (const k of Object.keys(raw)) if (k !== "profiles") errors.push(`plugins config.${k}: unknown field`);
  if (!isObj(raw.profiles)) errors.push("plugins config.profiles: must be an object of profile name to list of plugin ids");
  else {
    for (const [name, list] of Object.entries(raw.profiles)) {
      const p = `plugins config.profiles.${name}`;
      if (!Array.isArray(list)) errors.push(`${p}: must be an array of plugin ids`);
      else list.forEach((id: unknown, i) => typeof id !== "string" && errors.push(`${p}[${i}]: must be a string plugin id`));
    }
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, config: raw as unknown as InstallConfig };
}

// Only maps names to plugin objects; dependency and version checks stay in PluginManager.install, so a profile that
// misses a required plugin fails there with the normal "requires" error.
export function resolveProfile(config: InstallConfig, name: string, known: Readonly<Record<string, Plugin>> = KNOWN_PLUGINS): ProfileResult {
  const ids = config.profiles[name];
  if (!ids) {
    const names = Object.keys(config.profiles).sort(byId);
    return { ok: false, errors: [`unknown profile "${name}"; profiles in the config: ${names.join(", ") || "(none)"}`] };
  }
  const errors: string[] = [];
  const plugins: Plugin[] = [];
  for (const id of ids) {
    const p = Object.hasOwn(known, id) ? known[id] : undefined;
    if (p) plugins.push(p);
    else if (Object.hasOwn(DATA_PLUGINS, id)) errors.push(`profile "${name}": plugin "${id}" needs host data "${DATA_PLUGINS[id]!.needs}", which the host did not load`);
    else errors.push(`profile "${name}": unknown plugin id "${id}"; known ids: ${[...new Set([...Object.keys(known), ...Object.keys(DATA_PLUGINS)])].sort(byId).join(", ")}`);
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, profile: name, ids: [...ids], plugins };
}

export function profileFromJson(rawJson: string, name: string = DEFAULT_PROFILE, data: HostData = {}): ProfileResult {
  let raw: unknown;
  try {
    raw = JSON.parse(rawJson);
  } catch (e) {
    return { ok: false, errors: [`plugins config: not valid JSON: ${e instanceof Error ? e.message : String(e)}`] };
  }
  const c = parseInstallConfig(raw);
  return c.ok ? resolveProfile(c.config, name, knownPlugins(data)) : c;
}

export { EVENT_DECLS, PLUGIN_EVENT_OVERLAY, attachEventChecks, buildEventCatalog, checkPluginEvents, pluginEvents, renderEventsDoc, type EventCheckMode, type EventChecks } from "./events.js";

// Every plugin this package can build, data plugins included, so the doc lists them too.
export function renderKnownEventsDoc(data: HostData = {}): string {
  return renderEventsDoc(Object.values(knownPlugins(data)).map((p) => p.manifest));
}
