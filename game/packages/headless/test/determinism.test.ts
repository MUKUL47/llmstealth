import { describe, expect, it } from "vitest";
import { SIM_TICKS, simulate } from "../src/simulate.ts";

// Pinned on purpose: a change here means hashed state or the sim itself changed; update it deliberately.
const GOLDEN_SEED_1 = "95abae818554ce40";
const GOLDEN_SEED_2 = "4307f4685fa8d9e9";

describe("headless simulation determinism", () => {
  it("same seed twice gives the same hash", () => {
    expect(simulate(1, SIM_TICKS)).toBe(simulate(1, SIM_TICKS));
  });

  it("a different seed gives a different hash", () => {
    expect(simulate(2, SIM_TICKS)).not.toBe(simulate(1, SIM_TICKS));
  });

  it("seeds 1 and 2 match their pinned golden hashes", () => {
    expect(simulate(1, SIM_TICKS)).toBe(GOLDEN_SEED_1);
    expect(simulate(2, SIM_TICKS)).toBe(GOLDEN_SEED_2);
  });
});
