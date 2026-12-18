import { describe, expect, it } from "vitest";
import { drawnSpawned } from "../src/frame-entities.js";

describe("the player is drawn once (critic 3D round 1 B1)", () => {
  it("leaves the sim player out of the spawned views; the frame adds it as view -1", () => {
    const player = 79;
    expect([...drawnSpawned(new Set([3, 79, 12]), player)]).toEqual([3, 12]);
  });
});
