import { describe, expect, it } from "vitest";
import { RunRewind, REWIND_TICKS } from "../src/rewind.ts";
import type { PlaySession } from "../src/play.ts";

// A stub run: only the tick, the queue and the step the rewinder touches.
function stubRun() {
  const session = { world: { tick: 0 }, player: 1, sched: { commands: { push() {} }, step() { session.world.tick++; } }, command() {} };
  return { session: session as unknown as PlaySession };
}

describe("rewind window", () => {
  it("clamps a rewind before the run's start to tick 0 and counts it", () => {
    const rw = new RunRewind(stubRun);
    for (let i = 0; i < 50; i++) rw.current.session.sched.step();
    expect(rw.rewindFromCaught(50).session.world.tick).toBe(0);
    for (let i = 0; i < REWIND_TICKS + 30; i++) rw.current.session.sched.step();
    expect(rw.rewindFromCaught(REWIND_TICKS + 30).session.world.tick).toBe(30);
    expect(rw.rewinds).toBe(2);
  });
});
