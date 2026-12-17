import type { Point, SpatialConfig } from "./types.js";

export interface Spatial {
  gain: number;
  pan: number;
  // Set only when the source is muffled by a wall or a closed door.
  lowpassHz?: number;
  // High-shelf cut for a source below the player on screen.
  shelfDb?: number;
  // Offset from the player in tiles (x right, y down the screen), for HRTF panning.
  rel?: Point;
}

export const FLAT: Spatial = { gain: 1, pan: 0 };

export const dbToGain = (db: number): number => 10 ** (db / 20);

const DEFAULT_WALL = 512;

// Inverse distance (Web Audio's "inverse" model, rolloff 1) with a linear taper over the last fifth of the range,
// so a source walking out of range fades instead of cutting off at maxTiles.
export function falloff(distTiles: number, cfg: SpatialConfig): number {
  if (distTiles >= cfg.maxTiles) return 0;
  const inv = distTiles <= cfg.refTiles ? 1 : cfg.refTiles / distTiles;
  const taperStart = cfg.maxTiles * 0.8;
  const taper = distTiles <= taperStart ? 1 : (cfg.maxTiles - distTiles) / (cfg.maxTiles - taperStart);
  return inv * taper;
}

export function panFor(dxTiles: number, cfg: SpatialConfig): number {
  return Math.max(-1, Math.min(1, dxTiles / cfg.panWidthTiles));
}

export const wallCost = (cfg: SpatialConfig): number => cfg.occlusion.wallCost ?? DEFAULT_WALL;

// The sim's damping between source and player turned into a filter and a gain cut: an open door (64) passes, a
// closed door (384) dulls to about 1.5 kHz, a wall (512) to 800 Hz, and every wall's worth costs gainDb more.
export function occlusionFor(cost: number, cfg: SpatialConfig): { gainDb: number; lowpassHz?: number } {
  if (!(cost > 0)) return { gainDb: 0 };
  const O = cfg.occlusion;
  const pts = O.lowpassByCost ?? [[wallCost(cfg), O.lowpassHz]];
  const gainDb = (O.gainDb * cost) / wallCost(cfg);
  if (cost < pts[0]![0]) return { gainDb };
  const last = pts[pts.length - 1]!;
  if (cost >= last[0]) return { gainDb, lowpassHz: last[1] };
  let i = 1;
  while (cost > pts[i]![0]) i++;
  const [c0, f0] = pts[i - 1]!;
  const [c1, f1] = pts[i]!;
  const t = (cost - c0) / (c1 - c0 || 1);
  return { gainDb, lowpassHz: Math.round(f0 * (f1 / f0) ** t) };
}

// cost: the sim's damping between source and player, or true for "behind a wall" from a host that cannot measure it.
export function spatialize(src: Point, listener: Point | undefined, cfg: SpatialConfig, cost: number | boolean = 0): Spatial {
  if (!listener) return FLAT;
  const dx = (src.x - listener.x) / cfg.unitsPerTile;
  const dy = (src.y - listener.y) / cfg.unitsPerTile;
  const out: Spatial = { gain: falloff(Math.hypot(dx, dy), cfg), pan: panFor(dx, cfg), rel: { x: dx, y: dy } };
  const c = cost === true ? wallCost(cfg) : cost === false ? 0 : cost;
  const occ = occlusionFor(c, cfg);
  if (occ.gainDb) out.gain *= dbToGain(occ.gainDb);
  if (occ.lowpassHz) out.lowpassHz = occ.lowpassHz;
  const V = cfg.vertical;
  if (V && dy > 0) out.shelfDb = V.shelfDb * Math.min(1, dy / V.tiles);
  return out;
}

// How far a noise of `radius` units really carries in each of `rays` directions (east first, then clockwise on
// screen), in tiles: the furthest d with radius - damping(src..d) >= d, the same rule the sim's hearing uses.
export function reachRadii(src: Point, radius: number, unitsPerTile: number, cost: (a: Point, b: Point) => number, rays = 32): number[] {
  const out: number[] = [];
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const at = (d: number) => ({ x: src.x + ux * d, y: src.y + uy * d });
    if (radius - cost(src, at(radius)) >= radius) {
      out.push(radius / unitsPerTile);
      continue;
    }
    // Damping only grows along a ray, so "still heard at d" is monotone and a bisection finds the edge.
    let lo = 0;
    let hi = radius;
    for (let k = 0; k < 8; k++) {
      const mid = (lo + hi) / 2;
      if (radius - cost(src, at(mid)) >= mid) lo = mid;
      else hi = mid;
    }
    out.push(lo / unitsPerTile);
  }
  return out;
}
