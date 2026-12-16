import { PluginManager, World, componentCheckFor, overrideFieldFor, type AssetFiles, type ComponentType, type EntityId, type Plugin } from "@llmstealth/core";
import { spawnMap, type SpawnMap } from "@llmstealth/gameplay-base";
import { loadAssets, type AssetRegistry } from "@llmstealth/schema";

export type BootStage = "install" | "assets" | "spawn";

export interface Boot {
  world: World;
  // Parsed asset JSON handed over by the installed content plugins, keyed by file name.
  files: Record<string, unknown>;
  installed: string[];
  registry: AssetRegistry | undefined;
  entities: EntityId[];
  index: Map<string, EntityId>;
  failed?: { stage: BootStage; errors: string[] };
}

// The same path the game takes before the first tick (plugins -> assets -> spawnMap), but it never throws: the
// viewer wants the stage that failed and its messages, with the world left empty.
export function bootContent(map: SpawnMap & { seed: number }, plugins: readonly Plugin[]): Boot {
  const world = new World(map.seed);
  const files: Record<string, unknown> = {};
  const boot: Boot = { world, files, installed: [], registry: undefined, entities: [], index: new Map() };
  const load = (all: AssetFiles, extra: (id: string) => ComponentType<unknown> | undefined) => {
    const lookup = (id: string) => extra(id) ?? world.componentType(id);
    return loadAssets(all, componentCheckFor(lookup as never), overrideFieldFor(lookup as never));
  };
  const pm = new PluginManager({
    registerComponent: (t) => world.register(t),
    hasComponent: (id) => world.componentType(id) !== undefined,
    registerSystem() {},
    validateAssets: (staged, componentType) => {
      const r = load({ ...files, ...staged }, componentType);
      return r.ok ? [] : r.errors;
    },
    registerAssets: (staged) => void Object.assign(files, staged),
  });
  const inst = pm.install(plugins);
  if (!inst.ok) return { ...boot, failed: { stage: "install", errors: inst.errors } };
  boot.installed = inst.order;
  const loaded = load(files, () => undefined);
  if (!loaded.ok) return { ...boot, failed: { stage: "assets", errors: loaded.errors } };
  boot.registry = loaded.registry;
  const spawned = spawnMap(world, map, loaded.registry, (id) => world.componentType(id));
  if (!spawned.ok) return { ...boot, failed: { stage: "spawn", errors: spawned.errors } };
  boot.entities = spawned.entities;
  boot.index = spawned.index;
  return boot;
}
