import { describe, expect, it } from "vitest";
import { World, type ComponentType } from "../../core/src/world.ts";
import { assetLookupFor, componentCheckFor, overrideFieldFor } from "../../core/src/component-schema.ts";
import { Transform } from "../../gameplay-base/src/index.ts";
import { contentHash, loadAssets, validateEntities, parseMap, type AssetLoadResult } from "../src/index.ts";
import { readJson, GAME_ROOT } from "../../../test-utils/fixtures.ts";
import { join } from "node:path";

const Lockable: ComponentType<{ locked: boolean; key: string | undefined }> = {
  id: "lockable",
  defaults: () => ({ locked: false, key: undefined }),
  schema: { locked: { kind: "bool" }, key: { kind: "entityRef", optional: true } },
};
const Routine: ComponentType<{ route: string | undefined; speed: number; stops: Array<{ x: number; y: number }> }> = {
  id: "routine",
  defaults: () => ({ route: undefined, speed: 1, stops: [] }),
  schema: { route: { kind: "string", optional: true }, speed: { kind: "number", min: 0 }, stops: { kind: "list", of: { kind: "vec2" } } },
};

const world = new World(1);
for (const c of [Transform, Lockable, Routine]) world.register(c as ComponentType<unknown>);
const lookup = (id: string) => world.componentType(id) as never;
const check = componentCheckFor(lookup);
const fields = overrideFieldFor(lookup);
const load = (files: Record<string, unknown>) => loadAssets(files, check, fields);
const errorsOf = (r: AssetLoadResult) => (r.ok ? [] : r.errors);

const a = (id: string, rest: Record<string, unknown> = {}) => ({ schemaVersion: 1, id, components: {}, ...rest });
const fixtureAssets = () => ({
  "assets/door.basic.json": a("door.basic", { components: { transform: {}, lockable: {} }, actions: ["open", "close"], tags: ["metal"] }),
  "assets/crate.small.json": a("crate.small", { components: { transform: {} }, tags: ["heavy"] }),
  "assets/guard.basic.json": a("guard.basic", { components: { transform: {}, routine: { speed: 1.5 } } }),
});

describe("asset file validation", () => {
  it("names file and field for a bad component value", () => {
    const r = load({ "assets/door.basic.json": a("door.basic", { components: { lockable: { locked: "yes" } } }) });
    expect(errorsOf(r)).toEqual(['assets/door.basic.json: components.lockable.locked: must be a boolean, got "yes"']);
  });

  it("names an unknown component and an unknown field", () => {
    const r = load({ "assets/x.json": a("x.y", { components: { ghost: {}, lockable: { lockd: true } } }) });
    expect(errorsOf(r)).toEqual([
      'assets/x.json: components.ghost: unknown component "ghost"',
      "assets/x.json: components.lockable.lockd: unknown field",
    ]);
  });

  it("reports every problem across files, in sorted file order", () => {
    const r = load({
      "b.json": { schemaVersion: 1, id: "Bad Id", components: [], tags: ["a", "a"], art: { visual: { tint: "red", ambient: 2 } }, extra: 1 },
      "a.json": { id: "a.a", components: {} },
    });
    expect(errorsOf(r)).toEqual([
      "a.json: schemaVersion: must be a positive integer schema version, got undefined",
      "b.json: extra: unknown field",
      'b.json: id: must be a lowercase dotted id like "door.basic", got "Bad Id"',
      "b.json: components: must be an object of component id to values",
      'b.json: tags[1]: duplicate "a"',
      'b.json: art.visual.tint: must be a #rrggbb colour, got "red"',
      "b.json: art.visual.ambient: must be a number from 0 to 1, got 2",
    ]);
  });

  it("rejects a newer schema version and duplicate ids", () => {
    expect(errorsOf(load({ "n.json": a("n.n", { schemaVersion: 9 }) }))[0]).toMatch(/^n\.json: schemaVersion: asset schema version 9 is newer/);
    const r = load({ "1.json": a("d.d"), "2.json": a("d.d") });
    expect(errorsOf(r)).toEqual(['2.json: id: duplicate asset id "d.d" (first defined in 1.json)']);
  });

  it("rejects actionsReplace without extends", () => {
    expect(errorsOf(load({ "f.json": a("f.f", { actionsReplace: true }) }))).toEqual(["f.json: actionsReplace: has no effect without extends"]);
  });
});

describe("extends", () => {
  const base = {
    "base.json": a("base.thing", {
      label: "Thing",
      category: "prop",
      components: { transform: {}, routine: { speed: 2, stops: [{ x: 1, y: 1 }] } },
      actions: ["look", "push"],
      tags: ["metal", "heavy"],
      art: { sprite: "thing", visual: { tint: "#112233", ambient: 0.5 } },
      editor: { palette: { group: "Props", order: 5 }, rotatable: true, footprint: { w: 2, h: 2 } },
    }),
  };

  it("merges per field, unions tags and actions, overrides art", () => {
    const r = load({
      ...base,
      "kid.json": a("kid.one", {
        extends: "base.thing",
        components: { routine: { speed: 3 }, lockable: { locked: true } },
        actions: ["push", "open"],
        tags: ["heavy", "red"],
        art: { visual: { ambient: 0.9 } },
        editor: { palette: { group: "Doors" }, placeable: true },
      }),
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const kid = r.registry.get("kid.one")!;
    expect(kid.chain).toEqual(["base.thing"]);
    expect(kid.components).toEqual({
      lockable: { locked: true },
      routine: { speed: 3, stops: [{ x: 1, y: 1 }] },
      transform: {},
    });
    expect(kid.actions).toEqual(["look", "push", "open"]);
    expect(kid.tags).toEqual(["metal", "heavy", "red"]);
    expect(kid.art).toEqual({ sprite: "thing", visual: { tint: "#112233", ambient: 0.9 } });
    expect(kid.editor).toEqual({
      palette: { group: "Doors", order: 5 },
      footprint: { w: 2, h: 2 },
      rotatable: true,
      snap: "tile",
      placeable: true,
      params: [],
    });
    expect(kid.label).toBe("Thing");
    expect(kid.category).toBe("prop");
    expect(r.registry.get("base.thing")!.components.routine).toEqual({ speed: 2, stops: [{ x: 1, y: 1 }] });
  });

  it("actionsReplace drops the parent's actions", () => {
    const r = load({ ...base, "k.json": a("k.k", { extends: "base.thing", actions: ["open"], actionsReplace: true }) });
    expect(r.ok && r.registry.get("k.k")!.actions).toEqual(["open"]);
  });

  it("resolves multiple levels regardless of file order", () => {
    const files = {
      "c.json": a("c.c", { extends: "b.b", tags: ["c"], components: { lockable: { locked: true } } }),
      "a.json": a("a.a", { tags: ["a"], components: { transform: { x: 1 }, lockable: { locked: false } } }),
      "b.json": a("b.b", { extends: "a.a", tags: ["b"], components: { transform: { y: 2 } } }),
    };
    const r = load(files);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const c = r.registry.get("c.c")!;
    expect(c.chain).toEqual(["b.b", "a.a"]);
    expect(c.components).toEqual({ lockable: { locked: true }, transform: { x: 1, y: 2 } });
    expect(c.tags).toEqual(["a", "b", "c"]);
    const rev = load(Object.fromEntries(Object.entries(files).reverse()));
    expect(rev.ok && rev.registry.hash()).toBe(r.registry.hash());
  });

  it("names a missing parent", () => {
    expect(errorsOf(load({ "k.json": a("k.k", { extends: "nope.nope" }) }))).toEqual(['k.json: extends: unknown asset "nope.nope"']);
  });

  it("detects cycles once and names the loop", () => {
    const r = load({
      "a.json": a("a.a", { extends: "b.b" }),
      "b.json": a("b.b", { extends: "c.c" }),
      "c.json": a("c.c", { extends: "a.a" }),
      "d.json": a("d.d", { extends: "a.a" }),
    });
    expect(errorsOf(r)).toEqual(["a.json: extends: cycle a.a -> b.b -> c.c -> a.a"]);
  });

  it("rejects self extends", () => {
    expect(errorsOf(load({ "s.json": a("s.s", { extends: "s.s" }) }))).toEqual(["s.json: extends: an asset cannot extend itself"]);
  });
});

describe("registry", () => {
  it("is versioned and hashable like the other kinds", () => {
    const h = contentHash("asset", a("x.y"));
    expect(contentHash("asset", { ...a("x.y"), actions: [], tags: [], actionsReplace: false })).toBe(h);
    expect(contentHash("asset", a("x.z"))).not.toBe(h);
  });

  it("feeds map override validation with real assets", () => {
    const r = load(fixtureAssets());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const map = parseMap(readJson(join(GAME_ROOT, "maps", "test-map.json")));
    const find = assetLookupFor(r.registry.componentMap(), lookup);
    expect(validateEntities(map, find)).toEqual([]);
    const bad = JSON.parse(JSON.stringify(map));
    bad.floors[0].entities[1].overrides = { "lockable.locked": true };
    bad.floors[0].entities[2].asset = "guard.ghost";
    expect(validateEntities(bad, find)).toEqual([
      'floors[0].entities[1].overrides["lockable.locked"]: asset "crate.small" has no overridable field "lockable.locked"',
      'floors[0].entities[2].asset: unknown asset "guard.ghost"',
    ]);
  });

  it("loads 500 generated assets with chains quickly", () => {
    const files: Record<string, unknown> = {};
    for (let i = 0; i < 500; i++)
      files[`assets/gen${i}.json`] = a(`gen.a${i}`, {
        ...(i % 10 === 0 ? {} : { extends: `gen.a${i - 1}` }),
        components: { transform: { x: i }, routine: { speed: i % 7 } },
        tags: [`t${i % 5}`],
      });
    const t = performance.now();
    const r = load(files);
    const ms = performance.now() - t;
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.registry.size).toBe(500);
      expect(r.registry.get("gen.a9")!.chain).toHaveLength(9);
    }
    expect(ms).toBeLessThan(1000);
  });
});

describe("editor block", () => {
  const ed = (editor: unknown, rest: Record<string, unknown> = {}) => ({ "e.json": a("e.e", { components: { transform: {}, lockable: {}, routine: {} }, editor, ...rest }) });
  const errs = (editor: unknown, rest?: Record<string, unknown>) => errorsOf(load(ed(editor, rest)));
  const good = { palette: { group: "Doors" } };

  it("fills defaults for an asset without an editor block, and it stays out of the palette", () => {
    const r = load({ "x.json": a("x.x") });
    expect(r.ok && r.registry.get("x.x")!.editor).toEqual({ footprint: { w: 1, h: 1 }, rotatable: false, snap: "tile", placeable: true, params: [] });
  });

  it("names file and field for bad shapes", () => {
    expect(errs({ ...good, palette: { group: "", order: 1.5, icon: "a b", extra: 1 }, footprint: { w: 0, h: "2" }, rotatable: "y", snap: "wall", placeable: 1, nope: 1 })).toEqual([
      "e.json: editor.nope: unknown field",
      "e.json: editor.palette.extra: unknown field",
      'e.json: editor.palette.group: must be a non-empty string, got ""',
      "e.json: editor.palette.order: must be an integer, got 1.5",
      'e.json: editor.palette.icon: must be an art icon id without spaces, got "a b"',
      "e.json: editor.footprint.w: must be an integer from 1 to 32, got 0",
      'e.json: editor.footprint.h: must be an integer from 1 to 32, got "2"',
      'e.json: editor.rotatable: must be a boolean, got "y"',
      "e.json: editor.placeable: must be a boolean, got 1",
      'e.json: editor.snap: must be one of tile, edge, got "wall"',
    ]);
    expect(errs("props")).toEqual(["e.json: editor: must be an object"]);
  });

  it("needs a palette group on a placeable asset, but not on an abstract one or one without an editor block", () => {
    expect(errs({ rotatable: true })).toEqual(["e.json: editor.palette.group: a placeable asset needs a palette group (set it here or on a parent, or set placeable to false)"]);
    expect(errs({ placeable: false })).toEqual([]);
  });

  it("checks param shapes and defaults", () => {
    const p = (o: Record<string, unknown>) => errs({ ...good, params: [{ key: "lockable.locked", label: "L", type: "bool", ...o }] });
    expect(p({ default: "no" })).toEqual(['e.json: editor.params[0].default: must be a boolean, got "no"']);
    expect(p({ min: 1 })).toEqual(['e.json: editor.params[0].min: only applies to type "number", not "bool"']);
    expect(p({ type: "tri" })).toEqual(['e.json: editor.params[0].type: must be one of number, string, bool, entityRef, enum, got "tri"']);
    expect(p({ key: "locked", label: "" })).toEqual(['e.json: editor.params[0].key: must be "component.field", got "locked"', "e.json: editor.params[0].label: must be a non-empty string"]);
    expect(p({ type: "number", min: 5, max: 1, step: 0, default: 9 })).toEqual([
      "e.json: editor.params[0].step: must be a number greater than 0, got 0",
      "e.json: editor.params[0].min: is greater than max (1)",
      "e.json: editor.params[0].default: must be <= max 1, got 9",
    ]);
    expect(p({ type: "enum" })).toEqual(["e.json: editor.params[0].options: is required and must be a non-empty array of strings"]);
    expect(p({ type: "enum", options: ["a", "a"], default: "b" })).toEqual(['e.json: editor.params[0].options[1]: duplicate "a"', 'e.json: editor.params[0].default: must be one of the options, got "b"']);
    expect(p({ type: "entityRef", default: 3, target: {} })).toEqual([
      "e.json: editor.params[0].default: an entityRef param cannot have a default (map entity ids are per map)",
      'e.json: editor.params[0].target: needs "tag" or "assetPrefix"',
    ]);
    expect(errs({ ...good, params: [{ key: "lockable.locked", label: "A", type: "bool" }, { key: "lockable.locked", label: "B", type: "bool" }] })).toEqual([
      'e.json: editor.params[1].key: duplicate param "lockable.locked"',
    ]);
  });

  it("catches param and component schema mismatches", () => {
    const p = (key: string, type: string, o: Record<string, unknown> = {}) => errs({ ...good, params: [{ key, label: "P", type, ...o }] });
    expect(p("lockable.locked", "number")).toEqual(['e.json: editor.params[0].type: "number" does not match lockable.locked, a bool field']);
    expect(p("lockable.key", "string")).toEqual(['e.json: editor.params[0].type: "string" does not match lockable.key, a entityRef field']);
    expect(p("lockable.nope", "bool")).toEqual(['e.json: editor.params[0].key: "lockable.nope": component "lockable" has no field "nope"']);
    expect(p("routine.stops", "string")).toEqual(['e.json: editor.params[0].key: "routine.stops": field of kind list cannot be overridden (overrides are flat)']);
    expect(p("transform.x", "number")).toEqual(['e.json: editor.params[0].key: "transform.x": transform is set from "at" and "rot" and cannot be a param']);
    expect(p("ghost.x", "bool")).toEqual(['e.json: editor.params[0].key: "ghost.x": asset has no component "ghost"']);
    expect(p("routine.speed", "number", { min: 0 })).toEqual([]);
  });

  it("checks enum options and number ranges against the field", () => {
    const Mode: ComponentType<{ mode: string; n: number }> = {
      id: "mode",
      defaults: () => ({ mode: "a", n: 1 }),
      schema: { mode: { kind: "string", enum: ["a", "b"] }, n: { kind: "number", min: 0, max: 10, int: true } },
    };
    const w = new World(1);
    w.register(Mode as ComponentType<unknown>);
    const lk = (id: string) => w.componentType(id) as never;
    const run = (params: unknown[]) =>
      errorsOf(loadAssets({ "m.json": a("m.m", { components: { mode: {} }, editor: { palette: { group: "G" }, params } }) }, componentCheckFor(lk), overrideFieldFor(lk)));
    expect(run([{ key: "mode.mode", label: "M", type: "enum", options: ["a", "c"] }])).toEqual(['m.json: editor.params[0].options[1]: "c" is not allowed by mode.mode ("a", "b")']);
    expect(run([{ key: "mode.mode", label: "M", type: "string" }])).toEqual(['m.json: editor.params[0].type: mode.mode only allows "a", "b"; use type "enum"']);
    expect(run([{ key: "mode.mode", label: "M", type: "enum", options: ["b"] }])).toEqual([]);
    expect(run([{ key: "mode.n", label: "N", type: "number", min: -1, max: 20, step: 0.5 }])).toEqual([
      "m.json: editor.params[0].min: -1 is below the field minimum 0",
      "m.json: editor.params[0].max: 20 is above the field maximum 10",
      "m.json: editor.params[0].step: mode.n is an integer field, got 0.5",
    ]);
  });

  it("merges along extends: palette per key, params by key, footprint whole, placeable not inherited", () => {
    const r = load({
      "p.json": a("p.base", {
        components: { lockable: {}, routine: {} },
        editor: {
          palette: { group: "Doors", order: 1 },
          footprint: { w: 3, h: 1 },
          snap: "edge",
          placeable: false,
          params: [
            { key: "lockable.locked", label: "Locked", type: "bool" },
            { key: "routine.speed", label: "Speed", type: "number", default: 1 },
          ],
        },
      }),
      "c.json": a("p.kid", {
        extends: "p.base",
        editor: {
          palette: { order: 2, icon: "icon.k" },
          footprint: { w: 1, h: 2 },
          params: [{ key: "routine.speed", label: "Pace", type: "number", default: 2 }, { key: "routine.route", label: "Route", type: "string" }],
        },
      }),
    });
    expect(errorsOf(r)).toEqual([]);
    if (!r.ok) return;
    expect(r.registry.get("p.kid")!.editor).toEqual({
      palette: { group: "Doors", order: 2, icon: "icon.k" },
      footprint: { w: 1, h: 2 },
      rotatable: false,
      snap: "edge",
      placeable: true,
      params: [
        { key: "lockable.locked", label: "Locked", type: "bool" },
        { key: "routine.speed", label: "Pace", type: "number", default: 2 },
        { key: "routine.route", label: "Route", type: "string" },
      ],
    });
    expect([...r.registry.abstractIds()]).toEqual(["p.base"]);
  });

  it("reports an inherited param problem once, at the file that wrote it", () => {
    const r = load({
      "p.json": a("p.base", { components: { lockable: {} }, editor: { placeable: false, params: [{ key: "lockable.locked", label: "L", type: "number" }] } }),
      "c.json": a("p.kid", { extends: "p.base", editor: { palette: { group: "G" } } }),
    });
    expect(errorsOf(r)).toEqual(['p.json: editor.params[0].type: "number" does not match lockable.locked, a bool field']);
  });

  it("rejects placing an abstract asset in a map", () => {
    const r = load({ "p.json": a("p.base", { components: { lockable: {} }, editor: { placeable: false } }), ...fixtureAssets() });
    expect(errorsOf(r)).toEqual([]);
    if (!r.ok) return;
    const find = assetLookupFor(r.registry.componentMap(), lookup, r.registry.abstractIds());
    const map = parseMap(readJson(join(GAME_ROOT, "maps", "test-map.json")));
    const bad = JSON.parse(JSON.stringify(map));
    bad.floors[0].entities[0].asset = "p.base";
    expect(validateEntities(bad, find)).toEqual(['floors[0].entities[0].asset: asset "p.base" is abstract (editor.placeable is false) and cannot be placed']);
  });
});
