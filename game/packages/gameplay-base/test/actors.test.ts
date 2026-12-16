import { PluginManager, World, applyDiff, checkComponentType, diffFromDefaults, overrideKeys, validate, validateOverride, type ComponentType } from "@llmstealth/core";
import { describe, expect, it } from "vitest";
import { Faction, Health, HEALTH_STATES, KO_WAKE_TICKS, Rank, Role, ROLES, Traits, actorComponents, actorsPlugin, basePlugin } from "../src/index.ts";

const byId = new Map<string, ComponentType<unknown>>(actorComponents.map((c) => [c.id, c]));
const lookup = (id: string) => byId.get(id) as never;

describe("field rules", () => {
  it("role accepts every listed kind and nothing else", () => {
    for (const kind of ROLES) expect(validate(lookup, "role", { kind })).toEqual([]);
    expect(validate(lookup, "role", { kind: "dog" })[0]).toContain("must be one of");
  });
  it("faction is a free string id", () => {
    expect(validate(lookup, "faction", { id: "security" })).toEqual([]);
    expect(validate(lookup, "faction", { id: 3 })).toHaveLength(1);
  });
  it("rank is an integer 0..9", () => {
    expect(validate(lookup, "rank", { value: 9 })).toEqual([]);
    expect(validate(lookup, "rank", { value: 10 })).toHaveLength(1);
    expect(validate(lookup, "rank", { value: 1.5 })).toHaveLength(1);
  });
  it("traits are integers 0..100", () => {
    expect(validate(lookup, "traits", { ...Traits.defaults(), courage: 100 })).toEqual([]);
    expect(validate(lookup, "traits", { ...Traits.defaults(), courage: 101 })).toHaveLength(1);
    expect(validate(lookup, "traits", { ...Traits.defaults(), vigilance: -1 })).toHaveLength(1);
    expect(validate(lookup, "traits", { ...Traits.defaults(), curiosity: 0.5 })).toHaveLength(1);
  });
  it("health starts alive with a 90 s wake length at 20 Hz", () => {
    expect(Health.defaults()).toEqual({ state: "alive", koTicks: KO_WAKE_TICKS, wakeIn: 0 });
    expect(KO_WAKE_TICKS).toBe(90 * 20);
    for (const state of HEALTH_STATES) expect(validate(lookup, "health", { ...Health.defaults(), state })).toEqual([]);
    expect(validate(lookup, "health", { ...Health.defaults(), state: "asleep" })).toHaveLength(1);
    expect(validate(lookup, "health", { ...Health.defaults(), koTicks: 0 })).toHaveLength(1);
  });
});

describe("overrides and diffs", () => {
  it("exposes every field as a flat override key", () => {
    expect([...overrideKeys(lookup, ["role", "faction", "rank", "traits", "health", "routine"])].sort()).toEqual([
      "faction.id", "health.koTicks", "health.state", "health.wakeIn", "rank.value", "role.kind", "routine.route",
      "traits.chattiness", "traits.courage", "traits.curiosity", "traits.discipline", "traits.vigilance",
    ]);
  });
  it("validates override values against the field", () => {
    expect(validateOverride(lookup, "traits.courage", 80)).toEqual([]);
    expect(validateOverride(lookup, "traits.courage", 180)).toHaveLength(1);
    expect(validateOverride(lookup, "role.kind", "captain")).toEqual([]);
    expect(validateOverride(lookup, "role.kind", "dog")).toHaveLength(1);
  });
  it("keeps only changed fields in a diff and rebuilds the value from it", () => {
    const v = { ...Traits.defaults(), courage: 10, chattiness: 90 };
    const d = diffFromDefaults(Traits as never, v);
    expect(d).toEqual({ chattiness: 90, courage: 10 });
    expect(applyDiff(Traits as never, d)).toEqual({ ok: true, value: v });
    expect(applyDiff(Rank as never, { value: 99 }).ok).toBe(false);
    expect(Role.defaults()).toEqual({ kind: "civilian" });
    expect(Faction.defaults()).toEqual({ id: "" });
  });
});

describe("base.actors plugin", () => {
  it("registers exactly the components it declares", () => {
    const w = new World(1);
    const r = new PluginManager({ registerComponent: (t) => w.register(t), registerSystem() {} }).install([basePlugin, actorsPlugin]);
    expect(r).toEqual({ ok: true, order: ["base.core", "base.actors"] });
    expect(actorsPlugin.manifest.provides?.components).toEqual(["role", "faction", "rank", "traits", "health", "routine"]);
    for (const id of actorsPlugin.manifest.provides!.components!) expect(w.componentType(id)).toBeDefined();
  });
});
