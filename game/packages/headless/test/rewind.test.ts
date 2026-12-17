import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadDemoData } from "../src/profile.ts";
import { RunRewind, REWIND_TICKS, startDemo, type Demo } from "../src/demo.ts";
import { playHash, runScript, type PlayStep } from "../src/play.ts";
import { HARBOUR4_MAP_URL } from "../src/walkthrough.ts";

const data = loadDemoData();
if (!data.ok) throw new Error(data.errors.join("\n"));
const map = JSON.parse(readFileSync(HARBOUR4_MAP_URL, "utf8"));
const start = (): Demo => {
  const r = startDemo(data.ok ? data.data : (undefined as never), map);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  return r.demo;
};
// A quiet wander near the spawn, then the restart test's careless run that gets caught.
const SAFE: readonly PlayStep[] = [{ wait: 30 }, { go: [1.5, 6.5], mode: "sneak" }, { wait: 300 }];
const CARELESS: readonly PlayStep[] = [
  { go: [1.5, 6.5], mode: "run" },
  { go: [3.5, 6.5], mode: "run" },
  { go: [3.5, 4.5], mode: "run" },
  { go: [12.5, 4.5], mode: "run" },
  // The desk guard sweeps; standing next to him lets the sweep come round to the player.
  { wait: 120 },
];
const AFTER: readonly PlayStep[] = [{ wait: 40 }, { go: [1.5, 6.5], mode: "sneak" }, { wait: 20 }];

function hashesAlong(d: Demo, steps: readonly PlayStep[]): Map<number, string> {
  const out = new Map<number, string>([[d.session.world.tick, playHash(d.session)]]);
  const step = d.session.sched.step.bind(d.session.sched);
  d.session.sched.step = () => {
    step();
    out.set(d.session.world.tick, playHash(d.session));
  };
  expect(runScript(d.session, steps).ok).toBe(true);
  d.session.sched.step = step;
  return out;
}

describe("rewind on caught", () => {
  it("restores the exact state hash of the target tick, from the trail and from a fresh replay", () => {
    const ref = hashesAlong(start(), SAFE);
    for (const fromTrail of [true, false]) {
      const rw = new RunRewind(start);
      expect(runScript(rw.current.session, SAFE).ok).toBe(true);
      rw.pump(Infinity);
      // Below the trail the rewind has to replay from a fresh start.
      const target = fromTrail ? rw.current.session.world.tick - 150 : rw.trailTick - 10;
      expect(rw.trailTick <= target).toBe(fromTrail);
      const live = rw.rewindTo(target);
      expect(live.session.world.tick).toBe(target);
      expect(playHash(live.session)).toBe(ref.get(target));
    }
  });

  it("a rewind and then the same inputs reach the hash of a run that was never caught", () => {
    const clean = start();
    expect(runScript(clean.session, SAFE).ok).toBe(true);
    const fork = clean.session.world.tick;
    expect(runScript(clean.session, AFTER).ok).toBe(true);
    const want = playHash(clean.session);

    const rw = new RunRewind(start);
    expect(runScript(rw.current.session, SAFE).ok).toBe(true);
    const caught = runScript(rw.current.session, CARELESS);
    expect(caught).toMatchObject({ ok: false, caught: true });
    const caughtTick = rw.current.session.events.find((e) => e.type === "caught")!.tick;
    expect(caughtTick - REWIND_TICKS).toBeLessThanOrEqual(fork);
    rw.pump(Infinity);
    const live = rw.rewindTo(fork);
    expect(live.session.events.some((e) => e.type === "caught")).toBe(false);
    expect(runScript(live.session, AFTER).ok).toBe(true);
    expect(playHash(live.session)).toBe(want);
  });

  it("stays bounded over 30 rewinds: two runs, and a log with nothing at or past the live tick", () => {
    const rw = new RunRewind(start);
    expect(runScript(rw.current.session, SAFE).ok).toBe(true);
    const base = rw.current.session.world.tick;
    const baseCommands = rw.commands.length;
    for (let i = 0; i < 30; i++) {
      const s = rw.current.session;
      const from = s.events.length;
      expect(runScript(s, CARELESS)).toMatchObject({ caught: true });
      rw.pump(Infinity);
      const caughtTick = s.events.slice(from).find((e) => e.type === "caught")!.tick;
      const live = rw.rewindFromCaught(Math.max(caughtTick, base + REWIND_TICKS));
      expect(live.session.world.tick).toBe(Math.max(caughtTick - REWIND_TICKS, base));
      expect(rw.commands.every((c) => c.tick < live.session.world.tick)).toBe(true);
      expect(rw.commands.length).toBeLessThan(baseCommands + 400);
    }
    expect(rw.rewinds).toBe(30);
    // 30 replays of a full play run: well under a second alone, but past the 5 s default under full-suite load.
  }, 60_000);
});
