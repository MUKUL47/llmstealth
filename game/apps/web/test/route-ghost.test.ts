import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Role, Transform } from "@llmstealth/gameplay-base";
import { FixedStepper } from "@llmstealth/client";
import { loadDemoData } from "../../../packages/headless/src/profile.ts";
import { RunRewind, startDemo, type Demo } from "../../../packages/headless/src/demo.ts";
import { playHash, runScript, type PlayStep } from "../../../packages/headless/src/play.ts";
import { HARBOUR4_MAP_URL } from "../../../packages/headless/src/walkthrough.ts";
import { FORECAST_TICKS, HeldTimeScale, ReplayFork, RouteGhost, SLOW_SCALE, forecastRoutes } from "../src/iso/route-ghost.js";

const data = loadDemoData();
if (!data.ok) throw new Error(data.errors.join("\n"));
const map = JSON.parse(readFileSync(HARBOUR4_MAP_URL, "utf8"));
const start = (): Demo => {
  const r = startDemo(data.ok ? data.data : (undefined as never), map);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  return r.demo;
};
const WANDER: readonly PlayStep[] = [{ wait: 30 }, { go: [1.5, 6.5], mode: "sneak" }, { wait: 60 }];

function guardsOf(d: Demo): number[] {
  const w = d.session.world;
  return w.query(Role, Transform).filter((e) => e !== d.session.player && w.get(e, Role)?.kind === "guard");
}

describe("route ghost forecast", () => {
  it("is deterministic, matches the live run left alone, and never touches the live run", () => {
    const rw = new RunRewind(start);
    const live = rw.current;
    expect(runScript(live.session, WANDER).ok).toBe(true);
    const tick = live.session.world.tick;
    const guards = guardsOf(live);
    expect(guards.length).toBeGreaterThan(0);
    const before = playHash(live.session);

    const fork = new ReplayFork(start, () => rw.commands);
    expect(fork.pump(tick, Infinity)).toBe(true);
    const a = forecastRoutes(fork.take(tick)!, guards);
    expect(playHash(live.session)).toBe(before);
    expect(live.session.world.tick).toBe(tick);
    expect(fork.pump(tick, Infinity)).toBe(true);
    const b = forecastRoutes(fork.take(tick)!, guards);
    expect(b).toEqual(a);
    expect(a.label).toBe("routine");
    expect(a.toTick - a.fromTick).toBe(FORECAST_TICKS);

    // The forecast is what the live run then does with the player standing still.
    live.session.command("move", { ix: 0, iy: 0, gait: "walk" });
    for (let i = 0; i < FORECAST_TICKS; i++) live.session.sched.step();
    for (const g of guards) {
      const end = a.paths.get(g)!.at(-1)!;
      const t = live.session.world.get(g, Transform)!;
      expect({ x: end.x, y: end.y, rot: end.rot }).toEqual({ x: t.x, y: t.y, rot: t.rot });
    }
  });

  it("draws only the guards it is given", () => {
    const rw = new RunRewind(start);
    const live = rw.current;
    const guards = guardsOf(live);
    const fork = new ReplayFork(start, () => rw.commands);
    fork.pump(0, Infinity);
    const f = forecastRoutes(fork.take(0)!, guards.slice(0, 1));
    expect([...f.paths.keys()]).toEqual(guards.slice(0, 1));
  });

  it("drops a spare fed from a log that a rewind cut", () => {
    const rw = new RunRewind(start);
    expect(runScript(rw.current.session, WANDER).ok).toBe(true);
    const fork = new ReplayFork(start, () => rw.commands);
    const tick = rw.current.session.world.tick;
    expect(fork.pump(tick, Infinity)).toBe(true);
    rw.restartAt(5);
    expect(fork.pump(5, Infinity)).toBe(true);
    expect(fork.tick).toBe(5);
  });
});

describe("time scale while the route ghost is held", () => {
  it("eases down to the slow scale while held and back to 1 on release", () => {
    const s = new HeldTimeScale();
    for (let i = 0; i < 60; i++) s.update(true, 1 / 60);
    expect(s.value).toBeCloseTo(SLOW_SCALE, 3);
    for (let i = 0; i < 60; i++) s.update(false, 1 / 60);
    expect(s.value).toBe(1);
    expect(new HeldTimeScale().update(true, 1 / 60, true)).toBe(SLOW_SCALE);
  });

  it("steps the sim at about the slow rate while held, in whole ticks", () => {
    const s = new HeldTimeScale();
    const stepper = new FixedStepper(50);
    let ticks = 0;
    for (let i = 0; i < 120; i++) ticks += stepper.advance(1000 / 60).steps;
    expect(ticks).toBe(40);
    ticks = 0;
    // Settle the ease first, then count two seconds held.
    for (let i = 0; i < 30; i++) stepper.advance((1000 / 60) * s.update(true, 1 / 60));
    for (let i = 0; i < 120; i++) ticks += stepper.advance((1000 / 60) * s.update(true, 1 / 60)).steps;
    expect(ticks).toBeGreaterThanOrEqual(Math.floor(40 * SLOW_SCALE) - 1);
    expect(ticks).toBeLessThanOrEqual(Math.ceil(40 * SLOW_SCALE) + 1);
  });

  it("RouteGhost slows only while held and forgets the forecast on release", () => {
    const rw = new RunRewind(start);
    const live = rw.current;
    const ghost = new RouteGhost({ fork: new ReplayFork(start, () => rw.commands), heldBudgetMs: Infinity });
    const guards = guardsOf(live);
    let r = ghost.update(true, 0, guards, 1, 0);
    expect(r.forecast?.paths.size).toBe(guards.length);
    expect(r.scale).toBe(SLOW_SCALE);
    expect(playHash(live.session)).toBe(playHash(start().session));
    r = ghost.update(false, 0, guards, 1, 1);
    expect(r.forecast).toBeUndefined();
    expect(r.scale).toBe(1);
  });
});

// Rough cost of one sim tick on this map, printed for the handoff (no assertion: machine dependent).
it("reports the replay cost per tick", () => {
  const d = start();
  const t0 = performance.now();
  for (let i = 0; i < 400; i++) d.session.sched.step();
  console.info(`[route-ghost] ${((performance.now() - t0) / 400).toFixed(3)} ms per sim tick (harbour-4)`);
});
