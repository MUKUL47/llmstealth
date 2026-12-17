import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Occupancy, type OccupancyMap } from "@llmstealth/gameplay-base";
import { clearRays, sightBlocked, soundCost, type DetectionConfig } from "../src/index.ts";

const cfg = JSON.parse(readFileSync(new URL("../../../../content/design/detection.json", import.meta.url), "utf8")) as DetectionConfig;
const h = cfg.hearing!;
const U = 256;
const S = 16;
type Floor = OccupancyMap["floors"][number];

const occOf = (f: Partial<Floor>) => new Occupancy({ size: { w: 24, h: 24 }, floors: [{ id: 0, blocks: [], ...f }] });

// A wall at 30 degrees to the x axis through (11, 10.5): (11 -+ 5.2, 10.5 -+ 3).
const wall30 = { a: [94, 120] as [number, number], b: [259, 216] as [number, number] };
const eye = { x: 2 * U + 128, y: 10 * U + 128 };
const far = { x: 20 * U + 128, y: 10 * U + 128 };

describe("angled walls: sight", () => {
  it("a 30 degree wall blocks sight across it, not past its end", () => {
    const occ = occOf({ segments: [wall30] });
    expect(sightBlocked(occ, 0, eye.x, eye.y, far.x, far.y)).toBe(true);
    expect(clearRays(occ, 0, eye.x, eye.y, far.x, far.y, 90)).toBe(0);
    // Row 20 runs below the wall's lower end (y 13.5).
    expect(sightBlocked(occ, 0, eye.x, 20 * U, far.x, 20 * U)).toBe(false);
    expect(sightBlocked(occOf({}), 0, eye.x, eye.y, far.x, far.y)).toBe(false);
  });

  it("a glass segment (blocks move) lets sight through but not a mover", () => {
    const occ = occOf({ segments: [{ ...wall30, blocks: "move" }] });
    expect(sightBlocked(occ, 0, eye.x, eye.y, far.x, far.y)).toBe(false);
    expect(occ.segmentBlocks(0, eye.x, eye.y, far.x, far.y, "move")).toBe(true);
    expect(occ.discFits(0, 11 * U, 10 * U + 128, 90)).toBe(false);
  });

  it("an eye in a tile the wall cuts still cannot see across it", () => {
    const occ = occOf({ segments: [wall30] });
    // Tile (11, 10) holds the wall's middle; both points are in it, on opposite sides.
    expect(sightBlocked(occ, 0, 11 * U + 40, 10 * U + 200, 11 * U + 200, 10 * U + 40)).toBe(true);
  });
});

describe("angled walls: hearing", () => {
  const cost = (occ: Occupancy) => soundCost(h, occ, new Set(), 0, eye.x, eye.y, far.x, far.y, 1 << 20);

  it("an angled wall damps like an edge wall of the same kind", () => {
    const edgeWall = cost(occOf({ edges: [{ x: 11, y: 0, len: 24, axis: "v" }] }));
    expect(edgeWall).toBe(h.damping.wall);
    expect(cost(occOf({ segments: [wall30] }))).toBe(edgeWall);
    expect(cost(occOf({ segments: [{ ...wall30, blocks: "move" }] }))).toBe(h.damping.window);
    expect(cost(occOf({}))).toBe(0);
  });

  it("a line through the joint of two chained pieces counts one wall", () => {
    const occ = occOf({ segments: [{ a: [11 * S, 4 * S], b: [11 * S + 8, 10 * S + 8] }, { a: [11 * S + 8, 10 * S + 8], b: [11 * S, 17 * S] }] });
    expect(cost(occ)).toBe(h.damping.wall);
  });
});
