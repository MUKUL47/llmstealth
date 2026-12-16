import { Scheduler, World } from "@llmstealth/core";
import { describe, expect, it } from "vitest";
import { FixedStepper, createGame, snapshot } from "../src/index.ts";

describe("FixedStepper", () => {
  it("emits whole steps and keeps the remainder as alpha", () => {
    const s = new FixedStepper(50);
    expect(s.advance(20)).toEqual({ steps: 0, alpha: 0.4 });
    const r = s.advance(80);
    expect(r.steps).toBe(2);
    expect(r.alpha).toBeCloseTo(0);
  });

  it("drops time after a long stall", () => {
    const s = new FixedStepper(50, 5);
    expect(s.advance(10_000)).toEqual({ steps: 5, alpha: 0 });
  });

  it("ignores negative elapsed time", () => {
    expect(new FixedStepper(50).advance(-5).steps).toBe(0);
  });
});

describe("createGame", () => {
  it("builds a world seeded from the map and a 20 Hz scheduler", () => {
    const map = { schemaVersion: 3 as const, name: "t", tile: 10, size: { w: 2, h: 2 }, seed: 9, floors: [{ id: 0, rooms: [], blocks: [] }] };
    const g = createGame(map);
    expect(g.scheduler).toBeInstanceOf(Scheduler);
    expect(g.world).toBeInstanceOf(World);
    expect(g.scheduler.dt).toBeCloseTo(0.05);
    g.scheduler.run(3);
    expect(snapshot(g)).toEqual({ tick: 3, map, entities: [] });
  });
});
