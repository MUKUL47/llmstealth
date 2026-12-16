import { describe, expect, it } from "vitest";
import {
  applyDiff,
  assetLookupFor,
  checkComponentType,
  diffFromDefaults,
  overrideKeys,
  validate,
  validateOverride,
  type ComponentLookup,
} from "../src/component-schema.ts";
import { PluginManager, type Plugin } from "../src/plugin.ts";
import { World, type ComponentType } from "../src/world.ts";

interface Door {
  open: boolean;
  locked: boolean;
  kind: string;
  key: string | undefined;
  pos: { x: number; y: number };
  route: Array<{ x: number; y: number }>;
  hp: number;
}

const Door: ComponentType<Door> = {
  id: "door",
  defaults: () => ({ open: false, locked: false, kind: "wood", key: undefined, pos: { x: 0, y: 0 }, route: [], hp: 10 }),
  schema: {
    open: { kind: "bool" },
    locked: { kind: "bool" },
    kind: { kind: "string", enum: ["wood", "steel"] },
    key: { kind: "entityRef", optional: true },
    pos: { kind: "vec2" },
    route: { kind: "list", of: { kind: "vec2" }, maxLength: 3 },
    hp: { kind: "number", int: true, min: 0, max: 100 },
  },
};

const w = new World(1);
w.register(Door);
const lookup: ComponentLookup = (id) => w.componentType(id);

describe("validate", () => {
  it("accepts the defaults and a full value", () => {
    expect(validate(lookup, "door", Door.defaults())).toEqual([]);
    expect(validate(lookup, "door", { ...Door.defaults(), key: "k1", route: [{ x: 1, y: 2 }] })).toEqual([]);
  });

  it("names an unknown component", () => {
    expect(validate(lookup, "dor", {})).toEqual(['unknown component "dor"']);
  });

  it("reports every bad field with its path", () => {
    const v = { ...Door.defaults(), hp: 1.5, kind: "glass", open: "yes", pos: { x: 1 }, route: [{ x: 0, y: 0 }, 3, { x: 1, y: 1 }, { x: 2, y: 2 }], key: 0, extra: 1 };
    expect(validate(lookup, "door", v)).toEqual([
      'door.extra: unknown field',
      'door.open: must be a boolean, got "yes"',
      'door.kind: must be one of "wood", "steel", got "glass"',
      "door.key: must be an entity id (non-empty string or integer >= 1), got 0",
      "door.pos.y: must be a finite number, got undefined",
      "door.route: must have at most 3 items, got 4",
      "door.route[1]: must be { x, y }, got 3",
      "door.hp: must be an integer, got 1.5",
    ]);
  });

  it("checks min, max, missing required fields and NaN", () => {
    expect(validate(lookup, "door", { ...Door.defaults(), hp: 101 })).toEqual(["door.hp: must be <= 100, got 101"]);
    expect(validate(lookup, "door", { ...Door.defaults(), hp: -1 })).toEqual(["door.hp: must be >= 0, got -1"]);
    expect(validate(lookup, "door", { ...Door.defaults(), hp: NaN })).toEqual(["door.hp: must be a finite number, got null"]);
    const { open: _o, ...rest } = Door.defaults();
    expect(validate(lookup, "door", rest)).toEqual(["door.open: is required"]);
    expect(validate(lookup, "door", 5)).toEqual(["door: must be an object, got 5"]);
  });
});

describe("checkComponentType", () => {
  it("rejects dotted ids, missing schema, bad specs and defaults that fail their own schema", () => {
    const base = { id: "a", defaults: () => ({ n: 1 }), schema: { n: { kind: "number" } } };
    expect(checkComponentType(base)).toEqual([]);
    expect(checkComponentType({ ...base, id: "base.a" })).toEqual(['component.id: "base.a" must be a flat id like "transform" (no dots)']);
    expect(checkComponentType({ id: "a", defaults: () => ({}) })).toEqual(["a.schema: is required"]);
    expect(checkComponentType({ ...base, schema: { n: { kind: "int" } } })[0]).toContain("a.schema.n: kind must be one of");
    expect(checkComponentType({ ...base, schema: { n: { kind: "number", min: 5, max: 1 } } })).toEqual(["a.schema.n: min is greater than max"]);
    expect(checkComponentType({ ...base, defaults: () => ({ n: "x" }) })).toEqual(['a.defaults: a.n: must be a finite number, got "x"']);
  });

  it("makes World.register throw for an invalid type", () => {
    expect(() => new World(1).register({ id: "x", defaults: () => ({}) } as never)).toThrow("x.schema: is required");
  });
});

describe("serialize round trip", () => {
  it("diff holds only changed fields and apply restores the value", () => {
    const v: Door = { ...Door.defaults(), locked: true, key: "k1", route: [{ x: 1, y: 2 }], pos: { x: 0, y: 0 } };
    const diff = diffFromDefaults(Door as never, v as never);
    expect(diff).toEqual({ key: "k1", locked: true, route: [{ x: 1, y: 2 }] });
    expect(applyDiff(Door as never, diff)).toEqual({ ok: true, value: v });
  });

  it("an unchanged component diffs to {} and defaults are never shared", () => {
    expect(diffFromDefaults(Door as never, Door.defaults() as never)).toEqual({});
    const a = applyDiff(Door as never, {});
    const b = applyDiff(Door as never, {});
    if (!a.ok || !b.ok) throw new Error("expected ok");
    expect((a.value as Door).pos).not.toBe((b.value as Door).pos);
  });

  it("the diff does not alias the source value", () => {
    const v = { ...Door.defaults(), route: [{ x: 1, y: 1 }] };
    const diff = diffFromDefaults(Door as never, v as never) as { route: Array<{ x: number }> };
    v.route[0]!.x = 9;
    expect(diff.route[0]!.x).toBe(1);
  });

  it("apply rejects a diff that makes the value invalid", () => {
    expect(applyDiff(Door as never, { hp: 500, nope: 1 })).toEqual({
      ok: false,
      errors: ["door.nope: unknown field", "door.hp: must be <= 100, got 500"],
    });
    expect(applyDiff(Door as never, [])).toEqual({ ok: false, errors: ["door: diff must be an object, got array"] });
  });
});

describe("override keys and asset lookup", () => {
  const Lockable: ComponentType<{ locked: boolean }> = { id: "lockable", defaults: () => ({ locked: false }), schema: { locked: { kind: "bool" } } };
  w.register(Lockable);

  it("lists only flat fields as overridable", () => {
    expect([...overrideKeys(lookup, ["door"])].sort()).toEqual(["door.hp", "door.key", "door.kind", "door.locked", "door.open"]);
    expect(() => overrideKeys(lookup, ["ghost"])).toThrow('unknown component "ghost"');
  });

  it("validates one override key and value", () => {
    expect(validateOverride(lookup, "lockable.locked", true)).toEqual([]);
    expect(validateOverride(lookup, "lockable.locked", "yes")).toEqual(['lockable.locked: must be a boolean, got "yes"']);
    expect(validateOverride(lookup, "lockable.open", true)).toEqual(['lockable.open: component "lockable" has no field "open"']);
    expect(validateOverride(lookup, "ghost.x", 1)).toEqual(['ghost.x: unknown component "ghost"']);
    expect(validateOverride(lookup, "door.pos", 1)).toEqual(["door.pos: field of kind vec2 cannot be overridden (overrides are flat)"]);
  });

  it("builds an AssetLookup-shaped helper from an asset to components mapping", () => {
    const assets = new Map([["door.fake", ["door", "lockable"]]]);
    const find = assetLookupFor(assets, lookup);
    expect(find("door.fake")?.overrideKeys.has("lockable.locked")).toBe(true);
    expect(find("door.fake")?.overrideKeys.has("lockable.nope")).toBe(false);
    expect(find("nothing")).toBeUndefined();
  });
});

describe("PluginManager staging of components", () => {
  const Pos: ComponentType<{ x: number }> = { id: "pos", defaults: () => ({ x: 0 }), schema: { x: { kind: "number" } } };
  const mk = (id: string, provides: string[], install: Plugin["install"]): Plugin => ({ manifest: { id, version: "1.0.0", provides: { components: provides } }, install });

  it("commits components only when the whole install passes", () => {
    const world = new World(1);
    const pm = new PluginManager({ registerComponent: (t) => world.register(t), hasComponent: (id) => world.componentType(id) !== undefined, registerSystem() {} });
    const bad = pm.install([mk("a.pos", ["pos"], (c) => c.registerComponent(Pos)), mk("b.bad", ["ghost"], () => {})]);
    expect(bad).toEqual({ ok: false, errors: ["b.bad: provides component ghost but did not register it"] });
    expect(world.componentIds()).toEqual([]);
    expect(pm.installed).toEqual([]);
    expect(pm.install([mk("a.pos", ["pos"], (c) => c.registerComponent(Pos))])).toEqual({ ok: true, order: ["a.pos"] });
    expect(world.componentIds()).toEqual(["pos"]);
  });

  it("checks provides.components in both directions", () => {
    const pm = new PluginManager({ registerComponent() {}, registerSystem() {} });
    const r = pm.install([mk("a.pos", [], (c) => c.registerComponent(Pos))]);
    expect(r).toEqual({ ok: false, errors: ["a.pos: registered component pos but does not declare it in provides.components"] });
  });

  it("rejects duplicates, ids the host has and invalid types", () => {
    const world = new World(1);
    world.register(Pos);
    const pm = new PluginManager({ registerComponent: (t) => world.register(t), hasComponent: (id) => world.componentType(id) !== undefined, registerSystem() {} });
    expect(pm.install([mk("a.pos", ["pos"], (c) => c.registerComponent(Pos))])).toEqual({ ok: false, errors: ["a.pos: duplicate component id pos"] });
    const twice = mk("b.two", ["q"], (c) => {
      c.registerComponent({ ...Pos, id: "q" });
      c.registerComponent({ ...Pos, id: "q" });
    });
    expect(pm.install([twice])).toEqual({ ok: false, errors: ["b.two: duplicate component id q"] });
    const noSchema = mk("c.ns", ["z"], (c) => c.registerComponent({ id: "z", defaults: () => ({}) } as never));
    expect(pm.install([noSchema])).toEqual({ ok: false, errors: ["c.ns: z.schema: is required"] });
    expect(world.componentIds()).toEqual(["pos"]);
  });
});
