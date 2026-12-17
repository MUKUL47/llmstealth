import { describe, expect, it } from "vitest";
import { PluginManager, Scheduler, World, type Plugin } from "@llmstealth/core";
import { profileFromJson } from "@llmstealth/plugins";
import { SIM_TICKS, PluginInstallError, simulate } from "../src/simulate.ts";
import { loadContent } from "../src/content-host.ts";
import { loadProfile } from "../src/profile.ts";

const GOLDEN_SEED_1 = "95abae818554ce40";
const GOLDEN_SEED_2 = "4307f4685fa8d9e9";

const profile = (name: string) => {
  const r = loadProfile(name);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  return r;
};

// An optional gameplay plugin that does touch the sim: it draws from its own rng stream, which is hashed.
const bonusPlugin: Plugin = {
  manifest: { id: "test.bonus", version: "0.1.0", kind: "gameplay", provides: { systems: ["test.bonus-tick"] } },
  install: (ctx) => ctx.registerSystem({ id: "test.bonus-tick", phase: "rules", run: (c) => void c.world.rng.stream("bonus").int(10) }),
};

describe("config/plugins.json profiles", () => {
  it("default profile installs everything and keeps both golden hashes", () => {
    const p = profile("default");
    expect(p.ids).toEqual(["base.core", "base.furniture", "base.solid", "base.actors", "base.objects", "content.base"]);
    expect(simulate(1, SIM_TICKS, p.plugins)).toBe(GOLDEN_SEED_1);
    expect(simulate(2, SIM_TICKS, p.plugins)).toBe(GOLDEN_SEED_2);
  });

  it("minimal profile gives the same sim hash as default, with and without asset plugins", () => {
    const min = profile("minimal");
    expect(simulate(1, SIM_TICKS, min.plugins)).toBe(GOLDEN_SEED_1);
    expect(simulate(1, SIM_TICKS)).toBe(GOLDEN_SEED_1);
  });

  it("content differs by profile: assets only with content.base installed", () => {
    const full = loadContent(profile("default").plugins);
    const min = loadContent(profile("minimal").plugins);
    if (!full.ok || !min.ok) throw new Error("load failed");
    expect(full.registry.ids()).toEqual(["bin.waste", "cabinet.hide", "canopy.dock", "chair.basic", "civilian.basic", "console.override", "cooler.water", "crate.small", "desk.basic", "desk.monitor", "desk.security", "dock.plate", "document.basic", "door.basic", "door.vault", "exit.street", "furniture.base", "fuse.box", "gate.chain", "guard.basic", "keycard.basic", "lamp.ceiling", "lift.basic", "light.switch", "locker.hide", "locker.row", "locker.taped", "marking.bays", "note.readable", "npc.base", "partition.mesh", "partition.panel", "pickup.can", "pickup.coin", "plant.pot", "player.basic", "player.spawn", "printer.basic", "server.rack", "shelf.basic", "shelf.tall", "shutter.roll", "sofa.basic", "stairs.basic", "table", "terminal.basic", "terminal.log", "van.doors", "vehicle.van", "vending.machine"]);
    expect(min.registry.ids()).toEqual([]);
    expect(min.installed).toEqual(["base.core"]);
  });

  it("a system plugin changes the sim only while installed", () => {
    const withBonus = simulate(1, SIM_TICKS, [bonusPlugin]);
    expect(withBonus).not.toBe(GOLDEN_SEED_1);
    expect(simulate(1, SIM_TICKS, [])).toBe(GOLDEN_SEED_1);
    expect(simulate(1, SIM_TICKS, [bonusPlugin])).toBe(withBonus);
  });

  it("a profile missing a required plugin fails with the requires error", () => {
    const r = profileFromJson(JSON.stringify({ profiles: { broken: ["content.base"] } }), "broken");
    if (!r.ok) throw new Error("profile should resolve");
    const c = loadContent(r.plugins);
    expect(c.ok).toBe(false);
    if (!c.ok) {
      expect(c.errors).toContain("content.base requires base.core ^0.1.0, but base.core is not installed");
      expect(c.errors).toContain("content.base requires base.furniture ^0.1.0, but base.furniture is not installed");
    }
    expect(() => simulate(1, 10, r.plugins)).toThrow(PluginInstallError);
  });

  it("an unknown profile or plugin id fails before anything runs", () => {
    expect(loadProfile("nope").ok).toBe(false);
    const r = profileFromJson(JSON.stringify({ profiles: { p: ["base.core", "mod.unknown"] } }), "p");
    expect(!r.ok && r.errors[0]).toContain("known ids: base.actions, base.actors, base.core, base.furniture, base.lookup, base.mover, base.objects, base.solid, combat.basic, content.base, director.core, distractions.basic, missions.basic, npc.guards, rules.facility, rules.world, rules.zones, senses.hearing, senses.vision");
  });
});

describe("what dispose guarantees", () => {
  it("runs install disposers in reverse and frees the ids, but does not unregister from the host", () => {
    const log: string[] = [];
    const world = new World(1);
    const sched = new Scheduler(world);
    const mk = (id: string, requires?: Record<string, string>): Plugin => ({
      manifest: { id, version: "0.1.0", requires },
      install: () => () => void log.push(id),
    });
    const sys: Plugin = {
      ...bonusPlugin,
      install: (ctx) => {
        bonusPlugin.install(ctx);
        return () => void log.push("test.bonus");
      },
    };
    const pm = new PluginManager({ registerComponent: (t) => world.register(t), registerSystem: (s, o) => sched.addSystem(s, o) });
    expect(pm.install([mk("a.one"), mk("a.two", { "a.one": "^0.1.0" }), sys]).ok).toBe(true);
    pm.dispose();
    expect(log).toEqual(["test.bonus", "a.two", "a.one"]);
    expect(pm.installed).toEqual([]);
    // The manager forgot the plugins, so the ids can be installed again on a fresh host...
    const again = new PluginManager({ registerComponent() {}, registerSystem() {} });
    expect(again.install([mk("a.one")]).ok).toBe(true);
    // ...but the old scheduler still holds the system: switching off means building a new world without the plugin.
    expect(() => sched.addSystem({ id: "test.bonus-tick", phase: "rules", run() {} })).toThrow();
  });
});
