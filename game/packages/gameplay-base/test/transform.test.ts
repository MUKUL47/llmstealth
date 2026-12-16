import { PluginManager, World, validate } from "@llmstealth/core";
import { describe, expect, it } from "vitest";
import { Transform, basePlugin, registerBase } from "../src/index.ts";

describe("transform", () => {
  it("defaults to floor 0 and is registered with the world", () => {
    const w = new World(1);
    registerBase(w);
    const e = w.create();
    const t = w.add(e, Transform, { x: 3, y: 4 });
    expect(t).toEqual({ x: 3, y: 4, floor: 0, rot: 0 });
    expect(w.query(Transform)).toEqual([e]);
  });
});

describe("base.core plugin", () => {
  it("registers the same components as registerBase", () => {
    const a = new World(1);
    registerBase(a);
    const b = new World(1);
    const r = new PluginManager({ registerComponent: (t) => b.register(t), registerSystem() {} }).install([basePlugin]);
    expect(r).toEqual({ ok: true, order: ["base.core"] });
    expect(b.componentIds()).toEqual(a.componentIds());
    expect(basePlugin.manifest.provides?.components).toEqual(b.componentIds());
  });
});

describe("transform schema", () => {
  const lookup = (id: string) => (id === "transform" ? Transform : undefined);
  it("accepts defaults and rejects a fractional floor", () => {
    expect(validate(lookup, "transform", Transform.defaults())).toEqual([]);
    expect(validate(lookup, "transform", { ...Transform.defaults(), floor: 0.5 })).toEqual(["transform.floor: must be an integer, got 0.5"]);
  });
  it("keeps the flat id so the state hash does not change", () => {
    expect(Transform.id).toBe("transform");
  });
});
