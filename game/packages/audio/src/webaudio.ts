import { footstepEcho, type AudioBackend, type PlayRequest } from "./director.js";
import { dbToGain, type Spatial } from "./spatial.js";
import { Synth, mulberry32, resolve } from "./synth.js";
import type { AmbienceDef, AudioListener, Layer, MusicDef, Point, Settings, SoundDef, SoundsData } from "./types.js";

const BUS_NAMES = ["ambience", "music", "foley", "sfx", "stinger", "ui"] as const;
type BusName = (typeof BUS_NAMES)[number];
const SFX_BUSES: BusName[] = ["ambience", "foley", "sfx", "stinger", "ui"];
const busOf = (cat: string): BusName => (cat === "stinger" || cat === "ui" || cat === "foley" ? cat : "sfx");

interface Bus {
  gain: GainNode;
  lp: BiquadFilterNode;
  base: number;
}

interface LoopNodes {
  out: GainNode;
  lp: BiquadFilterNode;
  pan: StereoPannerNode;
  srcs: AudioScheduledSourceNode[];
  timer?: ReturnType<typeof setInterval>;
}

interface MusicLayerNode {
  def: MusicDef["layers"][number];
  g: GainNode;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export function fadeAt(p: [number, number][], t: number): number {
  if (t <= p[0]![0]) return p[0]![1];
  for (let i = 1; i < p.length; i++) if (t <= p[i]![0]) return lerp(p[i - 1]![1], p[i]![1], (t - p[i - 1]![0]) / (p[i]![0] - p[i - 1]![0] || 1));
  return p[p.length - 1]![1];
}
const noteFreq = (m: number) => 440 * 2 ** ((m - 69) / 12);

export class WebAudioBackend implements AudioBackend {
  readonly ctx: AudioContext;
  readonly synth: Synth;
  private master: GainNode;
  private buses = {} as Record<BusName, Bus>;
  private voices = new Map<number, GainNode>();
  private loops = new Map<string, LoopNodes>();
  private ambience = new Map<string, { def: AmbienceDef; out: GainNode; srcs: AudioScheduledSourceNode[] }>();
  private settings: Settings = { master: 0.8, music: 1, sfx: 1, muted: false };
  private seq: { def: MusicDef; layers: MusicLayerNode[]; step: number; next: number; timer: ReturnType<typeof setInterval>; rng: () => number } | undefined;
  private tension = 0;
  private musicWanted = true;

  constructor(
    private readonly data: SoundsData,
    private readonly listener: AudioListener,
    ctx?: AudioContext,
  ) {
    this.ctx = ctx ?? new AudioContext();
    const c = this.ctx;
    this.master = c.createGain();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(c.destination);
    for (const name of BUS_NAMES) {
      const gain = c.createGain();
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 20000;
      gain.connect(lp).connect(this.master);
      this.buses[name] = { gain, lp, base: dbToGain(Number(data.buses[name] ?? 0)) };
    }
    const e = data.rooms.echo;
    const echo = new Synth(c, undefined).makeEcho(e.delay, e.feedback, e.lowpassHz, this.buses.sfx.gain, e.highpassHz);
    this.synth = new Synth(c, echo.input);
    this.applySettings();
  }

  // ---------- settings and mix ----------
  setSettings(s: Partial<Settings>): Settings {
    this.settings = { ...this.settings, ...s };
    this.applySettings();
    return { ...this.settings };
  }

  getSettings(): Settings {
    return { ...this.settings };
  }

  private busLevel(name: BusName): number {
    const scale = name === "music" ? this.settings.music : SFX_BUSES.includes(name) ? this.settings.sfx : 1;
    return this.buses[name].base * scale;
  }

  private applySettings(): void {
    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.settings.muted ? 0 : this.settings.master, now, 0.03);
    for (const name of BUS_NAMES) this.buses[name].gain.gain.setTargetAtTime(this.busLevel(name), now, 0.03);
  }

  duck(bus: string, db: number, sec: number): void {
    const b = this.buses[bus as BusName];
    if (!b) return;
    const now = this.ctx.currentTime;
    const g = b.gain.gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(this.busLevel(bus as BusName) * dbToGain(db), now, 0.05);
    g.setTargetAtTime(this.busLevel(bus as BusName), now + sec, 0.3);
  }

  setHidden(on: boolean): void {
    const h = this.data.rules.hidden;
    for (const name of h.buses) {
      const b = this.buses[name as BusName];
      if (b) b.lp.frequency.setTargetAtTime(on ? h.lowpassHz : 20000, this.ctx.currentTime, h.glideSec / 3);
    }
  }

  // ---------- one-shots ----------
  play(r: PlayRequest): void {
    const c = this.ctx;
    const vg = c.createGain();
    vg.gain.value = r.gain;
    let head: AudioNode = vg;
    const chain: AudioNode[] = [vg];
    if (r.lowpassHz) {
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = r.lowpassHz;
      head.connect(lp);
      head = lp;
      chain.push(lp);
    }
    if (r.pan) {
      const p = c.createStereoPanner();
      p.pan.value = r.pan;
      head.connect(p);
      head = p;
      chain.push(p);
    }
    head.connect(this.buses[busOf(r.def.category)].gain);
    let len: number;
    if (r.surface) len = this.playStep(vg, r);
    else len = this.synth.playRecipe(vg, r.sound, r.def, { echoSend: r.echoSend, pitchSemis: r.pitchSemis ?? 0 });
    this.voices.set(r.voice, vg);
    setTimeout(() => {
      this.voices.delete(r.voice);
      chain.forEach((n) => n.disconnect());
    }, (len + 0.6) * 1000);
  }

  // One composer for every surface: gait recipe + surface layers, gain, pitch and post filter + room echo.
  private playStep(out: AudioNode, r: PlayRequest): number {
    const F = this.data.footsteps;
    const s = F.surfaces[r.surface!] ?? F.surfaces[F.fallbackSurface]!;
    const g = r.surfaceGain ?? 1;
    const extra = (s.layers ?? []).map((l) => ({ ...l, _gainMul: g }));
    const opts: Parameters<Synth["playRecipe"]>[3] = { gain: s.gain ?? 1, pitchSemis: (s.pitchSemis ?? 0) + (r.pitchSemis ?? 0), extraLayers: extra, echoSend: footstepEcho(s.echoSend ?? 0, r.echoSend) };
    if (s.filter) opts.postFilter = s.filter;
    return this.synth.playRecipe(out, r.sound, r.def, opts);
  }

  stop(voice: number): void {
    const vg = this.voices.get(voice);
    if (!vg) return;
    vg.gain.setTargetAtTime(0, this.ctx.currentTime, 0.015);
    this.voices.delete(voice);
  }

  // ---------- loops ----------
  startLoop(key: string, sound: string, def: SoundDef, sp: Spatial): void {
    const c = this.ctx;
    const out = c.createGain();
    out.gain.value = 0;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 20000;
    const pan = c.createStereoPanner();
    out.connect(lp).connect(pan).connect(this.buses[busOf(def.category)].gain);
    const n: LoopNodes = { out, lp, pan, srcs: [] };
    if (def.voices) n.srcs = this.synth.startVoices(out, def.voices);
    if (def.layers?.length) {
      const rng = mulberry32((def.seed ?? 1) * 104729);
      const fire = () => this.synth.playRecipe(out, sound, def);
      fire();
      // A jittered interval keeps a ringing phone or a printer from sounding like a metronome.
      const every = () => Math.max(0.1, resolve(def.loop?.every ?? 1, rng));
      let wait = every();
      let acc = 0;
      n.timer = setInterval(() => {
        acc += 0.05;
        if (acc < wait) return;
        acc = 0;
        wait = every();
        fire();
      }, 50);
    }
    this.loops.set(key, n);
    this.updateLoop(key, sp);
  }

  updateLoop(key: string, sp: Spatial): void {
    const n = this.loops.get(key);
    if (!n) return;
    const now = this.ctx.currentTime;
    n.out.gain.setTargetAtTime(sp.gain, now, 0.1);
    n.pan.pan.setTargetAtTime(sp.pan, now, 0.1);
    n.lp.frequency.setTargetAtTime(sp.lowpassHz ?? 20000, now, 0.1);
  }

  stopLoop(key: string): void {
    const n = this.loops.get(key);
    if (!n) return;
    this.loops.delete(key);
    if (n.timer) clearInterval(n.timer);
    n.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
    setTimeout(() => {
      n.srcs.forEach((s) => s.stop());
      n.out.disconnect();
    }, 900);
  }

  // ---------- ambience ----------
  private startAmbience(): void {
    for (const [id, def] of Object.entries(this.data.ambience)) {
      if (typeof def === "string") continue;
      const out = this.ctx.createGain();
      out.gain.value = 0;
      out.connect(this.buses.ambience.gain);
      this.ambience.set(id, { def, out, srcs: this.synth.startVoices(out, def.voices) });
    }
  }

  private emitterGain(def: AmbienceDef, p: Point): number {
    if (def.follows && this.listener.isOn && !this.listener.isOn(def.follows)) return 0;
    const e = def.emitter;
    if (e.kind === "global") {
      const kind = this.listener.zoneKindAt?.(p);
      return (kind ? def.roomGain?.[kind] : undefined) ?? 1;
    }
    if (e.kind === "zone") return this.listener.zoneIdAt?.(p) === e.zone ? 1 : 0;
    const T = this.data.rules.spatial.unitsPerTile;
    const d = Math.hypot(p.x / T - e.at.x, p.y / T - e.at.y);
    return Math.max(0, 1 - d / e.radius) ** 1.5;
  }

  frame(p: Point | undefined): void {
    if (this.ctx.state !== "running") return;
    if (this.ambience.size === 0) this.startAmbience();
    if (!this.seq && this.musicWanted) this.startMusic();
    if (!p) return;
    for (const a of this.ambience.values()) a.out.gain.setTargetAtTime(this.emitterGain(a.def, p), this.ctx.currentTime, 0.4);
  }

  // ---------- music ----------
  setTension(t: number): void {
    this.tension = t;
  }

  music(cmd: "start" | "stop"): void {
    this.musicWanted = cmd === "start";
    if (cmd === "stop") this.stopMusic();
  }

  private startMusic(): void {
    const id = this.data.musicTrack ?? Object.keys(this.data.music)[0];
    const def = id ? this.data.music[id] : undefined;
    if (!def) return;
    const layers = def.layers.map((d) => {
      const g = this.ctx.createGain();
      g.gain.value = 0;
      g.connect(this.buses.music.gain);
      return { def: d, g };
    });
    this.seq = { def, layers, step: 0, next: this.ctx.currentTime + 0.1, timer: setInterval(() => this.musicTick(), 25), rng: mulberry32(4242) };
  }

  private stopMusic(): void {
    const m = this.seq;
    if (!m) return;
    clearInterval(m.timer);
    for (const L of m.layers) {
      L.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
      setTimeout(() => L.g.disconnect(), 1500);
    }
    this.seq = undefined;
  }

  private stepLen(): number {
    const def = this.seq!.def;
    return 60 / lerp(def.bpm[0], def.bpm[1], this.tension) / 4;
  }

  private musicTick(): void {
    const m = this.seq!;
    const now = this.ctx.currentTime;
    for (const L of m.layers) L.g.gain.setTargetAtTime(fadeAt(L.def.fade, this.tension) * (L.def.gain ?? 1), now, 0.35);
    // A suspended tab freezes currentTime; never try to catch up a backlog of steps after it resumes.
    if (m.next < now - 0.5) m.next = now + 0.05;
    while (m.next < now + 0.14) {
      this.scheduleStep(m.next);
      m.next += this.stepLen();
      m.step++;
    }
  }

  private scheduleStep(time: number): void {
    const m = this.seq!;
    const def = m.def;
    const sib = m.step % 16;
    const bar = Math.floor(m.step / 16);
    const root = def.progression[bar % def.progression.length]!;
    const degreeMidi = (deg: number, oct: number) => {
      const n = def.scale.length, o = Math.floor(deg / n), i = ((deg % n) + n) % n;
      return def.root + def.scale[i]! + 12 * (o + oct);
    };
    for (const L of m.layers) {
      if (fadeAt(L.def.fade, this.tension) < 0.01 && L.g.gain.value < 0.01) continue;
      const voice = { layers: L.def.voice as Layer[] };
      if (L.def.kind === "pad") {
        if (sib !== 0) continue;
        for (const deg of L.def.chord ?? [0])
          this.synth.playRecipe(L.g, "music", voice, { rng: m.rng, when: time, gain: L.def.velocity ?? 1, freq: noteFreq(degreeMidi(root + deg, L.def.octave ?? 0)), dur: this.stepLen() * 16 });
      } else {
        const cell = L.def.pattern?.[sib];
        if (cell === null || cell === undefined) continue;
        const hit = typeof cell === "object" ? cell : { d: cell };
        const deg = typeof hit.d === "number" ? root + hit.d : root;
        this.synth.playRecipe(L.g, "music", voice, { rng: m.rng, when: time, gain: (hit.v ?? 1) * (L.def.velocity ?? 1), freq: noteFreq(degreeMidi(L.def.drum ? 0 : deg, L.def.octave ?? 0)), dur: this.stepLen() });
      }
    }
  }

  dispose(): void {
    for (const k of [...this.loops.keys()]) this.stopLoop(k);
    this.stopMusic();
    void this.ctx.close();
  }
}
