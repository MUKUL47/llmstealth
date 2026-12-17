import { describe, expect, it } from "vitest";
import { DIR_X, DIR_Y, HEADINGS, UNITS_PER_TILE as U } from "@llmstealth/core";
import { parseMap } from "../../schema/src/index.ts";
import { Mover, Occupancy, boxesFor, circleHitsSeg, lineBlocked, moveCircle, type OccupancyMap } from "../src/index.ts";

const R = 90;
const MAX_SPEED = (Mover.schema.speed as { max: number }).max;
const S = 16; // sixteenths per tile

const mapWith = (segments: NonNullable<OccupancyMap["floors"][number]["segments"]>, w = 12, h = 12): OccupancyMap => ({
  size: { w, h },
  floors: [{ id: 0, blocks: [], segments }],
});

// 45 degree wall on the line x + y = 10 tiles, border to border, so the corner it cuts off is closed.
const diag = mapWith([{ a: [0, 10 * S], b: [10 * S, 0] }]);

function run(occ: Occupancy, x: number, y: number, dx: number, dy: number, ticks: number): Array<{ x: number; y: number }> {
  const q = boxesFor(occ, 0);
  const out: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < ticks; i++) {
    const r = moveCircle(x, y, dx, dy, R, q);
    x = r.x;
    y = r.y;
    out.push({ x, y });
  }
  return out;
}

describe("angled walls: movement", () => {
  const occ = new Occupancy(diag);
  const wall = occ.segmentsOf(0);

  it("a disc pushed sideways into a 45 degree wall slides along it and never passes", () => {
    const path = run(occ, 4 * U, 4 * U, 38, 0, 60);
    for (const p of path) {
      expect(p.x + p.y).toBeLessThan(10 * U);
      for (const s of wall) expect(circleHitsSeg(p.x, p.y, R, s)).toBe(false);
    }
    const end = path[path.length - 1]!;
    // Slid up-right along the wall rather than stopping where x first met it.
    expect(end.y).toBeLessThan(4 * U - 200);
    expect(end.x).toBeGreaterThan(5 * U);
  });

  it("a push straight into the wall stops without drifting sideways", () => {
    const path = run(occ, 4 * U, 4 * U, 27, 27, 40);
    const end = path[path.length - 1]!;
    expect(Math.abs(end.x - end.y)).toBeLessThanOrEqual(2);
    expect(end.x + end.y).toBeLessThan(10 * U);
  });

  it("cannot be crossed at top speed from any heading", () => {
    for (let h = 0; h < HEADINGS; h++) {
      const dx = Math.trunc((DIR_X[h]! * MAX_SPEED) / 1024);
      const dy = Math.trunc((DIR_Y[h]! * MAX_SPEED) / 1024);
      for (const p of run(occ, 4 * U, 4 * U, dx, dy, 10)) expect(p.x + p.y, `heading ${h}`).toBeLessThan(10 * U);
    }
  });

  it("is deterministic: same moves, same positions, same grid", () => {
    expect(run(new Occupancy(diag), 4 * U, 4 * U, 33, 11, 50)).toEqual(run(new Occupancy(diag), 4 * U, 4 * U, 33, 11, 50));
    expect(new Occupancy(diag).snapshot()).toBe(new Occupancy(diag).snapshot());
  });

  it("marks the tiles the wall cuts as partly blocked and closes grid steps across it", () => {
    expect(occ.isPartlyBlocked(0, 4, 5)).toBe(true);
    expect(occ.isPartlyBlocked(0, 3, 3)).toBe(false);
    expect(occ.canStep(0, 4, 4, 1, 1)).toBe(false);
    expect(occ.canStep(0, 3, 3, 1, 0)).toBe(true);
  });

  it("a long wall is cut into pieces that share exact ends", () => {
    const long = new Occupancy(mapWith([{ a: [S, S], b: [11 * S, 6 * S] }])).segmentsOf(0);
    expect(long.length).toBeGreaterThan(1);
    for (let i = 1; i < long.length; i++) expect([long[i]!.ax, long[i]!.ay]).toEqual([long[i - 1]!.bx, long[i - 1]!.by]);
  });
});

describe("angled walls: arcs", () => {
  // Lower half circle of radius 3 tiles round (6, 5), closed by its diameter.
  const m = parseMap({
    schemaVersion: 3,
    name: "arc",
    tile: 10,
    size: { w: 12, h: 12 },
    seed: 1,
    floors: [{ id: 0, rooms: [], blocks: [], segments: [{ a: [3 * S, 5 * S], b: [9 * S, 5 * S] }], arcs: [{ id: "bowl", center: [6 * S, 5 * S], radius: 3 * S, from: 0, to: 180, pieces: 8 }] }],
  });
  const occ = new Occupancy(m as OccupancyMap);
  const cx = 6 * U;
  const cy = 5 * U;
  const inside = (p: { x: number; y: number }) => p.y > cy && (p.x - cx) * (p.x - cx) + (p.y - cy) * (p.y - cy) < 3 * U * (3 * U);

  it("expands into 8 chained pieces plus the diameter", () => {
    expect(m.floors[0]!.segments!.length).toBe(9);
    expect(m.floors[0]!.arcs).toBeUndefined();
    expect(m.floors[0]!.segments![1]!.id).toBe("bowl#0");
  });

  it("a mover inside cannot get out at any heading", () => {
    for (let h = 0; h < HEADINGS; h++) {
      const dx = Math.trunc((DIR_X[h]! * MAX_SPEED) / 1024);
      const dy = Math.trunc((DIR_Y[h]! * MAX_SPEED) / 1024);
      for (const p of run(occ, cx, cy + U, dx, dy, 20)) expect(inside(p), `heading ${h}`).toBe(true);
    }
  });

  it("blocks every sight line from inside to outside, joints included", () => {
    for (let h = 0; h < HEADINGS; h++) {
      const tx = cx + Math.trunc((DIR_X[h]! * 5 * U) / 1024);
      const ty = cy + U + Math.trunc((DIR_Y[h]! * 5 * U) / 1024);
      expect(lineBlocked(occ, 0, cx, cy + U, tx, ty, "sight"), `heading ${h}`).toBe(true);
    }
    // Straight down from the centre runs exactly through the joint of pieces 3 and 4.
    expect(lineBlocked(occ, 0, cx, cy + 8, cx, cy + 4 * U, "sight")).toBe(true);
  });
});

describe("old maps", () => {
  it("a map without segments builds the same grid text as before", () => {
    const occ = new Occupancy({ size: { w: 4, h: 4 }, floors: [{ id: 0, blocks: [{ x: 0, y: 0, w: 1, h: 1 }] }] });
    expect(occ.snapshot()).not.toMatch(/segs/);
    expect(occ.segmentBlocks(0, 0, 0, 4 * U, 4 * U)).toBe(false);
  });
});
