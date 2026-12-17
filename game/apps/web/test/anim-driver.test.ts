import { describe, expect, it } from "vitest";
import { AnimDriver, easeFacing, gaitRate, pickStopClip, pickTurnClip, tablesFromManifest, wrapDeg, type AnimFlags, type AnimTables } from "../src/iso/anim-driver.ts";

// A cut-down manifest with the forge's real numbers (forge/out/manifest.json, 2026-12-17).
const clip = (name: string, duration: number, loop: boolean, extra: object = {}) => ({ name, duration, loop, fps: 30, ...extra });
const MANIFEST = {
  characters: [
    {
      id: "guard.basic",
      rig: "humanoid-v2",
      locomotion: {
        turnRate: { relaxed: 120, alerted: 180 },
        turnClips: { left90: "turn_90_L", right90: "turn_90_R", left135: "turn_135_L", right135: "turn_135_R", left180: "turn_180", right180: "turn_180_R" },
        idle: { guard: { clip: "idle", overlays: ["hold_torch_R", "hand_belt_L"] }, player: { clip: "crouch_idle", overlays: [] } },
        gaits: {
          "player.crouch": { speed: 0.7813, clip: "crouch_walk", rate: 0.868, turnRate: 120 },
          "player.sneak": { speed: 2.3438, clip: "sneak_fast", rate: 1.002, turnRate: 120 },
          "player.walk": { speed: 2.8125, clip: "jog", rate: 0.928, turnRate: 120 },
          "player.run": { speed: 3.4375, clip: "run", rate: 1, turnRate: 180 },
          "guard.walk": { speed: 1.875, clip: "walk_guard", rate: 1, turnRate: 120, overlays: ["hold_torch_R", "hand_belt_L"] },
          "guard.cautious": { speed: 0.9375, clip: "walk_cautious", rate: 0.999, turnRate: 180 },
          "guard.run": { speed: 3.4375, clip: "run", rate: 1, turnRate: 180 },
        },
        stops: {
          jog: { left: { clip: "jog_stop_L", fromFrame: 21 }, right: { clip: "jog_stop_R", fromFrame: 9 } },
          walk_guard: { left: { clip: "walk_guard_stop_L", fromFrame: 0 }, right: { clip: "walk_guard_stop_R", fromFrame: 14 } },
        },
      },
    },
  ],
  animationLibraries: [
    {
      rig: "humanoid-v2",
      clips: [
        clip("idle", 4, true),
        clip("crouch_idle", 4, true),
        clip("crouch_walk", 1.2, true),
        clip("crouch_in", 0.4, false),
        clip("crouch_out", 0.5, false),
        clip("sneak_fast", 0.73333, true),
        clip("jog", 0.76667, true),
        clip("run", 0.73333, true),
        clip("walk_guard", 0.9, true),
        clip("walk_cautious", 1.2, true),
        clip("jog_stop_L", 0.86667, false, { events: [{ name: "from", frame: 0 }] }),
        clip("jog_stop_R", 0.93333, false),
        clip("walk_guard_stop_L", 1, false),
        clip("walk_guard_stop_R", 0.8, false),
        clip("turn_90_L", 0.93333, false, { turn: 90 }),
        clip("turn_90_R", 0.93333, false, { turn: -90 }),
        clip("turn_135_L", 1.3, false, { turn: 135 }),
        clip("turn_135_R", 1.3, false, { turn: -135 }),
        clip("turn_180", 1.66667, false, { turn: 180 }),
        clip("turn_180_R", 1.66667, false, { turn: -180 }),
        clip("strike", 0.73333, false, { events: [{ name: "impact", frame: 9 }] }),
      ],
    },
  ],
};

const tables = (): AnimTables => tablesFromManifest(MANIFEST, "guard.basic");
const DT = 1 / 60;

function run(d: AnimDriver, seconds: number, input: { x?: number; z?: number; speed: number; facingDeg: number; flags?: AnimFlags }) {
  let out = d.update({ x: input.x ?? 0, z: input.z ?? 0, ...input }, DT);
  for (let t = DT; t < seconds - 1e-9; t += DT) out = d.update({ x: input.x ?? 0, z: input.z ?? 0, ...input }, DT);
  return out;
}

describe("anim driver: tables and pure picks", () => {
  it("reads gaits, stops, turns and clip turn signs from the manifest", () => {
    const t = tables();
    expect(t.gaits["guard.walk"]).toMatchObject({ speed: 1.875, clip: "walk_guard", rate: 1 });
    expect(t.stops.jog!.left).toEqual({ clip: "jog_stop_L", fromFrame: 21 });
    expect(t.clips.get("turn_90_R")!.turn).toBe(-90);
    // The stop clip's "from" marker is a start pose, not an event to fire.
    expect(t.clips.get("jog_stop_L")!.events).toEqual([]);
  });

  it("rate is speed over gait speed times the table rate", () => {
    const g = tables().gaits["player.walk"]!;
    expect(gaitRate(g, 2.8125)).toBeCloseTo(0.928, 6);
    expect(gaitRate(g, 1.40625)).toBeCloseTo(0.464, 6);
  });

  it("turn clips by signed angle: a lower facing is a left turn", () => {
    const t = tables();
    expect(pickTurnClip(t, -90)).toBe("turn_90_L");
    expect(pickTurnClip(t, 100)).toBe("turn_90_R");
    expect(pickTurnClip(t, -130)).toBe("turn_135_L");
    expect(pickTurnClip(t, 150)).toBe("turn_135_R");
    expect(pickTurnClip(t, -170)).toBe("turn_180");
    expect(pickTurnClip(t, 180)).toBe("turn_180_R");
  });

  it("stop clip is the foot whose heel strike is nearest the gait frame", () => {
    const t = tables();
    expect(pickStopClip(t, "jog", 20 / 30)).toBe("jog_stop_L");
    expect(pickStopClip(t, "jog", 10 / 30)).toBe("jog_stop_R");
    // Frame 22 of 23 wraps round to frame 0's neighbourhood: still nearest the left strike at 21.
    expect(pickStopClip(t, "jog", 22 / 30)).toBe("jog_stop_L");
    expect(pickStopClip(t, "walk_guard", 13 / 30)).toBe("walk_guard_stop_R");
  });

  it("facing eases at no more than the contract rate", () => {
    let f = 0;
    for (let i = 0; i < 30; i++) {
      const next = easeFacing(f, 170, 120, DT);
      expect(Math.abs(wrapDeg(next - f))).toBeLessThanOrEqual(120 * DT + 1e-9);
      f = next;
    }
    expect(f).toBeCloseTo(60, 5);
  });
});

describe("anim driver: per-frame mapping", () => {
  it("selects the gait by speed and plays it at the matching rate", () => {
    const d = new AnimDriver(tables(), "guard");
    let out = run(d, 0.5, { speed: 1.875, facingDeg: 0 });
    expect(out).toMatchObject({ clip: "walk_guard", gait: "guard.walk", overlays: ["hold_torch_R", "hand_belt_L"] });
    expect(out.rate).toBeCloseTo(1, 6);
    out = run(d, 0.5, { speed: 0.9375, facingDeg: 0 });
    expect(out.gait).toBe("guard.cautious");
    out = run(d, 0.5, { speed: 3.4375, facingDeg: 0 });
    expect(out.clip).toBe("run");

    const p = new AnimDriver(tables(), "player");
    expect(run(p, 0.3, { speed: 2.34, facingDeg: 0 }).gait).toBe("player.sneak");
    expect(run(p, 0.3, { speed: 2.8125, facingDeg: 0 }).clip).toBe("jog");
    expect(run(p, 0.3, { speed: 3.4375, facingDeg: 0 }).gait).toBe("player.run");
    expect(run(p, 0.3, { speed: 0.78, facingDeg: 0, flags: { crouched: true } }).clip).toBe("crouch_walk");
  });

  it("estimates speed from position when none is given", () => {
    const d = new AnimDriver(tables(), "guard");
    let out;
    for (let i = 0; i < 60; i++) out = d.update({ x: (i * 1.875) / 60, z: 0, facingDeg: 0 }, DT);
    expect(out!.gait).toBe("guard.walk");
    expect(out!.rate).toBeCloseTo(1, 2);
    // Position stops dead: the stop clip plays.
    for (let i = 0; i < 5; i++) out = d.update({ x: 1.875, z: 0, facingDeg: 0 }, DT);
    expect(out!.clip).toMatch(/^walk_guard_stop_[LR]$/);
  });

  it("a halt plays the stop clip, then returns to the role idle", () => {
    const d = new AnimDriver(tables(), "guard");
    run(d, 1, { speed: 1.875, facingDeg: 0 });
    let out = d.update({ x: 0, z: 0, speed: 0, facingDeg: 0 }, DT);
    expect(out.clip).toMatch(/^walk_guard_stop_[LR]$/);
    expect(out.fade).toBeCloseTo(0.1);
    out = run(d, 1.1, { speed: 0, facingDeg: 0 });
    expect(out).toMatchObject({ clip: "idle", loop: true, overlays: ["hold_torch_R", "hand_belt_L"] });
  });

  it("a facing change of 90 or more from a standstill plays a turn clip, then the body takes the yaw", () => {
    const d = new AnimDriver(tables(), "guard");
    run(d, 0.2, { speed: 0, facingDeg: 0 });
    let out = d.update({ x: 0, z: 0, speed: 0, facingDeg: -90 }, DT);
    expect(out.clip).toBe("turn_90_L");
    // The model holds its facing; the clip's root shows the turn.
    expect(out.facingDeg).toBe(0);
    out = run(d, 1, { speed: 0, facingDeg: -90 });
    expect(out.clip).toBe("idle");
    expect(out.fade).toBe(0);
    expect(out.facingDeg).toBeCloseTo(-90, 6);

    const a = new AnimDriver(tables(), "guard");
    run(a, 0.2, { speed: 0, facingDeg: 0 });
    out = a.update({ x: 0, z: 0, speed: 0, facingDeg: 175, flags: { alerted: true } }, DT);
    expect(out.clip).toBe("turn_180_R");
    expect(out.rate).toBeCloseTo(1.5);
    // Under 90 it is keyed, not stepped.
    const b = new AnimDriver(tables(), "guard");
    run(b, 0.2, { speed: 0, facingDeg: 0 });
    expect(b.update({ x: 0, z: 0, speed: 0, facingDeg: 60 }, DT).clip).toBe("idle");
  });

  it("keyed facing respects the relaxed and alerted turn-rate caps", () => {
    for (const [alerted, cap] of [[false, 120], [true, 180]] as const) {
      const d = new AnimDriver(tables(), "guard");
      let prev = run(d, 0.5, { speed: 1.875, facingDeg: 0, flags: { alerted } }).facingDeg;
      for (let i = 0; i < 20; i++) {
        const f = d.update({ x: 0, z: 0, speed: 1.875, facingDeg: 80, flags: { alerted } }, DT).facingDeg;
        expect(Math.abs(wrapDeg(f - prev))).toBeLessThanOrEqual(cap * DT + 1e-9);
        prev = f;
      }
    }
  });

  it("a one-shot plays, fires its event once, then returns to the loop", () => {
    const d = new AnimDriver(tables(), "player");
    run(d, 0.2, { speed: 0, facingDeg: 0 });
    let out = d.update({ x: 0, z: 0, speed: 0, facingDeg: 0, flags: { interact: { kind: "strike", target: 7 } } }, DT);
    expect(out.clip).toBe("strike");
    const serial = out.serial;
    const events: string[] = [...out.events];
    for (let i = 0; i < 60; i++) {
      out = d.update({ x: 0, z: 0, speed: 0, facingDeg: 0, flags: { interact: { kind: "strike", target: 7 } } }, DT);
      events.push(...out.events);
    }
    expect(events).toEqual(["impact"]);
    expect(out.clip).toBe("idle");
    expect(out.serial).toBeGreaterThan(serial);
  });

  it("crouch in then crouch idle; crouch out then idle", () => {
    const d = new AnimDriver(tables(), "player");
    run(d, 0.2, { speed: 0, facingDeg: 0 });
    expect(d.update({ x: 0, z: 0, speed: 0, facingDeg: 0, flags: { crouched: true } }, DT).clip).toBe("crouch_in");
    expect(run(d, 0.5, { speed: 0, facingDeg: 0, flags: { crouched: true } }).clip).toBe("crouch_idle");
    expect(d.update({ x: 0, z: 0, speed: 0, facingDeg: 0, flags: { crouched: false } }, DT).clip).toBe("crouch_out");
    expect(run(d, 0.6, { speed: 0, facingDeg: 0 }).clip).toBe("idle");
  });
});

describe("anim driver: the real forge manifest", () => {
  it("parses forge/out/manifest.json when present", async () => {
    const fs = await import("node:fs");
    const url = new URL("../../../../forge/out/manifest.json", import.meta.url);
    if (!fs.existsSync(url)) return;
    const t = tablesFromManifest(JSON.parse(fs.readFileSync(url, "utf8")), "guard.basic");
    for (const g of Object.values(t.gaits)) expect(t.clips.has(g.clip)).toBe(true);
    for (const s of Object.values(t.stops)) expect(t.clips.has(s.left.clip) && t.clips.has(s.right.clip)).toBe(true);
  });
});
