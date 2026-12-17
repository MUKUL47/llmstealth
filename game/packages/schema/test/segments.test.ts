import { describe, expect, it } from "vitest";
import { contentHash, expandArc, parseMap, validateMap } from "../src/index.ts";

const base = (floor: Record<string, unknown> = {}) => ({
  schemaVersion: 3,
  name: "t",
  tile: 10,
  size: { w: 10, h: 10 },
  seed: 1,
  floors: [{ id: 0, rooms: [], blocks: [], ...floor }],
});

const errorsOf = (m: unknown) => {
  const r = validateMap(m);
  if (r.ok) throw new Error("expected invalid");
  return r.errors.join("\n");
};

describe("map segments", () => {
  it("accepts segments in sixteenths up to the map border", () => {
    const m = parseMap(base({ segments: [{ id: "w", a: [0, 0], b: [160, 160], blocks: "move", thickness: 3 }] }));
    expect(m.floors[0]!.segments).toHaveLength(1);
  });

  it("rejects zero length, out of bounds, bad kinds, bad thickness and duplicate ids", () => {
    expect(errorsOf(base({ segments: [{ a: [5, 5], b: [5, 5] }] }))).toMatch(/zero length/);
    expect(errorsOf(base({ segments: [{ a: [0, 0], b: [161, 4] }] }))).toMatch(/leaves the map/);
    expect(errorsOf(base({ segments: [{ a: [0, 0], b: [1.5, 4] }] }))).toMatch(/integer sixteenths/);
    expect(errorsOf(base({ segments: [{ a: [0, 0], b: [8, 4], blocks: "all" }] }))).toMatch(/blocks/);
    expect(errorsOf(base({ segments: [{ a: [0, 0], b: [8, 4], thickness: 0 }] }))).toMatch(/thickness/);
    expect(errorsOf(base({ segments: [{ id: "x", a: [0, 0], b: [8, 4] }], arcs: [{ id: "x", center: [80, 80], radius: 16, from: 0, to: 90, pieces: 2 }] }))).toMatch(/duplicate segment id/);
  });

  it("rejects arcs that leave the map or collapse into zero-length pieces", () => {
    expect(errorsOf(base({ arcs: [{ center: [10, 80], radius: 32, from: 0, to: 360, pieces: 8 }] }))).toMatch(/leaves the map/);
    expect(errorsOf(base({ arcs: [{ center: [80, 80], radius: 1, from: 0, to: 90, pieces: 16 }] }))).toMatch(/zero length/);
    expect(errorsOf(base({ arcs: [{ center: [80, 80], radius: 16, from: 0, to: 0, pieces: 4 }] }))).toMatch(/to - from/);
  });

  it("expands an arc into a chain with exact shared ends; a full ring closes", () => {
    const ring = expandArc({ center: [80, 80], radius: 48, from: 0, to: 360, pieces: 12 });
    expect(ring).toHaveLength(12);
    expect(ring[0]!.a).toEqual([128, 80]);
    expect(ring[3]!.a).toEqual([80, 128]);
    expect(ring[11]!.b).toEqual(ring[0]!.a);
    for (let i = 1; i < ring.length; i++) expect(ring[i]!.a).toEqual(ring[i - 1]!.b);
  });

  it("leaves a map without segments untouched: same floors, same content hash", () => {
    const raw = base();
    const r = validateMap(raw);
    expect(r.ok && r.map.floors[0]).toEqual(raw.floors[0]);
    expect(r.ok && "segments" in r.map.floors[0]!).toBe(false);
    expect(contentHash("map", raw)).toBe(contentHash("map", base()));
  });
});
