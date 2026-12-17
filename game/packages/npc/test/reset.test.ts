import { describe, expect, it } from "vitest";
import { STIMULUS_EVENT, tileToUnits } from "@llmstealth/core";
import { Transform, bindOccupancy } from "@llmstealth/gameplay-base";
import { bindNpcWorld, type NpcStimulusDef } from "../src/index.ts";
import { OPEN_MAP, character, makeSim } from "./kit.ts";

const POWER_CUT: NpcStimulusDef = { soundRadius: 4096, responders: { investigators: 1 }, maxResponse: "investigate", attracts: ["guard"], reset: { action: "relight", ticks: 120 } };

describe("a distraction reset", () => {
  it("is done at its source and takes reset.ticks there, not at the stimulus point", () => {
    const sim = makeSim(1);
    const g = character(sim.world, "guard", 2.5, 2.5);
    const box = sim.world.create();
    sim.world.add(box, Transform, { x: 14, y: 8, rot: 0 });
    bindOccupancy(sim.world, OPEN_MAP);
    bindNpcWorld(sim.world, { stimuli: { power_cut: POWER_CUT } });
    sim.step(2);
    // The stimulus point is the middle of the room that went dark, far from the fuse box.
    sim.emit(STIMULUS_EVENT, { kind: "power_cut", x: 6 * 256, y: 3 * 256, floor: 0, source: box, actor: 0, priority: 5, repeat: 0, resetAction: "relight", tick: sim.world.tick });
    let arrivedAt = -1;
    for (let i = 0; i < 1200 && !sim.log.some((e) => e.type === "npc_use"); i++) {
      sim.step();
      const t = sim.world.get(g, Transform)!;
      if (arrivedAt < 0 && (tileToUnits(t.x) - 14.5 * 256) ** 2 + (tileToUnits(t.y) - 8.5 * 256) ** 2 <= (2 * 256) ** 2) arrivedAt = sim.world.tick;
    }
    const use = sim.log.find((e) => e.type === "npc_use");
    expect(use?.payload).toMatchObject({ npc: g, target: box, verb: "relight" });
    expect(arrivedAt).toBeGreaterThan(0);
    expect(use!.tick! - arrivedAt).toBeGreaterThanOrEqual(POWER_CUT.reset.ticks!);
  });
});
