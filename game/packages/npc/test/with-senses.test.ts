import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PluginManager, Scheduler, World, type GameEvent } from "@llmstealth/core";
import { actorsPlugin, basePlugin, bindOccupancy, moverPlugin, objectsPlugin, solidPlugin } from "@llmstealth/gameplay-base";
import { Observer, createSensesPlugin, type DetectionConfig } from "@llmstealth/senses";
import { bindNpcWorld, createNpcPlugin } from "../src/index.ts";
import { OPEN_MAP, character, states } from "./kit.ts";

const cfg = JSON.parse(readFileSync(new URL("../../../../content/design/detection.json", import.meta.url), "utf8")) as DetectionConfig;

describe("with the real senses plugin", () => {
  it("a guard gets an observer, spots a player standing in front of it, chases and catches", () => {
    const world = new World(3);
    const sched = new Scheduler(world, 0.05);
    const pm = new PluginManager({
      registerComponent: (t) => world.register(t),
      hasComponent: (id) => world.componentType(id) !== undefined,
      registerSystem: (s, o) => sched.addSystem(s, o),
    });
    const r = pm.install([basePlugin, solidPlugin, moverPlugin, actorsPlugin, objectsPlugin, createSensesPlugin(cfg), createNpcPlugin()]);
    expect(r.ok).toBe(true);
    const log: GameEvent[] = [];
    sched.bus.on("*", (e) => void log.push(e));
    const g = character(world, "guard", 5.5, 5.5);
    character(world, "player", 6.75, 5.5);
    bindOccupancy(world, OPEN_MAP);
    bindNpcWorld(world, { detection: cfg });
    sched.run(2);
    expect(world.get(g, Observer)?.kind).toBe("guard");
    for (let i = 0; i < 600 && !log.some((e) => e.type === "caught"); i++) sched.run(1);
    expect(log.some((e) => e.type === "spot")).toBe(true);
    expect(states(log, g)).toEqual(["curious", "investigate", "chase", "detain"]);
  });
});
