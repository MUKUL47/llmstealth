// The one synth: plays any recipe (see ../SOUNDS.md for the format). No per-sound code.
export const resolve = (v, rng) => (Array.isArray(v) ? v[0] + (v[1] - v[0]) * rng() : v);

const noiseCache = new WeakMap();
function noiseBuffer(ctx, kind) {
  let byKind = noiseCache.get(ctx);
  if (!byKind) noiseCache.set(ctx, (byKind = {}));
  if (byKind[kind]) return byKind[kind];
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  // Own LCG, not Math.random: offline renders of the same recipe stay comparable.
  let s = 1234567;
  const white = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
  for (let i = 0; i < len; i++) {
    const w = white();
    if (kind === 'white') d[i] = w;
    else if (kind === 'pink') {
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    } else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
  }
  return (byKind[kind] = buf);
}

function ramp(param, curve, from, to, t0, t1) {
  param.setValueAtTime(from, t0);
  if (curve === 'lin' || from <= 0 || to <= 0) param.linearRampToValueAtTime(to, t1);
  else param.exponentialRampToValueAtTime(to, t1);
}

function playLayer(ctx, out, l, at, rng, o) {
  const env = { a: 0.005, d: 0.1, s: 0, hold: 0, r: 0.02, ...l.env };
  const a = resolve(env.a, rng), d = resolve(env.d, rng), s = resolve(env.s, rng), r = resolve(env.r, rng);
  const hold = env.hold === 'dur' ? Math.max(0, (o.dur ?? 0) - a - d - r) : resolve(env.hold, rng);
  const len = a + d + hold + r;
  const end = at + len;
  const peak = Math.max(0.0001, resolve(l.gain ?? 1, rng) * o.gain);

  const amp = ctx.createGain();
  const g = amp.gain;
  g.setValueAtTime(0, at);
  g.linearRampToValueAtTime(peak, at + a);
  const sus = Math.max(0.0001, peak * s);
  if (d > 0) g.exponentialRampToValueAtTime(sus, at + a + d);
  g.setValueAtTime(sus, at + a + d + hold);
  g.linearRampToValueAtTime(0, end);

  let src;
  const extra = [];
  if (l.type === 'osc') {
    src = ctx.createOscillator();
    src.type = l.wave;
    const f0 = (l.freq === 'note' ? o.freq : resolve(l.freq, rng)) * o.pitchMul;
    if (l.freqEnd !== undefined) ramp(src.frequency, l.curve, f0, resolve(l.freqEnd, rng) * o.pitchMul, at, end);
    else src.frequency.setValueAtTime(f0, at);
    if (l.detune !== undefined) src.detune.setValueAtTime(resolve(l.detune, rng), at);
    if (l.fm) {
      const mod = ctx.createOscillator();
      const mg = ctx.createGain();
      mod.frequency.setValueAtTime(f0 * resolve(l.fm.ratio, rng), at);
      mg.gain.setValueAtTime(resolve(l.fm.depth, rng), at);
      mod.connect(mg).connect(src.frequency);
      mod.start(at); mod.stop(end + 0.05);
      extra.push(mod);
    }
  } else {
    src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, l.noise);
    src.loop = true;
  }

  let node = src;
  if (l.filter) {
    for (const f of [].concat(l.filter)) {
      const bq = ctx.createBiquadFilter();
      bq.type = f.type;
      const f0 = resolve(f.freq, rng);
      bq.Q.setValueAtTime(resolve(f.q ?? 0.7, rng), at);
      if (f.gainDb !== undefined) bq.gain.setValueAtTime(f.gainDb, at);
      if (f.freqEnd !== undefined) ramp(bq.frequency, 'exp', f0, resolve(f.freqEnd, rng), at, end);
      else bq.frequency.setValueAtTime(f0, at);
      node.connect(bq);
      node = bq;
    }
  }
  node.connect(amp);
  node = amp;

  if (l.am) {
    // Series gain whose value is wobbled by an LFO: scrape/rattle textures.
    const depth = resolve(l.am.depth, rng);
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    const am = ctx.createGain();
    lfo.frequency.setValueAtTime(resolve(l.am.rate, rng), at);
    lg.gain.setValueAtTime(depth / 2, at);
    am.gain.setValueAtTime(1 - depth / 2, at);
    lfo.connect(lg).connect(am.gain);
    node.connect(am);
    node = am;
    lfo.start(at); lfo.stop(end + 0.05);
  }
  if (l.pan !== undefined && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.setValueAtTime(resolve(l.pan, rng), at);
    node.connect(p);
    node = p;
  }
  node.connect(out);
  const offset = l.type === 'noise' ? rng() * 1.5 : 0;
  src.start(at, offset);
  src.stop(end + 0.05);
  src.onended = () => { try { node.disconnect(); amp.disconnect(); } catch { /* already gone */ } };
  return end;
}

/**
 * Schedule a recipe's layers. opts: { when, rng, gain, pitch, freq (music note), dur (music note length) }.
 * Returns the duration in seconds from `when`.
 */
export function playRecipe(ctx, out, recipe, opts = {}) {
  const rng = opts.rng || Math.random;
  const t0 = opts.when ?? ctx.currentTime;
  const o = {
    gain: (opts.gain ?? 1) * resolve(recipe.gain ?? 1, rng),
    pitchMul: 2 ** (resolve(recipe.pitchSemis ?? 0, rng) / 12) * (opts.pitch ?? 1),
    freq: opts.freq,
    dur: opts.dur,
  };
  let end = t0;
  for (const l of recipe.layers) {
    const reps = l.repeat ? Math.round(resolve(l.repeat.count, rng)) : 1;
    let at = t0 + resolve(l.delay ?? 0, rng);
    for (let i = 0; i < reps; i++) {
      const decay = l.repeat?.decay === undefined ? 1 : resolve(l.repeat.decay, rng) ** i;
      end = Math.max(end, playLayer(ctx, out, l, at, rng, { ...o, gain: o.gain * decay }));
      if (l.repeat) at += resolve(l.repeat.interval, rng);
    }
  }
  return end - t0;
}
