import { applyDiff, byId, validateOverride, type ComponentLookup, type EntityId, type World } from "@llmstealth/core";
import { Transform } from "./index.js";

// Structural shapes of the schema package's MapData and AssetRegistry: this package does not depend on schema.
export interface SpawnEntity {
  asset: string;
  at: { x: number; y: number };
  rot: number;
  id?: string;
  overrides?: Record<string, string | number | boolean>;
}
export interface SpawnMap {
  floors: ReadonlyArray<{ id: number; entities?: readonly SpawnEntity[] }>;
}
export interface SpawnRegistry {
  get(id: string): { components: Readonly<Record<string, Readonly<Record<string, unknown>>>>; tags?: readonly string[]; editor?: { placeable?: boolean } } | undefined;
}

export type SpawnResult =
  | { ok: true; entities: EntityId[]; index: Map<string, EntityId>; assetTags: Map<EntityId, string[]> }
  | { ok: false; errors: string[] };

interface Planned {
  mapId: string | undefined;
  ep: string;
  tags: string[];
  overridden: Set<string>;
  components: Array<[string, Record<string, unknown>]>;
}

// Top-level fields that hold entity references, directly or as list items.
function refFields(schema: Readonly<Record<string, { kind: string; of?: { kind: string } }>>): string[] {
  return Object.entries(schema).filter(([, f]) => f.kind === "entityRef" || (f.kind === "list" && f.of?.kind === "entityRef")).map(([k]) => k).sort(byId);
}

// Setup step, meant to run before the first tick: ids are allocated at once and components go through World.add,
// so calling it inside a phase would still be safe (they land at endPhase) but the entities would be invisible
// until then. Everything is validated first and nothing is created if any entry has a problem.
// entityRef values are map ids in the JSON and become numeric entity ids here, so systems never resolve names at run
// time; an id that names no entity of the map is an error at the field that holds it.
// An asset without `transform` gets one: the map position has to live somewhere, and asking every asset author to
// list an empty transform would be noise. Overriding transform fields is an error, since `at` and `rot` own them.
export function spawnMap(world: World, map: SpawnMap, registry: SpawnRegistry, lookup: ComponentLookup): SpawnResult {
  const errors: string[] = [];
  const plan: Planned[] = [];
  const seenIds = new Map<string, string>();

  map.floors.forEach((floor, fi) => {
    (floor.entities ?? []).forEach((e, ei) => {
      const ep = `floors[${fi}].entities[${ei}]`;
      const asset = registry.get(e.asset);
      if (!asset) return void errors.push(`${ep}.asset: unknown asset "${e.asset}"`);
      const n = errors.length;
      if (asset.editor?.placeable === false) errors.push(`${ep}.asset: asset "${e.asset}" is abstract (editor.placeable is false) and cannot be placed`);

      if (e.id !== undefined) {
        const first = seenIds.get(e.id);
        if (first !== undefined) errors.push(`${ep}.id: duplicate entity id "${e.id}" (first used at ${first})`);
        else seenIds.set(e.id, `${ep}.id`);
      }

      const values = new Map<string, Record<string, unknown>>();
      for (const cid of Object.keys(asset.components).sort(byId)) {
        const type = lookup(cid);
        if (!type || !world.componentType(cid)) {
          errors.push(`${ep}.asset: asset "${e.asset}" uses component "${cid}", which is not registered`);
          continue;
        }
        const r = applyDiff(type, asset.components[cid]);
        if (r.ok) values.set(cid, r.value as Record<string, unknown>);
        else for (const m of r.errors) errors.push(`${ep}.asset: asset "${e.asset}": ${m}`);
      }
      if (!values.has(Transform.id)) values.set(Transform.id, Transform.defaults() as unknown as Record<string, unknown>);

      for (const [k, v] of Object.entries(e.overrides ?? {})) {
        const op = `${ep}.overrides["${k}"]`;
        const [cid, field] = [k.slice(0, k.indexOf(".")), k.slice(k.indexOf(".") + 1)];
        if (cid === Transform.id) errors.push(`${op}: transform is set from "at" and "rot" and cannot be overridden`);
        else if (!(cid in asset.components)) errors.push(`${op}: asset "${e.asset}" has no overridable field "${k}"`);
        else {
          const bad = validateOverride(lookup, k, v);
          if (bad.length > 0) for (const m of bad) errors.push(`${op}: ${m}`);
          else if (values.has(cid)) values.get(cid)![field] = v;
        }
      }

      if (errors.length > n) return;
      values.set(Transform.id, { ...values.get(Transform.id), x: e.at.x, y: e.at.y, floor: floor.id, rot: e.rot });
      plan.push({ mapId: e.id, ep, tags: [...(asset.tags ?? [])], overridden: new Set(Object.keys(e.overrides ?? {})), components: [...values.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)) });
    });
  });

  const known = new Map<string, number>();
  plan.forEach((p, i) => p.mapId !== undefined && known.set(p.mapId, i));
  for (const p of plan) {
    for (const [cid, value] of p.components) {
      for (const f of refFields(lookup(cid)!.schema)) {
        const where = p.overridden.has(`${cid}.${f}`) ? `${p.ep}.overrides["${cid}.${f}"]` : `${p.ep}.asset`;
        const v = value[f];
        const items = Array.isArray(v) ? v : [v];
        for (const item of items) {
          if (item === undefined) continue;
          if (typeof item !== "string") errors.push(`${where}: ${cid}.${f} must name a map entity id (a string), got ${JSON.stringify(item)}`);
          else if (!known.has(item)) errors.push(`${where}: ${cid}.${f} refers to unknown entity id "${item}"`);
        }
      }
    }
  }

  if (errors.length > 0) return { ok: false, errors };

  const entities = plan.map(() => world.create());
  const index = new Map<string, EntityId>();
  const assetTags = new Map<EntityId, string[]>();
  plan.forEach((p, i) => {
    const id = entities[i]!;
    for (const [cid, value] of p.components) {
      for (const f of refFields(lookup(cid)!.schema)) {
        const v = value[f];
        if (Array.isArray(v)) value[f] = v.map((x) => entities[known.get(x as string)!]);
        else if (v !== undefined) value[f] = entities[known.get(v as string)!];
      }
      world.add(id, world.componentType(cid)!, value);
    }
    if (p.mapId !== undefined) index.set(p.mapId, id);
    if (p.tags.length > 0) assetTags.set(id, p.tags);
  });
  return { ok: true, entities, index, assetTags };
}
