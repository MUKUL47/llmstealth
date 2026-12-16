import { createMixer } from './mixer.js';
import { playRecipe } from './synth.js';
import { createMusic } from './music.js';
import { createEventRouter } from './events.js';
import { spatialParams, DEFAULT_SPATIAL } from './spatial.js';
import { CATEGORY_BUS, validateRecipe } from './schema.js';

/** Load the built pack (bundle.json) from a base URL. In production ship only this one file. */
export async function loadPack(baseUrl = './') {
  const res = await fetch(new URL('bundle.json', new URL(baseUrl, location.href)));
  if (!res.ok) throw new Error(`bundle.json: HTTP ${res.status}`);
  return res.json();
}

/**
 * pack: { sounds: {id: recipe}, events, music: {id: song} }  (the bundle)
 * opts: { ctx, destination, rng }  -- rng should be a render-local RNG, never the sim's seeded one.
 */
export function createAudio(pack, opts = {}) {
  const ctx = opts.ctx ?? new AudioContext();
  const rng = opts.rng ?? Math.random;
  const mixer = createMixer(ctx, opts.destination);
  const music = createMusic(ctx, mixer.bus('music'), rng);
  const listener = { x: 0, y: 0 };
  const lastPlayed = new Map();
  const voices = new Map();

  function play(id, o = {}) {
    const recipe = pack.sounds[id];
    if (!recipe) { console.warn(`[audio] unknown sound "${id}"`); return null; }
    const now = ctx.currentTime;
    const cd = recipe.cooldown ?? 0;
    if (cd && now - (lastPlayed.get(id) ?? -1e9) < (Array.isArray(cd) ? cd[1] : cd)) return null;
    const active = (voices.get(id) ?? []).filter((end) => end > now);
    if (active.length >= (recipe.maxVoices ?? 6)) return null;

    let dest = mixer.bus(recipe.bus ?? CATEGORY_BUS[recipe.category]);
    let gain = o.volume ?? 1;
    if (o.pos && recipe.spatial !== false && recipe.category !== 'ui') {
      const sp = spatialParams(listener, o.pos, recipe.spatial || DEFAULT_SPATIAL);
      if (sp.gain < 0.005) return null;
      gain *= sp.gain;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = sp.cutoff;
      const pan = ctx.createStereoPanner();
      pan.pan.value = sp.pan;
      lp.connect(pan).connect(dest);
      dest = lp;
    }
    const duration = playRecipe(ctx, dest, recipe, { rng, gain, pitch: o.pitch, when: o.when });
    lastPlayed.set(id, now);
    voices.set(id, [...active, now + duration]);
    return { id, duration };
  }

  const router = createEventRouter(pack.events ?? { events: {} }, {
    play, rng, raiseTension: (f, h) => music.raiseTension(f, h),
  });

  return {
    ctx, mixer, music, play,
    resume: () => ctx.resume(),
    setListener(pos) { listener.x = pos.x; listener.y = pos.y; },
    setVolume: mixer.setVolume,
    handleEvent: router,
    // Subscribe to the game's event bus: audio only listens, never emits or touches the world.
    attach(bus) { return bus.on('*', (e) => router(e.type, e.payload ?? e)); },
    startMusic(id = Object.keys(pack.music)[0]) { music.start(pack.music[id]); },
    stopMusic: () => music.stop(),
    setTension: (t) => music.setTension(t),
    validate: (id) => validateRecipe(pack.sounds[id]),
  };
}
