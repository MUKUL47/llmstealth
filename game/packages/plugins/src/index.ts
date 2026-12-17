import { byId, type Plugin, type PluginManifest } from "@llmstealth/core";
import { actorsPlugin, basePlugin, furniturePlugin, lookupPlugin, moverPlugin, objectsPlugin, solidPlugin } from "@llmstealth/gameplay-base";
import { contentBasePlugin } from "@llmstealth/content-base";
import { createActionsPlugin, type ActionsConfig, type DeepPartial } from "@llmstealth/actions";
import { facilityPlugin, worldRulesPlugin } from "@llmstealth/world-rules";
import { createCombatPlugin } from "@llmstealth/combat";
import { createDistractionsPlugin } from "@llmstealth/distractions";
import { MISSIONS_MANIFEST, createMissionsPlugin, type MissionOptions, type MissionsController } from "@llmstealth/missions";
import { createHearingPlugin, createSensesPlugin, type DetectionConfig } from "@llmstealth/senses";
import { GUARD_SPEC, NPC_ROLE_SPECS, createNpcPlugin, npcPlugin, type RoutineJitterSpec } from "@llmstealth/npc";
import { renderEventsDoc } from "./events.js";
import { zonesPlugin } from "./zones.js";
import { createPlayDirector } from "./director-world.js";

export * from "./zones.js";
export { bindDirector, directorRecordOf, directorWorldOf, type DirectorBinding, type DirectorMap } from "./director-world.js";

// Design data a host reads from content/design and hands in; this package never touches files, so Node and the
// browser load it their own way.
export interface HostData {
  // Seeded NPC routine variety; tests that pin exact ticks pass { pauseJitterPermille: 0, startPhaseTicks: 0 }.
  npcRoutine?: RoutineJitterSpec;
  detection?: DetectionConfig;
  // Per-verb interact ticks and speeds; the actions plugin and every plugin that adds verbs to it share one registry.
  actions?: DeepPartial<ActionsConfig>;
  // The mission the session plays. Who the player is and entity names and zones are bound per world with
  // bindMission, since they exist only once the map is spawned.
  mission?: { raw: unknown; options: Omit<MissionOptions, "isPlayer" | "nameOf" | "zoneOf"> };
}

export type MissionBinding = Pick<MissionOptions, "isPlayer" | "nameOf" | "zoneOf">;

const missionControllers = new WeakMap<Plugin, MissionsController>();
const missionBindings = new WeakMap<Plugin, { current: MissionBinding }>();

// Points the missions plugin of a built profile at a spawned world. A host that never binds gets a run that counts
// every actor as the player and cannot match escape or interact targets.
export function bindMission(plugins: readonly Plugin[], binding: MissionBinding): boolean {
  for (const p of plugins) {
    const slot = missionBindings.get(p);
    if (slot) {
      slot.current = binding;
      return true;
    }
  }
  return false;
}

// The results card and the restart path need the controller of the missions plugin a profile built.
export function missionControllerOf(plugins: readonly Plugin[]): MissionsController | undefined {
  for (const p of plugins) {
    const c = missionControllers.get(p);
    if (c) return c;
  }
  return undefined;
}

// Plugins built from host data. Without the data the id is still known, so a profile naming it fails with a clear
// "needs" error instead of "unknown plugin".
const DATA_PLUGINS: Readonly<Record<string, { needs: keyof HostData; build: (d: HostData) => Plugin | undefined }>> = {
  "senses.vision": { needs: "detection", build: (d) => (d.detection ? createSensesPlugin(d.detection) : undefined) },
  "senses.hearing": { needs: "detection", build: (d) => (d.detection ? createHearingPlugin(d.detection) : undefined) },
  "missions.basic": {
    needs: "mission",
    build: (d) => {
      if (!d.mission) return undefined;
      const slot: { current: MissionBinding } = { current: {} };
      const m = createMissionsPlugin(d.mission.raw, {
        ...d.mission.options,
        isPlayer: (e) => slot.current.isPlayer?.(e) ?? true,
        nameOf: (e) => slot.current.nameOf?.(e),
        zoneOf: (e) => slot.current.zoneOf?.(e),
      });
      missionControllers.set(m.plugin, m.controller);
      missionBindings.set(m.plugin, slot);
      return m.plugin;
    },
  },
};

const PLAIN_PLUGINS: readonly Plugin[] = [
  basePlugin,
  furniturePlugin,
  solidPlugin,
  actorsPlugin,
  objectsPlugin,
  contentBasePlugin,
  lookupPlugin,
  moverPlugin,
  worldRulesPlugin,
  facilityPlugin,
  zonesPlugin,
  npcPlugin,
];

// Combat and distractions register their verbs into the actions registry when built, so the three are built together,
// fresh per call: two sessions never share a registry.
function actionPlugins(data: HostData): Plugin[] {
  const actions = createActionsPlugin(data.actions);
  return [actions.plugin, createCombatPlugin(actions.registry).plugin, createDistractionsPlugin(actions.registry).plugin];
}

// The one place that knows which plugin objects exist. Plugin packages never import each other; the install list
// (config/plugins.json) names ids and this table turns them into code, for Node and the browser alike.
export function knownPlugins(data: HostData = {}): Record<string, Plugin> {
  // The director holds a per-session binding slot, so it is built fresh per call too.
  const out: Record<string, Plugin> = Object.fromEntries([...PLAIN_PLUGINS, ...actionPlugins(data), createPlayDirector()].map((p) => [p.manifest.id, p]));
  if (data.npcRoutine) {
    const r = data.npcRoutine;
    out[npcPlugin.manifest.id] = createNpcPlugin({ ...GUARD_SPEC, routine: r }, { ...NPC_ROLE_SPECS, civilian: { ...NPC_ROLE_SPECS.civilian, pauseJitterPermille: r.pauseJitterPermille } });
  }
  for (const [id, f] of Object.entries(DATA_PLUGINS)) {
    const p = f.build(data);
    if (p) out[id] = p;
  }
  return out;
}

// Only the plugins that need no host data.
export const KNOWN_PLUGINS: Readonly<Record<string, Plugin>> = knownPlugins();

export const KNOWN_PLUGIN_IDS: readonly string[] = [...Object.keys(KNOWN_PLUGINS), ...Object.keys(DATA_PLUGINS)].sort(byId);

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

// Missions needs mission data to build; only its manifest is listed when the host gave none, so the events doc still
// shows it as a producer and consumer.
function unlistedManifests(data: HostData): PluginManifest[] {
  return data.mission ? [] : [MISSIONS_MANIFEST];
}

// Every plugin this package can build, data plugins included, so the doc lists them too.
export function renderKnownEventsDoc(data: HostData = {}): string {
  return renderEventsDoc([...Object.values(knownPlugins(data)).map((p) => p.manifest), ...unlistedManifests(data)]);
}
