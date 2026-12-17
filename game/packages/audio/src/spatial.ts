import type { Point, SpatialConfig } from "./types.js";

export interface Spatial {
  gain: number;
  pan: number;
  // Set only when the source is muffled by a wall.
  lowpassHz?: number;
}

export const FLAT: Spatial = { gain: 1, pan: 0 };

export const dbToGain = (db: number): number => 10 ** (db / 20);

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

export function spatialize(src: Point, listener: Point | undefined, cfg: SpatialConfig, muffled = false): Spatial {
  if (!listener) return FLAT;
  const dx = (src.x - listener.x) / cfg.unitsPerTile;
  const dy = (src.y - listener.y) / cfg.unitsPerTile;
  let gain = falloff(Math.hypot(dx, dy), cfg);
  const out: Spatial = { gain, pan: panFor(dx, cfg) };
  if (muffled) {
    gain *= dbToGain(cfg.occlusion.gainDb);
    out.gain = gain;
    out.lowpassHz = cfg.occlusion.lowpassHz;
  }
  return out;
}
