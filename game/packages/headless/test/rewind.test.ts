import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { GameEvent } from "@llmstealth/core";
import { loadDemoData } from "../src/profile.ts";
import { CALM_MARGIN_TICKS, RunRewind, REWIND_TICKS, calmTick, startDemo, type Demo } from "../src/demo.ts";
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

  it("stays bounded over 30 rewinds: two runs, and a log with nothing at or past the live tick (the calm part before each catch is kept)", () => {
    const rw = new RunRewind(start);
    expect(runScript(rw.current.session, SAFE).ok).toBe(true);
    for (let i = 0; i < 30; i++) {
      const s = rw.current.session;
      const from = s.events.length;
      expect(runScript(s, CARELESS)).toMatchObject({ caught: true });
      rw.pump(Infinity);
      const caughtTick = s.events.slice(from).find((e) => e.type === "caught")!.tick;
      const target = rw.targetFor(caughtTick);
      const live = rw.rewindFromCaught(caughtTick);
      expect(live.session.world.tick).toBe(target);
      expect(rw.commands.every((c) => c.tick < live.session.world.tick)).toBe(true);
    }
    expect(rw.rewinds).toBe(30);
    // 30 replays of a full play run: well under a second alone, but past the 5 s default under full-suite load.
  }, 60_000);
});

describe("rewind to the last calm moment (critic round 3 GI-14)", () => {
  const ev = (type: string, tick: number, payload: unknown = {}) => ({ type, tick, payload }) as unknown as GameEvent;

  it("lands a little before the first event of the incident, skipping older, separate incidents", () => {
    const events = [ev("notice", 100), ev("spot", 120), ev("state", 121, { npc: 5, to: "chase" }), ev("state", 400, { npc: 5, to: "return" }), ev("notice", 900), ev("spot", 1000), ev("state", 1001, { npc: 5, to: "chase" }), ev("state", 1050, { npc: 6, to: "chase" }), ev("caught", 1600)];
    expect(calmTick(events, 1600)).toBe(900 - CALM_MARGIN_TICKS);
    // With no chase or search on record it falls back to the fixed 10 s, floored at the start.
    expect(calmTick([ev("caught", 1300)], 1300)).toBe(1300 - REWIND_TICKS);
    expect(calmTick([ev("notice", 50), ev("caught", 60)], 60)).toBe(0);
  });

  it("the real careless catch rewinds to before its first notice, and charges run out", () => {
    const rw = new RunRewind(start, { charges: 2 });
    expect(runScript(rw.current.session, SAFE).ok).toBe(true);
    for (let i = 0; i < 3; i++) {
      const s = rw.current.session;
      const from = s.events.length;
      expect(runScript(s, CARELESS)).toMatchObject({ caught: true });
      const caughtTick = s.events.slice(from).find((e) => e.type === "caught")!.tick;
      const first = s.events.slice(from).find((e) => e.type === "notice" || e.type === "spot")!.tick;
      const target = rw.targetFor(caughtTick);
      expect(target).toBeLessThan(first);
      const live = rw.rewindFromCaught(caughtTick);
      if (i < 2) {
        expect(live.session.world.tick).toBe(target);
        expect(rw.left).toBe(1 - i);
      } else {
        expect(rw.canRewind).toBe(false);
        expect(live.session).toBe(s);
      }
    }
  }, 60_000);
});
