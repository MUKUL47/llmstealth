import { expect, it } from "vitest";
import { Occupancy, boxesFor, moveCircle } from "../src/index.ts";

// A wall with a free end does not seal anything: a long push slides along it and round the end.
it("a mover slides along a free-ended angled wall and round its end", () => {
  const occ = new Occupancy({ size: { w: 12, h: 12 }, floors: [{ id: 0, blocks: [], segments: [{ a: [32, 128], b: [128, 32] }] }] });
  const r = moveCircle(1024, 1024, 4096, 0, 90, boxesFor(occ, 0));
  expect(r.hitX).toBe(true);
  expect(r.x).toBeGreaterThan(2048);
  expect(r.y).toBeLessThan(512);
});
