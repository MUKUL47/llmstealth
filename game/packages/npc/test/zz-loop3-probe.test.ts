import { readFileSync } from "node:fs";
import { it } from "vitest";
import { PluginManager, Scheduler, World, type GameEvent } from "@llmstealth/core";
import { Light, Mover, Transform, actorsPlugin, basePlugin, bindOccupancy, moverPlugin, objectsPlugin, solidPlugin } from "@llmstealth/gameplay-base";
import { createSensesPlugin, type DetectionConfig } from "@llmstealth/senses";
import { Brain, bindNpcWorld, createNpcPlugin } from "../src/index.ts";
import { character } from "./kit.ts";

const cfg = JSON.parse(readFileSync(new URL("../../../../content/design/detection.json", import.meta.url), "utf8")) as DetectionConfig;

function run(speed: number, lit: boolean, label: string) {
  const world = new World(3);
  const sched = new Scheduler(world, 0.05);
  const pm = new PluginManager({
    registerComponent: (t) => world.register(t),
    hasComponent: (id) => world.componentType(id) !== undefined,
    registerSystem: (s, o) => sched.addSystem(s, o),
  });
  pm.install([basePlugin, solidPlugin, moverPlugin, actorsPlugin, objectsPlugin, createSensesPlugin(cfg), createNpcPlugin()]);
  const log: GameEvent[] = [];
  sched.bus.on("*", (e) => void log.push(e));
  const g = character(world, "guard", 4.5, 5.5);
  const p = character(world, "player", 6.5, 5.5);
  world.add(p, Mover, { radius: 90 });
  // light around the start so the spot happens
  for (let x = 2.5; x < (lit ? 60 : 8); x += 3) {
    const l = world.create();
    world.add(l, Transform, { x, y: 5.5, rot: 0 });
    world.add(l, Light, { radius: 1024, intensity: 100 });
  }
  bindOccupancy(world, { size: { w: 60, h: 12 }, floors: [{ id: 0, blocks: [] }] });
  bindNpcWorld(world, { detection: cfg });
  const st = () => world.get(g, Brain)?.state;
  let i = 0;
  for (; i < 200 && st() !== "chase"; i++) sched.run(1);
  const out: string[] = [];
  let x0 = world.get(g, Transform)!.x;
  for (let k = 1; k <= 200; k++) {
    const m = world.get(p, Mover)!;
    Object.assign(m, { speed, ix: 127, iy: 0, moving: true, heading: 0 });
    sched.run(1);
    const gx = world.get(g, Transform)!.x;
    if (k % 10 === 0) {
      out.push(`${k} st=${st()} gap=${(world.get(p, Transform)!.x - gx).toFixed(2)} gv=${((gx - x0) * 2).toFixed(2)}`);
      x0 = gx;
    }
    if (log.some((e) => e.type === "caught")) {
      out.push(`caught at ${k}`);
      break;
    }
  }
  console.log(label, "\n" + out.join("\n"));
}

it("probe", () => {
  run(44, true, "RUN lit");
  run(44, false, "RUN dark");
  run(24, true, "WALK24 lit");
  run(36, true, "WALK36 lit");
});
