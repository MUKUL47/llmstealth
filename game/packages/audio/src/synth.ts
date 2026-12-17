import type { Layer, Range, SoundDef } from "./types.js";

// Web Audio port of the recipe player in content/audio/preview.html; both must keep sounding the same.

export const resolve = (v: unknown, rng: () => number): number =>
  Array.isArray(v) ? (v[0] as number) + ((v[1] as number) - (v[0] as number)) * rng() : (v as number);

export function mulberry32(a: number): () => number {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Formant pairs (F1, F2 in Hz) of a few open and closed vowels; a murmur picks one per syllable.
const VOWELS: [number, number][] = [[730, 1090], [530, 1840], [300, 2200], [570, 840], [320, 900], [500, 1500], [650, 1700]];

interface FilterSpec {
  type: BiquadFilterType;
  freq: Range;
  freqEnd?: Range;
  q?: Range;
  // Shelf and peaking filters only.
  gain?: Range;
}

export interface RecipeOpts {
  when?: number;
  gain?: number;
  pitchSemis?: number;
  extraLayers?: Layer[];
  postFilter?: { type: BiquadFilterType; freq: number };
  echoSend?: number;
  pan?: number;
  freq?: number;
  dur?: number;
  rng?: () => number;
  // Murmur fitted to a line: syllables = words, cut at maxSec; formant and rate give each NPC its own voice.
  words?: number;
  maxSec?: number;
  formant?: number;
  rate?: number;
  breath?: number;
  // Reverb send target for this play (a room's convolver); falls back to the shared echo.
  echoDest?: AudioNode;
}

interface LayerOpts {
  gain: number;
  pitchMul: number;
  freq?: number | undefined;
  dur?: number | undefined;
  pan?: number | undefined;
  words?: number | undefined;
  maxSec?: number | undefined;
  formant?: number | undefined;
  rate?: number | undefined;
  breath?: number | undefined;
}

export class Synth {
  private noise = new Map<string, AudioBuffer>();
  private plays = new Map<string, number>();

  constructor(
    readonly ctx: AudioContext,
    private readonly echoIn: AudioNode | undefined,
  ) {}

  noiseBuffer(kind: string): AudioBuffer {
    const hit = this.noise.get(kind);
    if (hit) return hit;
    const ctx = this.ctx;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let s = 1234567;
    const white = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = white();
      if (kind === "white") d[i] = w;
      else if (kind === "pink") {
        // Paul Kellet's pink filter.
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      } else {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      }
    }
    this.noise.set(kind, buf);
    return buf;
  }

  private ramp(param: AudioParam, curve: unknown, from: number, to: number, t0: number, t1: number): void {
    param.setValueAtTime(from, t0);
    if (curve === "lin" || from <= 0 || to <= 0) param.linearRampToValueAtTime(to, t1);
    else param.exponentialRampToValueAtTime(to, t1);
  }

  chainFilters(node: AudioNode, filters: unknown, at: number, end?: number, rng: () => number = Math.random): AudioNode {
    const list = filters === undefined ? [] : ([] as FilterSpec[]).concat(filters as FilterSpec | FilterSpec[]);
    for (const f of list) {
      const bq = this.ctx.createBiquadFilter();
      bq.type = f.type;
      const f0 = resolve(f.freq, rng);
      bq.Q.setValueAtTime(resolve(f.q ?? 0.7, rng), at);
      if (f.gain !== undefined) bq.gain.setValueAtTime(resolve(f.gain, rng), at);
      if (f.freqEnd !== undefined && end !== undefined) this.ramp(bq.frequency, "exp", f0, resolve(f.freqEnd, rng), at, end);
      else bq.frequency.setValueAtTime(f0, at);
      node.connect(bq);
      node = bq;
    }
    return node;
  }

  // Speech-like but wordless: a buzz plus breath per syllable through two vowel formants, under a lowpass so no
  // syllable ever resolves into a word. Pitch follows o.pitchMul, so each guard's voice sits at its own height.
  private playMurmur(out: AudioNode, l: Layer, at: number, rng: () => number, o: LayerOpts): number {
    const ctx = this.ctx;
    const n = o.words ? Math.max(1, Math.min(24, o.words)) : Math.max(1, Math.round(resolve(l.syllables ?? 3, rng)));
    const stopAt = o.maxSec ? at + o.maxSec : Infinity;
    const fShift = o.formant ?? 1;
    const rate = o.rate ?? 1;
    const f0 = resolve(l.pitch ?? 120, rng) * o.pitchMul;
    const contour = resolve(l.contour ?? 1, rng);
    const breath = Math.min(1, Math.max(0, resolve(l.breath ?? 0.3, rng) + (o.breath ?? 0)));
    const peak = Math.max(0.0001, resolve(l.gain ?? 0.1, rng) * o.gain);
    const vowels = (l.vowels as [number, number][] | undefined) ?? VOWELS;
    const post = ctx.createBiquadFilter();
    post.type = "lowpass";
    post.frequency.value = resolve(l.lowpassHz ?? 2400, rng);
    let tail: AudioNode = post;
    // A radio voice: the handset cuts the low end as well as the top.
    if (l.highpassHz !== undefined) {
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = resolve(l.highpassHz, rng);
      post.connect(hp);
      tail = hp;
    }
    const pan = (l.pan !== undefined ? resolve(l.pan, rng) : 0) + (o.pan ?? 0);
    if (pan !== 0) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      tail.connect(p);
      tail = p;
    }
    tail.connect(out);
    let t = at;
    let end = at;
    for (let i = 0; i < n && t < stopAt - 0.05; i++) {
      const len = resolve(l.syllable ?? [0.08, 0.14], rng) / rate;
      const [F1, F2] = vowels[Math.floor(rng() * vowels.length) % vowels.length]!.map((f) => f * fShift) as [number, number];
      const pitch = f0 * contour ** (n > 1 ? i / (n - 1) : 1) * (0.97 + rng() * 0.06);
      const stress = 0.7 + rng() * 0.3;
      const amp = ctx.createGain();
      const g = amp.gain;
      const a = Math.min(0.02, len / 3), r = Math.min(0.04, len / 2);
      g.setValueAtTime(0, t);
      g.linearRampToValueAtTime(peak * stress, t + a);
      g.setValueAtTime(peak * stress, t + len - r);
      g.linearRampToValueAtTime(0, t + len);
      amp.connect(post);
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(pitch, t);
      osc.frequency.linearRampToValueAtTime(pitch * 0.96, t + len);
      const og = ctx.createGain();
      og.gain.value = 1 - breath;
      const nz = ctx.createBufferSource();
      nz.buffer = this.noiseBuffer("pink");
      nz.loop = true;
      const ng = ctx.createGain();
      ng.gain.value = breath * 3;
      osc.connect(og);
      nz.connect(ng);
      for (const [f, q, w] of [[F1, 6, 1], [F2, 8, 0.45]] as const) {
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = f * (0.95 + rng() * 0.1);
        bp.Q.value = q;
        const bw = ctx.createGain();
        bw.gain.value = w;
        og.connect(bp);
        ng.connect(bp);
        bp.connect(bw).connect(amp);
      }
      osc.start(t);
      osc.stop(t + len + 0.02);
      nz.start(t, rng() * 1.5);
      nz.stop(t + len + 0.02);
      end = t + len;
      // A fitted line breathes between words, so it reads as a sentence and not a buzz.
      t = end + resolve(l.gap ?? [0.02, 0.05], rng) / rate + (o.words && rng() < 0.18 ? 0.12 : 0);
    }
    setTimeout(() => tail.disconnect(), (end - ctx.currentTime + 0.3) * 1000);
    return end;
  }

  private playLayer(out: AudioNode, l: Layer, at: number, rng: () => number, o: LayerOpts): number {
    if (l.type === "murmur") return this.playMurmur(out, l, at, rng, o);
    const ctx = this.ctx;
    const env = { a: 0.005, d: 0.1, s: 0, hold: 0, r: 0.02, ...(l.env as object) } as Record<string, unknown>;
    const a = resolve(env.a, rng), d = resolve(env.d, rng), s = resolve(env.s, rng), r = resolve(env.r, rng);
    const hold = env.hold === "dur" ? Math.max(0, (o.dur ?? 0) - a - d - r) : resolve(env.hold, rng);
    const end = at + a + d + hold + r;
    const peak = Math.max(0.0001, resolve(l.gain ?? 1, rng) * o.gain);
    const amp = ctx.createGain();
    const g = amp.gain;
    g.setValueAtTime(0, at);
    g.linearRampToValueAtTime(peak, at + a);
    const sus = Math.max(0.0001, peak * s);
    if (d > 0) g.exponentialRampToValueAtTime(sus, at + a + d);
    g.setValueAtTime(sus, at + a + d + hold);
    g.linearRampToValueAtTime(0, end);
    let src: AudioScheduledSourceNode;
    if (l.type === "osc") {
      const osc = ctx.createOscillator();
      osc.type = l.wave as OscillatorType;
      const f0 = (l.freq === "note" ? o.freq ?? 440 : resolve(l.freq, rng)) * o.pitchMul;
      if (l.freqEnd !== undefined) this.ramp(osc.frequency, l.curve, f0, resolve(l.freqEnd, rng) * o.pitchMul, at, end);
      else osc.frequency.setValueAtTime(f0, at);
      if (l.detune !== undefined) osc.detune.setValueAtTime(resolve(l.detune, rng), at);
      const fm = l.fm as { ratio: Range; depth: Range } | undefined;
      if (fm) {
        const mod = ctx.createOscillator(), mg = ctx.createGain();
        mod.frequency.setValueAtTime(f0 * resolve(fm.ratio, rng), at);
        mg.gain.setValueAtTime(resolve(fm.depth, rng), at);
        mod.connect(mg).connect(osc.frequency);
        mod.start(at);
        mod.stop(end + 0.05);
      }
      src = osc;
    } else {
      const b = ctx.createBufferSource();
      b.buffer = this.noiseBuffer(l.noise as string);
      b.loop = true;
      src = b;
    }
    let node = this.chainFilters(src, l.filter, at, end, rng);
    node.connect(amp);
    node = amp;
    const amSpec = l.am as { rate: Range; depth: Range } | undefined;
    if (amSpec) {
      const depth = resolve(amSpec.depth, rng), lfo = ctx.createOscillator(), lg = ctx.createGain(), am = ctx.createGain();
      lfo.frequency.setValueAtTime(resolve(amSpec.rate, rng), at);
      lg.gain.setValueAtTime(depth / 2, at);
      am.gain.setValueAtTime(1 - depth / 2, at);
      lfo.connect(lg).connect(am.gain);
      node.connect(am);
      node = am;
      lfo.start(at);
      lfo.stop(end + 0.05);
    }
    const pan = (l.pan !== undefined ? resolve(l.pan, rng) : 0) + (o.pan ?? 0);
    if (pan !== 0) {
      const p = ctx.createStereoPanner();
      p.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), at);
      node.connect(p);
      node = p;
    }
    node.connect(out);
    if (src instanceof AudioBufferSourceNode) src.start(at, rng() * 1.5);
    else src.start(at);
    src.stop(end + 0.05);
    return end;
  }

  makeEcho(delay: number, feedback: number, lowpassHz: number, out: AudioNode, highpassHz = 150): { input: AudioNode; nodes: AudioNode[] } {
    const ctx = this.ctx;
    const input = ctx.createGain();
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = highpassHz;
    const d = ctx.createDelay(2);
    d.delayTime.value = delay;
    const fb = ctx.createGain();
    fb.gain.value = feedback;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = lowpassHz;
    input.connect(hp).connect(d);
    d.connect(lp).connect(fb).connect(d);
    lp.connect(out);
    return { input, nodes: [input, hp, d, fb, lp] };
  }

  // Returns the length in seconds from `when`.
  playRecipe(out: AudioNode, id: string, recipe: Pick<SoundDef, "layers" | "seed" | "gain" | "pitchSemis" | "fx">, opts: RecipeOpts = {}): number {
    const ctx = this.ctx;
    const idx = (this.plays.get(id) ?? 0) + 1;
    this.plays.set(id, idx);
    const rng = opts.rng ?? mulberry32((recipe.seed ?? 1) * 7919 + idx);
    const t0 = opts.when ?? ctx.currentTime + 0.01;
    const o: LayerOpts = {
      gain: (opts.gain ?? 1) * resolve(recipe.gain ?? 1, rng),
      pitchMul: 2 ** ((resolve(recipe.pitchSemis ?? 0, rng) + (opts.pitchSemis ?? 0)) / 12),
      freq: opts.freq,
      dur: opts.dur,
      pan: opts.pan,
      words: opts.words,
      maxSec: opts.maxSec,
      formant: opts.formant,
      rate: opts.rate,
      breath: opts.breath,
    };
    let dest: AudioNode = out;
    const temp: AudioNode[] = [];
    if (opts.postFilter) {
      const bq = ctx.createBiquadFilter();
      bq.type = opts.postFilter.type;
      bq.frequency.value = opts.postFilter.freq;
      bq.connect(out);
      dest = bq;
      temp.push(bq);
    }
    const fx = recipe.fx?.echo;
    if (fx) {
      const chain = this.makeEcho(fx.delay, fx.feedback, fx.lowpassHz, out);
      const send = ctx.createGain();
      send.gain.value = fx.send;
      send.connect(chain.input);
      const split = ctx.createGain();
      split.connect(dest);
      split.connect(send);
      dest = split;
      temp.push(send, split, ...chain.nodes);
    } else if (opts.echoSend && (opts.echoDest ?? this.echoIn)) {
      const send = ctx.createGain();
      send.gain.value = opts.echoSend;
      send.connect((opts.echoDest ?? this.echoIn)!);
      const split = ctx.createGain();
      split.connect(dest);
      split.connect(send);
      dest = split;
      temp.push(send, split);
    }
    let end = t0;
    for (const l of (recipe.layers ?? []).concat(opts.extraLayers ?? [])) {
      const rep = l.repeat as { count: Range; interval: Range; decay?: Range } | undefined;
      const reps = rep ? Math.round(resolve(rep.count, rng)) : 1;
      let at = t0 + resolve(l.delay ?? 0, rng);
      for (let i = 0; i < reps; i++) {
        const decay = rep?.decay === undefined ? 1 : resolve(rep.decay, rng) ** i;
        end = Math.max(end, this.playLayer(dest, l, at, rng, { ...o, gain: o.gain * decay * ((l._gainMul as number | undefined) ?? 1) }));
        if (rep) at += resolve(rep.interval, rng);
      }
    }
    if (temp.length) {
      const tail = (fx?.tailSec ?? 0) + 0.5;
      setTimeout(() => temp.forEach((n) => n.disconnect()), (end - ctx.currentTime + tail) * 1000);
    }
    return end - t0;
  }

  // Continuous voices (ambience and loop sounds): sources that run until stopped, with optional gain LFOs.
  startVoices(out: AudioNode, voices: Layer[]): AudioScheduledSourceNode[] {
    const ctx = this.ctx;
    const srcs: AudioScheduledSourceNode[] = [];
    for (const v of voices) {
      let src: AudioScheduledSourceNode;
      if (v.type === "osc") {
        const osc = ctx.createOscillator();
        osc.type = v.wave as OscillatorType;
        osc.frequency.value = v.freq as number;
        src = osc;
      } else {
        const b = ctx.createBufferSource();
        b.buffer = this.noiseBuffer(v.noise as string);
        b.loop = true;
        src = b;
      }
      let node = this.chainFilters(src, v.filter, ctx.currentTime);
      for (const lf of (v.lfo ?? []) as { rate: number; depth: number; wave?: OscillatorType }[]) {
        const lfo = ctx.createOscillator();
        lfo.type = lf.wave ?? "sine";
        lfo.frequency.value = lf.rate;
        const lg = ctx.createGain(), am = ctx.createGain();
        lg.gain.value = lf.depth / 2;
        am.gain.value = 1 - lf.depth / 2;
        lfo.connect(lg).connect(am.gain);
        node.connect(am);
        node = am;
        lfo.start();
        srcs.push(lfo);
      }
      const g = ctx.createGain();
      g.gain.value = v.gain as number;
      node.connect(g).connect(out);
      if (src instanceof AudioBufferSourceNode) src.start(0, Math.random() * 1.5);
      else src.start();
      srcs.push(src);
    }
    return srcs;
  }
}
