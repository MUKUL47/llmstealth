import { describe, expect, it } from "vitest";
import { Mover, quantizeStick, stepMover, stepVector } from "../src/index.ts";
import { Occupancy } from "../src/index.ts";

const open = new Occupancy({ size: { w: 12, h: 12 }, floors: [{ id: 0, blocks: [] }] } as never);

describe("stepVector", () => {
  it("full axis tilt is full speed, diagonal is not faster", () => {
    expect(stepVector(127, 0, 54)).toEqual({ dx: 54, dy: 0 });
    const d = stepVector(127, 127, 54);
    expect(d.dx * d.dx + d.dy * d.dy).toBeLessThanOrEqual(54 * 54);
    expect(d.dx).toBe(d.dy);
  });

  it("never exceeds speed and stays integer for every intent", () => {
    for (let ix = -127; ix <= 127; ix++) {
      for (let iy = -127; iy <= 127; iy++) {
        const { dx, dy } = stepVector(ix, iy, 54);
        expect(Number.isInteger(dx) && Number.isInteger(dy)).toBe(true);
        expect(dx * dx + dy * dy).toBeLessThanOrEqual(54 * 54);
      }
    }
  });

  it("mirrors opposite intents", () => {
    const a = stepVector(100, -37, 54);
    const b = stepVector(-100, 37, 54);
    expect(b).toEqual({ dx: -a.dx, dy: -a.dy });
  });

  it("is not snapped to 22.5 degree headings: a slight angle gives a different step per degree", () => {
    const seen = new Set<string>();
    for (let iy = 0; iy <= 40; iy++) seen.add(JSON.stringify(stepVector(127, iy, 1000)));
    expect(seen.size).toBeGreaterThan(20);
  });

  it("tilt scales speed", () => {
    expect(stepVector(64, 0, 54).dx).toBeLessThan(stepVector(127, 0, 54).dx);
  });
});

describe("quantizeStick", () => {
  it("is zero inside the deadzone and ramps from zero just outside it", () => {
    expect(quantizeStick(0.1, 0.1)).toEqual({ ix: 0, iy: 0 });
    const small = quantizeStick(0.2, 0);
    expect(small.ix).toBeGreaterThan(0);
    expect(small.ix).toBeLessThan(15);
  });

  it("full tilt gives 127 and the length never exceeds 127", () => {
    expect(quantizeStick(1, 0)).toEqual({ ix: 127, iy: 0 });
    for (let a = 0; a < 360; a++) {
      const r = (a * Math.PI) / 180;
      const { ix, iy } = quantizeStick(Math.cos(r) * 1.4, Math.sin(r) * 1.4);
      expect(ix * ix + iy * iy).toBeLessThanOrEqual(127 * 127);
      expect(Number.isInteger(ix) && Number.isInteger(iy)).toBe(true);
    }
  });

  it("is deterministic", () => {
    expect(quantizeStick(0.37, -0.61)).toEqual(quantizeStick(0.37, -0.61));
  });
});

describe("stepMover with intent", () => {
  it("moves along the intent vector and ignores heading", () => {
    const t = { x: 5, y: 5, rot: 0, floor: 0 };
    const m: Mover = { ...Mover.defaults(), speed: 54, heading: 8, ix: 127, iy: 40, moving: true };
    stepMover(open, t, m);
    expect(t.x).toBeGreaterThan(5);
    expect(t.y).toBeGreaterThan(5);
  });
});
