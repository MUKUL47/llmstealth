import { describe, expect, it } from "vitest";
import {
  DIR_SCALE, DIR_X, DIR_Y, HEADINGS, MAX_COORD, Rng, UNITS_PER_TILE, add, clamp, dist, distSq, floorDiv, headingOf,
  isqrt, normalizeHeading, scale, stepAlong, tileCenterUnits, tileIndexOfUnits, tileToUnits, truncDiv, turnHeading, unitsToTile,
} from "../src/index.ts";

const rng = () => new Rng(12345);
const rint = (r: Rng, lim: number) => r.int(2 * lim + 1) - lim;

describe("tile <-> units", () => {
  it("round-trips integer and quarter tiles exactly, floors finer values", () => {
    const r = rng();
    for (let i = 0; i < 2000; i++) {
      const t = rint(r, 100000) / 4;
      expect(unitsToTile(tileToUnits(t))).toBe(t);
    }
    expect(tileToUnits(1)).toBe(UNITS_PER_TILE);
    expect(tileToUnits(-0.5)).toBe(-128);
    expect(tileToUnits(0.001)).toBe(0);
    expect(tileToUnits(-0.001)).toBe(-1);
  });

  it("tile index floors for negatives and matches tile centers", () => {
    expect(tileIndexOfUnits(0)).toBe(0);
    expect(tileIndexOfUnits(255)).toBe(0);
    expect(tileIndexOfUnits(256)).toBe(1);
    expect(tileIndexOfUnits(-1)).toBe(-1);
    expect(tileIndexOfUnits(-256)).toBe(-1);
    expect(tileIndexOfUnits(-257)).toBe(-2);
    const r = rng();
    for (let i = 0; i < 500; i++) {
      const k = rint(r, 5000);
      expect(tileIndexOfUnits(tileCenterUnits(k))).toBe(k);
    }
  });
});

describe("integer division", () => {
  it("floorDiv and truncDiv agree with the definition", () => {
    const r = rng();
    for (let i = 0; i < 3000; i++) {
      const a = rint(r, 1_000_000_000);
      const b = r.int(5000) + 1;
      const f = floorDiv(a, b);
      expect(f * b).toBeLessThanOrEqual(a);
      expect((f + 1) * b).toBeGreaterThan(a);
      const t = truncDiv(a, b);
      expect(Math.abs(t * b)).toBeLessThanOrEqual(Math.abs(a));
      expect(truncDiv(-a, b)).toBe(0 - t);
    }
  });

  it("is exact beyond int32 and near 2^53", () => {
    expect(floorDiv(2 ** 40 + 1, 2)).toBe(2 ** 39);
    expect(floorDiv(Number.MAX_SAFE_INTEGER, 1)).toBe(Number.MAX_SAFE_INTEGER);
    expect(floorDiv(Number.MAX_SAFE_INTEGER - 1, 3)).toBe(3002399751580330);
  });
});

describe("add, clamp, scale", () => {
  it("clamp stays in range and is idempotent", () => {
    const r = rng();
    for (let i = 0; i < 1000; i++) {
      const lo = rint(r, 10000);
      const hi = lo + r.int(10000);
      const v = rint(r, 50000);
      const c = clamp(v, lo, hi);
      expect(c).toBeGreaterThanOrEqual(lo);
      expect(c).toBeLessThanOrEqual(hi);
      expect(clamp(c, lo, hi)).toBe(c);
    }
  });

  it("add is exact and commutative", () => {
    expect(add(MAX_COORD, MAX_COORD)).toBe(2 ** 27);
    expect(add(-5, 3)).toBe(add(3, -5));
  });

  it("scale truncates toward zero and mirrors for negatives", () => {
    expect(scale(38, 1, 2)).toBe(19);
    expect(scale(-38, 1, 2)).toBe(-19);
    expect(scale(7, 1, 2)).toBe(3);
    expect(scale(-7, 1, 2)).toBe(-3);
    expect(scale(256, 3, 4)).toBe(192);
  });
});

describe("isqrt and distance", () => {
  it("is the floor square root for random values up to 2^53", () => {
    const r = rng();
    for (let i = 0; i < 3000; i++) {
      const n = Math.floor(r.next() * Number.MAX_SAFE_INTEGER);
      const s = isqrt(n);
      expect(s * s).toBeLessThanOrEqual(n);
      expect((s + 1) * (s + 1)).toBeGreaterThan(n);
    }
  });

  it("is exact on perfect squares and their neighbours", () => {
    for (const s of [0, 1, 2, 3, 255, 256, 65535, 65536, 2 ** 26, 94906265]) {
      expect(isqrt(s * s)).toBe(s);
      if (s > 0) expect(isqrt(s * s - 1)).toBe(s - 1);
      expect(isqrt(s * s + 1)).toBe(s === 0 ? 1 : s);
    }
    expect(isqrt(Number.MAX_SAFE_INTEGER)).toBe(94906265);
  });

  it("rejects negative and non-integer input", () => {
    expect(() => isqrt(-1)).toThrow(RangeError);
    expect(() => isqrt(1.5)).toThrow(RangeError);
  });

  it("distSq is symmetric, exact at the safe bound, and dist is its floor root", () => {
    const r = rng();
    for (let i = 0; i < 1000; i++) {
      const [ax, ay, bx, by] = [rint(r, MAX_COORD / 2), rint(r, MAX_COORD / 2), rint(r, MAX_COORD / 2), rint(r, MAX_COORD / 2)];
      expect(distSq(ax, ay, bx, by)).toBe(distSq(bx, by, ax, ay));
      expect(Number.isSafeInteger(distSq(ax, ay, bx, by))).toBe(true);
    }
    expect(distSq(0, 0, MAX_COORD, 0)).toBe(2 ** 52);
    expect(dist(0, 0, 3 * 256, 4 * 256)).toBe(5 * 256);
    expect(dist(10, 10, 10, 10)).toBe(0);
  });
});

describe("headings", () => {
  it("table is 16 entries, near unit length, symmetric", () => {
    expect(DIR_X.length).toBe(HEADINGS);
    expect(DIR_Y.length).toBe(HEADINGS);
    for (let i = 0; i < HEADINGS; i++) {
      const len = isqrt(DIR_X[i]! ** 2 + DIR_Y[i]! ** 2);
      expect(Math.abs(len - DIR_SCALE)).toBeLessThanOrEqual(2);
      expect(DIR_X[(i + 8) % 16]).toBe(0 - DIR_X[i]!);
      expect(DIR_Y[(i + 8) % 16]).toBe(0 - DIR_Y[i]!);
      expect(DIR_X[i]).toBe(DIR_Y[(i + 4) % 16]);
    }
  });

  it("normalize and turn wrap for negative and large steps", () => {
    expect(normalizeHeading(-1)).toBe(15);
    expect(normalizeHeading(16)).toBe(0);
    expect(normalizeHeading(-33)).toBe(15);
    expect(turnHeading(15, 1)).toBe(0);
    expect(turnHeading(0, -1)).toBe(15);
  });

  it("stepAlong gives exact axis moves and mirrored opposite headings", () => {
    expect(stepAlong(0, 38)).toEqual({ dx: 38, dy: 0 });
    expect(stepAlong(4, 38)).toEqual({ dx: 0, dy: 38 });
    const r = rng();
    for (let i = 0; i < 1000; i++) {
      const h = r.int(16);
      const s = r.int(2000);
      const a = stepAlong(h, s);
      const b = stepAlong(h + 8, s);
      expect(b.dx + a.dx).toBe(0);
      expect(b.dy + a.dy).toBe(0);
      expect(isqrt(a.dx * a.dx + a.dy * a.dy)).toBeLessThanOrEqual(s + 1);
    }
  });

  it("headingOf inverts stepAlong and picks the nearest heading", () => {
    for (let h = 0; h < 16; h++) expect(headingOf(DIR_X[h]!, DIR_Y[h]!)).toBe(h);
    const r = rng();
    for (let i = 0; i < 1000; i++) {
      const h = r.int(16);
      const s = 1000 + r.int(5000);
      const v = stepAlong(h, s);
      expect(headingOf(v.dx, v.dy)).toBe(h);
      expect(headingOf(v.dx * 3, v.dy * 3)).toBe(h);
    }
    expect(headingOf(0, 0)).toBe(0);
    expect(headingOf(-5, 0)).toBe(8);
  });
});
