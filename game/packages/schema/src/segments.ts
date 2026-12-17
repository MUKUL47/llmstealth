import { EDGE_BLOCKS, type ArcData, type SegmentData } from "./map.js";

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);
const isPt = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && isInt(v[0]) && isInt(v[1]);

// Segment coordinates are integer sixteenths of a tile: fine enough for a trapezoid or an oval, and still exact
// integers once scaled to the sim's 256 units per tile.
export const SEG_SUB = 16;
export const SEG_THICKNESS_DEFAULT = 2;
export const SEG_THICKNESS_MAX = 16;
export const ARC_PIECES_MAX = 64;

// sin(0..90 degrees) * 65536, rounded. A table, not Math.sin: arcs expand in the sim and must match on every engine.
const SIN_Q: readonly number[] = [
  0, 1144, 2287, 3430, 4572, 5712, 6850, 7987, 9121, 10252, 11380, 12505, 13626, 14742, 15855, 16962, 18064, 19161, 20252,
  21336, 22415, 23486, 24550, 25607, 26656, 27697, 28729, 29753, 30767, 31772, 32768, 33754, 34729, 35693, 36647, 37590,
  38521, 39441, 40348, 41243, 42126, 42995, 43852, 44695, 45525, 46341, 47143, 47930, 48703, 49461, 50203, 50931, 51643,
  52339, 53020, 53684, 54332, 54963, 55578, 56175, 56756, 57319, 57865, 58393, 58903, 59396, 59870, 60326, 60764, 61183,
  61584, 61966, 62328, 62672, 62997, 63303, 63589, 63856, 64104, 64332, 64540, 64729, 64898, 65048, 65177, 65287, 65376,
  65446, 65496, 65526, 65536,
];
const ONE = 65536;

const floorDiv = (a: number, b: number) => {
  const m = ((a % b) + b) % b;
  return (a - m) / b;
};

function sinDeg(d: number): number {
  const a = d - floorDiv(d, 360) * 360;
  if (a <= 90) return SIN_Q[a]!;
  if (a <= 180) return SIN_Q[180 - a]!;
  if (a <= 270) return -SIN_Q[a - 180]!;
  return -SIN_Q[360 - a]!;
}

// sin of num/den degrees, scaled by 65536; between whole degrees it interpolates linearly (error far below 1/16 tile).
function sinFrac(num: number, den: number): number {
  const d = floorDiv(num, den);
  const f = num - d * den;
  const s0 = sinDeg(d);
  return f === 0 ? s0 : s0 + floorDiv((sinDeg(d + 1) - s0) * f, den);
}

const roundQ = (v: number) => floorDiv(v + ONE / 2, ONE);

// Angles in degrees, clockwise on screen from +x like the heading tables. Piece ends are computed by index, so
// neighbouring pieces share an exact end point and the chain has no gap.
export function expandArc(arc: ArcData): SegmentData[] {
  const [cx, cy] = arc.center;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= arc.pieces; i++) {
    const num = arc.from * arc.pieces + (arc.to - arc.from) * i;
    pts.push([cx + roundQ(arc.radius * sinFrac(num + 90 * arc.pieces, arc.pieces)), cy + roundQ(arc.radius * sinFrac(num, arc.pieces))]);
  }
  const out: SegmentData[] = [];
  for (let i = 0; i < arc.pieces; i++) {
    const s: SegmentData = { a: pts[i]!, b: pts[i + 1]! };
    if (arc.id !== undefined) s.id = `${arc.id}#${i}`;
    if (arc.blocks !== undefined) s.blocks = arc.blocks;
    if (arc.thickness !== undefined) s.thickness = arc.thickness;
    out.push(s);
  }
  return out;
}

// Checks `segments` and `arcs` of one floor and returns every segment (arcs expanded, after the plain ones), or
// undefined when the floor has neither, so an old map keeps its floor object untouched.
export function checkSegments(
  segs: unknown,
  arcs: unknown,
  path: string,
  size: { w: number; h: number },
  ids: Set<string>,
  err: (path: string, msg: string) => void,
): SegmentData[] | undefined {
  if (segs === undefined && arcs === undefined) return undefined;
  const out: SegmentData[] = [];
  const maxX = size.w * SEG_SUB;
  const maxY = size.h * SEG_SUB;
  const inside = (p: [number, number]) => size.w < 1 || (p[0] >= 0 && p[1] >= 0 && p[0] <= maxX && p[1] <= maxY);
  const common = (e: Record<string, unknown>, ep: string): boolean => {
    if (e.id !== undefined) {
      if (typeof e.id !== "string" || e.id === "") return err(`${ep}.id`, "must be a non-empty string when given"), false;
      if (ids.has(e.id)) return err(`${ep}.id`, `duplicate segment id "${e.id}"`), false;
      ids.add(e.id);
    }
    if (e.blocks !== undefined && !(EDGE_BLOCKS as readonly unknown[]).includes(e.blocks))
      return err(`${ep}.blocks`, `must be one of ${EDGE_BLOCKS.join(", ")} when given, got ${JSON.stringify(e.blocks)}`), false;
    if (e.thickness !== undefined && (!isInt(e.thickness) || e.thickness < 1 || e.thickness > SEG_THICKNESS_MAX))
      return err(`${ep}.thickness`, `must be an integer 1..${SEG_THICKNESS_MAX} (sixteenths of a tile), got ${JSON.stringify(e.thickness)}`), false;
    return true;
  };

  if (segs !== undefined && !Array.isArray(segs)) err(`${path}.segments`, "must be an array");
  else
    (segs ?? []).forEach((e: unknown, i: number) => {
      const ep = `${path}.segments[${i}]`;
      if (!isObj(e)) return err(ep, "must be an object");
      if (!isPt(e.a) || !isPt(e.b)) return err(ep, "must have a and b as [x, y] integer sixteenths of a tile");
      if (!common(e, ep)) return;
      if (e.a[0] === e.b[0] && e.a[1] === e.b[1]) return err(ep, "has zero length (a equals b)");
      if (!inside(e.a) || !inside(e.b)) return err(ep, `leaves the map (x 0..${maxX}, y 0..${maxY} in sixteenths)`);
      out.push(e as unknown as SegmentData);
    });

  if (arcs !== undefined && !Array.isArray(arcs)) err(`${path}.arcs`, "must be an array");
  else
    (arcs ?? []).forEach((e: unknown, i: number) => {
      const ep = `${path}.arcs[${i}]`;
      if (!isObj(e)) return err(ep, "must be an object");
      if (!isPt(e.center)) return err(`${ep}.center`, "must be [x, y] integer sixteenths of a tile");
      if (!isInt(e.radius) || e.radius < 1) return err(`${ep}.radius`, "must be a positive integer (sixteenths of a tile)");
      if (!isInt(e.from) || !isInt(e.to)) return err(ep, "from and to must be integer degrees");
      const sweep = e.to - e.from;
      if (sweep === 0 || sweep > 360 || sweep < -360) return err(ep, `to - from must be within -360..360 and not 0, got ${sweep}`);
      if (!isInt(e.pieces) || e.pieces < 1 || e.pieces > ARC_PIECES_MAX) return err(`${ep}.pieces`, `must be an integer 1..${ARC_PIECES_MAX}`);
      if (!common(e, ep)) return;
      const pieces = expandArc(e as unknown as ArcData);
      for (const [k, s] of pieces.entries()) {
        if (s.a[0] === s.b[0] && s.a[1] === s.b[1]) return err(ep, `piece ${k} has zero length; use fewer pieces or a larger radius`);
        if (!inside(s.a) || !inside(s.b)) return err(ep, `piece ${k} leaves the map`);
      }
      out.push(...pieces);
    });
  return out;
}
