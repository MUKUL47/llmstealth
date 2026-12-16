import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PluginManager, Scheduler, World, type ComponentType, type GameEvent } from "@llmstealth/core";
import { INTENT_MAX, Light, Mover, Transform, actorsPlugin, basePlugin, bindOccupancy, moverPlugin, objectsPlugin, solidPlugin } from "@llmstealth/gameplay-base";
import { createSensesPlugin, type DetectionConfig } from "@llmstealth/senses";
import { bindNpcWorld, createNpcPlugin } from "../src/index.ts";
import { character } from "./kit.ts";

const cfg = JSON.parse(readFileSync(new URL("../../../../content/design/detection.json", import.meta.url), "utf8")) as DetectionConfig;
// The actions package owns `stance`; senses looks it up by id, so a stand-in with the same id is enough here.
const Stance: ComponentType<{ crouched: boolean }> = { id: "stance", defaults: () => ({ crouched: true }), schema: { crouched: { kind: "bool" } } };

describe("investigate pace", () => {
  it("a crouching player who backs away from an investigating guard is not caught", () => {
    const world = new World(5);
    const sched = new Scheduler(world, 0.05);
    const pm = new PluginManager({ registerComponent: (t) => world.register(t), hasComponent: (id) => world.componentType(id) !== undefined, registerSystem: (s, o) => sched.addSystem(s, o) });
    expect(pm.install([basePlugin, solidPlugin, moverPlugin, actorsPlugin, objectsPlugin, createSensesPlugin(cfg), createNpcPlugin()]).ok).toBe(true);
    world.register(Stance as ComponentType<unknown>);
    const log: GameEvent[] = [];
    sched.bus.on("*", (e) => void log.push(e));
    const g = character(world, "guard", 3.5, 5.5);
    const p = character(world, "player", 8.5, 5.5);
    world.add(p, Stance, { crouched: true });
    world.add(p, Mover, { radius: 90 });
    for (let x = 2; x < 64; x += 3) {
      const l = world.create();
      world.add(l, Transform, { x: x + 0.5, y: 4.5, rot: 0 });
      world.add(l, Light, { radius: 1024 });
    }
    bindOccupancy(world, { size: { w: 64, h: 12 }, floors: [{ id: 0, blocks: [] }] });
    bindNpcWorld(world, { detection: cfg });
    for (let i = 0; i < 900; i++) {
      // Crouch speed (10 u/t) straight away from the guard once it has noticed.
      const go = log.some((e) => e.type === "notice");
      Object.assign(world.get(p, Mover)!, go ? { ix: INTENT_MAX, iy: 0, speed: 10, moving: true } : { ix: 0, iy: 0, moving: false });
      sched.run(1);
    }
    const guardStates = log.filter((e) => e.type === "state" && (e.payload as { npc: number }).npc === g).map((e) => (e.payload as { to: string }).to);
    expect(guardStates).toContain("investigate");
    expect(log.filter((e) => e.type === "spot" || e.type === "caught")).toEqual([]);
  });
});
