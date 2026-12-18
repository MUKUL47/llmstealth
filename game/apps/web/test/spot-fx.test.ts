import { describe, expect, it } from "vitest";
import { CUE_S, NUDGE_S, NUDGE_TILES, POP_S, SLOW_S, SLOW_SCALE, SpotFx, edgeCue } from "../src/iso/spot-fx.js";
import { routeLabel } from "../src/iso/stealth-view.js";
import { placeCard } from "../src/hud-place.js";

const G = { x: 10, y: 5 };
const P = { x: 4, y: 5 };

describe("spotted feedback triggers", () => {
  it("fires on each stage up and never on a stage down or a repeat", () => {
    const f = new SpotFx();
    expect(f.stage(7, undefined, "curious", 1, G)).toBe(true);
    expect(f.stage(7, "curious", "suspicious", 2, G)).toBe(true);
    expect(f.stage(7, "suspicious", "suspicious", 3, G)).toBe(false);
    expect(f.stage(7, "suspicious", "curious", 4, G)).toBe(false);
    expect(f.stage(7, "curious", "unaware", 5, G)).toBe(false);
  });

  it("slows the sim for SLOW_S, low first and easing back, only on the crossing into spotted", () => {
    const f = new SpotFx();
    expect(f.timeScale(0)).toBe(1);
    f.stage(7, "unaware", "curious", 9, G);
    expect(f.timeScale(9)).toBe(1);
    f.stage(7, "alerting", "spotted", 10, G);
    expect(f.timeScale(10)).toBe(SLOW_SCALE);
    expect(f.timeScale(10 + SLOW_S * 0.2)).toBe(SLOW_SCALE);
    const mid = f.timeScale(10 + SLOW_S * 0.7);
    expect(mid).toBeGreaterThan(SLOW_SCALE);
    expect(mid).toBeLessThan(1);
    expect(f.timeScale(10 + SLOW_S)).toBe(1);
  });

  it("fires the beat once per real spot: the h capture's stages 1, 2 and 4 give one hit, a re-spot after calming gives another", () => {
    const f = new SpotFx();
    // Gameplay critic, h_spotted_on_ramp: curious at 1.77 s, suspicious at 2.67 s, spotted at 3.57 s.
    f.stage(7, "unaware", "curious", 1.77, G);
    f.stage(7, "curious", "suspicious", 2.67, G);
    f.stage(7, "suspicious", "spotted", 3.57, G);
    expect(f.beats).toBe(1);
    const slowed = [1.77, 2.67, 3.57].filter((t) => f.timeScale(t + 0.01) < 1);
    expect(slowed).toEqual([3.57]);
    // Wobbling between alerting and spotted is the same spot.
    f.stage(7, "spotted", "alerting", 4, G);
    f.stage(7, "alerting", "spotted", 4.5, G);
    expect(f.beats).toBe(1);
    // He lost the player, calmed to unaware, then saw him again: a new spot.
    f.stage(7, "spotted", "unaware", 9, G);
    f.stage(7, "unaware", "spotted", 12, G);
    expect(f.beats).toBe(2);
    // Another guard's spot is its own beat.
    f.stage(8, "alerting", "spotted", 12.1, G);
    expect(f.beats).toBe(3);
  });

  it("pops the stage icon after a stage up and keeps an edge cue that tracks the guard, then lets both go", () => {
    const f = new SpotFx();
    f.stage(7, "unaware", "alerting", 0, G);
    expect(f.pop(7, POP_S * 0.3)).toBeGreaterThan(1.2);
    expect(f.pop(7, POP_S)).toBe(1);
    expect(f.pop(8, 0.1)).toBe(1);
    f.track(7, 12, 6);
    expect(f.cues(1)).toMatchObject([{ id: 7, x: 12, y: 6, level: 3 }]);
    expect(f.cues(CUE_S)).toEqual([]);
    f.clear();
    expect(f.cues(0.1)).toEqual([]);
  });

  it("puts an edge cue only for a spotter off screen, on the line from the centre toward him", () => {
    expect(edgeCue({ x: 800, y: 450 }, 1600, 900, 36)).toBeUndefined();
    const right = edgeCue({ x: 2400, y: 450 }, 1600, 900, 36)!;
    expect(right).toMatchObject({ x: 1564, y: 450 });
    expect(right.angle).toBeCloseTo(0, 6);
    const up = edgeCue({ x: 800, y: -900 }, 1600, 900, 36)!;
    expect(up.x).toBeCloseTo(800, 6);
    expect(up.y).toBeCloseTo(36, 6);
  });
});

describe("route label and HUD card placement", () => {
  it("says no guards are in view instead of captioning a path that is not there", () => {
    expect(routeLabel(false, 0)).toBe("no guards in view");
    expect(routeLabel(false, 2)).toMatch(/^ROUTINE/);
    expect(routeLabel(true, 0)).toBe("reading routines...");
  });

  it("moves a card off the player: above, else below, else the side away from him", () => {
    const view = { w: 1600, h: 900 };
    const size = { w: 400, h: 48 };
    expect(placeCard(size, { x: 800, y: 300 }, { x: 800, y: 420 }, { l: 1200, t: 300, r: 1270, b: 500 }, view).side).toBe("above");
    // The player stands right over the target's top: the card goes under it.
    expect(placeCard(size, { x: 800, y: 300 }, { x: 800, y: 420 }, { l: 760, t: 200, r: 840, b: 310 }, view).side).toBe("below");
    // Over and under both blocked by a tall player box: the side away from him.
    const s = placeCard(size, { x: 800, y: 300 }, { x: 800, y: 420 }, { l: 780, t: 200, r: 860, b: 520 }, view);
    expect(s.side).toBe("left");
    expect(s.x + size.w).toBeLessThanOrEqual(780);
  });
});
