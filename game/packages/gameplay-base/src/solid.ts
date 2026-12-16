import { UNITS_PER_TILE, clamp, distSq, floorDiv, tileToUnits, type ComponentType, type Plugin } from "@llmstealth/core";
import type { Transform } from "./index.js";
import { occupancyOf } from "./occupancy.js";

export const BLOCKS = ["move", "sight", "both"] as const;
export type Blocks = (typeof BLOCKS)[number];
export const SOLID_SHAPES = ["tiles", "circle", "edge"] as const;
export type SolidShape = (typeof SOLID_SHAPES)[number];

// One component for everything that takes up room: crates, tables, guards, doors. Which behaviour toggles `active`
// (a door opening, a body being picked up) is not this component's business.
export interface Solid {
  blocks: Blocks;
  // Disabled without removing the component, so a door keeps its footprint data while open.
  active: boolean;
  // "edge" sits on grid lines instead of tiles, for doors and other edge-snapped entities.
  shape: SolidShape;
  // Tile footprint before rotation; ignored for circles. For an edge, w is its length in tiles along the line.
  w: number;
  h: number;
  // Units (256 per tile); ignored for tiles.
  radius: number;
}

export const Solid: ComponentType<Solid> = {
  id: "solid",
  defaults: () => ({ blocks: "both", active: true, shape: "tiles", w: 1, h: 1, radius: 64 }),
  schema: {
    blocks: { kind: "string", enum: BLOCKS },
    active: { kind: "bool" },
    shape: { kind: "string", enum: SOLID_SHAPES },
    w: { kind: "number", int: true, min: 1, max: 32 },
    h: { kind: "number", int: true, min: 1, max: 32 },
    radius: { kind: "number", int: true, min: 1, max: 4096 },
  },
};

// Tile cells overlapped by a solid. A tile footprint is anchored at its top-left: the box is [x, x+w) by [y, y+h) in
// tiles, and rot 90 or 270 swaps w and h without moving the anchor, so the editor's `at` stays the corner it shows.
// A circle is centred on (x, y) and takes every tile it overlaps by more than touching.
export function solidCells(t: Pick<Transform, "x" | "y" | "rot">, s: Solid): Array<[number, number]> {
  const ux = tileToUnits(t.x);
  const uy = tileToUnits(t.y);
  const out: Array<[number, number]> = [];
  if (s.shape === "edge") return out;
  if (s.shape === "tiles") {
    const swap = t.rot % 180 === 90 || t.rot % 180 === -90;
    const [w, h] = swap ? [s.h, s.w] : [s.w, s.h];
    const x1 = floorDiv(ux + w * UNITS_PER_TILE - 1, UNITS_PER_TILE);
    const y1 = floorDiv(uy + h * UNITS_PER_TILE - 1, UNITS_PER_TILE);
    for (let ty = floorDiv(uy, UNITS_PER_TILE); ty <= y1; ty++) for (let tx = floorDiv(ux, UNITS_PER_TILE); tx <= x1; tx++) out.push([tx, ty]);
    return out;
  }
  const r2 = s.radius * s.radius;
  const x1 = floorDiv(ux + s.radius, UNITS_PER_TILE);
  const y1 = floorDiv(uy + s.radius, UNITS_PER_TILE);
  for (let ty = floorDiv(uy - s.radius, UNITS_PER_TILE); ty <= y1; ty++) {
    for (let tx = floorDiv(ux - s.radius, UNITS_PER_TILE); tx <= x1; tx++) {
      const nx = clamp(ux, tx * UNITS_PER_TILE, (tx + 1) * UNITS_PER_TILE);
      const ny = clamp(uy, ty * UNITS_PER_TILE, (ty + 1) * UNITS_PER_TILE);
      if (distSq(ux, uy, nx, ny) < r2) out.push([tx, ty]);
    }
  }
  return out;
}

// Unit edges taken by an edge solid, as [axis, x, y] in grid-line coordinates. Same rule as the map's edge placement:
// rot 0/180 lies on the h line at the top of the tile holding (x, y), rot 90/270 on the v line at its left, and w runs
// right or down from there. Tiles are none: an edge solid only blocks crossing its line.
export function solidEdges(t: Pick<Transform, "x" | "y" | "rot">, s: Solid): Array<["h" | "v", number, number]> {
  if (s.shape !== "edge") return [];
  const tx = floorDiv(tileToUnits(t.x), UNITS_PER_TILE);
  const ty = floorDiv(tileToUnits(t.y), UNITS_PER_TILE);
  const vertical = t.rot % 180 === 90 || t.rot % 180 === -90;
  const out: Array<["h" | "v", number, number]> = [];
  for (let i = 0; i < s.w; i++) out.push(vertical ? ["v", tx, ty + i] : ["h", tx + i, ty]);
  return out;
}

export const solidPlugin: Plugin = {
  manifest: {
    id: "base.solid",
    version: "0.1.0",
    kind: "gameplay",
    requires: { "base.core": "^0.1.0" },
    provides: { components: ["solid"], systems: ["base.occupancy-sync"] },
  },
  install: (ctx) => {
    ctx.registerComponent(Solid as ComponentType<unknown>);
    // Runs in move so a collision system in the same phase can order itself after it. Does nothing until a host binds a
    // grid to the world (the sim worlds that only hash plugin systems never do, so their golden hashes stay put).
    ctx.registerSystem({ id: "base.occupancy-sync", phase: "move", run: (tick) => occupancyOf(tick.world)?.sync(tick.world) });
  },
};
