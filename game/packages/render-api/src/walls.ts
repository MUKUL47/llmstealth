import { SEG_SUB, SEG_THICKNESS_DEFAULT, expandArc, type EdgeBlocks, type FloorData } from "@llmstealth/schema";

// An angled wall in tiles, as renderers read it.
export interface WallSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  blocks: EdgeBlocks;
  // Full band width in tiles, the same as the sim's capsule.
  width: number;
}

const cache = new WeakMap<object, WallSegment[]>();

// The floor's angled walls with arcs expanded. parseMap already expands them; a raw map (editor preview) still has
// `arcs`, so they are expanded here with the sim's own integer table and the two always match.
export function floorWalls(floor: Readonly<FloorData>): readonly WallSegment[] {
  let out = cache.get(floor);
  if (out) return out;
  const all = [...(floor.segments ?? []), ...(floor.arcs ?? []).flatMap((a) => expandArc(a))];
  out = all.map((s) => ({
    x1: s.a[0] / SEG_SUB,
    y1: s.a[1] / SEG_SUB,
    x2: s.b[0] / SEG_SUB,
    y2: s.b[1] / SEG_SUB,
    blocks: s.blocks ?? "both",
    width: (s.thickness ?? SEG_THICKNESS_DEFAULT) / SEG_SUB,
  }));
  cache.set(floor, out);
  return out;
}

// Consecutive walls that share an end and a look, joined into one polyline so a stroke mitres its bends instead of
// showing a seam at every arc piece. Flat x, y pairs.
export interface WallChain {
  pts: number[];
  blocks: EdgeBlocks;
  width: number;
}

export function wallChains(walls: readonly WallSegment[]): WallChain[] {
  const out: WallChain[] = [];
  let cur: WallChain | undefined;
  for (const w of walls) {
    const n = cur?.pts.length ?? 0;
    if (cur && cur.blocks === w.blocks && cur.width === w.width && cur.pts[n - 2] === w.x1 && cur.pts[n - 1] === w.y1) cur.pts.push(w.x2, w.y2);
    else out.push((cur = { pts: [w.x1, w.y1, w.x2, w.y2], blocks: w.blocks, width: w.width }));
  }
  return out;
}
