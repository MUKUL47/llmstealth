// Simple 2D listener/source model: distance -> gain, left/right -> pan, far -> duller.
// Replaceable: the engine only needs { gain, pan, cutoff } back from this function.
export const DEFAULT_SPATIAL = { ref: 80, max: 700 };

export function spatialParams(listener, pos, cfg = DEFAULT_SPATIAL) {
  const dx = pos.x - listener.x, dy = pos.y - listener.y;
  const dist = Math.hypot(dx, dy);
  const t = Math.min(1, Math.max(0, (dist - cfg.ref) / (cfg.max - cfg.ref)));
  return {
    dist,
    gain: (1 - t) ** 2,
    pan: Math.max(-0.8, Math.min(0.8, dx / (cfg.max * 0.5))),
    cutoff: 18000 - t * 16500,
  };
}
