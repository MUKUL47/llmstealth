import { describe, expect, it } from "vitest";
import { stateHash, type EntityId } from "@llmstealth/core";
import { Transform } from "@llmstealth/gameplay-base";
import { Brain, GUARD_SPEC, type NpcRoute } from "../src/index.ts";
import { OPEN_MAP, bind, character, makeSim, states, type Sim } from "./kit.ts";

// Guard radius 77 + player radius 90 + margin 16.
const REACH = 77 + 90 + GUARD_SPEC.touchMarginUnits;

const U = 256;
const ROUTE: NpcRoute = {
  id: "r",
  mode: "pingpong",
  waypoints: [
    { floor: 0, at: { x: 2, y: 2 }, pause: 30, face: 180 },
    { floor: 0, at: { x: 10, y: 2 } },
    { floor: 0, at: { x: 10, y: 6 }, pause: 30, face: 90 },
  ],
};

// Timing tests pin exact ticks, so routine jitter is off here; the jitter test turns it on.
const STEADY = { ...GUARD_SPEC, routine: { pauseJitterPermille: 0, startPhaseTicks: 0 } };
function guardSim(seed = 1, spec = STEADY): { sim: Sim; g: EntityId; p: EntityId } {
  const sim = makeSim(seed, spec);
  const g = character(sim.world, "guard", 2.5, 2.5, { route: "r" });
  const p = character(sim.world, "player", 17.5, 10.5);
  bind(sim, OPEN_MAP, [ROUTE]);
  sim.step(2);
  return { sim, g, p };
}

const pos = (sim: Sim, e: EntityId) => sim.world.get(e, Transform)!;
const stateOf = (sim: Sim, e: EntityId) => sim.world.get(e, Brain)!.state;

function runUntil(sim: Sim, max: number, done: () => boolean): number {
  for (let i = 0; i < max; i++) {
    if (done()) return i;
    sim.step();
  }
  throw new Error(`condition not met in ${max} ticks`);
}

describe("guard patrol", () => {
  it("walks the route in ping-pong order and pauses at waypoints with a pause", () => {
    const { sim, g } = guardSim();
    const visits: string[] = [];
    let still = 0;
    let longestStill = 0;
    let last = `${pos(sim, g).x},${pos(sim, g).y}`;
    for (let i = 0; i < 2400; i++) {
      sim.step();
      const at = `${pos(sim, g).x},${pos(sim, g).y}`;
      for (const w of ROUTE.waypoints) {
        const key = `${w.at.x + 0.5},${w.at.y + 0.5}`;
        if (at === key && visits.at(-1) !== key) visits.push(key);
      }
      still = at === last ? still + 1 : 0;
      longestStill = Math.max(longestStill, still);
      last = at;
    }
    expect(visits.slice(0, 5)).toEqual(["2.5,2.5", "10.5,2.5", "10.5,6.5", "10.5,2.5", "2.5,2.5"]);
    expect(longestStill).toBeGreaterThanOrEqual(29);
    expect(states(sim.log, g)).toEqual([]);
  });

  it("turns to the waypoint's facing during the pause", () => {
    const { sim, g } = guardSim();
    sim.step(28);
    expect(pos(sim, g).rot).toBe(180);
  });
  it("seeded routine jitter varies the patrol by seed and repeats per seed", () => {
    const trace = (seed: number) => {
      const { sim, g } = guardSim(seed, GUARD_SPEC);
      const out: string[] = [];
      for (let i = 0; i < 20; i++) {
        sim.step(10);
        const t = pos(sim, g);
        out.push(`${t.x.toFixed(2)},${t.y.toFixed(2)},${t.rot}`);
      }
      return out.join(" ");
    };
    expect(trace(1)).toBe(trace(1));
    expect(new Set([trace(1), trace(2), trace(3)]).size).toBeGreaterThan(1);
  });
});

describe("guard reactions", () => {
  it("notice -> investigate -> search -> return -> patrol", () => {
    const { sim, g, p } = guardSim();
    sim.emit("notice", { observer: g, target: p, x: 6 * U + 128, y: 8 * U + 128, tick: sim.world.tick });
    runUntil(sim, 5, () => stateOf(sim, g) === "investigate");
    runUntil(sim, 800, () => Math.floor(pos(sim, g).x) === 6 && Math.floor(pos(sim, g).y) === 8);
    runUntil(sim, 2000, () => stateOf(sim, g) === "patrol");
    expect(states(sim.log, g)).toEqual(["investigate", "search", "return", "patrol"]);
  });

  it("a glimpse makes the guard stop and turn, then it decays back to the route", () => {
    const { sim, g, p } = guardSim();
    sim.emit("sight", { observer: g, target: p, tick: sim.world.tick });
    sim.step(2);
    expect(stateOf(sim, g)).toBe("curious");
    runUntil(sim, 500, () => stateOf(sim, g) === "patrol");
    expect(states(sim.log, g)).toEqual(["curious", "return", "patrol"]);
  });

  it("spot -> chase -> caught by touch", () => {
    const { sim, g } = guardSim();
    const near = character(sim.world, "player", 7.5, 5.5);
    sim.step();
    sim.emit("spot", { observer: g, target: near, x: 7 * U + 128, y: 5 * U + 128, tick: sim.world.tick });
    sim.step();
    // Sight is lost at once, so only touching can catch.
    sim.emit("lost_sight", { observer: g, target: near, lastX: 7 * U + 128, lastY: 5 * U + 128, tick: sim.world.tick });
    runUntil(sim, 400, () => sim.log.some((e) => e.type === "caught"));
    expect(sim.log.find((e) => e.type === "caught")!.payload).toMatchObject({ npc: g, target: near });
    expect(states(sim.log, g)).toEqual(["chase", "detain"]);
  });

  it("in sight from afar is no catch: only the touch at the end of the run catches", () => {
    const { sim, g, p } = guardSim();
    sim.emit("spot", { observer: g, target: p, x: 17 * U + 128, y: 10 * U + 128, tick: sim.world.tick });
    sim.step(2);
    const start = sim.world.tick;
    runUntil(sim, 400, () => sim.log.some((e) => e.type === "caught"));
    expect(sim.world.tick - start).toBeGreaterThan(31);
    const gt = pos(sim, g);
    const pt = pos(sim, p);
    expect(((gt.x - pt.x) ** 2 + (gt.y - pt.y) ** 2) ** 0.5 * U).toBeLessThanOrEqual(REACH + GUARD_SPEC.chaseSpeed);
  });

  it("a lost player decays chase -> search -> return -> patrol with no catch", () => {
    const { sim, g, p } = guardSim();
    sim.emit("spot", { observer: g, target: p, x: 17 * U + 128, y: 10 * U + 128, tick: sim.world.tick });
    sim.step(5);
    sim.emit("lost_sight", { observer: g, target: p, lastX: 12 * U + 128, lastY: 7 * U + 128, tick: sim.world.tick });
    runUntil(sim, 3000, () => stateOf(sim, g) === "patrol");
    expect(states(sim.log, g)).toEqual(["chase", "search", "return", "patrol"]);
    expect(sim.log.some((e) => e.type === "caught")).toBe(false);
  });
});

describe("catch reach and timing", () => {
  // A guard that cannot move, so the distance to the player stays exactly where the test puts it.
  function frozen(dx: number): { sim: Sim; g: EntityId; p: EntityId } {
    const sim = makeSim(1, { ...GUARD_SPEC, runSpeed: 0, chaseSpeed: 0 });
    const g = character(sim.world, "guard", 5.5, 5.5);
    const p = character(sim.world, "player", 5.5 + dx / U, 5.5);
    bind(sim, OPEN_MAP);
    sim.step();
    return { sim, g, p };
  }
  const spotAndLose = (sim: Sim, g: EntityId, p: EntityId) => {
    sim.emit("spot", { observer: g, target: p, x: 5 * U + 128, y: 5 * U + 128, tick: sim.world.tick });
    sim.emit("lost_sight", { observer: g, target: p, lastX: 5 * U + 128, lastY: 5 * U + 128, tick: sim.world.tick });
  };
  const caughtTick = (sim: Sim) => sim.log.find((e) => e.type === "caught")?.tick;
  const chaseTick = (sim: Sim, g: EntityId) =>
    sim.log.find((e) => e.type === "state" && (e.payload as { npc: number; to: string }).npc === g && (e.payload as { to: string }).to === "chase")!.tick;

  const grabTick = (sim: Sim) => sim.log.find((e) => e.type === "grab")?.tick;
  const { closeTicks, windupTicks, reachUnits } = GUARD_SPEC.grab;

  it("contact with a guard that has not spotted starts a chase; after the reaction beat he holds reach, winds up, then catches", () => {
    const { sim, g } = frozen(REACH - GUARD_SPEC.touchMarginUnits + GUARD_SPEC.bumpMarginUnits);
    runUntil(sim, 80, () => caughtTick(sim) !== undefined);
    // The beat's last tick is the first counted in reach.
    expect(grabTick(sim)! - chaseTick(sim, g)).toBe(GUARD_SPEC.reaction.beatTicks + GUARD_SPEC.reaction.closeStaggerTicks + closeTicks - 1);
    expect(caughtTick(sim)! - grabTick(sim)!).toBe(windupTicks);
    expect(sim.log.find((e) => e.type === "grab")!.payload).toMatchObject({ npc: g, ticks: windupTicks });
  });

  it("a seen target within the grab reach is caught without contact; a 0.4-0.6 s tell comes first", () => {
    expect(windupTicks).toBeGreaterThanOrEqual(8);
    expect(windupTicks).toBeLessThanOrEqual(12);
    const { sim, g, p } = frozen(reachUnits - 8);
    sim.emit("spot", { observer: g, target: p, x: 5 * U + 128 + reachUnits - 8, y: 5 * U + 128, tick: sim.world.tick });
    runUntil(sim, 80, () => caughtTick(sim) !== undefined);
    expect(caughtTick(sim)! - grabTick(sim)!).toBe(windupTicks);
  });

  it("a target that steps out of reach during the wind-up is missed, and the count starts again", () => {
    const { sim, g, p } = frozen(reachUnits - 8);
    sim.emit("spot", { observer: g, target: p, x: 5 * U + 128 + reachUnits - 8, y: 5 * U + 128, tick: sim.world.tick });
    runUntil(sim, 80, () => grabTick(sim) !== undefined);
    sim.world.get(p, Transform)!.x += 64 / U;
    sim.step(windupTicks + 2);
    expect(sim.log.filter((e) => e.type === "grab_missed")).toHaveLength(1);
    expect(caughtTick(sim)).toBeUndefined();
    expect(sim.world.get(g, Brain)!.state).toBe("chase");
  });

  it("in sight but out of reach is never a catch", () => {
    const { sim, g, p } = frozen(3 * U);
    sim.emit("spot", { observer: g, target: p, x: 8 * U + 128, y: 5 * U + 128, tick: sim.world.tick });
    sim.step(200);
    expect(caughtTick(sim)).toBeUndefined();
  });

  it("touch catches at contact distance plus the margin", () => {
    const { sim, g, p } = frozen(REACH);
    spotAndLose(sim, g, p);
    runUntil(sim, GUARD_SPEC.reaction.beatTicks + GUARD_SPEC.reaction.closeStaggerTicks + closeTicks + windupTicks + 3, () => caughtTick(sim) !== undefined);
    expect(caughtTick(sim)).toBeDefined();
  });

  it("brushing past within the catch margin but out of contact is no bump", () => {
    const { sim, g } = frozen(REACH);
    sim.step(40);
    expect(states(sim.log, g)).toEqual([]);
  });

  it("just past the reach is no touch", () => {
    const { sim, g, p } = frozen(REACH + 1);
    spotAndLose(sim, g, p);
    sim.step(60);
    expect(caughtTick(sim)).toBeUndefined();
  });
});

describe("determinism", () => {
  function trace(seed: number): string {
    const { sim, g, p } = guardSim(seed);
    sim.step(50);
    sim.emit("notice", { observer: g, target: p, x: 12 * U, y: 9 * U, tick: sim.world.tick });
    sim.step(300);
    sim.emit("spot", { observer: g, target: p, x: 17 * U, y: 10 * U, tick: sim.world.tick });
    sim.step(3);
    sim.emit("lost_sight", { observer: g, target: p, lastX: 14 * U, lastY: 4 * U, tick: sim.world.tick });
    sim.step(1500);
    const events = sim.log.filter((e) => e.type === "state" || e.type === "caught").map((e) => `${e.tick}:${JSON.stringify(e.payload)}`);
    return `${events.join("\n")}\n${stateHash(sim.world)}`;
  }

  it("same seed gives the same trace and state hash", () => {
    expect(trace(7)).toBe(trace(7));
  });
});
