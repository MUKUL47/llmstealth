import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Interactable, Light, Lockable, Routine, Solid, Transform } from "@llmstealth/gameplay-base";
import { CLOCK_SYSTEM, alarmOf, clockRunOf, clockStateOf, clockUpcoming, facilitySeconds } from "@llmstealth/world-rules";
import { validateClock } from "@llmstealth/schema";
import type { GameEvent } from "@llmstealth/core";
import { loadDemoData } from "../src/profile.ts";
import { startDemo } from "../src/demo.ts";
import { RunRewind } from "../src/rewind.ts";
import { CheckpointTracker } from "../src/checkpoint.ts";
import { loadLevel } from "../src/level-files.ts";
import { mergeLevel, wireLevel, type LevelDef } from "../src/level.ts";
import { playHash, runScript, type PlaySession } from "../src/play.ts";

// The facility clock (E1) on a fixture: Dead Hours' map with a c1-l3-style clock block. door-ops stands in for the
// vault, exit-main for the van and exit-service for the gate; note-ops is the override console (E5).
const CLOCK = {
  start: "03:50",
  ticksPerMinute: 400,
  hud: { show: 2, warnSeconds: 10 },
  routeSets: {
    early: { "guard-marrow": "r-marrow", "guard-pike": "r-pike" },
    late: { "guard-marrow": "r-pike", "guard-pike": "r-marrow" },
  },
  steps: [
    { id: "roll", at: "03:51:30", every: "00:03:00", until: "04:09:30", do: "roll_call", label: "clock.rollCall" },
    { id: "shift", at: "03:55", do: "swap_routes", set: "late", exchange: { id: "handover", at: "desk" }, label: "clock.shift", then: [{ do: "open", target: "door-server-w" }] },
    { id: "watch", at: "03:59:30", do: "guard_post", guard: "guard-marrow", spot: { x: 21, y: 7, face: 0 }, seconds: 15 },
    { id: "lock", at: "04:00", do: "unlock", target: "door-ops", open: true, lights: "server-wing", label: "clock.vault" },
    { id: "cab", at: "04:05", do: "swap_routes", guards: ["guard-pike"], set: "early" },
    { id: "van", at: "04:10", do: "disable", target: "exit-main", then: [{ do: "enable", target: "exit-service" }], warnAt: "04:09:30", label: "clock.van" },
    { id: "dock", on: { event: "guard_missing" }, delay: "00:00:30", do: "lock", target: "door-tape-e", label: "clock.dock" },
    { id: "pike-missing", on: { event: "guard_missing", missing: "guard-pike" }, do: "raise_tier" },
    { id: "override", on: { event: "interact", target: "note-ops" }, do: "unlock", target: "door-ops", open: true },
  ],
};
const T = { roll: 600, shift: 2000, watch: 3800, lock: 4000, cab: 6000, van: 8000, every: 1200, until: 7800 };

const data = loadDemoData();
if (!data.ok) throw new Error(data.errors.join("\n"));
const raw = JSON.parse(readFileSync(new URL("../../../maps/c1-l2.json", import.meta.url), "utf8"));
const base = loadLevel("c1-l2");
if (!base.ok) throw new Error(base.errors.join("\n"));
const parsed = validateClock(CLOCK);
if (!parsed.ok) throw new Error(parsed.errors.join("\n"));
const level: LevelDef = { ...base.level, map: raw, clock: parsed.clock };

type Inject = { tick: number; type: string; payload: (s: PlaySession) => Record<string, unknown> };

// Injected events come from a system, so a replay (rewind, checkpoint restore) emits them again at the same tick.
function start(seed = 1, injects: Inject[] = [], lv: LevelDef = level): PlaySession {
  const r = startDemo({ ...(data.ok ? data.data : (undefined as never)), mission: lv.mission }, lv.map, seed);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  const s = r.demo.session;
  const errs = wireLevel(s, lv);
  if (errs.length) throw new Error(errs.join("\n"));
  if (injects.length > 0)
    s.sched.addSystem({
      id: "test.inject",
      phase: "react",
      run: (ctx) => {
        for (const j of injects) if (j.tick === ctx.tick) ctx.bus.emit(j.type, { ...j.payload(s), tick: ctx.tick });
      },
    });
  return s;
}

const run = (s: PlaySession, to: number) => {
  while (s.world.tick < to) s.sched.step();
};
const steps = (s: PlaySession, id?: string) =>
  s.events.filter((e) => e.type === "clock_step" && (id === undefined || (e.payload as { step: string }).step === id)) as Array<GameEvent<{ step: string; skipped?: boolean; label?: string }>>;
const missing = (who: string, tick: number): Inject => ({
  tick,
  type: "guard_missing",
  payload: (s) => ({ npc: s.byName(who === "guard-pike" ? "guard-marrow" : "guard-pike")!, missing: s.byName(who)!, x: 0, y: 0 }),
});

describe("facility clock (E1)", () => {
  it("1. steps fire on the exact tick (03:55 is tick 2000 at 03:50 and 400 ticks a minute); every/until repeats exactly", () => {
    const s = start();
    run(s, T.van + 2);
    const at = (id: string) => steps(s, id).map((e) => e.tick);
    expect(at("shift")).toEqual([T.shift]);
    expect(at("watch")).toEqual([T.watch]);
    expect(at("lock")).toEqual([T.lock]);
    expect(at("cab")).toEqual([T.cab]);
    expect(at("van")).toEqual([T.van]);
    const rolls = [];
    for (let t = T.roll; t <= T.until; t += T.every) rolls.push(t);
    expect(at("roll")).toEqual(rolls);
    // The van's warnAt (04:09:30 = 30 facility s = 200 ticks); labelled steps warn hud.warnSeconds (10 s) ahead.
    const warns = s.events.filter((e) => e.type === "clock_warn").map((e) => [(e.payload as { step: string }).step, e.tick, (e.payload as { inTicks: number }).inTicks]);
    expect(warns).toContainEqual(["van", T.van - 200, 200]);
    expect(warns).toContainEqual(["shift", T.shift - 200, 200]);
    expect(warns.some(([id]) => id === "watch" || id === "cab")).toBe(false);
    // The steps did what they say.
    expect(s.world.get(s.byName("exit-main")!, Interactable)!.enabled).toBe(false);
    expect(s.world.get(s.byName("exit-service")!, Interactable)!.enabled).toBe(true);
    expect(steps(s, "shift")[0]!.payload).toMatchObject({ exchange: "handover", label: "clock.shift" });
  }, 120_000);

  it("2. the same seed gives the same event log across 3 runs", () => {
    const logs = [1, 2, 3].map(() => {
      const s = start(7, [missing("guard-pike", 2100)]);
      run(s, T.lock + 50);
      return JSON.stringify(s.events.map((e) => [e.type, e.tick, e.payload]));
    });
    expect(logs[1]).toBe(logs[0]);
    expect(logs[2]).toBe(logs[0]);
    expect(logs[0]).toContain("clock_step");
  }, 120_000);

  it("3 + 10. rewind and a checkpoint restore bring the clock back (next step, pending delays, fired once)", () => {
    const injects = [missing("guard-pike", 4100)];
    const rw = new RunRewind(() => ({ session: start(3, injects) }));
    const live = rw.current.session;
    run(live, 4200);
    const at4200 = structuredClone(clockStateOf(live.world)!);
    const hash4200 = playHash(live);
    // The dock lock waits out its 200 ticks, the raise has fired once, the next roll call is 4200's.
    expect(at4200.pending).toEqual([CLOCK.steps.findIndex((x) => x.id === "dock"), 4100 + 200]);
    expect(at4200.fired[CLOCK.steps.findIndex((x) => x.id === "pike-missing")]).toBe(1);
    run(live, 4400);
    const hash4400 = playHash(live);
    expect(steps(live, "dock").map((e) => e.tick)).toEqual([4300]);

    const back = rw.rewindTo(4200).session;
    expect(back.world.tick).toBe(4200);
    expect(clockStateOf(back.world)).toEqual(at4200);
    expect(playHash(back)).toBe(hash4200);
    run(back, 4400);
    expect(playHash(back)).toBe(hash4400);
    expect(steps(back, "dock").map((e) => e.tick)).toEqual([4300]);

    // A checkpoint restore is the same replay to the checkpoint's tick.
    const cp = { zone: "tape", tick: 4150 };
    const restored = rw.rewindTo(cp.tick).session;
    const straight = start(3, injects);
    run(straight, cp.tick);
    expect(clockStateOf(restored.world)).toEqual(clockStateOf(straight.world));
    expect(playHash(restored)).toBe(playHash(straight));
  }, 180_000);

  it("10. checkpoints only switch on when par is over 360 s", () => {
    const m = structuredClone(raw);
    for (const z of m.floors[0].zones) if (z.id === "tape") z.safeRoom = true;
    expect(new CheckpointTracker(m, 400).enabled).toBe(true);
    expect(new CheckpointTracker(m, 360).enabled).toBe(false);
    expect(new CheckpointTracker(m, null).enabled).toBe(false);
  });

  it("4. an on trigger with a delay fires once; a guard_missing filter on missing matches only that guard", () => {
    const s = start(1, [missing("guard-marrow", 1000), missing("guard-pike", 1100), missing("guard-pike", 1500)]);
    run(s, 1600);
    expect(steps(s, "dock").map((e) => e.tick)).toEqual([1000 + 200]);
    expect(steps(s, "pike-missing").map((e) => e.tick)).toEqual([1101]);
    const door = s.byName("door-tape-e")!;
    expect(s.world.get(door, Lockable)!.locked).toBe(true);
    expect(s.world.get(door, Solid)!.active).toBe(true);
    expect(alarmOf(s.world).level).not.toBe("calm");
  }, 60_000);

  it("5. swap_routes changes the route on the tick; each guard reaches every waypoint of each set within 2 loops", () => {
    const s = start();
    hideAway(s, "cabinet-tech");
    const marrow = s.byName("guard-marrow")!;
    const pike = s.byName("guard-pike")!;
    const routes = raw.routes as Array<{ id: string; waypoints: Array<{ at: { x: number; y: number }; pause?: number }> }>;
    const watch = (from: number, to: number, set: Record<string, string>) => {
      const want = Object.entries(set).map(([g, r]) => ({ g: s.byName(g)!, name: g, route: routes.find((x) => x.id === r)!, hit: new Set<number>() }));
      while (s.world.tick < to) {
        idle(s);
        if (s.world.tick < from) continue;
        for (const w of want) {
          const t = s.world.get(w.g, Transform)!;
          w.route.waypoints.forEach((p, k) => {
            if (Math.abs(t.x - (p.at.x + 0.5)) <= 0.75 && Math.abs(t.y - (p.at.y + 0.5)) <= 0.75) w.hit.add(k);
          });
        }
      }
      for (const w of want) expect(w.route.waypoints.filter((_, k) => !w.hit.has(k)).map((p) => `${p.at.x},${p.at.y}`), `${w.name} on ${w.route.id}`).toEqual([]);
    };
    watch(0, T.shift - 1, CLOCK.routeSets.early);
    expect(s.world.get(marrow, Routine)!.route).toBe("r-marrow");
    run(s, T.shift + 1);
    expect(s.world.get(marrow, Routine)!.route).toBe("r-pike");
    expect(s.world.get(pike, Routine)!.route).toBe("r-marrow");
    // Two loops of the longer route (r-marrow, about 90 s at speed set B's 0.94 m/s) plus the walk over.
    watch(T.shift, T.shift + 2 * 1800 + 600, CLOCK.routeSets.late);
  }, 120_000);

  it("6. with the clock's roll calls, the only roll calls are the clock's", () => {
    const s = start();
    run(s, 3200);
    const checks = s.events.filter((e) => e.type === "radio_check").map((e) => e.tick);
    expect(checks.length).toBeGreaterThan(0);
    // Control calls each guard in turn, 50 ticks apart; the brain runs before the rules phase, so the first call
    // lands the tick after the step.
    const allowed = new Set([600, 1800, 3000].flatMap((t) => [t + 1, t + 50]));
    expect(checks.filter((t) => !allowed.has(t))).toEqual([]);
    // Without a clock the automatic roll calls still run.
    const plain = start(1, [], { ...level, clock: undefined });
    run(plain, 3200);
    expect(plain.events.some((e) => e.type === "radio_check")).toBe(true);
    expect(plain.events.some((e) => e.type === "clock_step")).toBe(false);
  }, 60_000);

  it("7. the HUD helper lists only labelled steps, soonest first", () => {
    const s = start(1, [missing("guard-pike", 4100)]);
    const r = clockRunOf(s.world)!;
    const ids = () => clockUpcoming(r, clockStateOf(s.world)!, s.world.tick, 3).map((u) => u.step);
    expect(ids()).toEqual(["roll", "shift", "lock"]);
    expect(facilitySeconds(r, 2000)).toBe(3 * 3600 + 55 * 60);
    run(s, 3700);
    expect(ids()).toEqual(["lock", "roll", "van"]);
    run(s, 4150);
    // The dock lock waits out its delay and shows; the hidden watch and cab steps never do.
    expect(ids()).toEqual(["roll", "dock", "van"]);
    const all = clockUpcoming(r, clockStateOf(s.world)!, s.world.tick, 99).map((u) => u.step);
    expect(all).not.toContain("cab");
    expect(all).not.toContain("watch");
  }, 60_000);

  it("8. the schema rejects an unknown do, a step with both at and on, and an unknown route set", () => {
    const bad = (step: Record<string, unknown>) => {
      const r = validateClock({ ...CLOCK, steps: [step] });
      return r.ok ? [] : r.errors;
    };
    expect(bad({ id: "x", at: "04:00", do: "teleport" }).join()).toMatch(/unknown consequence "teleport"/);
    expect(bad({ id: "x", at: "04:00", on: { event: "guard_missing" }, do: "raise_tier" }).join()).toMatch(/exactly one of at or on/);
    expect(bad({ id: "x", at: "04:00", do: "swap_routes", set: "night" }).join()).toMatch(/route set "night"/);
    expect(bad({ id: "x", at: "03:40", do: "raise_tier" }).join()).toMatch(/before the clock's start/);
    expect(bad({ id: "x", on: { event: "noise" }, do: "raise_tier" }).join()).toMatch(/on.event/);
    expect(validateClock({ ...CLOCK, ticksPerMinute: undefined, scale: 3 })).toMatchObject({ ok: true, clock: { ticksPerMinute: 400 } });
    expect(validateClock({ steps: [] })).toMatchObject({ ok: true, clock: { ticksPerMinute: 1200, start: 0 } });
    // A sidecar with a bad clock fails the level load.
    const m = mergeLevel({ id: "c1-l2", map: raw, story: {}, design: { mission: { objectives: [] }, clock: { steps: [{ id: "x", at: "04:00", do: "fly" }] } } });
    expect(m.ok).toBe(false);
  });

  it("9. the override (E5) opens the vault early; the 04:00 step then reports skipped and still lights the vault", () => {
    const s = start(1, [{ tick: 3000, type: "interact", payload: (x) => ({ actor: x.player, target: x.byName("note-ops")!, verb: "read" }) }]);
    const door = s.byName("door-ops")!;
    expect(s.world.get(door, Lockable)!.locked).toBe(true);
    run(s, 3010);
    expect(steps(s, "override").map((e) => e.tick)).toEqual([3001]);
    expect(s.world.get(door, Lockable)!.locked).toBe(false);
    expect(s.world.get(door, Solid)!.active).toBe(false);
    run(s, T.lock + 1);
    expect(steps(s, "lock")[0]!.payload).toMatchObject({ step: "lock", skipped: true });
    expect(s.world.get(s.byName("lamp-server-1")!, Light)!.on).toBe(true);
    // Without the override the same step is not skipped.
    const plain = start();
    run(plain, T.lock + 1);
    expect(steps(plain, "lock")[0]!.payload.skipped).toBeUndefined();
    expect(plain.world.get(plain.byName("door-ops")!, Solid)!.active).toBe(false);
  }, 60_000);

  it("critic round 4 G4-3: a holdOnAlert guard step waits out the alert, shows as held, and fires on the first calm tick; the time lock does not wait", () => {
    const held = validateClock({ ...CLOCK, steps: CLOCK.steps.map((st) => (st.id === "watch" ? { ...st, holdOnAlert: true, label: "clock.watch" } : st)) });
    if (!held.ok) throw new Error(held.errors.join("\n"));
    const s = start(1, [{ tick: 3700, type: "alarm_raised", payload: () => ({ npc: 0 }) }], { ...level, clock: held.clock });
    run(s, T.lock + 5);
    expect(alarmOf(s.world).level).toBe("alert");
    expect(steps(s, "watch")).toEqual([]);
    expect(s.events.filter((e) => e.type === "clock_held").map((e) => e.tick)).toEqual([T.watch]);
    // Owner call 2026-12-18: the time lock is a machine and opens on time through the alert.
    expect(steps(s, "lock").map((e) => e.tick)).toEqual([T.lock]);
    expect(s.world.get(s.byName("door-ops")!, Lockable)!.locked).toBe(false);
    const up = clockUpcoming(clockRunOf(s.world)!, clockStateOf(s.world)!, s.world.tick, 4, s.world);
    expect(up.find((u) => u.step === "watch")).toMatchObject({ held: true, inTicks: 0 });
    while (alarmOf(s.world).level !== "calm" && s.world.tick < 9000) s.sched.step();
    const calmAt = s.events.filter((e) => e.type === "alarm_level" && (e.payload as { level: string }).level === "calm").at(-1)!.tick;
    expect(steps(s, "watch").map((e) => e.tick)).toEqual([calmAt]);
  }, 60_000);

  it("owner call 2026-12-18: the schema rejects holdOnAlert on a machine step (doors, devices, lights)", () => {
    for (const st of [
      { id: "x", at: "04:00", do: "open", target: "door-ops", holdOnAlert: true },
      { id: "x", at: "04:00", do: "unlock", target: "door-ops", holdOnAlert: true },
      { id: "x", at: "04:00", do: "light_pulse", circuit: "server-wing", holdOnAlert: true },
    ]) {
      const r = validateClock({ ...CLOCK, steps: [st] });
      expect(r.ok ? [] : r.errors.join()).toMatch(/machine step and cannot hold on alert/);
    }
    expect(validateClock({ ...CLOCK, steps: [{ id: "x", at: "04:00", do: "guard_post", guard: "guard-marrow", spot: { x: 21, y: 7, face: 0 }, seconds: 5, holdOnAlert: true }] }).ok).toBe(true);
  });

  it("changes nothing on a level without a clock block", () => {
    const plain = start(1, [], { ...level, clock: undefined });
    expect(plain.sched.systems.has(CLOCK_SYSTEM)).toBe(false);
    expect(clockStateOf(plain.world)).toBeUndefined();
  });
});

function idle(s: PlaySession): void {
  s.command("move", { ix: 0, iy: 0, mode: "crouch" });
  s.sched.step();
}

function hideAway(s: PlaySession, cabinet: string): void {
  const t = s.world.get(s.player, Transform)!;
  const ct = s.world.get(s.byName(cabinet)!, Transform)!;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    t.x = Math.floor(ct.x) + dx + 0.5;
    t.y = Math.floor(ct.y) + dy + 0.5;
    if (runScript(s, [{ use: cabinet }]).ok && s.world.has(s.player, s.world.componentType("hidden")!)) return;
  }
  throw new Error(`could not hide in ${cabinet}`);
}
