// A small offline renderer of sounds.json recipes for tests in Node (no Web Audio there): oscillators, the three
// noises, RBJ biquads (the formulas Web Audio uses), the recipe envelopes, AM/FM, repeats and murmurs. Close
// enough to the real synth to measure where a recipe's energy sits; not sample-exact.
import { mulberry32, resolve } from "../src/synth.ts";
import type { Layer, SoundDef } from "../src/types.ts";

// The game runs at 44.1-48 kHz; a band of noise carries less energy per band at a higher rate, so measure there.
export const SR = 48000;

type Biquad = (x: number) => number;

// Web Audio's lowpass/highpass Q is a resonance in dB; bandpass Q is the plain bandwidth Q.
function biquad(type: string, f: number, q: number, gainDb = 0): Biquad {
  const w = (2 * Math.PI * Math.min(f, SR / 2 - 1)) / SR;
  const cos = Math.cos(w), sin = Math.sin(w);
  let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
  if (type === "lowpass" || type === "highpass") {
    const alpha = sin / (2 * 10 ** (q / 20));
    const lo = type === "lowpass";
    b0 = lo ? (1 - cos) / 2 : (1 + cos) / 2;
    b1 = lo ? 1 - cos : -(1 + cos);
    b2 = b0;
    a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
  } else if (type === "bandpass") {
    const alpha = sin / (2 * Math.max(q, 0.0001));
    b0 = alpha; b1 = 0; b2 = -alpha;
    a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
  } else if (type === "highshelf" || type === "lowshelf") {
    const A = 10 ** (gainDb / 40);
    const alpha = (sin / 2) * Math.SQRT2;
    const s = type === "highshelf" ? 1 : -1;
    b0 = A * (A + 1 + s * (A - 1) * cos + 2 * Math.sqrt(A) * alpha);
    b1 = -2 * s * A * (A - 1 + s * (A + 1) * cos);
    b2 = A * (A + 1 + s * (A - 1) * cos - 2 * Math.sqrt(A) * alpha);
    a0 = A + 1 - s * (A - 1) * cos + 2 * Math.sqrt(A) * alpha;
    a1 = 2 * s * (A - 1 - s * (A + 1) * cos);
    a2 = A + 1 - s * (A - 1) * cos - 2 * Math.sqrt(A) * alpha;
  }
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => {
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  };
}

function noiseGen(kind: string, seed: number): () => number {
  let s = seed >>> 0 || 1234567;
  const white = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
  return () => {
    const w = white();
    if (kind === "white") return w;
    if (kind === "pink") {
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      const v = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
      return v;
    }
    last = (last + 0.02 * w) / 1.02;
    return last * 3.5;
  };
}

function wave(type: string, ph: number): number {
  const p = ph - Math.floor(ph);
  if (type === "sine") return Math.sin(2 * Math.PI * p);
  if (type === "square") return p < 0.5 ? 1 : -1;
  if (type === "sawtooth") return 2 * p - 1;
  return 1 - 4 * Math.abs(p - 0.5);
}

const glide = (a: number, b: number, t: number, lin: boolean) => (lin || a <= 0 || b <= 0 ? a + (b - a) * t : a * (b / a) ** t);

function filters(spec: unknown, rng: () => number, len: number): ((x: number, i: number) => number)[] {
  const list = spec === undefined ? [] : ([] as Record<string, unknown>[]).concat(spec as Record<string, unknown>);
  return list.map((f) => {
    const f0 = resolve(f.freq, rng), q = resolve(f.q ?? 0.7, rng), g = f.gain === undefined ? 0 : resolve(f.gain, rng);
    if (f.freqEnd === undefined) {
      const bq = biquad(f.type as string, f0, q, g);
      return (x: number) => bq(x);
    }
    const f1 = resolve(f.freqEnd, rng);
    // A swept filter is rebuilt every 64 samples (its state restarts; close enough for energy).
    let bq = biquad(f.type as string, f0, q, g);
    return (x: number, i: number) => {
      if (i % 64 === 0) bq = biquad(f.type as string, glide(f0, f1, i / len, false), q, g);
      return bq(x);
    };
  });
}

function addLayer(out: Float32Array, l: Layer, at: number, rng: () => number, gain: number, pitchMul: number): void {
  if (l.type === "murmur") {
    const n = Math.max(1, Math.round(resolve(l.syllables ?? 3, rng)));
    const f0 = resolve(l.pitch ?? 120, rng) * pitchMul;
    const breath = Math.min(1, Math.max(0, resolve(l.breath ?? 0.3, rng)));
    const peak = resolve(l.gain ?? 0.1, rng) * gain;
    const vowels = (l.vowels as [number, number][] | undefined) ?? [[730, 1090], [530, 1840], [300, 2200], [570, 840], [320, 900], [500, 1500], [650, 1700]];
    const post = biquad("lowpass", resolve(l.lowpassHz ?? 2400, rng), 0.7);
    const hp = l.highpassHz !== undefined ? biquad("highpass", resolve(l.highpassHz, rng), 0.7) : (x: number) => x;
    let t = at;
    for (let k = 0; k < n; k++) {
      const len = resolve(l.syllable ?? [0.08, 0.14], rng);
      const [F1, F2] = vowels[Math.floor(rng() * vowels.length) % vowels.length]!;
      const bp1 = biquad("bandpass", F1, 6), bp2 = biquad("bandpass", F2, 8);
      const nz = noiseGen("pink", 99 + k);
      const N = Math.round(len * SR), s0 = Math.round(t * SR);
      let ph = 0;
      for (let i = 0; i < N && s0 + i < out.length; i++) {
        const tt = i / SR, a = Math.min(0.02, len / 3), r = Math.min(0.04, len / 2);
        const env = tt < a ? tt / a : tt > len - r ? (len - tt) / r : 1;
        ph += (f0 * (1 - 0.04 * (i / N))) / SR;
        const src = wave("sawtooth", ph) * (1 - breath) + nz() * breath * 3;
        out[s0 + i]! += hp(post(bp1(src) + 0.45 * bp2(src))) * env * peak;
      }
      t += len + resolve(l.gap ?? [0.02, 0.05], rng);
    }
    return;
  }
  const env = { a: 0.005, d: 0.1, s: 0, hold: 0, r: 0.02, ...(l.env as object) } as Record<string, unknown>;
  const a = resolve(env.a, rng), d = resolve(env.d, rng), s = resolve(env.s, rng), r = resolve(env.r, rng);
  const hold = env.hold === "dur" ? 0.5 : resolve(env.hold, rng);
  const total = a + d + hold + r;
  const peak = resolve(l.gain ?? 1, rng) * gain;
  const sus = Math.max(0.0001, peak * s);
  const N = Math.round(total * SR), s0 = Math.round(at * SR);
  const fs = filters(l.filter, rng, N);
  const nz = l.type === "noise" ? noiseGen(l.noise as string, 4242) : undefined;
  const f0 = l.type === "osc" ? resolve(l.freq === "note" ? 440 : l.freq, rng) * pitchMul : 0;
  const f1 = l.freqEnd !== undefined ? resolve(l.freqEnd, rng) * pitchMul : f0;
  const am = l.am as { rate: unknown; depth: unknown } | undefined;
  const amRate = am ? resolve(am.rate, rng) : 0, amDepth = am ? resolve(am.depth, rng) : 0;
  const fm = l.fm as { ratio: unknown; depth: unknown } | undefined;
  const fmRatio = fm ? resolve(fm.ratio, rng) : 0, fmDepth = fm ? resolve(fm.depth, rng) : 0;
  const wv = (l.wave as string) ?? "sine";
  let ph = 0, mph = 0;
  for (let i = 0; i < N && s0 + i < out.length; i++) {
    const t = i / SR;
    let e: number;
    if (t < a) e = (peak * t) / a;
    else if (t < a + d) e = d > 0 ? peak * (sus / peak) ** ((t - a) / d) : sus;
    else if (t < a + d + hold) e = sus;
    else e = sus * (1 - (t - a - d - hold) / r);
    let x: number;
    if (nz) x = nz();
    else {
      let f = glide(f0, f1, t / total, l.curve === "lin");
      if (fm) {
        mph += (f0 * fmRatio) / SR;
        f += Math.sin(2 * Math.PI * mph) * fmDepth;
      }
      ph += f / SR;
      x = wave(wv, ph);
    }
    for (const fl of fs) x = fl(x, i);
    if (am) x *= 1 - amDepth / 2 + (amDepth / 2) * Math.sin(2 * Math.PI * amRate * t);
    out[s0 + i]! += x * e;
  }
}

// Renders one play of a recipe (plus extra layers, e.g. a surface or the guard boots), seconds long.
export function render(def: Pick<SoundDef, "layers" | "seed" | "gain" | "pitchSemis">, opts: { sec?: number; extra?: Layer[]; gain?: number } = {}): Float32Array {
  const out = new Float32Array(Math.round((opts.sec ?? 2) * SR));
  const rng = mulberry32((def.seed ?? 1) * 7919 + 1);
  const gain = (opts.gain ?? 1) * resolve(def.gain ?? 1, rng);
  const pitchMul = 2 ** (resolve(def.pitchSemis ?? 0, rng) / 12);
  for (const l of [...(def.layers ?? []), ...(opts.extra ?? [])]) {
    const rep = l.repeat as { count: unknown; interval: unknown; decay?: unknown } | undefined;
    const reps = rep ? Math.round(resolve(rep.count, rng)) : 1;
    let at = resolve(l.delay ?? 0, rng);
    for (let i = 0; i < reps; i++) {
      const decay = rep?.decay === undefined ? 1 : resolve(rep.decay, rng) ** i;
      addLayer(out, l, at, rng, gain * decay * ((l._gainMul as number | undefined) ?? 1), pitchMul);
      if (rep) at += resolve(rep.interval, rng);
    }
  }
  return out;
}

const energy = (x: Float32Array) => x.reduce((s, v) => s + v * v, 0);

// Share of a signal's energy above `hz` (a steep 4th-order highpass), 0..1.
export function shareAbove(x: Float32Array, hz = 250): number {
  // Q -3 dB is Butterworth in Web Audio's dB terms: no resonant bump to count twice.
  const h1 = biquad("highpass", hz, -3.01), h2 = biquad("highpass", hz, -3.01);
  const y = x.map((v) => h2(h1(v)));
  const e = energy(x);
  return e > 0 ? energy(y) / e : 0;
}

export const peakDb = (x: Float32Array) => 20 * Math.log10(x.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9));
