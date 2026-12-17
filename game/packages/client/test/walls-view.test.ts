import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { World } from "@llmstealth/core";
import { parseMap } from "@llmstealth/schema";
import { Occupancy, bindOccupancy } from "@llmstealth/gameplay-base";
import { floorWalls, lightAtField, rayHit } from "@llmstealth/render-api";
import { LightFieldCache, bootContent } from "../src/index.ts";
import { DEFAULT_CONTENT_PLUGINS } from "../../headless/src/content-host.ts";

const map = parseMap(JSON.parse(readFileSync(new URL("../../../maps/shapes-demo.json", import.meta.url), "utf8")));
const U = 256;

describe("angled walls: the drawn view and the sim agree", () => {
  it("a line is cut by an angled wall in the renderer exactly when the sim's segmentBlocks says so", () => {
    const occ = new Occupancy(map);
    const walls = floorWalls(map.floors[0]!).filter((w) => w.blocks !== "move");
    const segs = walls.map((w) => ({ x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 }));
    // A fixed lattice of point pairs, off the tile grid so no end sits exactly on a wall's line, and whole sim units.
    let checked = 0;
    let crossing = 0;
    for (let ay = 0; ay < 18; ay += 3) {
      for (let ax = 0; ax < 26; ax += 2) {
        for (let by = 1; by < 18; by += 4) {
          for (let bx = 1; bx < 26; bx += 3) {
            const [x0, y0, x1, y1] = [ax + 0.3125, ay + 0.5625, bx + 0.6875, by + 0.1875];
            const d = Math.hypot(x1 - x0, y1 - y0);
            if (d === 0) continue;
            const drawn = rayHit(x0, y0, (x1 - x0) / d, (y1 - y0) / d, d, segs) < d - 1e-9;
            const sim = occ.segmentBlocks(0, x0 * U, y0 * U, x1 * U, y1 * U, "sight");
            expect(drawn, `${x0},${y0} -> ${x1},${y1}`).toBe(sim);
            checked++;
            if (sim) crossing++;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
    expect(crossing).toBeGreaterThan(200);
  });

  it("the light field the fog is drawn from is dark behind the corridor wall and lit inside it", () => {
    const b = bootContent(map as never, DEFAULT_CONTENT_PLUGINS);
    if (b.failed) throw new Error(b.failed.errors.join("\n"));
    const w: World = b.world;
    bindOccupancy(w, map);
    const field = new LightFieldCache().get(w, map, 0);
    const at = (x: number, y: number) => lightAtField(field, x + 0.5, y + 0.5);
    // (14, 12) is mid-corridor under its lamp; (12, 12) is just past the lower wall, on the void side.
    expect(at(14, 12)).toBeGreaterThan(0.2);
    expect(at(12, 12)).toBe(0);
  });
});
