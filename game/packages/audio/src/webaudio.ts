import { footstepEcho, type AudioBackend, type PlayRequest } from "./director.js";
import { dbToGain, occlusionFor, panFor, type Spatial } from "./spatial.js";
import { Synth, mulberry32, resolve } from "./synth.js";
import type { AmbienceDef, AmbientSource, AudioListener, Layer, MusicDef, Point, Settings, SoundDef, SoundsData } from "./types.js";

// voice: barks on their own bus over foley; self: the player's own steps, kept under the guards'.
const BUS_NAMES = ["ambience", "music", "foley", "sfx", "stinger", "ui", "voice", "self"] as const;
type BusName = (typeof BUS_NAMES)[number];
const isBus = (b: string | undefined): b is BusName => !!b && (BUS_NAMES as readonly string[]).includes(b);
const busOf = (cat: string): BusName => (cat === "bark" ? "voice" : cat === "stinger" || cat === "ui" || cat === "foley" ? cat : "sfx");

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

interface AmbienceNode {
  id: string;
  def: AmbienceDef;
  // The map source this instance belongs to (a lamp, an NPC); absent for global and zone beds.
  source?: string;
  out: GainNode;
  lp: BiquadFilterNode;
  pan: StereoPannerNode;
  srcs: AudioScheduledSourceNode[];
}

interface MusicLayerNode {
  def: MusicDef["layers"][number];
  g: GainNode;
}

interface MusicSeq {
  def: MusicDef;
  layers: MusicLayerNode[];
  step: number;
  next: number;
  timer: ReturnType<typeof setInterval>;
  rng: () => number;
  bar: number;
  prog: number[];
  phraseLeft: number;
  restUntil: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export function fadeAt(p: [number, number][], t: number): number {
  if (t <= p[0]![0]) return p[0]![1];
  for (let i = 1; i < p.length; i++) if (t <= p[i]![0]) return lerp(p[i - 1]![1], p[i]![1], (t - p[i - 1]![0]) / (p[i]![0] - p[i - 1]![0] || 1));
  return p[p.length - 1]![1];
}
const noteFreq = (m: number) => 440 * 2 ** ((m - 69) / 12);

// Distance in tiles from p to the nearest rect, and that nearest point.
export function nearestInRects(rects: { x: number; y: number; w: number; h: number }[], p: Point): { d: number; at: Point } {
  let best = { d: Infinity, at: p };
  for (const r of rects) {
    const x = Math.max(r.x, Math.min(r.x + r.w, p.x));
    const y = Math.max(r.y, Math.min(r.y + r.h, p.y));
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < best.d) best = { d, at: { x, y } };
  }
  return best;
}

// Ambience instances for this map: globals once, zone beds when a zone of that kind exists, and one loop per lamp
// or NPC that matches a template. Hosts that cannot list map sources keep the fixed point emitters.
export function ambienceInstances(data: SoundsData, listener: Pick<AudioListener, "ambientSources" | "zones" | "levelId">): { id: string; def: AmbienceDef; source?: string }[] {
  const out: { id: string; def: AmbienceDef; source?: string }[] = [];
  const sources = listener.ambientSources ? [...listener.ambientSources()] : undefined;
  const zones = listener.zones?.();
  const level = listener.levelId?.();
  const off = (level && data.levels?.[level]?.ambienceOff) || [];
  for (const [id, def] of Object.entries(data.ambience)) {
    if (typeof def === "string" || off.includes(id)) continue;
    if (def.levels && !(level && def.levels.includes(level))) continue;
    const e = def.emitter;
    if (e.kind === "global") out.push({ id, def });
    else if (e.kind === "zone") {
      if (!zones || zones.some((z) => (e.zoneKind ? z.kind === e.zoneKind : z.id === e.zone))) out.push({ id, def });
    } else if (e.kind === "point") {
      if (!sources) out.push({ id, def });
    } else if (e.kind === "light") {
      for (const s of sources ?? []) if (s.kind === "light" && s.flicker && e.flicker.includes(s.flicker)) out.push({ id: `${id}@${s.name}`, def, source: s.name });
    } else if (e.kind === "tagged") {
      for (const s of sources ?? []) if (s.kind === "npc" && s.tags?.includes(e.tag)) out.push({ id: `${id}@${s.name}`, def, source: s.name });
    }
  }
  return out;
}

export interface BackendOptions {
  // Menus: no ambience, the menu score.
  menu?: boolean;
}

export class WebAudioBackend implements AudioBackend {
  readonly ctx: AudioContext;
  readonly synth: Synth;
  private master: GainNode;
  private pauseLp: BiquadFilterNode;
  private pauseGain: GainNode;
  private buses = {} as Record<BusName, Bus>;
  private ducks = new Map<BusName, { db: number; until: number }[]>();
  private holds = new Map<BusName, number>();
  private hiddenOn = false;
  private listenOn = false;
  private mixK = 0;
  // The shared slapback, for sounds outside any zone.
  private echoIn: AudioNode;
  private voices = new Map<number, GainNode>();
  private loops = new Map<string, LoopNodes>();
  private ambience = new Map<string, AmbienceNode>();
  private reverbs = new Map<string, AudioNode>();
  private settings: Settings = { master: 0.8, music: 1, sfx: 1, muted: false, headphones: false, approachCue: false };
  private seq: MusicSeq | undefined;
  private tension = 0;
  private musicWanted = true;
  private caught = false;
  private lock: { from: number; step: number } | undefined;

  constructor(
    private readonly data: SoundsData,
    private readonly listener: AudioListener,
    ctx?: AudioContext,
    private readonly opts: BackendOptions = {},
  ) {
    this.ctx = ctx ?? new AudioContext();
    const c = this.ctx;
    this.master = c.createGain();
    this.pauseLp = c.createBiquadFilter();
    this.pauseLp.type = "lowpass";
    this.pauseLp.frequency.value = 20000;
    this.pauseGain = c.createGain();
    // Makeup gain (buses.master dB) into a limiter: the mix sat ~20 dB under a normal game's level.
    const makeup = c.createGain();
    makeup.gain.value = dbToGain(Number(data.buses.master ?? 0));
    const Lm = data.limiter ?? { thresholdDb: -10, kneeDb: 6, ratio: 4, attackSec: 0.003, releaseSec: 0.25 };
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = Lm.thresholdDb;
    comp.knee.value = Lm.kneeDb;
    comp.ratio.value = Lm.ratio;
    comp.attack.value = Lm.attackSec;
    comp.release.value = Lm.releaseSec;
    this.master.connect(this.pauseLp).connect(this.pauseGain).connect(makeup).connect(comp).connect(c.destination);
    for (const name of BUS_NAMES) {
      const gain = c.createGain();
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 20000;
      gain.connect(lp);
      // Stingers stay off the footstep band (rules.stingers.bandHz); sting.caught keeps its sub on the sfx bus.
      if (name === "stinger") {
        const hp = c.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = Math.min(300, data.rules.stingers.bandHz?.[0] ?? 300);
        lp.connect(hp).connect(this.master);
      } else lp.connect(this.master);
      const base = data.buses[name] ?? (name === "voice" ? -4 : name === "self" ? -12 : 0);
      this.buses[name] = { gain, lp, base: dbToGain(Number(base)) };
    }
    const e = data.rooms.echo;
    const echo = new Synth(c, undefined).makeEcho(e.delay, e.feedback, e.lowpassHz, this.buses.sfx.gain, e.highpassHz);
    this.echoIn = echo.input;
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
    const scale = name === "music" ? this.settings.music : this.settings.sfx;
    return this.buses[name].base * scale;
  }

  // Every gain on a bus in one place: the deepest live duck wins (a short stinger duck never cancels the longer
  // caught duck), plus a hold (caught) and the hidden cut.
  private applyBus(name: BusName, tc: number): void {
    const now = this.ctx.currentTime;
    const live = (this.ducks.get(name) ?? []).filter((d) => d.until > now);
    this.ducks.set(name, live);
    let db = Math.min(0, ...live.map((d) => d.db), this.holds.get(name) ?? 0);
    if (this.hiddenOn && this.data.rules.hidden.buses.includes(name)) db += this.data.rules.hidden.gainDb ?? 0;
    const L = this.data.listen;
    if (this.listenOn && L) db += name === "ambience" ? L.ambienceDb : name === "music" ? L.musicDb : 0;
    const TM = this.data.tensionMix;
    if (TM) db += (name === "music" ? TM.musicDb : name === "ambience" ? TM.ambienceDb : 0) * this.mixK;
    const g = this.buses[name].gain.gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(this.busLevel(name) * dbToGain(db), now, tc);
  }

  private applySettings(): void {
    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.settings.muted ? 0 : this.settings.master, now, 0.03);
    for (const name of BUS_NAMES) this.applyBus(name, 0.03);
  }

  duck(bus: string, db: number, sec: number): void {
    if (!isBus(bus)) return;
    const until = this.ctx.currentTime + sec;
    this.ducks.set(bus, [...(this.ducks.get(bus) ?? []), { db, until }]);
    this.applyBus(bus, 0.05);
    setTimeout(() => this.applyBus(bus, 0.3), sec * 1000 + 30);
  }

  listen(on: boolean): void {
    this.listenOn = on;
    const tc = (this.data.listen?.glideSec ?? 0.4) / 3;
    this.applyBus("ambience", tc);
    this.applyBus("music", tc);
  }

  setHidden(on: boolean): void {
    const h = this.data.rules.hidden;
    this.hiddenOn = on;
    for (const [name, hz] of Object.entries(h.light ?? {})) this.buses[name as BusName]?.lp.frequency.setTargetAtTime(on ? hz : 20000, this.ctx.currentTime, h.glideSec / 3);
    for (const name of h.buses) {
      const b = this.buses[name as BusName];
      if (!b) continue;
      b.lp.frequency.setTargetAtTime(on ? h.lowpassHz : 20000, this.ctx.currentTime, h.glideSec / 3);
      this.applyBus(name as BusName, h.glideSec / 3);
    }
  }

  setPaused(on: boolean): void {
    const P = this.data.pause ?? { lowpassHz: 600, gainDb: -8 };
    const now = this.ctx.currentTime;
    this.pauseLp.frequency.setTargetAtTime(on ? P.lowpassHz : 20000, now, 0.08);
    this.pauseGain.gain.setTargetAtTime(on ? dbToGain(P.gainDb) : 1, now, 0.08);
  }

  caughtMix(on: boolean): void {
    const C = this.data.caughtMix;
    this.caught = on;
    if (on) {
      this.holds.set("ambience", C?.ambienceDb ?? -10);
      this.musicWanted = false;
      this.stopMusic(C?.musicFadeSec ?? 1.5);
    } else {
      this.holds.delete("ambience");
      this.musicWanted = true;
    }
    this.applyBus("ambience", on ? 0.3 : 0.6);
  }

  // ---------- one-shots ----------
  play(r: PlayRequest): void {
    const c = this.ctx;
    const vg = c.createGain();
    vg.gain.value = r.gain;
    let head: AudioNode = vg;
    const chain: AudioNode[] = [vg];
    const add = (n: AudioNode) => {
      head.connect(n);
      head = n;
      chain.push(n);
    };
    if (r.lowpassHz) {
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = r.lowpassHz;
      add(lp);
    }
    if (r.shelfDb) {
      const sh = c.createBiquadFilter();
      sh.type = "highshelf";
      sh.frequency.value = this.data.rules.spatial.vertical?.shelfHz ?? 4000;
      sh.gain.value = r.shelfDb;
      add(sh);
    }
    const rel = r.rel;
    if (this.settings.headphones && rel && (rel.x !== 0 || rel.y !== 0)) {
      // Direction only: distance is already in the gain, so the panner never attenuates.
      const p = c.createPanner();
      p.panningModel = "HRTF";
      p.rolloffFactor = 0;
      const n = Math.hypot(rel.x, rel.y);
      // Screen up is ahead (-z), right is +x.
      p.positionX.value = rel.x / n;
      p.positionY.value = 0;
      p.positionZ.value = rel.y / n;
      add(p);
      const keep = this.data.rules.spatial.hrtfKeepPan ?? 0;
      if (keep && r.pan) {
        const sp = c.createStereoPanner();
        sp.pan.value = r.pan * keep;
        add(sp);
      }
    } else if (r.pan) {
      const p = c.createStereoPanner();
      p.pan.value = r.pan;
      add(p);
    }
    const bus = isBus(r.bus) ? r.bus : isBus(r.def.bus) ? r.def.bus : busOf(r.def.category);
    head.connect(this.buses[bus].gain);
    // The room send is taken after distance, the wall filter and the pan, so a far or walled sound's reverb is as
    // far and as muffled as the sound itself.
    const F = this.data.footsteps;
    const send = r.surface ? footstepEcho((F.surfaces[r.surface] ?? F.surfaces[F.fallbackSurface])?.echoSend ?? 0, r.echoSend) : r.echoSend;
    const echoDest = this.reverbFor(r.room) ?? this.echoIn;
    if (send > 0) {
      const sg = c.createGain();
      sg.gain.value = send;
      head.connect(sg);
      sg.connect(echoDest);
      chain.push(sg);
    }
    const when = c.currentTime + 0.01 + (r.delay ?? 0);
    let len: number;
    if (r.surface) len = this.playStep(vg, r, when);
    else {
      const o: Parameters<Synth["playRecipe"]>[3] = { when, pitchSemis: r.pitchSemis ?? 0 };
      if (r.words) Object.assign(o, { words: r.words, maxSec: r.maxSec });
      if (r.formant) o.formant = r.formant;
      if (r.rate) o.rate = r.rate;
      if (r.breath) o.breath = r.breath;
      len = this.synth.playRecipe(vg, r.sound, r.def, o);
    }
    this.voices.set(r.voice, vg);
    setTimeout(() => {
      this.voices.delete(r.voice);
      chain.forEach((n) => n.disconnect());
    }, (len + (r.delay ?? 0) + 2.5) * 1000);
  }

  // One composer for every surface: gait recipe + surface layers, gain, pitch and post filter + room echo; guard
  // boots add a heel tick so they read on small speakers.
  private playStep(out: AudioNode, r: PlayRequest, when: number): number {
    const F = this.data.footsteps;
    const s = F.surfaces[r.surface!] ?? F.surfaces[F.fallbackSurface]!;
    const g = r.surfaceGain ?? 1;
    const extra = (s.layers ?? []).map((l) => ({ ...l, _gainMul: g }));
    const opts: Parameters<Synth["playRecipe"]>[3] = { when, gain: s.gain ?? 1, pitchSemis: (s.pitchSemis ?? 0) + (r.pitchSemis ?? 0), extraLayers: extra };
    if (s.filter) opts.postFilter = s.filter;
    let len = this.synth.playRecipe(out, r.sound, r.def, opts);
    const boots = r.guard ? F.guards?.layers : undefined;
    // Played apart from the step so the carpet's lowpass cannot take the heel tick away again.
    if (boots?.length) len = Math.max(len, this.synth.playRecipe(out, "guard.boots", { layers: boots, seed: 77 }, { when, gain: g }));
    const walled = r.walled ? F.guards?.walled?.layers : undefined;
    if (walled?.length) len = Math.max(len, this.synth.playRecipe(out, "guard.walled", { layers: walled, seed: 78 }, { when, gain: g }));
    return len;
  }

  // A diffuse room per zone kind (noise under an exponential decay), instead of one slapback delay for every room.
  private reverbFor(room: string | undefined): AudioNode | undefined {
    if (!room) return undefined;
    const hit = this.reverbs.get(room);
    if (hit) return hit;
    const sec = (this.data.rooms[room] as { reverbSec?: number } | undefined)?.reverbSec;
    if (!sec) return undefined;
    const c = this.ctx;
    const len = Math.max(1, Math.floor(c.sampleRate * sec));
    const buf = c.createBuffer(2, len, c.sampleRate);
    const rng = mulberry32(room.length * 7717 + Math.round(sec * 1000));
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      // -60 dB at `sec`; the first 8 ms are left quiet so the dry hit stays in front.
      for (let i = 0; i < len; i++) d[i] = i < c.sampleRate * 0.008 ? 0 : (rng() * 2 - 1) * Math.exp((-6.9 * i) / len);
    }
    const conv = c.createConvolver();
    conv.buffer = buf;
    const hp = c.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = this.data.rooms.echo.highpassHz ?? 200;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = this.data.rooms.echo.lowpassHz;
    hp.connect(conv).connect(lp).connect(this.buses.sfx.gain);
    this.reverbs.set(room, hp);
    return hp;
  }

  stop(voice: number): void {
    const vg = this.voices.get(voice);
    if (!vg) return;
    vg.gain.cancelScheduledValues(this.ctx.currentTime);
    vg.gain.setTargetAtTime(0, this.ctx.currentTime, 0.015);
    this.voices.delete(voice);
  }

  // A flat UI cue (menus, the rewind), outside the director's spatial rules.
  playUi(id: string): void {
    const def = this.data.sounds[id];
    if (!def) return;
    const vg = this.ctx.createGain();
    vg.connect(this.buses[isBus(def.bus) ? def.bus : busOf(def.category)].gain);
    const len = this.synth.playRecipe(vg, id, def);
    setTimeout(() => vg.disconnect(), (len + 1) * 1000);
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
    out.connect(lp).connect(pan).connect(this.buses[isBus(def.bus) ? def.bus : busOf(def.category)].gain);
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
    for (const inst of ambienceInstances(this.data, this.listener)) {
      const out = this.ctx.createGain();
      out.gain.value = 0;
      const lp = this.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 20000;
      const pan = this.ctx.createStereoPanner();
      out.connect(lp).connect(pan).connect(this.buses.ambience.gain);
      const node: AmbienceNode = { id: inst.id, def: inst.def, out, lp, pan, srcs: this.synth.startVoices(out, inst.def.voices) };
      if (inst.source) node.source = inst.source;
      this.ambience.set(inst.id, node);
    }
  }

  private stopAmbience(): void {
    for (const a of this.ambience.values()) {
      a.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
      setTimeout(() => {
        a.srcs.forEach((s) => s.stop());
        a.out.disconnect();
      }, 1200);
    }
    this.ambience.clear();
  }

  // Gain and lowpass of one ambience instance heard at p (sim units): distance, the sim's damping, on state.
  emitterMix(a: Pick<AmbienceNode, "def" | "source">, p: Point, sources?: Map<string, AmbientSource>): { gain: number; lowpassHz?: number; pan?: number } {
    const def = a.def;
    if (def.follows && this.listener.isOn && !this.listener.isOn(def.follows)) return { gain: 0 };
    const e = def.emitter;
    const S = this.data.rules.spatial;
    const T = S.unitsPerTile;
    const occluded = (from: Point, gain: number) => {
      const cost = this.listener.soundCost ? this.listener.soundCost(from, p) : 0;
      const o = occlusionFor(cost, S);
      return { gain: gain * dbToGain(o.gainDb), ...(o.lowpassHz ? { lowpassHz: o.lowpassHz } : {}) };
    };
    if (e.kind === "global") {
      const kind = this.listener.zoneKindAt?.(p);
      return { gain: (kind ? def.roomGain?.[kind] : undefined) ?? 1 };
    }
    if (e.kind === "zone") {
      const match = (z: { id: string; kind: string }) => (e.zoneKind ? z.kind === e.zoneKind : z.id === e.zone);
      const zones = this.listener.zones?.();
      if (!zones) {
        const inside = e.zoneKind ? this.listener.zoneKindAt?.(p) === e.zoneKind : this.listener.zoneIdAt?.(p) === e.zone;
        return { gain: inside ? 1 : 0 };
      }
      const rects = zones.filter(match).flatMap((z) => z.rects);
      const near = nearestInRects(rects, { x: p.x / T, y: p.y / T });
      if (near.d <= 0) return { gain: 1 };
      const fade = e.fadeTiles ?? 2;
      if (near.d >= fade) return { gain: 0 };
      // Heard from the room's edge, through whatever stands between: leaks through an open door, dull through a wall.
      const ux = (near.at.x * T - p.x) / (near.d * T);
      const uy = (near.at.y * T - p.y) / (near.d * T);
      const from = { x: near.at.x * T + ux * 0.3 * T, y: near.at.y * T + uy * 0.3 * T };
      return { ...occluded(from, (1 - near.d / fade) ** 1.5), pan: panFor((from.x - p.x) / T, S) };
    }
    let at: Point;
    let radius: number;
    if (e.kind === "point") {
      at = { x: e.at.x * T, y: e.at.y * T };
      radius = e.radius;
    } else {
      const s = a.source ? sources?.get(a.source) : undefined;
      if (!s || !s.on) return { gain: 0 };
      at = { x: s.x, y: s.y };
      radius = e.radius;
    }
    const d = Math.hypot(p.x - at.x, p.y - at.y) / T;
    const g = Math.max(0, 1 - d / radius) ** 1.5;
    return g > 0 ? { ...occluded(at, g), pan: panFor((at.x - p.x) / T, S) } : { gain: 0 };
  }

  frame(p: Point | undefined): void {
    if (this.ctx.state !== "running") return;
    if (this.ambience.size === 0 && !this.opts.menu) this.startAmbience();
    if (!this.seq && this.musicWanted) this.startMusic();
    if (!p) return;
    const sources = this.listener.ambientSources ? new Map([...this.listener.ambientSources()].map((s) => [s.name, s])) : undefined;
    const now = this.ctx.currentTime;
    for (const a of this.ambience.values()) {
      const m = this.emitterMix(a, p, sources);
      a.out.gain.setTargetAtTime(m.gain, now, 0.4);
      a.lp.frequency.setTargetAtTime(m.lowpassHz ?? 20000, now, 0.4);
      a.pan.pan.setTargetAtTime(m.pan ?? 0, now, 0.4);
    }
  }

  // A new map in the same engine: ambience is rebuilt from it on the next frame.
  resetMap(): void {
    this.stopAmbience();
  }

  // ---------- music ----------
  setTension(t: number): void {
    this.tension = t;
    const TM = this.data.tensionMix;
    if (!TM) return;
    const k = Math.max(0, Math.min(1, (t - TM.from) / ((TM.full ?? 1) - TM.from || 1)));
    if (k === this.mixK || (Math.abs(k - this.mixK) < 0.03 && k > 0 && k < 1)) return;
    this.mixK = k;
    this.applyBus("music", 0.4);
    this.applyBus("ambience", 0.4);
  }

  music(cmd: "start" | "stop"): void {
    this.musicWanted = cmd === "start" && !this.caught;
    if (cmd === "stop") this.stopMusic();
  }

  private trackId(): string | undefined {
    const lv = this.opts.menu ? "menu" : this.listener.levelId?.();
    return (lv ? this.data.levels?.[lv]?.music : undefined) ?? this.data.musicTrack ?? Object.keys(this.data.music)[0];
  }

  get musicTrack(): string | undefined {
    return this.seq ? this.trackId() : undefined;
  }

  private startMusic(): void {
    const id = this.trackId();
    const def = id ? this.data.music[id] : undefined;
    if (!def) return;
    const layers = def.layers.map((d) => {
      const g = this.ctx.createGain();
      g.gain.value = 0;
      g.connect(this.buses.music.gain);
      return { def: d, g };
    });
    const now = this.ctx.currentTime;
    this.seq = { def, layers, step: 0, next: now + 0.1, timer: setInterval(() => this.musicTick(), 25), rng: mulberry32(4242 + (id?.length ?? 0)), bar: 0, prog: def.progression, phraseLeft: 0, restUntil: 0 };
  }

  private stopMusic(fadeSec = 0.45): void {
    const m = this.seq;
    if (!m) return;
    clearInterval(m.timer);
    for (const L of m.layers) {
      L.g.gain.cancelScheduledValues(this.ctx.currentTime);
      L.g.gain.setTargetAtTime(0, this.ctx.currentTime, fadeSec / 3);
      setTimeout(() => L.g.disconnect(), fadeSec * 1000 + 1500);
    }
    this.seq = undefined;
  }

  private stepLen(): number {
    const def = this.seq!.def;
    if (this.locked(this.ctx.currentTime)) return 60 / this.data.clockMusic!.bpm / 4;
    return 60 / lerp(def.bpm[0], def.bpm[1], this.tension) / 4;
  }

  // The score locks to the facility seconds until a headline clock step, then stops dead around it.
  musicLock(sec: number): void {
    const C = this.data.clockMusic;
    if (!C || sec <= 0) return;
    const now = this.ctx.currentTime;
    this.lock = { from: now, step: now + sec };
    if (this.seq) {
      // Bar one lands now, so the beat falls on the facility seconds counted from the warning.
      this.seq.next = now + 0.02;
      this.seq.step = 0;
      this.seq.restUntil = 0;
    }
  }

  private locked(t: number): boolean {
    return !!this.lock && t >= this.lock.from && t < this.lock.step - (this.data.clockMusic?.preSilenceSec ?? 0);
  }

  private deadStop(t: number): boolean {
    const C = this.data.clockMusic;
    return !!this.lock && !!C && t >= this.lock.step - C.preSilenceSec && t < this.lock.step + C.afterSec;
  }

  private layerTension(t: number): number {
    return this.locked(t) ? Math.max(this.tension, this.data.clockMusic!.minTension) : this.tension;
  }

  private musicTick(): void {
    const m = this.seq!;
    const now = this.ctx.currentTime;
    if (this.deadStop(now)) {
      for (const L of m.layers) L.g.gain.setTargetAtTime(0, now, 0.02);
      m.next = Math.max(m.next, now + 0.05);
      return;
    }
    if (this.lock && now >= this.lock.step) this.lock = undefined;
    const resting = this.calmRest(now);
    const tn = this.layerTension(now);
    for (const L of m.layers) L.g.gain.setTargetAtTime(resting ? 0 : fadeAt(L.def.fade, tn) * (L.def.gain ?? 1), now, resting ? 1.5 : 0.35);
    // A suspended tab freezes currentTime; never try to catch up a backlog of steps after it resumes.
    if (m.next < now - 0.5) m.next = now + 0.05;
    while (m.next < now + 0.14) {
      this.scheduleStep(m.next);
      m.next += this.stepLen();
      m.step++;
    }
  }

  // Calm music comes in phrases with long silences between them; any tension cancels the rest at once.
  private calmRest(time: number): boolean {
    const m = this.seq!;
    const C = m.def.calm;
    if (!C || this.tension >= C.below || this.locked(time)) {
      m.restUntil = 0;
      return false;
    }
    return time < m.restUntil;
  }

  private scheduleStep(time: number): void {
    const m = this.seq!;
    const def = m.def;
    const sib = m.step % 16;
    const C = def.calm;
    const calm = C && this.tension < C.below && !this.locked(time);
    if (sib === 0) {
      if (calm) {
        if (time < m.restUntil) return;
        if (m.phraseLeft <= 0) {
          if (m.restUntil > 0 || m.bar > 0) {
            m.restUntil = time + resolve(C.restSec, m.rng);
            m.phraseLeft = Math.round(resolve(C.phraseBars, m.rng));
            m.prog = C.progressions?.length ? C.progressions[Math.floor(m.rng() * C.progressions.length) % C.progressions.length]! : def.progression;
            m.bar = 0;
            return;
          }
          m.phraseLeft = Math.round(resolve(C.phraseBars, m.rng));
        }
        m.phraseLeft--;
      }
      m.bar++;
    } else if (calm && time < m.restUntil) return;
    const root = m.prog[Math.max(0, m.bar - 1) % m.prog.length]!;
    const degreeMidi = (deg: number, oct: number) => {
      const n = def.scale.length, o = Math.floor(deg / n), i = ((deg % n) + n) % n;
      return def.root + def.scale[i]! + 12 * (o + oct);
    };
    const tn = this.layerTension(time);
    for (const L of m.layers) {
      if (fadeAt(L.def.fade, tn) < 0.01 && L.g.gain.value < 0.01) continue;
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

