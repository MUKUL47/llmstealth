import { BUSES } from './schema.js';

export function createMixer(ctx, destination = ctx.destination) {
  const master = ctx.createGain();
  // Stacked alerts and drone layers can sum past 0 dBFS; the limiter keeps that from clipping.
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -8; limiter.knee.value = 6; limiter.ratio.value = 12;
  limiter.attack.value = 0.003; limiter.release.value = 0.2;
  master.connect(limiter).connect(destination);

  const defaults = { master: 0.8, sfx: 1, ui: 0.8, music: 0.6, ambience: 0.7 };
  const nodes = { master };
  const volumes = { ...defaults };
  for (const b of BUSES) {
    nodes[b] = ctx.createGain();
    nodes[b].connect(master);
  }
  const apply = (name) => nodes[name].gain.setTargetAtTime(volumes[name], ctx.currentTime, 0.02);
  Object.keys(nodes).forEach(apply);

  return {
    nodes,
    bus: (name) => nodes[name],
    getVolume: (name) => volumes[name],
    setVolume(name, v) {
      if (!nodes[name]) throw new Error(`unknown bus "${name}"`);
      volumes[name] = Math.min(1.5, Math.max(0, v));
      apply(name);
    },
  };
}
