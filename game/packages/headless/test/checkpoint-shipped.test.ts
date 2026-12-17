import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Interactable, Transform } from "@llmstealth/gameplay-base";
import { clockRunOf } from "@llmstealth/world-rules";
import { loadDemoData } from "../src/profile.ts";
import { startDemo, type Demo } from "../src/demo.ts";
import { RunRewind } from "../src/rewind.ts";
import { CheckpointTracker, quietMoment } from "../src/checkpoint.ts";
import { loadLevel } from "../src/level-files.ts";
import { wireLevel } from "../src/level.ts";
import { playHash } from "../src/play.ts";

// Critic round 4 L4-16: the checkpoint must be in the shipped game, not only in tests. Behaviour on c1-l3 (a save at
// the 04:00 lock while hidden, a free restart to it that replays exactly), plus a source check that the web demo
// builds the tracker, feeds it and saves through the shell.

const data = loadDemoData();
if (!data.ok) throw new Error(data.errors.join("\n"));
const raw = JSON.parse(readFileSync(new URL("../../../maps/c1-l3.json", import.meta.url), "utf8"));
const lv = loadLevel("c1-l3");
if (!lv.ok) throw new Error(lv.errors.join("\n"));
const level = { ...lv.level, map: raw };
const HIDE = "locker-11";

// Starts beside the locker, facing it: a start-of-run placement is part of start(), so replays reach it too.
function start(): Demo {
  const r = startDemo({ ...(data.ok ? data.data : (undefined as never)), mission: level.mission, parTimeSeconds: level.parTimeSeconds }, raw, 7);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  const errs = wireLevel(r.demo.session, level);
  if (errs.length) throw new Error(errs.join("\n"));
  const s = r.demo.session;
  const k = s.world.get(s.byName(HIDE)!, Transform)!;
  Object.assign(s.world.get(s.player, Transform)!, { x: Math.floor(k.x) + 1.5, y: Math.floor(k.y) + 0.5, rot: 180 });
  return r.demo;
}

describe("checkpoints ship (critic round 4 L4-3, L4-5, L4-16)", () => {
  it("c1-l3's sidecar forces checkpoints on and saves at the lock step", () => {
    expect(level.checkpoints?.enabled).toBe(true);
    expect(level.checkpoints?.steps).toContain("lock");
  });

  it("saves at the 04:00 lock when hidden and unseen, and a free restart lands there exactly", () => {
    const rw = new RunRewind(start, { charges: 0 });
    const s = rw.current.session;
    const lockAt = clockRunOf(s.world)!.steps.find((st) => st.id === "lock")!.at;
    expect(lockAt).toBeGreaterThan(0);
    expect(s.world.get(s.byName(HIDE)!, Interactable)?.actions).toContain("hide");
    const tracker = new CheckpointTracker(raw, level.parTimeSeconds, { enabled: true, steps: ["lock"] });
    expect(tracker.enabled).toBe(true);
    s.command("interact", { verb: "hide", target: s.byName(HIDE)! });
    let seen = 0;
    const hashes = new Map<number, string>();
    let saved: ReturnType<CheckpointTracker["observe"]>;
    while (s.world.tick <= lockAt + 5) {
      hashes.set(s.world.tick, playHash(s));
      s.sched.step();
      const cp = tracker.observe(s.events.slice(seen), s.player, () => quietMoment(s.world, s.player));
      seen = s.events.length;
      if (cp) saved = cp;
    }
    expect(quietMoment(s.world, s.player)).toBe(true);
    expect(saved).toEqual({ zone: "lock", tick: lockAt });
    const back = rw.restartAt(saved!.tick).session;
    expect(rw.rewinds).toBe(0);
    expect(back.world.tick).toBe(lockAt);
    expect(playHash(back)).toBe(hashes.get(lockAt));
  }, 180_000);

  it("a lock step while out in the open does not save", () => {
    const s = start().session;
    const lockAt = clockRunOf(s.world)!.steps.find((st) => st.id === "lock")!.at;
    const tracker = new CheckpointTracker(raw, null, { enabled: true, steps: ["lock"] });
    while (s.world.tick <= lockAt + 1) s.sched.step();
    expect(tracker.observe(s.events, s.player, () => quietMoment(s.world, s.player))).toBeUndefined();
  }, 180_000);

  it("the web demo builds the tracker, feeds it every pump, saves through the shell and restarts from it", () => {
    const src = readFileSync(new URL("../../../apps/web/src/demo.ts", import.meta.url), "utf8");
    expect(src).toMatch(/new CheckpointTracker\(/);
    expect(src).toMatch(/checkpoints\.observe\(/);
    expect(src).toMatch(/shell\.setCheckpoint\(/);
    expect(src).toMatch(/restartAt\(/);
  });
});
