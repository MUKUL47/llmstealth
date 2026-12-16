import { PluginManager, World, componentCheckFor, overrideFieldFor, type AssetFiles, type ComponentType, type Plugin } from "@llmstealth/core";
import { loadAssets, type AssetLoadResult, type AssetRegistry } from "@llmstealth/schema";
import { actorsPlugin, basePlugin, furniturePlugin, objectsPlugin, solidPlugin } from "@llmstealth/gameplay-base";
import { contentBasePlugin } from "@llmstealth/content-base";

export const DEFAULT_CONTENT_PLUGINS: readonly Plugin[] = [basePlugin, furniturePlugin, solidPlugin, actorsPlugin, objectsPlugin, contentBasePlugin];

export type ContentLoad =
  | { ok: true; registry: AssetRegistry; world: World; installed: string[] }
  | { ok: false; errors: string[] };

// A host with a world and an asset store only: no scheduler, so installing content never touches the sim.
// The manager's validateAssets hook runs loadAssets over the staged files before anything is committed.
export function loadContent(plugins: readonly unknown[] = DEFAULT_CONTENT_PLUGINS): ContentLoad {
  const world = new World(0);
  const files: Record<string, unknown> = {};
  const lookupFor = (extra: (id: string) => ComponentType<unknown> | undefined) => (id: string) => extra(id) ?? world.componentType(id);
  const load = (all: AssetFiles, extra: (id: string) => ComponentType<unknown> | undefined): AssetLoadResult => {
    const lookup = lookupFor(extra);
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
  const r = pm.install(plugins);
  if (!r.ok) return r;
  const loaded = load(files, () => undefined);
  if (!loaded.ok) return loaded;
  return { ok: true, registry: loaded.registry, world, installed: r.order };
}
