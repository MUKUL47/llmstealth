import { describe, expect, it } from "vitest";
import { occupancyOf, type OccupancyMap } from "@llmstealth/gameplay-base";
import { PathFinder, doorSignature } from "../src/index.ts";
import { OPEN_MAP, SPLIT_MAP, bind, door, makeSim } from "./kit.ts";

function finder(map: OccupancyMap, build?: (s: ReturnType<typeof makeSim>) => void) {
  const sim = makeSim();
  build?.(sim);
  bind(sim, map);
  const occ = occupancyOf(sim.world)!;
  return { sim, occ, pf: new PathFinder(sim.world, occ) };
}

const noDoors = { openDoors: false, keys: [] };
const withDoors = { openDoors: true, keys: [] };

describe("pathfinding", () => {
  it("goes around a block and every step is a legal occupancy step", () => {
    const map: OccupancyMap = { size: { w: 12, h: 8 }, floors: [{ id: 0, blocks: [{ x: 5, y: 0, w: 1, h: 6 }] }] };
    const { occ, pf } = finder(map);
    const path = pf.find(0, { x: 1, y: 1 }, { x: 9, y: 1 }, noDoors)!;
    expect(path[0]).toEqual({ x: 1, y: 1 });
    expect(path.at(-1)).toEqual({ x: 9, y: 1 });
    expect(path.some((p) => p.y >= 6)).toBe(true);
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!;
      const b = path[i]!;
      expect(occ.canStep(0, a.x, a.y, b.x - a.x, b.y - a.y)).toBe(true);
    }
  });

  it("passes through an open door in a wall", () => {
    const { pf } = finder(SPLIT_MAP, (s) => door(s.world, 7, 4, true));
    const path = pf.find(0, { x: 2, y: 1 }, { x: 11, y: 1 }, noDoors)!;
    expect(path).not.toBeNull();
    const i = path.findIndex((p) => p.x >= 7);
    expect(path[i - 1]).toEqual({ x: 6, y: 4 });
    expect(path[i]).toEqual({ x: 7, y: 4 });
  });

  it("a closed door blocks unless the NPC may open it", () => {
    const { pf } = finder(SPLIT_MAP, (s) => door(s.world, 7, 4, false));
    expect(pf.find(0, { x: 2, y: 1 }, { x: 11, y: 1 }, noDoors)).toBeNull();
    expect(pf.find(0, { x: 2, y: 1 }, { x: 11, y: 1 }, withDoors)).not.toBeNull();
  });

  it("never paths through a closed locked door without its key", () => {
    const { pf } = finder(SPLIT_MAP, (s) => door(s.world, 7, 4, false, "key.vault"));
    expect(pf.find(0, { x: 2, y: 1 }, { x: 11, y: 1 }, withDoors)).toBeNull();
    expect(pf.find(0, { x: 2, y: 1 }, { x: 11, y: 1 }, { openDoors: true, keys: ["key.other"] })).toBeNull();
    expect(pf.find(0, { x: 2, y: 1 }, { x: 11, y: 1 }, { openDoors: true, keys: ["key.vault"] })).not.toBeNull();
  });

  it("is deterministic and the cache returns the same path until a door changes", () => {
    const { sim, pf } = finder(OPEN_MAP);
    const a = pf.find(0, { x: 0, y: 0 }, { x: 13, y: 7 }, noDoors);
    const b = new PathFinder(sim.world, occupancyOf(sim.world)!).find(0, { x: 0, y: 0 }, { x: 13, y: 7 }, noDoors);
    expect(a).toEqual(b);
    expect(pf.cacheSize).toBe(1);
    pf.setEpoch(doorSignature(sim.world));
    pf.setEpoch(doorSignature(sim.world));
    expect(pf.find(0, { x: 0, y: 0 }, { x: 13, y: 7 }, noDoors)).toEqual(a);
  });

  it("drops the cache when a door opens", () => {
    const { sim, occ, pf } = finder(SPLIT_MAP, (s) => door(s.world, 7, 4, false));
    pf.setEpoch(doorSignature(sim.world));
    expect(pf.find(0, { x: 2, y: 1 }, { x: 11, y: 1 }, noDoors)).toBeNull();
    for (const [, s] of sim.world.dump("solid") as Array<[number, { shape: string; active: boolean }]>) if (s.shape === "edge") s.active = false;
    occ.sync(sim.world);
    pf.setEpoch(doorSignature(sim.world));
    expect(pf.find(0, { x: 2, y: 1 }, { x: 11, y: 1 }, noDoors)).not.toBeNull();
  });
});
