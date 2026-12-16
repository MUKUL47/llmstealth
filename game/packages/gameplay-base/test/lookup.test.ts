import { describe, expect, it } from "vitest";
import { Rng, World, componentCheckFor, overrideFieldFor, type ComponentType, type EntityId } from "@llmstealth/core";
import { loadAssets, parseMap, type MapData } from "../../schema/src/index.ts";
import { loadFixture } from "../../../test-utils/fixtures.ts";
import { Lockable, Lookup, Tagged, Transform, bindLookup, lookupOf, registerBase, spawnMap } from "../src/index.ts";

const files = {
  "switch.json": { schemaVersion: 1, id: "switch", tags: ["switch", "tech"], components: { transform: {} }, editor: { palette: { group: "Test" } } },
  "door.json": {
    schemaVersion: 1,
    id: "door",
    tags: ["door"],
    components: { transform: {}, lockable: {} },
    editor: { palette: { group: "Test" }, params: [{ key: "lockable.opener", label: "Opened by", type: "entityRef" }] },
  },
  "crate.json": { schemaVersion: 1, id: "crate", tags: ["tech"], components: { transform: {} }, editor: { palette: { group: "Test" } } },
};

function setup() {
  const world = new World(1);
  registerBase(world);
  world.register(Lockable as ComponentType<unknown>);
  world.register(Tagged as ComponentType<unknown>);
  const lookup = (id: string) => world.componentType(id);
  const r = loadAssets(files, componentCheckFor(lookup), overrideFieldFor(lookup));
  if (!r.ok) throw new Error(r.errors.join("\n"));
  return { world, lookup, registry: r.registry };
}

const ent = (asset: string, x: number, id?: string, overrides?: Record<string, string>) => ({ asset, at: { x, y: 3 }, rot: 0, ...(id ? { id } : {}), ...(overrides ? { overrides } : {}) });
const mapWith = (entities: unknown[]): MapData => {
  const m = loadFixture("two-floor");
  m.floors = [{ ...m.floors[0], id: 0, entities }, { ...m.floors[1], id: 1, entities: undefined }];
  return parseMap(m);
};

describe("named lookup", () => {
  it("maps map ids to entity ids and back, and forgets destroyed entities", () => {
    const { world, lookup, registry } = setup();
    const r = spawnMap(world, mapWith([ent("crate", 1), ent("switch", 2, "sw-1"), ent("door", 3, "door-office")]), registry, lookup);
    if (!r.ok) throw new Error(r.errors.join());
    const l = bindLookup(world, r);
    expect(l.byName("sw-1")).toBe(2);
    expect(l.byName("door-office")).toBe(3);
    expect(l.nameOf(3)).toBe("door-office");
    expect(l.nameOf(1)).toBeUndefined();
    expect(l.byName("nope")).toBeUndefined();
    expect(lookupOf(world)).toBe(l);
    world.destroy(2);
    expect(l.byName("sw-1")).toBeUndefined();
    expect(l.nameOf(2)).toBeUndefined();
  });

  it("is not part of the hashed state: respawning gives the same ids", () => {
    const run = () => {
      const { world, lookup, registry } = setup();
      const r = spawnMap(world, mapWith([ent("switch", 2, "b"), ent("door", 3, "a")]), registry, lookup);
      if (!r.ok) throw new Error(r.errors.join());
      return [...r.index];
    };
    expect(run()).toEqual(run());
  });

  it("rejects duplicate map ids in the map schema and in spawn", () => {
    const { world, lookup, registry } = setup();
    const dup = [ent("switch", 1, "x"), ent("switch", 2, "x")];
    expect(() => mapWith(dup)).toThrow(/duplicate entity id "x"/);
    const r = spawnMap(world, { floors: [{ id: 0, entities: dup }] }, registry, lookup);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toContain('duplicate entity id "x"');
    expect(world.entities()).toEqual([]);
  });
});

describe("entityRef resolution", () => {
  it("turns a map id into the entity id, wherever the target sits in the file", () => {
    const { world, lookup, registry } = setup();
    const r = spawnMap(world, mapWith([ent("door", 3, "door-office", { "lockable.opener": "sw-1" }), ent("switch", 2, "sw-1")]), registry, lookup);
    if (!r.ok) throw new Error(r.errors.join());
    expect(world.get(r.index.get("door-office")!, Lockable)!.opener).toBe(r.index.get("sw-1"));
    expect(typeof world.get(1, Lockable)!.opener).toBe("number");
  });

  it("fails the whole spawn with the field path when the target does not exist", () => {
    const { world, lookup, registry } = setup();
    const r = spawnMap(world, mapWith([ent("switch", 2, "sw-1"), ent("door", 3, "d", { "lockable.opener": "sw-9" })]), registry, lookup);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toEqual(['floors[0].entities[1].overrides["lockable.opener"]: lockable.opener refers to unknown entity id "sw-9"']);
    expect(world.entities()).toEqual([]);
  });

  it("leaves an unset opener unset", () => {
    const { world, lookup, registry } = setup();
    const r = spawnMap(world, mapWith([ent("door", 3, "d")]), registry, lookup);
    if (!r.ok) throw new Error(r.errors.join());
    expect(world.get(1, Lockable)!.opener).toBeUndefined();
  });
});

describe("tag index", () => {
  it("lists asset tags in ascending entity order", () => {
    const { world, lookup, registry } = setup();
    const r = spawnMap(world, mapWith([ent("crate", 1), ent("switch", 2, "s"), ent("door", 3), ent("crate", 4)]), registry, lookup);
    if (!r.ok) throw new Error(r.errors.join());
    const l = bindLookup(world, r);
    expect(l.withTag("tech")).toEqual([1, 2, 4]);
    expect(l.withTag("door")).toEqual([3]);
    expect(l.withTag("none")).toEqual([]);
    expect(l.tagsOf(2)).toEqual(["switch", "tech"]);
  });

  it("follows per-entity tags and destroys at the next sync", () => {
    const { world, lookup, registry } = setup();
    const r = spawnMap(world, mapWith([ent("crate", 1), ent("crate", 2)]), registry, lookup);
    if (!r.ok) throw new Error(r.errors.join());
    const l = bindLookup(world, r);
    world.add(2, Tagged, { tags: ["loot", "tech"] });
    l.sync();
    expect(l.withTag("loot")).toEqual([2]);
    expect(l.withTag("tech")).toEqual([1, 2]);
    world.destroy(1);
    l.sync();
    expect(l.withTag("tech")).toEqual([2]);
    world.remove(2, Tagged);
    l.sync();
    expect(l.withTag("loot")).toEqual([]);
  });

  it("equals a full rebuild after seeded random create, destroy and tag edits", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { world, lookup, registry } = setup();
      const r = spawnMap(world, mapWith([ent("crate", 1), ent("switch", 2), ent("door", 3), ent("crate", 4)]), registry, lookup);
      if (!r.ok) throw new Error(r.errors.join());
      const l = bindLookup(world, r);
      const rng = new Rng(seed);
      const pool = ["a", "b", "c", "tech", "door"];
      const live = () => world.entities();
      for (let step = 0; step < 200; step++) {
        const roll = rng.int(10);
        const es = live();
        if (roll < 3) {
          const e = world.create();
          world.add(e, Transform, {});
          if (rng.int(2) === 0) world.add(e, Tagged, { tags: [pool[rng.int(pool.length)]!, pool[rng.int(pool.length)]!] });
        } else if (roll < 5 && es.length > 0) world.destroy(es[rng.int(es.length)]!);
        else if (roll < 8 && es.length > 0) world.add(es[rng.int(es.length)]!, Tagged, { tags: [pool[rng.int(pool.length)]!] });
        else if (es.length > 0) world.remove(es[rng.int(es.length)]!, Tagged);
        if (rng.int(3) === 0) {
          l.sync();
          const fresh = new Lookup(world, { index: r.index, assetTags: r.assetTags });
          fresh.rebuild();
          expect(l.snapshot()).toBe(fresh.snapshot());
          expect(l.snapshot()).toBe(oracle(world, r.assetTags));
        }
      }
    }
  });
});

function oracle(world: World, assetTags: Map<EntityId, string[]>): string {
  const by = new Map<string, EntityId[]>();
  for (const e of world.entities()) {
    const t = new Set([...(assetTags.get(e) ?? []), ...(world.get(e, Tagged)?.tags ?? [])]);
    for (const tag of t) by.set(tag, [...(by.get(tag) ?? []), e]);
  }
  return [...by.keys()].sort().map((t) => `${t}: ${by.get(t)!.join(",")}`).join("\n");
}
