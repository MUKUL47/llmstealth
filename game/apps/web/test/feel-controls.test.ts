import { describe, expect, it } from "vitest";
import { degOf } from "@llmstealth/client";
import { TURN_STEP, nextFacing, wantedFacing } from "../src/facing-rule.ts";
import { AnimDriver, tablesFromManifest, turnFacing, wrapDeg, type AnimFlags } from "../src/iso/anim-driver.ts";
import { lineClear, planRoute, type Nav } from "../src/iso/click-path.ts";

// Loop 1 fixer A: the owner's "takes forever to turn", "moves in reverse" and "movement is garbage".

describe("facing rule", () => {
  it("faces the move direction while moving, whatever the stick says; standing, the stick may turn him", () => {
    // Screen down in the iso view is map +x+y (45 degrees); a stick pointing the other way must not win.
    expect(wantedFacing({ ix: 90, iy: 90 }, 225)).toBe(45);
    expect(wantedFacing({ ix: 0, iy: 0 }, 225)).toBe(225);
    expect(wantedFacing({ ix: 0, iy: 0 }, undefined)).toBeUndefined();
  });

  it("the sim turn step is at least 90 per tick, so a reversal lands in one tick", () => {
    expect(TURN_STEP).toBeGreaterThanOrEqual(90);
    // Facing up (225) and the player presses down (45): one face command.
    expect(nextFacing(225, 45, 225)).toBe(45);
    expect(nextFacing(225, degOf(1, 1), 225)).toBe(45);
    // Unchanged heading sends nothing.
    expect(nextFacing(45, 45, 45)).toBeUndefined();
  });
});

const clip = (name: string, duration: number, loop: boolean, extra: object = {}) => ({ name, duration, loop, fps: 30, ...extra });
// The real player numbers (apps/web/public/forge/manifest.json, 2026-12-18).
const MANIFEST = {
  characters: [
    {
      id: "player.basic",
      rig: "r",
      locomotion: {
        turnRate: { relaxed: 120, alerted: 180 },
        turnClips: { left90: "turn_90_L", right90: "turn_90_R", left135: "turn_135_L", right135: "turn_135_R", left180: "turn_180", right180: "turn_180_R" },
        idle: { player: { clip: "crouch_idle", overlays: [] } },
        gaits: {
          "player.crouch": { speed: 0.7813, clip: "crouch_walk", rate: 0.977, turnRate: 120 },
          "player.sneak": { speed: 1.4063, clip: "sneak_fast", rate: 1, turnRate: 120 },
          "player.walk": { speed: 1.7188, clip: "walk_player", rate: 1, turnRate: 120 },
          "player.run": { speed: 3.4375, clip: "run", rate: 1, turnRate: 180 },
        },
        stops: {
          walk_player: { left: { clip: "walk_player_stop_L", fromFrame: 0 }, right: { clip: "walk_player_stop_R", fromFrame: 13 } },
          run: { left: { clip: "run_stop_L", fromFrame: 20 }, right: { clip: "run_stop_R", fromFrame: 9 } },
        },
      },
    },
  ],
  animationLibraries: [
    {
      rig: "r",
      clips: [
        clip("idle", 4, true),
        clip("crouch_idle", 4, true),
        clip("crouch_walk", 1.2, true),
        clip("sneak_fast", 0.93333, true),
        clip("walk_player", 0.86667, true),
        clip("run", 0.7, true),
        clip("walk_player_stop_L", 0.86667, false),
        clip("walk_player_stop_R", 0.73333, false),
        clip("run_stop_L", 0.76667, false),
        clip("run_stop_R", 0.83333, false),
        clip("turn_90_L", 0.93333, false, { turn: 90 }),
        clip("turn_90_R", 0.93333, false, { turn: -90 }),
        clip("turn_135_L", 1.3, false, { turn: 135 }),
        clip("turn_135_R", 1.3, false, { turn: -135 }),
        clip("turn_180", 1.66667, false, { turn: 180 }),
        clip("turn_180_R", 1.66667, false, { turn: -180 }),
      ],
    },
  ],
};
// Must match anim-chars.ts PLAYER_DRIVER.
const PLAYER = { turnRateDegS: 1440, turnClipMaxS: 0.2, turnClipMinDeg: 80, stopClipMaxS: 0.4, stopMinTiles: 0.5 };
const DT = 1 / 60;
const player = () => new AnimDriver(tablesFromManifest(MANIFEST, "player.basic"), "player", PLAYER);

describe("visual turn rate", () => {
  // The sim facing reaches the body at most one 50 ms tick after the key; the renderer must close the rest.
  const timeTo = (turn: number) => {
    let f = 0;
    let t = 0;
    while (Math.abs(wrapDeg(turn - f)) > 5) {
      f = turnFacing(f, turn, PLAYER.turnRateDegS, DT);
      t += DT;
    }
    return t;
  };
  it("90 degrees within 120 ms and 180 within 200 ms of the key, counting one sim tick", () => {
    expect(0.05 + timeTo(90)).toBeLessThanOrEqual(0.12);
    expect(0.05 + timeTo(179)).toBeLessThanOrEqual(0.2);
  });

  it("lands without overshoot or a snap: every frame moves toward the target, never past it", () => {
    let f = 0;
    for (let i = 0; i < 30; i++) {
      const n = turnFacing(f, 170, PLAYER.turnRateDegS, DT);
      expect(Math.abs(wrapDeg(170 - n))).toBeLessThanOrEqual(Math.abs(wrapDeg(170 - f)) + 1e-9);
      expect(Math.abs(wrapDeg(n - f))).toBeLessThanOrEqual(PLAYER.turnRateDegS * DT + 1e-9);
      f = n;
    }
    expect(Math.abs(wrapDeg(170 - f))).toBeLessThan(0.5);
  });

  it("a walking reversal in the driver puts the body on the new heading within 200 ms", () => {
    const d = player();
    const walk: AnimFlags = { moveIntent: true, simGait: "walk" };
    let x = 0;
    for (let i = 0; i < 30; i++) d.update({ x: (x -= 1.72 * DT), z: 0, facingDeg: 180, flags: walk }, DT);
    let t = 0;
    let out;
    do {
      out = d.update({ x: (x += 1.72 * DT), z: 0, facingDeg: 0, flags: walk }, DT);
      t += DT;
    } while (Math.abs(wrapDeg(out.facingDeg)) > 5 && t < 1);
    expect(0.05 + t).toBeLessThanOrEqual(0.2);
  });

  it("a tap ends on the tapped heading, with no slow idle pivot after it", () => {
    const d = player();
    for (let i = 0; i < 20; i++) d.update({ x: 0, z: 0, facingDeg: 225, flags: { moveIntent: false } }, DT);
    // A 120 ms tap: the sim moved 2 ticks toward 45 and snapped the facing.
    let x = 0;
    for (let i = 0; i < 7; i++) d.update({ x: (x += 0.6 * DT), z: (x += 0), facingDeg: 45, flags: { moveIntent: true, simGait: "walk" } }, DT);
    let out = d.update({ x, z: 0, facingDeg: 45, flags: { moveIntent: false } }, DT);
    const atRelease = Math.abs(wrapDeg(45 - out.facingDeg));
    for (let i = 0; i < 30; i++) out = d.update({ x, z: 0, facingDeg: 45, flags: { moveIntent: false } }, DT);
    expect(Math.abs(wrapDeg(45 - out.facingDeg))).toBeLessThanOrEqual(5);
    // What is left to turn once the key is up is small: no visible pivot on the idle clip.
    expect(atRelease).toBeLessThanOrEqual(30);
  });

  it("a step shorter than half a tile ends without a stop clip (loop 2: no 416 ms stop after a 150 ms step)", () => {
    const d = player();
    for (let i = 0; i < 10; i++) d.update({ x: 0, z: 0, facingDeg: 0, flags: { moveIntent: false } }, DT);
    let x = 0;
    for (let i = 0; i < 9; i++) d.update({ x: (x += 1.72 * DT), z: 0, facingDeg: 0, flags: { moveIntent: true, simGait: "walk" } }, DT);
    const out = d.update({ x, z: 0, facingDeg: 0, flags: { moveIntent: false } }, DT);
    expect(x).toBeLessThan(0.5);
    expect(out.clip).not.toMatch(/_stop_/);
  });

  it("a long enough walk still plays its stop", () => {
    const d = player();
    let x = 0;
    for (let i = 0; i < 40; i++) d.update({ x: (x += 1.72 * DT), z: 0, facingDeg: 0, flags: { moveIntent: true, simGait: "walk" } }, DT);
    const out = d.update({ x, z: 0, facingDeg: 0, flags: { moveIntent: false } }, DT);
    expect(out.clip).toMatch(/^walk_player_stop_[LR]$/);
  });

  it("a big turn from a standstill steps round with a turn clip, in 0.35 s at most", () => {
    const d = player();
    for (let i = 0; i < 20; i++) d.update({ x: 0, z: 0, facingDeg: 0, flags: { moveIntent: false } }, DT);
    const out = d.update({ x: 0, z: 0, facingDeg: 180, flags: { moveIntent: false } }, DT);
    expect(out.clip).toMatch(/^turn_180/);
    expect(1.66667 / out.rate).toBeLessThanOrEqual(0.35 + 1e-6);
  });
});

describe("gait clip from the sim gait", () => {
  it("a walk start plays the walk from the first moving frame, never the sneak on the way up", () => {
    const d = player();
    for (let i = 0; i < 10; i++) d.update({ x: 0, z: 0, facingDeg: 0, flags: { moveIntent: false } }, DT);
    const clips = new Set<string>();
    let x = 0;
    let v = 0;
    for (let i = 0; i < 60; i++) {
      // Accelerating through the sneak speed band (1.41) toward the walk (1.72).
      v = Math.min(1.72, v + 0.12);
      x += v * DT;
      const out = d.update({ x, z: 0, facingDeg: 0, flags: { moveIntent: true, simGait: "walk" } }, DT);
      if (out.gait) clips.add(out.clip);
    }
    expect([...clips]).toEqual(["walk_player"]);
  });

  it("a run stop plays run_stop, within 0.4 s, and keeps the run through the deceleration", () => {
    const d = player();
    let x = 0;
    for (let i = 0; i < 60; i++) d.update({ x: (x += 3.44 * DT), z: 0, facingDeg: 0, flags: { moveIntent: true, simGait: "run" } }, DT);
    const out = d.update({ x: (x += 1.2 * DT), z: 0, facingDeg: 0, flags: { moveIntent: false } }, DT);
    expect(out.clip).toMatch(/^run_stop_[LR]$/);
    expect(0.83333 / out.rate).toBeLessThanOrEqual(0.4 + 1e-6);
  });

  it("guards, with no sim gait given, still pick by speed", () => {
    const d = new AnimDriver(tablesFromManifest(MANIFEST, "player.basic"), "player");
    let x = 0;
    let out;
    for (let i = 0; i < 60; i++) out = d.update({ x: (x += 1.4 * DT), z: 0, facingDeg: 0 }, DT);
    expect(out!.clip).toBe("sneak_fast");
  });
});

// A 12x8 room split by a wall at x = 6 from y = 0 to 6: the gap is at y = 7.
function room(extraBlocks: [number, number][] = []): Nav {
  const W = 12;
  const H = 8;
  const block = new Set<string>(extraBlocks.map(([x, y]) => `${x},${y}`));
  for (let y = 0; y <= 6; y++) block.add(`6,${y}`);
  const open = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && !block.has(`${x},${y}`);
  return {
    w: W,
    h: H,
    open,
    step: (x, y, dx, dy) => open(x + dx, y + dy) && (dx === 0 || dy === 0 || (open(x + dx, y) && open(x, y + dy))),
  };
}

describe("click-to-move A*", () => {
  it("reaches a point behind a wall by going round it, in straight walkable legs", () => {
    const nav = room();
    const from = { x: 2.5, y: 2.5 };
    const to = { x: 9.3, y: 2.7 };
    const r = planRoute(nav, from, to)!;
    expect(r.reached).toBe(true);
    expect(r.waypoints.at(-1)).toEqual(to);
    // Goes through the gap row.
    expect(r.waypoints.some((p) => p.y > 6.9)).toBe(true);
    let prev = from;
    for (const p of r.waypoints) {
      expect(lineClear(nav, prev, p)).toBe(true);
      prev = p;
    }
    // Smoothed: a handful of legs, not one per tile.
    expect(r.waypoints.length).toBeLessThanOrEqual(4);
  });

  it("an unreachable click far from any reachable tile gives no route (loop 2: he must not walk off)", () => {
    // Seal the gap: the right half cannot be reached; the nearest reachable tile is 4 tiles from the click.
    const nav = room([[6, 7]]);
    expect(planRoute(nav, { x: 2.5, y: 2.5 }, { x: 9.5, y: 3.5 })).toBeUndefined();
  });

  it("a click on a wall tile ends beside it", () => {
    const r = planRoute(room(), { x: 2.5, y: 2.5 }, { x: 6.5, y: 2.5 })!;
    expect(r.reached).toBe(false);
    expect(r.waypoints.at(-1)).toEqual({ x: 5.5, y: 2.5 });
  });
});
