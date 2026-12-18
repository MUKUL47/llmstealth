import { describe, expect, it } from "vitest";
import { postAction } from "../src/iso/quality.js";
import { STUB_FADED, discHitsBox, stepFade, stubTarget } from "../src/iso/lamp-stubs.js";
import { keyChanged, moonKey } from "../src/iso/shadow-cache.js";
import { smoothCone } from "../src/iso/stealth-view.js";

describe("post chain gating", () => {
  it("builds the bloom chain only for a level without a set, and drops it when a set binds", () => {
    expect(postAction(false, false)).toBe("build");
    expect(postAction(false, true)).toBe("keep");
    expect(postAction(true, true)).toBe("drop");
    expect(postAction(true, false)).toBe("keep");
  });
});

describe("lamp stub fade", () => {
  const box = { l: 100, t: 100, r: 140, b: 200 };
  it("fades a stub whose screen disc touches a character's box, not one beside it", () => {
    expect(discHitsBox({ x: 120, y: 90, r: 12 }, box)).toBe(true);
    expect(discHitsBox({ x: 160, y: 150, r: 12 }, box)).toBe(false);
    expect(stubTarget({ x: 120, y: 150, r: 5 }, [box])).toBe(STUB_FADED);
    expect(stubTarget({ x: 400, y: 150, r: 5 }, [box])).toBe(1);
    expect(stubTarget({ x: 400, y: 150, r: 5 }, [])).toBe(1);
  });
  it("eases to 25% in about 0.15 s and back", () => {
    let a = 1;
    for (let t = 0; t < 0.15; t += 1 / 60) a = stepFade(a, STUB_FADED, 1 / 60);
    expect(a).toBeLessThan(0.3);
    expect(stepFade(1, STUB_FADED, 1 / 60)).toBeGreaterThan(0.7);
    for (let t = 0; t < 0.3; t += 1 / 60) a = stepFade(a, 1, 1 / 60);
    expect(a).toBe(1);
  });
});

describe("moon shadow cache invalidation", () => {
  const fit = { left: -10, right: 10, top: 10, bottom: -10, px: 5, py: 20, pz: 5 };
  const nodes = [1, 2, 0, 1, 1, 1, 0];
  const key = (f = fit, focus: string | null = "yard", n = nodes) => moonKey([], f, focus, n);
  it("keeps the map while only characters move (they are not in the key)", () => {
    expect(keyChanged(key(), key())).toBe(false);
  });
  it("re-renders on a door, a shadow-box fit or a focus change", () => {
    expect(keyChanged(key(), key(fit, "yard", [1, 2, 0, 1, 1, 1, 1]))).toBe(true);
    expect(keyChanged(key(), key({ ...fit, left: -12 }))).toBe(true);
    expect(keyChanged(key(), key(fit, "desk"))).toBe(true);
  });
});

describe("cone smoothing", () => {
  it("keeps the eye and both rim ends, and doubles the rim each pass", () => {
    const poly = [0, 0, 1, 0, 1, 1, 0, 1];
    const s = smoothCone(poly, 1);
    expect(s.slice(0, 2)).toEqual([0, 0]);
    expect(s.slice(2, 4)).toEqual([1, 0]);
    expect(s.slice(-2)).toEqual([0, 1]);
    expect(s.length / 2 - 1).toBe(2 + 2 * 2);
  });
});
