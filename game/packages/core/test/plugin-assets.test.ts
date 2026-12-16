import { describe, expect, it } from "vitest";
import { PluginManager, type AssetFiles, type Plugin, type PluginHost } from "../src/plugin.ts";
import type { ComponentType } from "../src/world.ts";

const Prop: ComponentType<{ h: number }> = { id: "prop", defaults: () => ({ h: 1 }), schema: { h: { kind: "number" } } };
const asset = (id: string, components: Record<string, unknown> = {}) => ({ schemaVersion: 1, id, components });

const comp = (): Plugin => ({
  manifest: { id: "a.prop", version: "1.0.0", provides: { components: ["prop"] } },
  install: (ctx) => ctx.registerComponent(Prop),
});
const content = (assets: string[], files: AssetFiles, requires: Record<string, string> = { "a.prop": "^1.0.0" }): Plugin => ({
  manifest: { id: "c.pack", version: "1.0.0", requires, provides: { assets } },
  install: (ctx) => ctx.registerAssets(files),
});

function setup(extra: Partial<PluginHost> = {}) {
  const got: AssetFiles[] = [];
  const comps: string[] = [];
  const pm = new PluginManager({
    registerComponent: (t) => void comps.push(t.id),
    registerSystem() {},
    registerAssets: (f) => void got.push(f),
    ...extra,
  });
  return { pm, got, comps };
}

describe("PluginManager registerAssets", () => {
  it("hands the host files keyed by plugin id and file name", () => {
    const { pm, got } = setup();
    const r = pm.install([content(["t"], { "assets/t.json": asset("t", { prop: {} }) }), comp()]);
    expect(r).toEqual({ ok: true, order: ["a.prop", "c.pack"] });
    expect(Object.keys(got[0]!)).toEqual(["c.pack/assets/t.json"]);
  });

  it("checks provides.assets in both directions", () => {
    const { pm, got } = setup();
    const r = pm.install([content(["t", "gone"], { "a.json": asset("t"), "b.json": asset("extra") }, {})]);
    expect(r).toEqual({
      ok: false,
      errors: [
        "c.pack: provides asset gone but did not register it",
        "c.pack: registered asset extra but does not declare it in provides.assets",
      ],
    });
    expect(got).toEqual([]);
  });

  it("names the file and the missing component", () => {
    const { pm, got, comps } = setup();
    const r = pm.install([comp(), content(["t"], { "assets/t.json": asset("t", { prop: {}, ghost: {} }) })]);
    expect(r).toEqual({
      ok: false,
      errors: ['c.pack/assets/t.json: components.ghost: no installed plugin registers component "ghost" (add the plugin that provides it to the install list and to requires)'],
    });
    expect(got).toEqual([]);
    expect(comps).toEqual([]);
  });

  it("rejects a file without an id and duplicate ids across plugins and installs", () => {
    const { pm } = setup();
    const bad = pm.install([content([], { "x.json": { components: {} } }, {})]);
    expect(bad).toEqual({ ok: false, errors: ["c.pack/x.json: id: must be a non-empty string"] });
    const other: Plugin = { manifest: { id: "d.pack", version: "1.0.0", provides: { assets: ["t"] } }, install: (c) => c.registerAssets({ "t.json": asset("t") }) };
    const dup = pm.install([content(["t"], { "t.json": asset("t") }, {}), other]);
    expect(dup).toEqual({ ok: false, errors: ['d.pack/t.json: id: duplicate asset id "t" (first defined in c.pack/t.json)'] });
    expect(pm.install([content(["t"], { "t.json": asset("t") }, {})]).ok).toBe(true);
    const again: Plugin = { ...other, manifest: { ...other.manifest, id: "e.pack" } };
    expect(pm.install([again])).toEqual({ ok: false, errors: ['e.pack/t.json: id: duplicate asset id "t" (first defined in an installed plugin)'] });
  });

  it("runs the host's validateAssets and commits nothing when it reports errors", () => {
    const { pm, got, comps } = setup({ validateAssets: (files) => Object.keys(files).map((k) => `${k}: nope`) });
    const r = pm.install([comp(), content(["t"], { "t.json": asset("t", { prop: {} }) })]);
    expect(r).toEqual({ ok: false, errors: ["c.pack/t.json: nope"] });
    expect(got).toEqual([]);
    expect(comps).toEqual([]);
  });
});
