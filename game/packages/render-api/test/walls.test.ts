import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseMap, type MapData } from "@llmstealth/schema";
import { conePolygon, floorWalls, sightSegments, staticLightSegments, visibilityPolygon, wallChains, type ObserverView } from "../src/index.ts";
import { loadArtPack } from "../../../test-utils/art-pack.ts";

const art = loadArtPack();
const raw = () => JSON.parse(readFileSync(new URL("../../../maps/shapes-demo.json", import.meta.url), "utf8"));
const map: MapData = parseMap(raw());
const floor = map.floors[0]!;

// Signed side of point p against the line a-b; the same sign for every point means one side only.
const side = (ax: number, ay: number, bx: number, by: number, px: number, py: number) => (bx - ax) * (py - ay) - (by - ay) * (px - ax);
const points = (poly: readonly number[]) => Array.from({ length: poly.length / 2 }, (_, i) => [poly[2 * i]!, poly[2 * i + 1]!] as const);
const obs = (o: Partial<ObserverView>): ObserverView => ({
  id: 1, x: 0, y: 0, floor: 0, rot: 0, kind: "guard", cosHalf: 0.5, range: 8, rangeFloor: 0.3, active: true, overhead: false, meter: 0, stage: "unaware", inSight: false, hold: false, ...o,
});

describe("angled walls in the render view", () => {
  it("reads the same walls from a raw map (arcs unexpanded) and a parsed one, and chains the arc into one polyline", () => {
    const parsed = floorWalls(floor);
    const fromRaw = floorWalls(raw().floors[0]);
    expect(fromRaw.length).toBe(parsed.length);
    expect(new Set(fromRaw.map((w) => `${w.x1},${w.y1},${w.x2},${w.y2}`))).toEqual(new Set(parsed.map((w) => `${w.x1},${w.y1},${w.x2},${w.y2}`)));
    const arc = wallChains(parsed).find((c) => c.pts.length === 2 * 25);
    expect(arc).toBeDefined();
  });

  it("light and sight are cut by solid and curtain walls, never by glass", () => {
    const light = staticLightSegments(map, floor, art.tokens);
    const sight = sightSegments(map, floor, [], art);
    const glass = floorWalls(floor).filter((w) => w.blocks === "move");
    const solid = floorWalls(floor).filter((w) => w.blocks !== "move");
    const has = (segs: typeof light, w: (typeof glass)[number]) => segs.some((s) => s.x1 === w.x1 && s.y1 === w.y1 && s.x2 === w.x2 && s.y2 === w.y2);
    for (const w of solid) expect(has(light, w) && has(sight, w)).toBe(true);
    for (const w of glass) expect(has(light, w) || has(sight, w)).toBe(false);
  });

  it("a lamp's pool stays inside the diagonal corridor and the hex lobby", () => {
    const segs = staticLightSegments(map, floor, art.tokens);
    // Corridor lamp at (14.5, 11.5), walls x - y = 1 and x - y = 5; it spills out only through the two open ends.
    for (const [x, y] of points(visibilityPolygon(14.5, 11.5, 6, segs))) {
      if (y < 10 || x > 18) continue;
      expect(x - y).toBeGreaterThan(1 - 1e-6);
      expect(x - y).toBeLessThan(5 + 1e-6);
    }
    // Lobby lamp at (4.5, 14.5): never past the slanted faces.
    for (const [x, y] of points(visibilityPolygon(4.5, 14.5, 6, segs))) {
      expect(side(7, 10, 9, 14, x, y)).toBeGreaterThanOrEqual(-1e-6);
      expect(side(0, 14, 2, 10, x, y)).toBeGreaterThanOrEqual(-1e-6);
    }
  });

  it("a guard's cone facing a diagonal wall stops on it, and one in the rotunda never leaves the ring", () => {
    const segs = sightSegments(map, floor, [], art);
    const corridor = conePolygon(obs({ x: 13.5, y: 11.5, rot: 135 }), segs);
    for (const [x, y] of points(corridor)) expect(x - y).toBeGreaterThan(1 - 1e-6);
    const ring = conePolygon(obs({ x: 13.5, y: 3.5, rot: 270, cosHalf: 0 }), segs);
    // Arc ends are rounded to sixteenths, so the ring is a polygon within half a sixteenth of the circle.
    for (const [x, y] of points(ring)) expect(Math.hypot(x - 13.5, y - 58 / 16)).toBeLessThan(3.5 + 1 / 32);
  });

  it("glass lets the hall see into the office", () => {
    const segs = sightSegments(map, floor, [], art);
    const cone = conePolygon(obs({ x: 20.5, y: 8.5, rot: 270, cosHalf: 0.9 }), segs);
    expect(Math.min(...points(cone).map(([, y]) => y))).toBeLessThan(5);
  });
});
