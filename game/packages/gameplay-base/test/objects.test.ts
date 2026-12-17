import { PluginManager, World, applyDiff, checkComponentType, diffFromDefaults, overrideKeys, validate, validateOverride, type ComponentType } from "@llmstealth/core";
import { describe, expect, it } from "vitest";
import { Container, Inventory, Light, Lockable, Noisy, Pickup, PICKUP_KINDS, Visible, basePlugin, objectComponents, objectsPlugin } from "../src/index.ts";

const byId = new Map<string, ComponentType<unknown>>(objectComponents.map((c) => [c.id, c]));
const lookup = (id: string) => byId.get(id) as never;

describe("field rules", () => {
  it("interactable holds action ids as strings and an integer range in units", () => {
    expect(validate(lookup, "interactable", { range: 384, actions: ["open", "close"], enabled: true })).toEqual([]);
    expect(validate(lookup, "interactable", { range: 1.5, actions: [], enabled: true })).toHaveLength(1);
    expect(validate(lookup, "interactable", { range: 256, actions: [3], enabled: true })).toHaveLength(1);
    expect(validate(lookup, "interactable", { range: 256, actions: [], enabled: "yes" })).toHaveLength(1);
  });
  it("inventory keeps items and keys apart and caps capacity", () => {
    expect(validate(lookup, "inventory", { items: ["lanyard", "lanyard"], keys: ["keycard.basic"], capacity: 4 })).toEqual([]);
    expect(validate(lookup, "inventory", { ...Inventory.defaults(), capacity: 33 })).toHaveLength(1);
    expect(validate(lookup, "inventory", { ...Inventory.defaults(), keys: [1] })).toHaveLength(1);
  });
  it("visible and noisy are integers 0..100 and units", () => {
    expect(validate(lookup, "visible", { level: 0, litDependent: false })).toEqual([]);
    expect(validate(lookup, "visible", { ...Visible.defaults(), level: 101 })).toHaveLength(1);
    expect(validate(lookup, "noisy", { radius: 1024, loudness: 100 })).toEqual([]);
    expect(validate(lookup, "noisy", { ...Noisy.defaults(), loudness: -1 })).toHaveLength(1);
    expect(validate(lookup, "noisy", { ...Noisy.defaults(), radius: 0.5 })).toHaveLength(1);
  });
  it("container needs room for at least one occupant", () => {
    expect(validate(lookup, "container", { ...Container.defaults(), key: "key.vault" })).toEqual([]);
    expect(validate(lookup, "container", { ...Container.defaults(), capacity: 0 })).toHaveLength(1);
  });
  it("pickup accepts every listed kind and nothing else", () => {
    for (const kind of PICKUP_KINDS) expect(validate(lookup, "pickup", { item: "x", kind })).toEqual([]);
    expect(validate(lookup, "pickup", { ...Pickup.defaults(), kind: "weapon" })[0]).toContain("must be one of");
  });
  it("lockable has an optional opener that is absent by default", () => {
    expect(Lockable.defaults()).not.toHaveProperty("opener");
    expect(validate(lookup, "lockable", { ...Lockable.defaults(), opener: "switch-1" })).toEqual([]);
    expect(validate(lookup, "lockable", { ...Lockable.defaults(), opener: "" })).toHaveLength(1);
  });
  it("light keeps radius in integer units, intensity 0..100 and token ids as strings", () => {
    expect(validate(lookup, "light", { ...Light.defaults(), radius: 794, color: "light.storage", flicker: "dying", group: "mgr", on: false })).toEqual([]);
    expect(validate(lookup, "light", { ...Light.defaults(), radius: 3.1 })).toHaveLength(1);
    expect(validate(lookup, "light", { ...Light.defaults(), intensity: 101 })).toHaveLength(1);
    expect(validate(lookup, "switch", { group: "mgr" })).toEqual([]);
  });
});

describe("overrides and diffs", () => {
  it("exposes only flat fields as override keys (lists are not overridable)", () => {
    expect([...overrideKeys(lookup, ["interactable", "inventory", "visible", "noisy", "container", "wearable", "pickup", "lockable", "light", "switch"])].sort()).toEqual([
      "container.capacity", "container.hidesBody", "container.hidesPerson", "container.key",
      "interactable.enabled", "interactable.range",
      "inventory.capacity",
      "light.color", "light.flicker", "light.group", "light.intensity", "light.on", "light.radius",
      "lockable.hint", "lockable.key", "lockable.kind", "lockable.locked", "lockable.opener", "lockable.stuck",
      "noisy.loudness", "noisy.radius",
      "pickup.item", "pickup.kind",
      "switch.group",
      "visible.level", "visible.litDependent",
      "wearable.disguise", "wearable.faction",
    ]);
    expect(validateOverride(lookup, "interactable.actions", ["open"])[0]).toContain("cannot be overridden");
    expect(validateOverride(lookup, "lockable.locked", true)).toEqual([]);
    expect(validateOverride(lookup, "noisy.loudness", 101)).toHaveLength(1);
  });
  it("keeps only changed fields in a diff, lists included, and rebuilds the value", () => {
    const v = { ...Inventory.defaults(), keys: ["keycard.basic"], capacity: 2 };
    const d = diffFromDefaults(Inventory as never, v);
    expect(d).toEqual({ capacity: 2, keys: ["keycard.basic"] });
    expect(applyDiff(Inventory as never, d)).toEqual({ ok: true, value: v });
    const l = { ...Lockable.defaults(), locked: true, opener: "switch-1" };
    const ld = diffFromDefaults(Lockable as never, l);
    expect(ld).toEqual({ locked: true, opener: "switch-1" });
    expect(applyDiff(Lockable as never, ld)).toEqual({ ok: true, value: l });
    expect(applyDiff(Visible as never, { level: 200 }).ok).toBe(false);
  });
});

describe("base.objects plugin", () => {
  it("registers exactly the components it declares", () => {
    const w = new World(1);
    const r = new PluginManager({ registerComponent: (t) => w.register(t), registerSystem() {} }).install([basePlugin, objectsPlugin]);
    expect(r).toEqual({ ok: true, order: ["base.core", "base.objects"] });
    expect(objectsPlugin.manifest.provides?.components).toEqual(["interactable", "inventory", "visible", "noisy", "container", "wearable", "pickup", "lockable", "light", "switch"]);
    for (const id of objectsPlugin.manifest.provides!.components!) expect(w.componentType(id)).toBeDefined();
  });
});
