import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { KNOWN_PLUGINS, KNOWN_PLUGIN_IDS, knownPlugins, parseInstallConfig, profileFromJson, resolveProfile } from "../src/index.ts";

const detection = JSON.parse(readFileSync(new URL("../../../../content/design/detection.json", import.meta.url), "utf8"));

const config = { profiles: { default: ["base.core", "base.furniture", "base.solid", "base.actors", "base.objects", "content.base"], minimal: ["base.core"] } };

describe("plugin registry and install lists", () => {
  it("keys every known plugin by its manifest id", () => {
    for (const [id, p] of Object.entries(KNOWN_PLUGINS)) expect(p.manifest.id).toBe(id);
    expect(Object.keys(KNOWN_PLUGINS).sort()).toEqual(["base.actions", "base.actors", "base.core", "base.furniture", "base.lookup", "base.mover", "base.objects", "base.solid", "combat.basic", "content.base", "director.core", "distractions.basic", "npc.guards", "rules.facility", "rules.world", "rules.zones"]);
    // missions.basic needs mission data, so only the data-free ones plus the detection plugins resolve here.
    expect(Object.keys(knownPlugins({ detection })).sort()).toEqual(KNOWN_PLUGIN_IDS.filter((id) => id !== "missions.basic"));
  });

  it("a data plugin resolves only when the host passes its data", () => {
    const cfg = { profiles: { p: ["base.core", "senses.vision"] } };
    const without = resolveProfile(cfg, "p");
    expect(!without.ok && without.errors).toEqual(['profile "p": plugin "senses.vision" needs host data "detection", which the host did not load']);
    const withData = profileFromJson(JSON.stringify(cfg), "p", { detection });
    expect(withData.ok && withData.plugins.map((x) => x.manifest.id)).toEqual(["base.core", "senses.vision"]);
  });

  it("resolves a profile to plugin objects in list order", () => {
    const r = resolveProfile(config, "minimal");
    expect(r.ok && r.plugins.map((p) => p.manifest.id)).toEqual(["base.core"]);
  });

  it("names the known ids for an unknown plugin id", () => {
    const r = resolveProfile({ profiles: { x: ["base.core", "nope.missing", "toString"] } }, "x");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toHaveLength(2);
      expect(r.errors[0]).toContain('unknown plugin id "nope.missing"');
      expect(r.errors[0]).toContain("known ids: base.actions, base.actors, base.core, base.furniture, base.lookup, base.mover, base.objects, base.solid, combat.basic, content.base, director.core, distractions.basic, missions.basic, npc.guards, rules.facility, rules.world, rules.zones, senses.hearing, senses.vision");
    }
  });

  it("lists the profiles for an unknown profile name", () => {
    const r = resolveProfile(config, "huge");
    expect(!r.ok && r.errors[0]).toContain("profiles in the config: default, minimal");
  });

  it("rejects a malformed config and bad JSON", () => {
    expect(parseInstallConfig({ profiles: { a: "base.core" }, extra: 1 })).toMatchObject({ ok: false, errors: [expect.stringContaining("unknown field"), expect.stringContaining("must be an array")] });
    expect(parseInstallConfig(null).ok).toBe(false);
    expect(profileFromJson("{nope").ok).toBe(false);
    expect(profileFromJson(JSON.stringify(config)).ok).toBe(true);
  });
});
