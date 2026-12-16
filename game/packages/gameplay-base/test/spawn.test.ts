import { describe, expect, it } from "vitest";
import { World, assetLookupFor, componentCheckFor, overrideFieldFor, type ComponentType } from "@llmstealth/core";
import { loadAssets, parseMap, validateEntities, type MapData } from "../../schema/src/index.ts";
import { readAssetFiles } from "../../headless/src/asset-files.ts";
import { GAME_ROOT, loadFixture } from "../../../test-utils/fixtures.ts";
import { Transform, registerBase, spawnMap } from "../src/index.ts";
import { join } from "node:path";

const Furniture: ComponentType<{ height: number; solid: boolean; tags: string[] }> = {
  id: "furniture",
  defaults: () => ({ height: 1, solid: false, tags: [] }),
  schema: { height: { kind: "number", min: 0 }, solid: { kind: "bool" }, tags: { kind: "list", of: { kind: "string" } } },
};

const Lockable: ComponentType<{ locked: boolean; kind: string; hint: string; key: string | undefined; opener: string | undefined }> = {
  id: "lockable",
  defaults: () => ({ locked: false, kind: "key", hint: "", key: undefined, opener: undefined }),
  schema: {
    locked: { kind: "bool" },
    kind: { kind: "string", enum: ["key", "keypad"] },
    hint: { kind: "string" },
    key: { kind: "entityRef", optional: true },
    opener: { kind: "entityRef", optional: true },
  },
};

function setup(extraAssets: Record<string, unknown> = {}) {
  const world = new World(1);
  registerBase(world);
  world.register(Furniture as ComponentType<unknown>);
  world.register(Lockable as ComponentType<unknown>);
  const lookup = (id: string) => world.componentType(id);
  const files = {
    ...readAssetFiles(join(GAME_ROOT, "content", "test-assets")),
    "lamp.json": { schemaVersion: 1, id: "lamp", components: { transform: {}, furniture: { tags: ["lit"] } } },
    "ghost.json": { schemaVersion: 1, id: "ghost", components: {} },
    ...extraAssets,
  };
  const r = loadAssets(files, componentCheckFor(lookup), overrideFieldFor(lookup));
  if (!r.ok) throw new Error(r.errors.join("\n"));
  return { world, lookup, registry: r.registry };
}

const mapWith = (floors: Array<{ id: number; entities?: unknown[] }>): MapData => {
  const m = loadFixture("two-floor");
  m.floors = [0, 1].map((i) => ({ ...m.floors[i], id: floors[i]?.id ?? i, entities: floors[i]?.entities }));
  return parseMap(m);
};
const ent = (asset: string, x: number, y: number, extra: Record<string, unknown> = {}) => ({ asset, at: { x, y }, rot: 0, ...extra });

describe("spawnMap", () => {
  it("places a table from JSON with transform at the tile and an override applied", () => {
    const { world, lookup, registry } = setup();
    const map = mapWith([{ id: 0, entities: [ent("table", 4, 5, { id: "table-1", rot: 90, overrides: { "furniture.height": 1.2 } })] }]);
    const r = spawnMap(world, map, registry, lookup);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const id = r.index.get("table-1")!;
    expect(world.get(id, Transform)).toEqual({ x: 4, y: 5, floor: 0, rot: 90 });
    expect(world.get(id, Furniture)).toEqual({ height: 1.2, solid: true, tags: [] });
  });

  it("writes the floor id and spawns in floor order then array order", () => {
    const { world, lookup, registry } = setup();
    const map = mapWith([
      { id: 0, entities: [ent("table", 1, 1, { id: "a" }), ent("lamp", 2, 2, { id: "b" })] },
      { id: 1, entities: [ent("table", 3, 3, { id: "c" })] },
    ]);
    const r = spawnMap(world, map, registry, lookup);
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.entities).toEqual([1, 2, 3]);
    expect([...r.index]).toEqual([["a", 1], ["b", 2], ["c", 3]]);
    expect(world.get(3, Transform)!.floor).toBe(1);
  });

  it("is deterministic: two runs give the same world", () => {
    const run = () => {
      const { world, lookup, registry } = setup();
      const map = mapWith([{ id: 0, entities: [ent("table", 1, 1), ent("lamp", 2, 2, { overrides: { "furniture.solid": true } })] }, { id: 1, entities: [ent("table", 3, 3)] }]);
      spawnMap(world, map, registry, lookup);
      return JSON.stringify([world.dump("transform"), world.dump("furniture")]);
    };
    expect(run()).toBe(run());
  });

  it("adds a transform to an asset that has none", () => {
    const { world, lookup, registry } = setup();
    const r = spawnMap(world, mapWith([{ id: 0, entities: [ent("ghost", 6, 7, { id: "g" })] }]), registry, lookup);
    if (!r.ok) throw new Error(r.errors.join());
    expect(world.get(r.index.get("g")!, Transform)).toEqual({ x: 6, y: 7, floor: 0, rot: 0 });
  });

  it("applies asset values then overrides, and entities share nothing with the registry or each other", () => {
    const { world, lookup, registry } = setup();
    const before = JSON.stringify(registry.get("lamp"));
    const map = mapWith([{ id: 0, entities: [ent("lamp", 1, 1), ent("lamp", 2, 2, { overrides: { "furniture.height": 3 } })] }]);
    const r = spawnMap(world, map, registry, lookup);
    if (!r.ok) throw new Error(r.errors.join());
    const [a, b] = r.entities.map((e) => world.get(e, Furniture)!);
    expect(a!.height).toBe(1);
    expect(b!.height).toBe(3);
    expect(a!.tags).toEqual(["lit"]);
    expect(a!.tags).not.toBe(b!.tags);
    a!.tags.push("mutated");
    expect(b!.tags).toEqual(["lit"]);
    expect(registry.get("lamp")!.components.furniture!.tags).toEqual(["lit"]);
    expect(JSON.stringify(registry.get("lamp"))).toBe(before);
    expect(registry.get("lamp")!.components.furniture!.tags).not.toBe(a!.tags);
  });

  it("reports an unknown asset like validateEntities does, and spawns nothing", () => {
    const { world, lookup, registry } = setup();
    const map = mapWith([{ id: 0, entities: [ent("table", 1, 1), ent("sofa", 2, 2)] }, { id: 1, entities: [ent("lamp", 3, 3), ent("rug", 4, 4)] }]);
    const r = spawnMap(world, map, registry, lookup);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    const expected = validateEntities(map, assetLookupFor(registry.componentMap(), lookup));
    expect(expected).toEqual(['floors[0].entities[1].asset: unknown asset "sofa"', 'floors[1].entities[1].asset: unknown asset "rug"']);
    expect(r.errors).toEqual(expected);
    expect(world.entities()).toEqual([]);
  });

  it("is all-or-nothing for bad overrides too, listing every problem", () => {
    const { world, lookup, registry } = setup();
    const map = {
      floors: [{ id: 0, entities: [
        ent("table", 1, 1),
        ent("table", 2, 2, { overrides: { "furniture.height": -1 } }),
        ent("table", 3, 3, { overrides: { "furniture.nope": 1, "lockable.locked": true, "transform.x": 9 } }),
      ] }],
    };
    const r = spawnMap(world, map as never, registry, lookup);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors).toHaveLength(4);
    expect(r.errors[0]).toContain('floors[0].entities[1].overrides["furniture.height"]');
    expect(r.errors[1]).toContain('floors[0].entities[2].overrides["furniture.nope"]');
    expect(r.errors.some((e) => e.includes("lockable.locked"))).toBe(true);
    expect(world.entities()).toEqual([]);
  });

  it("rejects an asset using a component the world has not registered, and duplicate map ids", () => {
    const { world, lookup, registry } = setup();
    const bare = new World(1);
    registerBase(bare);
    const r1 = spawnMap(bare, mapWith([{ id: 0, entities: [ent("table", 1, 1)] }]), registry, lookup);
    expect(r1.ok).toBe(false);
    expect(bare.entities()).toEqual([]);
    const r2 = spawnMap(world, { floors: [{ id: 0, entities: [ent("table", 1, 1, { id: "x" }), ent("table", 2, 2, { id: "x" })] }] } as never, registry, lookup);
    expect(r2.ok).toBe(false);
    expect(world.entities()).toEqual([]);
  });

  it("honours deferred changes when called inside a phase", () => {
    const { world, lookup, registry } = setup();
    world.beginPhase();
    const r = spawnMap(world, mapWith([{ id: 0, entities: [ent("table", 1, 1)] }]), registry, lookup);
    if (!r.ok) throw new Error(r.errors.join());
    expect(world.query(Transform)).toEqual([]);
    world.endPhase();
    expect(world.query(Transform)).toEqual(r.entities);
  });
});

describe("abstract assets", () => {
  it("rejects placing an abstract parent with a path error and spawns nothing", () => {
    const { world, lookup, registry } = setup();
    const map = mapWith([{ id: 0, entities: [ent("table", 1, 1), ent("furniture.base", 2, 2)] }]);
    const r = spawnMap(world, map, registry, lookup);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    const expected = ['floors[0].entities[1].asset: asset "furniture.base" is abstract (editor.placeable is false) and cannot be placed'];
    expect(r.errors).toEqual(expected);
    expect(validateEntities(map, assetLookupFor(registry.componentMap(), lookup, registry.abstractIds()))).toEqual(expected);
    expect(world.entities()).toEqual([]);
  });

  it("places the door asset with its own params as overrides", () => {
    const { world, lookup, registry } = setup();
    const r = spawnMap(world, mapWith([{ id: 0, entities: [ent("door.basic", 3, 3, { id: "d", overrides: { "lockable.locked": true, "lockable.kind": "keypad" } })] }]), registry, lookup);
    if (!r.ok) throw new Error(r.errors.join());
    expect(world.get(r.index.get("d")!, Lockable)).toMatchObject({ locked: true, kind: "keypad" });
  });
});

describe("readAssetFiles", () => {
  it("reads the test assets directory with relative keys", () => {
    expect(Object.keys(readAssetFiles(join(GAME_ROOT, "content", "test-assets")))).toEqual(["door.basic.json", "furniture.base.json", "table.json"]);
  });
});

