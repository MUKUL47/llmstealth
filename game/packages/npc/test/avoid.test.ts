import { describe, expect, it } from "vitest";
import { stateHash, type EntityId } from "@llmstealth/core";
import { Transform, type OccupancyMap, type RoleKind } from "@llmstealth/gameplay-base";
import type { NpcRoute } from "../src/index.ts";
import { bind, character, makeSim, type Sim } from "./kit.ts";

// Head-on traffic: NPCs walking opposite ways through narrow places must all get through in time, never freeze.
const W = 20;
const H = 7;
// Solid rows above and below an open band of `open` rows starting at row 2.
function corridor(open: number): OccupancyMap {
  return { size: { w: W, h: H }, floors: [{ id: 0, blocks: [{ x: 0, y: 0, w: W, h: 2 }, { x: 0, y: 2 + open, w: W, h: H - 2 - open }] }] };
}
// Open room cut by a wall on the v line x = 10 with a one-tile doorway at row 3.
const DOORWAY: OccupancyMap = {
  size: { w: W, h: H },
  floors: [{ id: 0, blocks: [], edges: [{ x: 10, y: 0, len: 3, axis: "v" }, { x: 10, y: 4, len: 3, axis: "v" }] }],
};

interface Walker {
  kind: RoleKind;
  from: [number, number];
  to: [number, number];
}

function run(map: OccupancyMap, walkers: Walker[], limit: number): { sim: Sim; ids: EntityId[]; ticks: number } {
  const sim = makeSim(1);
  const routes: NpcRoute[] = walkers.map((w, i) => ({
    id: `r${i}`,
    mode: "pingpong",
    waypoints: [
      { floor: 0, at: { x: w.to[0], y: w.to[1] }, pause: 2000 },
      { floor: 0, at: { x: w.from[0], y: w.from[1] } },
    ],
  }));
  const ids = walkers.map((w, i) => character(sim.world, w.kind, w.from[0] + 0.5, w.from[1] + 0.5, { route: `r${i}` }));
  bind(sim, map, routes);
  const arrived = () => walkers.every((w, i) => {
    const t = sim.world.get(ids[i]!, Transform)!;
    return Math.abs(t.x - (w.to[0] + 0.5)) < 0.6 && Math.abs(t.y - (w.to[1] + 0.5)) < 0.6;
  });
  for (let tick = 0; tick < limit; tick++) {
    if (arrived()) return { sim, ids, ticks: tick };
    sim.step();
  }
  const where = ids.map((e) => `${sim.world.get(e, Transform)!.x.toFixed(2)},${sim.world.get(e, Transform)!.y.toFixed(2)}`);
  throw new Error(`not through in ${limit} ticks: ${where.join(" | ")}`);
}

// 16 tiles at a walk (12 u/t) is ~340 ticks; the limits allow for meeting, giving way and a detour.
describe("NPC traffic", () => {
  it("two guards head-on in a 1-wide corridor both get through", () => {
    run(corridor(1), [{ kind: "guard", from: [2, 2], to: [17, 2] }, { kind: "guard", from: [17, 2], to: [2, 2] }], 800);
  });

  it("a guard and a civilian head-on in a 2-wide corridor pass each other", () => {
    run(corridor(2), [{ kind: "guard", from: [2, 2], to: [17, 2] }, { kind: "civilian", from: [17, 2], to: [2, 2] }], 500);
  });

  it("two guards meeting in a doorway both get through", () => {
    run(DOORWAY, [{ kind: "guard", from: [4, 3], to: [16, 3] }, { kind: "guard", from: [16, 3], to: [4, 3] }], 400);
  });

  it("three NPCs at one doorway all get through", () => {
    run(
      DOORWAY,
      [
        { kind: "guard", from: [5, 2], to: [15, 4] },
        { kind: "civilian", from: [5, 4], to: [15, 2] },
        { kind: "guard", from: [15, 3], to: [5, 3] },
      ],
      700,
    );
  });

  it("resolves a meeting the same way every run", () => {
    const go = () => stateHash(run(corridor(1), [{ kind: "guard", from: [2, 2], to: [17, 2] }, { kind: "guard", from: [17, 2], to: [2, 2] }], 800).sim.world);
    expect(go()).toBe(go());
  });
});
