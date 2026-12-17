import { UNITS_PER_TILE, floorDiv, isqrt, scale, stepAlong, tileToUnits, unitsToTile, type ComponentType, type EntityId, type Plugin } from "@llmstealth/core";
import { EDGE_HALF, edgeBox, moveCircle, tileBox, type Box, type BoxQuery } from "./collision.js";
import { Transform } from "./index.js";
import { Solid } from "./solid.js";
import { occupancyOf, type EdgeAxis, type Occupancy } from "./occupancy.js";

// Intent is data: whoever decides (input, a guard's route) sets `heading` and `moving`; this component never decides.
export interface Mover {
  // Units per tick (256 units per tile).
  speed: number;
  heading: number;
  // Analog intent in -127..127 per axis. When non-zero it wins over `heading`, so tilt sets speed and any angle is smooth.
  ix: number;
  iy: number;
  moving: boolean;
  // Units. The cap keeps a mover narrower than a tile, which the collision sub-stepping relies on.
  radius: number;
}

export const MAX_MOVER_RADIUS = 127;
export const INTENT_MAX = 127;


// Rounded up: dividing by a floored length would let the rescaled vector end up a hair longer than the cap.
function lengthCeil(x: number, y: number): number {
  const n = x * x + y * y;
  const r = isqrt(n);
  return r * r < n ? r + 1 : r;
}

// Move step for an intent vector: speed * (ix, iy) / 127, with the vector's length clamped to 127 so a diagonal is
// never faster than an axis. Truncation toward zero keeps opposite intents mirrored and the step within `speed`.
export function stepVector(ix: number, iy: number, speed: number): { dx: number; dy: number } {
  const len = lengthCeil(ix, iy);
  if (len > INTENT_MAX) {
    ix = scale(ix, INTENT_MAX, len);
    iy = scale(iy, INTENT_MAX, len);
  }
  return { dx: scale(speed, ix, INTENT_MAX), dy: scale(speed, iy, INTENT_MAX) };
}

// Stick (-1..1 per axis, floats only at this input edge) to an integer intent. A radial deadzone is rescaled so tilt
// grows from zero at the rim instead of jumping to a minimum speed.
export function quantizeStick(x: number, y: number, deadzone = 0.15): { ix: number; iy: number } {
  const X = Math.round(x * 1000);
  const Y = Math.round(y * 1000);
  const dz = Math.round(deadzone * 1000);
  const len = lengthCeil(X, Y);
  if (len <= dz) return { ix: 0, iy: 0 };
  const mag = scale(Math.min(len, 1000) - dz, INTENT_MAX, 1000 - dz);
  return { ix: scale(X, mag, len), iy: scale(Y, mag, len) };
}

export const Mover: ComponentType<Mover> = {
  id: "mover",
  defaults: () => ({ speed: 0, heading: 0, ix: 0, iy: 0, moving: false, radius: 90 }),
  schema: {
    speed: { kind: "number", int: true, min: 0, max: 4096 },
    heading: { kind: "number", int: true, min: 0, max: 15 },
    ix: { kind: "number", int: true, min: -INTENT_MAX, max: INTENT_MAX },
    iy: { kind: "number", int: true, min: -INTENT_MAX, max: INTENT_MAX },
    moving: { kind: "bool" },
    radius: { kind: "number", int: true, min: 1, max: MAX_MOVER_RADIUS },
  },
};

const ceilDiv = (a: number, b: number): number => -floorDiv(-a, b);

// Blocks, tile solids, edge walls and edge solids that stop movement, as boxes (angled walls as capsules): tiles row by row, then h edges, then
// v edges, each row by row. Circle solids (characters) are discs instead, by ascending id: as whole tiles they kept two
// characters most of a tile apart and closed corridors a character only half filled. A mover's own solid (a guard is
// solid to others) must not block it, so its id is excluded. A ghost (a character whose circle solid is switched off,
// e.g. an NPC giving way in a narrow passage) passes through every disc as the others pass through it.
export function boxesFor(occ: Occupancy, floor: number, self?: EntityId, ghost = false): BoxQuery {
  const other = (e: EntityId) => e !== self;
  const tileSolid = (e: EntityId) => e !== self && !occ.isDisc(e);
  return {
    discs(x0, y0, x1, y1) {
      if (ghost) return [];
      return occ.discsIn(floor, x0, y0, x1, y1).filter((d) => d.id !== self);
    },
    segs(x0, y0, x1, y1) {
      return occ.segmentsIn(floor, x0, y0, x1, y1, "move");
    },
    boxes(x0, y0, x1, y1) {
      const out: Box[] = [];
      const tx0 = floorDiv(x0, UNITS_PER_TILE);
      const ty0 = floorDiv(y0, UNITS_PER_TILE);
      const tx1 = floorDiv(x1, UNITS_PER_TILE);
      const ty1 = floorDiv(y1, UNITS_PER_TILE);
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          if (occ.isBlock(floor, tx, ty) || occ.blockersAt(floor, tx, ty, "move").some(tileSolid)) out.push(tileBox(tx, ty));
        }
      }
      const edge = (axis: EdgeAxis, ex: number, ey: number) => {
        if (occ.isEdgeWall(floor, axis, ex, ey, "move") || occ.edgeBlockersAt(floor, axis, ex, ey, "move").some(other)) out.push(edgeBox(axis, ex, ey));
      };
      // Grid lines whose band (line +-EDGE_HALF) meets the rect; a unit edge starting one tile before it still reaches in.
      const lx0 = ceilDiv(x0 - EDGE_HALF, UNITS_PER_TILE);
      const ly0 = ceilDiv(y0 - EDGE_HALF, UNITS_PER_TILE);
      const lx1 = floorDiv(x1 + EDGE_HALF, UNITS_PER_TILE);
      const ly1 = floorDiv(y1 + EDGE_HALF, UNITS_PER_TILE);
      for (let ey = ly0; ey <= ly1; ey++) for (let ex = lx0 - 1; ex <= lx1; ex++) edge("h", ex, ey);
      for (let ey = ly0 - 1; ey <= ly1; ey++) for (let ex = lx0; ex <= lx1; ex++) edge("v", ex, ey);
      return out;
    },
  };
}

export function stepMover(occ: Occupancy, t: Transform, m: Mover, self?: EntityId, ghost = false): void {
  if (!m.moving || m.speed === 0) return;
  const { dx, dy } = m.ix || m.iy ? stepVector(m.ix, m.iy, m.speed) : stepAlong(m.heading, m.speed);
  // x and y stay tile floats: unit/256 is exact in binary, so a unit position round-trips without loss. A start that is
  // not on the unit grid (a map position like 3.3) is floored once, on its first move.
  const r = moveCircle(tileToUnits(t.x), tileToUnits(t.y), dx, dy, m.radius, boxesFor(occ, t.floor, self, ghost));
  t.x = unitsToTile(r.x);
  t.y = unitsToTile(r.y);
  if (self !== undefined) occ.moveDisc(self, r.x, r.y);
}

export const moverPlugin: Plugin = {
  manifest: {
    id: "base.mover",
    version: "0.1.0",
    kind: "gameplay",
    requires: { "base.core": "^0.1.0", "base.solid": "^0.1.0" },
    provides: { components: ["mover"], systems: ["base.collision-move"] },
  },
  install: (ctx) => {
    ctx.registerComponent(Mover as ComponentType<unknown>);
    ctx.registerSystem({
      id: "base.collision-move",
      phase: "move",
      after: ["base.occupancy-sync"],
      run: (tick) => {
        const occ = occupancyOf(tick.world);
        if (!occ) return;
        for (const e of tick.world.query(Mover, Transform)) {
          const s = tick.world.get(e, Solid);
          stepMover(occ, tick.world.get(e, Transform)!, tick.world.get(e, Mover)!, e, !!s && s.shape === "circle" && !s.active);
        }
      },
    });
  },
};

