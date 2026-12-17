import { matches, pickRule, resolveKey } from "./mapping.js";
import { FLAT, dbToGain, reachRadii, spatialize, wallCost, type Spatial } from "./spatial.js";
import type { AudioListener, Category, ClockMark, Gait, GuardSteps, Point, Rule, SoundDef, SoundsData, Stage, VoiceProfile } from "./types.js";
import { VoiceGate, recipeLength } from "./voices.js";
import { mulberry32 } from "./synth.js";

export interface PlayRequest {
  voice: number;
  sound: string;
  def: SoundDef;
  gain: number;
  pan: number;
  lowpassHz?: number;
  shelfDb?: number;
  // Offset from the player in tiles, for HRTF panning.
  rel?: Point;
  echoSend: number;
  // Zone kind the sound is in: picks the room reverb.
  room?: string;
  surface?: string;
  surfaceGain?: number;
  // Added to the recipe's own pitch: a guard's voice height, or the heavier, lower guard boots.
  pitchSemis?: number;
  // Mix bus override (the player's own steps sit on "self").
  bus?: string;
  // Seconds from now.
  delay?: number;
  // Guard boots get the presence layers of footsteps.guards.
  guard?: boolean;
  // A guard step heard through a wall: it also gets footsteps.guards.walled.layers.
  walled?: boolean;
  // Murmur fitted to the bubble line: one syllable per word, at most maxSec long.
  words?: number;
  maxSec?: number;
  formant?: number;
  rate?: number;
  breath?: number;
}

// The owner heard every stairwell step twice: a step through the echo bus repeats as a second step, so a step's
// total echo send (room + surface) never goes above this.
export const FOOTSTEP_ECHO_MAX = 0.08;
export const footstepEcho = (...sends: number[]): number => Math.min(FOOTSTEP_ECHO_MAX, sends.reduce((a, b) => a + b, 0));

// A positional sound as it was played, for drawing "sound you can see" rings and edge pings.
export interface HeardCue {
  sound: string;
  category: Category;
  x: number;
  y: number;
  // How far the sound carries for the ear, in tiles.
  reachTiles: number;
  // How far NPCs hear it, in tiles, from the event's gameplay radius; 0 when no NPC can hear it. Rings use this, so
  // a ring never promises a noise that the sim did not make.
  hearTiles: number;
  // The same reach cut by walls and doors: tiles per direction, REACH_RAYS of them, east first then clockwise on
  // screen. Set only when the host can measure damping and hearTiles > 0.
  reachRadii?: number[];
  muffled: boolean;
  entity?: number;
  actor?: number;
  // The event's `source` (footstep.walk, coin, ...), else the event type.
  source: string;
}

// A sound caption for a non-speech sound someone else made ("[door opens]"); speech stays with the bubbles.
export interface SoundCaption {
  text: string;
  sound: string;
  // Sim units; absent for a flat cue.
  x?: number;
  y?: number;
  entity?: number;
}

// A bark from an event other than a state change or chatter (those carry the story's own lines): the host shows it
// as a bubble, so every murmur heard has its text.
export interface BarkCue {
  text: string;
  sound: string;
  entity: number;
  event: string;
}

export const REACH_RAYS = 32;

const CALM_STAGES = new Set(["unaware", "curious"]);
const HUNTING = new Set(["investigate", "search", "chase", "detain"]);

const GAITS: Gait[] = ["sneak", "walk", "run"];
// Fallback voice height per entity when the content has no voice profiles.
export const voiceSemis = (entity: number): number => (((Math.imul(entity + 1, 2654435761) >>> 0) % 7) - 3);

// What the director asks of an output. WebAudioBackend is the real one; tests record the calls.
export interface AudioBackend {
  play(r: PlayRequest): void;
  stop(voice: number): void;
  startLoop(key: string, sound: string, def: SoundDef, sp: Spatial): void;
  updateLoop(key: string, sp: Spatial): void;
  stopLoop(key: string): void;
  duck(bus: string, db: number, sec: number): void;
  setHidden(on: boolean): void;
  setTension(t: number): void;
  music(cmd: "start" | "stop"): void;
  frame(listener: Point | undefined): void;
  // Caught: music fades out and the ambience is held down until the next run.
  caughtMix?(on: boolean): void;
  setPaused?(on: boolean): void;
  // The listen stance: the room dips (the guards' own sounds are raised by the director).
  listen?(on: boolean): void;
  // Lock the score to the facility seconds for sec, then stop it dead around the clock step.
  musicLock?(sec: number): void;
}

export interface AudioEvent {
  type: string;
  payload: unknown;
}

const STAGE_RANK: Record<Stage, number> = { curious: 1, suspicious: 2, alerting: 3, spotted: 4, caught: 5 };
const SIM_HZ = 20;
const GUARD_ROLES = new Set(["guard", "captain"]);
// A facility-time jump larger than this (a checkpoint, a fast-forward) passes clock marks without playing them.
const MAX_MARK_JUMP_SEC = 6;
export const hms = (t: string): number => {
  const [h = 0, m = 0, s = 0] = t.split(":").map(Number);
  return h * 3600 + m * 60 + s;
};
const CATEGORY_PRIORITY: Record<string, number> = { foley: 3, sfx: 5, bark: 6, ui: 7, stinger: 8 };

interface Walker {
  x: number;
  y: number;
  t: number;
  stride: number;
  // Set once the sim emits this NPC's own footstep noise: then the movement-driven steps stop, or each step plays twice.
  simDriven: boolean;
  // Clock time of the last movement, for idle sounds.
  movedAt: number;
}

interface LoopState {
  sound: string;
  entity?: number;
  point?: Point;
  muffled: boolean;
  maxTiles?: number;
  volume?: number;
}

export type Outcome = "played" | "cooldown" | "busy" | "stinger-gated" | "no-rule" | "no-sound" | "silent";

export class AudioDirector {
  readonly gate: VoiceGate;
  private stageUntil = new Map<Stage, number>();
  private lastStinger = -Infinity;
  private lastStingerByStage = new Map<Stage, number>();
  private alarm = "calm";
  private caught = false;
  private musicStopped = false;
  private loops = new Map<string, LoopState>();
  private tensionNow = 0;
  private walkers = new Map<number, Walker>();
  private knownNpcs = new Set<number>();
  private hidden = false;
  private lastHeartbeat = -Infinity;
  private lastPlayed = new Map<string, { at: number; end: number; voice: number }>();
  private captionAt = new Map<string, number>();
  private idleAt = new Map<number, number>();
  private crouch: { x: number; y: number; acc: number } | undefined;
  private paused = false;
  private rng = mulberry32(9157);
  // Last detection stage per observer, from `stage` events: a startle is for a guard that was calm.
  private npcStage = new Map<number, string>();
  private barkAt = new Map<number, { at: number; sound: string; prio: number; voice: number }>();
  // When each observer last left unaware/curious, for the startle window.
  private leftCalmAt = new Map<number, number>();
  // Behaviour state per NPC (patrol, investigate, chase...), for the relief note.
  private npcBehav = new Map<number, string>();
  private lastSting: { rank: number; voice: number; end: number } | undefined;
  private variantLast = new Map<string, string>();
  private still: { x: number; y: number; since: number } | undefined;
  private listening = false;
  private approachOn = false;
  private approachAt = -Infinity;
  private approachSeen = new Map<number, { d: number; t: number; closing: number }>();
  // Clock step ids fired this run, and the roll calls among them.
  private stepsSeen = new Set<string>();
  private rollNo = 0;
  private lastFacility: number | undefined;
  private captionHoldUntil = -Infinity;
  private habitAt = new Map<number, number>();
  private scatterAt = new Map<number, number>();
  onBark: ((b: BarkCue) => void) | undefined;
  onCue: ((c: HeardCue) => void) | undefined;
  onCaption: ((c: SoundCaption) => void) | undefined;

  constructor(
    readonly data: SoundsData,
    private readonly backend: AudioBackend,
    private readonly listener: AudioListener,
    private readonly clock: () => number,
  ) {
    this.gate = new VoiceGate(data.rules.voices?.max ?? 24);
  }

  get tension(): number {
    return this.tensionNow;
  }

  // Target music tension: highest held detection stage, the facility alarm, or caught.
  targetTension(now = this.clock()): number {
    const T = this.data.tension;
    if (this.caught) return T.caught;
    let t = T.alarm?.[this.alarm] ?? 0;
    for (const [stage, until] of this.stageUntil) if (now < until) t = Math.max(t, T.byStage[stage] ?? 0);
    return t;
  }

  private heldRank(now: number): number {
    let r = 0;
    for (const [stage, until] of this.stageUntil) if (now < until) r = Math.max(r, STAGE_RANK[stage]);
    return r;
  }

  handle(e: AudioEvent): Outcome {
    const now = this.clock();
    const p = (e.payload ?? {}) as Record<string, unknown>;
    const who = typeof p.observer === "number" ? p.observer : typeof p.npc === "number" ? p.npc : undefined;
    const before = e.type === "stage" ? String(p.from) : who === undefined ? "unaware" : (this.npcStage.get(who) ?? "unaware");
    const startleWin = this.data.rules.barks?.startleWindowSec ?? 0;
    const calm = who === undefined || CALM_STAGES.has(before) || now - (this.leftCalmAt.get(who) ?? -Infinity) <= startleWin;
    if (e.type === "stage" && typeof who === "number" && typeof p.to === "string") {
      if (CALM_STAGES.has(String(p.from)) && !CALM_STAGES.has(p.to)) this.leftCalmAt.set(who, now);
      this.npcStage.set(who, p.to);
    }
    if (e.type === "state" && typeof p.npc === "number" && typeof p.to === "string") this.npcBehav.set(p.npc, p.to);
    const allCalm = ![...this.npcBehav.values()].some((st) => HUNTING.has(st)) && ![...this.npcStage.values()].some((st) => !CALM_STAGES.has(st));
    if (e.type === "clock_step" && typeof p.step === "string") {
      this.stepsSeen.add(p.step);
      if (p.step === "roll") this.rollNo++;
    }
    const nearestOf = () => {
      const g = typeof p.npc === "number" ? this.nearestGuard() : undefined;
      return g === undefined ? undefined : g === p.npc;
    };
    const ctx = {
      playerId: this.listener.playerId?.(),
      assetOf: this.listener.assetOf?.bind(this.listener),
      hidden: this.hidden,
      calm,
      allCalm,
      roll: this.rollNo,
      recent: (sounds: string[], sec: number) => sounds.some((s) => now - (this.lastPlayed.get(s)?.at ?? -Infinity) < sec),
      get nearestGuard() {
        return nearestOf();
      },
    };

    this.learnNpcs(p, ctx.playerId);
    if (e.type === "hid" && p.actor === ctx.playerId) this.hidden = true;
    if (e.type === "unhid" && p.actor === ctx.playerId) this.hidden = false;
    const npcStep = this.npcFootstep(e.type, p, ctx.playerId);
    if (npcStep) return npcStep;
    // One caught cue per run: a second guard's catch, or the failed cue right behind it, played on top of it.
    if (this.caught && e.type === "caught") return "silent";
    if (e.type === "caught") this.cancelPendingBark(typeof p.npc === "number" ? p.npc : typeof p.observer === "number" ? p.observer : undefined, now);
    if (this.caught && e.type === "mission_failed") {
      this.musicStopped = true;
      this.backend.music("stop");
      return "silent";
    }

    for (const d of this.data.rules.duck) if (d.on === e.type && matches(d.when, p, ctx)) this.backend.duck(d.bus, d.db, d.sec);
    if (e.type === "alarm_level" && typeof p.level === "string") this.alarm = p.level;

    let rule = pickRule(this.data.events[e.type], p, ctx);
    if (!rule) return "no-rule";
    if (rule.playField) {
      const id = p[rule.playField];
      rule = typeof id === "string" && this.data.sounds[id] ? { ...rule, play: id } : { ...rule, play: undefined };
    }

    if (rule.mix) this.backend.setHidden(rule.mix === "hidden.on");
    if (rule.musicLock && typeof p.inTicks === "number") this.backend.musicLock?.(p.inTicks / SIM_HZ);
    if (rule.stop) {
      const key = resolveKey(rule.stop, p);
      if (this.loops.delete(key)) this.backend.stopLoop(key);
    }
    if (rule.loop) this.startLoop(rule, p);
    if (rule.music === "caught") this.onCaught(now);
    if (rule.music === "stop" || rule.music === "won" || rule.music === "failed") {
      this.musicStopped = true;
      this.backend.music("stop");
    }
    if (rule.ring) return this.ringOnly(p, e.type);
    // A rule that waits for a sound to end (a call behind the roll-call net tone) holds its extra cues back as well.
    const afterWait = rule.after ? Math.max(0, (this.lastPlayed.get(rule.after)?.end ?? 0) - now - (rule.delay ?? 0)) : 0;
    for (const a of rule.also ?? []) if ((a.play || a.variants?.length) && pickRule([a], p, ctx)) this.playCue(afterWait ? { ...a, delay: (a.delay ?? 0) + afterWait } : a, p, now, e.type);

    let gated = false;
    if (rule.stage) gated = !this.stingerAllowed(rule.stage, now);
    // A guard eyeing a thrown coin or another NPC is not a threat to the player, so it does not raise the music.
    const atPlayer = p.target === undefined || ctx.playerId === undefined || p.target === ctx.playerId;
    if (rule.stage && atPlayer) this.holdStage(rule.stage, now);
    if (!rule.play && !rule.variants?.length) return "silent";
    if (gated) return "stinger-gated";
    if (rule.unlessRecent && rule.unlessRecent.sounds.some((s) => now - (this.lastPlayed.get(s)?.at ?? -Infinity) < rule.unlessRecent!.sec)) return "silent";
    return this.playCue(rule, p, now, e.type);
  }

  private onCaught(now: number): void {
    this.caught = true;
    // A spot stinger still ringing when the catch lands would clash with it: only the caught cue is heard.
    const spot = this.lastPlayed.get("sting.spotted");
    if (spot && now - spot.at < (this.data.spotCaughtMergeSec ?? 0.8)) this.backend.stop(spot.voice);
    this.backend.caughtMix?.(true);
    const C = this.data.caughtMix;
    if (C?.drone && this.data.sounds[C.drone]) this.playCue({ play: C.drone, at: "none", delay: C.droneDelaySec ?? 1.5 }, {}, now);
  }

  private stingerAllowed(stage: Stage, now: number): boolean {
    const R = this.data.rules.stingers;
    if (stage === "caught") return true;
    const same = this.lastStingerByStage.get(stage);
    if (R.neverGate?.includes(stage)) return same === undefined || now - same >= (R.dedupeSec ?? 0.25);
    const rank = STAGE_RANK[stage];
    if (R.highestOnly && rank < this.heldRank(now)) return false;
    // Each step up the ladder is heard: the gap only holds back a repeat or a step down.
    const higher = this.lastSting !== undefined && rank > this.lastSting.rank;
    if (!higher && now - this.lastStinger < R.minGapSec) return false;
    if (same !== undefined && now - same < R.noRepeatSameStageSec) return false;
    return true;
  }

  private holdStage(stage: Stage, now: number): void {
    if (stage === "caught") {
      this.caught = true;
      return;
    }
    const until = now + (this.data.tension.holdSec[stage] ?? 6);
    this.stageUntil.set(stage, Math.max(this.stageUntil.get(stage) ?? 0, until));
  }

  // The living guard nearest the player, other than the ones named (a downed guard's own radio).
  nearestGuard(except: Set<unknown> = new Set()): number | undefined {
    const me = this.listener.player();
    if (!me || !this.listener.npcs || !this.listener.positionOf) return undefined;
    let best: number | undefined;
    let bd = Infinity;
    for (const id of this.listener.npcs()) {
      if (except.has(id)) continue;
      const role = this.listener.npcRole ? this.listener.npcRole(id) : "guard";
      if (!role || !GUARD_ROLES.has(role)) continue;
      const pos = this.listener.positionOf(id);
      if (!pos) continue;
      const d = Math.hypot(pos.x - me.x, pos.y - me.y);
      if (d < bd) {
        bd = d;
        best = id;
      }
    }
    return best;
  }

  private cancelPendingBark(guard: number | undefined, now: number): void {
    if (guard === undefined) return;
    const b = this.barkAt.get(guard);
    if (!b || b.at <= now) return;
    this.backend.stop(b.voice);
    this.barkAt.delete(guard);
  }

  private namedPos(name: string): Point | undefined {
    const ent = this.listener.entityNamed?.(name);
    return ent === undefined ? undefined : this.listener.positionOf?.(ent);
  }

  private positionFor(rule: Rule, p: Record<string, unknown>): Point | undefined {
    if (rule.at === "none") return undefined;
    if (rule.at === "nearestGuard") {
      const g = this.nearestGuard(new Set([p.npc, p.missing]));
      return g === undefined ? undefined : this.listener.positionOf?.(g);
    }
    if (rule.atName) {
      const ent = this.listener.entityNamed?.(rule.atName);
      return ent === undefined ? undefined : this.listener.positionOf?.(ent);
    }
    if (rule.at && rule.at !== "xy") {
      const ent = p[rule.at];
      const pos = typeof ent === "number" ? this.listener.positionOf?.(ent) : undefined;
      if (pos) return pos;
    }
    if (typeof p.x === "number" && typeof p.y === "number") return { x: p.x, y: p.y };
    if (typeof p.lastX === "number" && typeof p.lastY === "number") return { x: p.lastX, y: p.lastY };
    return undefined;
  }

  // The sim's own hearing damping between a source and the player; a host that can only say "behind a wall" gets
  // one wall's worth.
  costAt(pos: Point, forced = false): number {
    const me = this.listener.player();
    let c = 0;
    if (me && this.listener.soundCost) c = this.listener.soundCost(pos, me);
    else if (this.listener.occluded?.(pos) === true) c = wallCost(this.data.rules.spatial);
    return forced ? Math.max(c, wallCost(this.data.rules.spatial)) : c;
  }

  private spatialFor(def: SoundDef, pos: Point | undefined, cost: number, maxTiles?: number): Spatial {
    if (!pos) return FLAT;
    const S = this.data.rules.spatial;
    const sp = spatialize(pos, this.listener.player(), maxTiles ? { ...S, maxTiles } : S, cost);
    // Stingers and UI tell the player where the eyes are, but must never get lost in distance.
    if (def.category === "stinger" || def.category === "ui") return { gain: 1, pan: sp.pan, ...(sp.rel ? { rel: sp.rel } : {}) };
    return sp;
  }

  private hearUnits(p: Record<string, unknown>, rule?: Rule): number {
    if (typeof p.radius === "number") return p.radius;
    if (typeof p.soundRadius === "number") return p.soundRadius;
    return (rule?.hear && this.listener.hearRadius?.(rule.hear)) || 0;
  }

  private reachFor(pos: Point, units: number): number[] | undefined {
    const cost = this.listener.soundCost;
    if (!cost || units <= 0) return undefined;
    return reachRadii(pos, units, this.data.rules.spatial.unitsPerTile, (a, b) => cost.call(this.listener, a, b), REACH_RAYS);
  }

  private ringOnly(p: Record<string, unknown>, type: string): Outcome {
    const units = this.hearUnits(p);
    if (typeof p.x !== "number" || typeof p.y !== "number" || units <= 0) return "silent";
    const pos = { x: p.x, y: p.y };
    const cue: HeardCue = { sound: "ring", category: "sfx", x: p.x, y: p.y, reachTiles: units / this.data.rules.spatial.unitsPerTile, hearTiles: units / this.data.rules.spatial.unitsPerTile, muffled: false, source: typeof p.kind === "string" ? p.kind : type };
    const reach = this.reachFor(pos, units);
    if (reach) cue.reachRadii = reach;
    if (typeof p.actor === "number") cue.actor = p.actor;
    this.onCue?.(cue);
    return "silent";
  }

  // Index of an NPC among the level's NPCs picks its voice, so voices in one level are spread, not hashed together.
  voiceOf(entity: number): VoiceProfile {
    const id = this.listener.characterOf?.(entity);
    const own = id ? this.data.characterVoices?.[id] : undefined;
    if (own) return own;
    const V = this.data.voiceProfiles;
    if (!V?.length) return { semis: voiceSemis(entity), formant: 1, rate: 1 };
    const ids = [...new Set([...(this.listener.npcs?.() ?? []), ...this.knownNpcs, entity])].sort((a, b) => a - b);
    return V[ids.indexOf(entity) % V.length]!;
  }

  // How loud a play reaches the player, for captions: a heavy wall filter takes away most of what makes it readable.
  private heardGain(gain: number, lowpassHz: number | undefined): number {
    return gain * (lowpassHz !== undefined && lowpassHz < 1000 ? 0.5 : 1);
  }

  private caption(sound: string, def: SoundDef, key: string, now: number, pos: Point | undefined, entity: number | undefined, text = def.caption, heard = 1, holdSec = 0): void {
    if (!this.onCaption || !text || def.category === "bark") return;
    if (heard < (this.data.captions?.minGain ?? 0)) return;
    if (!holdSec && now < this.captionHoldUntil) return;
    if (holdSec) this.captionHoldUntil = now + holdSec;
    const cd = def.captionCooldown ?? 0;
    if (cd > 0 && now - (this.captionAt.get(key) ?? -Infinity) < cd) return;
    this.captionAt.set(key, now);
    const c: SoundCaption = { text, sound };
    if (pos) Object.assign(c, { x: pos.x, y: pos.y });
    if (entity !== undefined) c.entity = entity;
    this.onCaption(c);
  }

  private pickVariant(rule: Rule): Rule {
    const v = rule.variants!;
    const key = v.join("|");
    const last = this.variantLast.get(key);
    const pool = v.length > 1 ? v.filter((x) => x !== last) : v;
    const play = pool[Math.floor(this.rng() * pool.length) % pool.length]!;
    this.variantLast.set(key, play);
    return { ...rule, play };
  }

  private boost(): number {
    return this.listening && this.data.listen ? dbToGain(this.data.listen.boostDb) : 1;
  }

  private playCue(rule: Rule, p: Record<string, unknown>, now: number, type = ""): Outcome {
    if (rule.variants?.length) rule = this.pickVariant(rule);
    const def = this.data.sounds[rule.play!];
    if (!def) return "no-sound";
    let pos = this.positionFor(rule, p);
    if (!pos && rule.at === "nearestGuard") return "silent";
    let far: Spatial | undefined;
    if (rule.farFrom) {
      const src = this.namedPos(rule.farFrom);
      const me = this.listener.player();
      // Without a source or a listener the placed cue already plays flat: a far copy would double it.
      if (!src || !me) return "silent";
      const below = rule.farBelow ?? 0.2;
      const near = spatialize(src, me, this.data.rules.spatial, this.costAt(src));
      // Crossfades with the placed sound: full where it is out of earshot, gone where it reaches `below`.
      far = { ...FLAT, gain: Math.max(0, 1 - near.gain / below), pan: near.pan };
      pos = undefined;
    }
    const cost = pos ? this.costAt(pos, p.muffled === true) : 0;
    const sp = far ?? this.spatialFor(def, pos, cost, rule.maxTiles);
    const ent = rule.at && rule.at !== "xy" && rule.at !== "none" ? p[rule.at] : undefined;
    const npcVoice = def.category === "bark" && typeof ent === "number" && ent !== this.listener.playerId?.();
    const gain = sp.gain * (rule.volume ?? 1) * (npcVoice ? this.boost() : 1);
    if (gain <= 0.001) return "silent";
    let delay = rule.delay ?? 0;
    const collapse = this.data.rules.stingers.collapseSec;
    if (collapse && rule.stage && STAGE_RANK[rule.stage] < STAGE_RANK.spotted) delay += collapse;
    if (rule.after) delay = Math.max(delay, (this.lastPlayed.get(rule.after)?.end ?? 0) - now);
    let words: number | undefined;
    const fit = this.data.murmurFit;
    if (def.category === "bark" && fit && !def.thought) {
      const line = typeof p.line === "string" ? p.line : typeof ent === "number" ? this.listener.lineFor?.(ent, { type, payload: p }) : undefined;
      // "Kestle: Shadow moved." speaks the words after the name.
      if (line) words = line.replace(/^[^:]{1,24}:\s*/, "").split(/\s+/).filter(Boolean).length;
    }
    const length = words && fit ? Math.min(fit.maxSec, words * fit.secPerWord) + 0.1 : recipeLength(def);
    const B = this.data.rules.barks;
    const barker = def.category === "bark" && typeof ent === "number" ? ent : undefined;
    const prio = B?.priorityByEvent?.[type] ?? 2;
    let cut: number | undefined;
    if (barker !== undefined && B) {
      const prev = this.barkAt.get(barker);
      const wait = prev ? prev.at + B.perGuardGapSec - (now + delay) : 0;
      if (wait > 0) {
        // A reaction (the door he just found) cuts his routine line instead of queuing behind it.
        if (prio > prev!.prio) cut = prev!.voice;
        else if (prev!.sound === rule.play || wait > (rule.maxWaitSec ?? B.maxWaitSec)) return "cooldown";
        else delay += wait;
      }
    }
    const admit = this.gate.admit({
      sound: rule.play!,
      now,
      length: delay + length,
      cooldown: rule.cooldown ?? def.cooldown ?? 0,
      maxPerSound: rule.maxVoices ?? def.maxVoices ?? this.data.rules.voices?.defaultMaxPerSound ?? 4,
      priority: rule.priority ?? def.priority ?? CATEGORY_PRIORITY[def.category] ?? 5,
    });
    if (!admit.ok) return admit.why;
    if (cut !== undefined) this.backend.stop(cut);
    if (barker !== undefined) this.barkAt.set(barker, { at: now + delay, sound: rule.play!, prio, voice: admit.voice.id });
    for (const id of admit.steal) this.backend.stop(id);
    if (rule.stage && rule.stage !== "caught") {
      const rank = STAGE_RANK[rule.stage];
      // A step up cuts the lower sting still ringing, so the two never smear together.
      if (this.lastSting && rank > this.lastSting.rank && now < this.lastSting.end) this.backend.stop(this.lastSting.voice);
      this.lastSting = { rank, voice: admit.voice.id, end: now + delay + length };
    }
    if (rule.stage) {
      this.lastStinger = now;
      this.lastStingerByStage.set(rule.stage, now);
      const db = this.data.rules.stingers.duckMusicDb;
      if (db) this.backend.duck("music", db, 0.6);
    }
    const kind = pos ? this.listener.zoneKindAt?.(pos) : undefined;
    const room = kind ? (this.data.rooms[kind] as { echoSend?: number } | undefined) : undefined;
    const req: PlayRequest = { voice: admit.voice.id, sound: rule.play!, def, gain, pan: sp.pan, echoSend: room?.echoSend ?? 0 };
    if (kind) req.room = kind;
    if (sp.lowpassHz) req.lowpassHz = sp.lowpassHz;
    if (sp.shelfDb) req.shelfDb = sp.shelfDb;
    if (sp.rel) req.rel = sp.rel;
    if (delay > 0) req.delay = delay;
    if (rule.footstep) {
      const F = this.data.footsteps;
      req.surface = (kind && F.surfaceByKind?.[kind]) || F.fallbackSurface;
      req.surfaceGain = F.surfaceGain[rule.play!.split(".").pop()!] ?? 1;
      req.echoSend = footstepEcho(req.echoSend);
      // Only the player's steps reach a rule (guard steps go through guardStep), and they sit under the guards'.
      req.bus = "self";
    }
    if (barker !== undefined) {
      const v = this.voiceOf(barker);
      const tier = this.data.barkTiers?.[this.alarm];
      Object.assign(req, { pitchSemis: v.semis + (tier?.semis ?? 0), formant: v.formant * (tier?.formant ?? 1), rate: v.rate * (tier?.rate ?? 1) });
      if (v.breath) req.breath = v.breath;
      req.gain *= tier?.gain ?? 1;
    }
    if (words && fit) Object.assign(req, { words, maxSec: fit.maxSec });
    this.backend.play(req);
    this.lastPlayed.set(rule.play!, { at: now, end: now + delay + length, voice: admit.voice.id });
    if (def.category === "bark" && pos) {
      const T = this.data.rules.spatial.unitsPerTile;
      const me = this.listener.player();
      if (me && Math.hypot(pos.x - me.x, pos.y - me.y) / T < 10) this.backend.duck("ambience", -3, Math.min(2.5, length));
    }
    const mine = p.actor !== undefined && p.actor === this.listener.playerId?.();
    if (barker !== undefined && def.caption && type !== "state" && type !== "chatter") this.onBark?.({ text: def.caption, sound: rule.play!, entity: barker, event: type });
    if ((!mine || rule.captionOwn) && !rule.footstep) this.caption(rule.play!, def, `${rule.play}:${typeof ent === "number" ? ent : ""}`, now, pos, typeof ent === "number" ? ent : undefined, rule.caption ?? def.caption, pos ? this.heardGain(gain, sp.lowpassHz) : gain, rule.captionHoldSec ?? 0);
    if (pos) {
      const units = this.hearUnits(p, rule);
      const cue: HeardCue = {
        sound: rule.play!,
        category: def.category,
        x: pos.x,
        y: pos.y,
        reachTiles: (rule.maxTiles ?? this.data.rules.spatial.maxTiles) * (rule.volume ?? 1) * (req.surfaceGain ?? 1),
        hearTiles: units / this.data.rules.spatial.unitsPerTile,
        muffled: sp.lowpassHz !== undefined,
        source: typeof p.source === "string" ? p.source : type,
      };
      const reach = this.reachFor(pos, units);
      if (reach) cue.reachRadii = reach;
      if (typeof ent === "number") cue.entity = ent;
      if (typeof p.actor === "number") cue.actor = p.actor;
      this.onCue?.(cue);
    }
    return "played";
  }

  private learnNpcs(p: Record<string, unknown>, playerId: number | undefined): void {
    for (const f of ["npc", "observer"] as const) {
      const v = p[f];
      if (typeof v === "number" && v !== playerId) this.knownNpcs.add(v);
    }
  }

  // The sim's own NPC footstep noise (see SOUND.md "Guard footsteps"): played as a guard step, never as the player's.
  private npcFootstep(type: string, p: Record<string, unknown>, playerId: number | undefined): Outcome | undefined {
    if (type !== "noise" || typeof p.source !== "string" || !p.source.startsWith("footstep.")) return undefined;
    if (playerId === undefined || typeof p.actor !== "number" || p.actor === playerId) return undefined;
    if (typeof p.x !== "number" || typeof p.y !== "number") return "silent";
    const gait = p.source.slice("footstep.".length);
    const now = this.clock();
    const w = this.walkers.get(p.actor);
    if (w) Object.assign(w, { x: p.x, y: p.y, simDriven: true, movedAt: now });
    else this.walkers.set(p.actor, { x: p.x, y: p.y, t: now, stride: 0, simDriven: true, movedAt: now });
    return this.guardStep(p.actor, { x: p.x, y: p.y }, GAITS.includes(gait as Gait) ? (gait as Gait) : "walk", p.audience === "player" ? 0 : this.hearUnits(p) / this.data.rules.spatial.unitsPerTile);
  }

  // Movement-driven NPC footsteps until the sim emits them: one step per stride travelled, gait read from speed.
  npcMoved(npc: number, pos: Point, gait?: Gait): Outcome | undefined {
    const G = this.data.footsteps.guards;
    if (!G) return undefined;
    const now = this.clock();
    const w = this.walkers.get(npc);
    if (!w) {
      this.walkers.set(npc, { x: pos.x, y: pos.y, t: now, stride: 0, simDriven: false, movedAt: -Infinity });
      return undefined;
    }
    const dist = Math.hypot(pos.x - w.x, pos.y - w.y);
    const dt = now - w.t;
    w.x = pos.x;
    w.y = pos.y;
    w.t = now;
    if (dt > 0 && dist / dt >= (G.minSpeed ?? 60)) w.movedAt = now;
    if (w.simDriven) return undefined;
    const T = this.data.rules.spatial.unitsPerTile;
    // A respawn, a restart or a floor change: no step for the jump.
    if (dist > 2 * T || dt <= 0) {
      w.stride = 0;
      return undefined;
    }
    const speed = dist / dt;
    if (!gait) {
      if (speed < (G.minSpeed ?? 60)) return undefined;
      const S = G.gaitSpeeds ?? { walk: 250, run: 600 };
      gait = speed >= S.run ? "run" : speed >= S.walk ? "walk" : "sneak";
    }
    w.stride += dist;
    const stride = this.data.footsteps.strideUnits?.[gait] ?? 180;
    if (w.stride < stride) return undefined;
    w.stride %= stride;
    return this.guardStep(npc, pos, gait);
  }

  // hearTiles is 0 for movement-driven steps and for sim steps meant for the player's ears only: no ring, edge ping only.
  private guardStep(npc: number, pos: Point, gait: Gait, hearTiles = 0): Outcome {
    const F = this.data.footsteps;
    const G: GuardSteps = F.guards!;
    const sound = (F as { gaits?: Record<string, string> }).gaits?.[gait] ?? `foot.${gait}`;
    const def = this.data.sounds[sound];
    if (!def) return "no-sound";
    const S = this.data.rules.spatial;
    const listener = this.listener.player();
    const distTiles = listener ? Math.hypot(pos.x - listener.x, pos.y - listener.y) / S.unitsPerTile : 0;
    if (listener && distTiles >= G.maxTiles) return "silent";
    const cost = this.costAt(pos);
    const sp = spatialize(pos, listener, { ...S, maxTiles: G.maxTiles }, cost);
    const surfaceGain = F.surfaceGain[gait] ?? 1;
    const gain = sp.gain * G.gain * this.boost();
    if (gain <= 0.001) return "silent";
    const now = this.clock();
    // Gate key per guard: each guard has its own small voice budget and can never take the player's step voices.
    const admit = this.gate.admit({
      sound: `guard-step:${npc}`,
      now,
      length: recipeLength(def),
      cooldown: 0.12,
      maxPerSound: G.maxVoicesPerGuard ?? 2,
      priority: G.priority ?? 2,
    });
    if (!admit.ok) return admit.why;
    for (const id of admit.steal) this.backend.stop(id);
    const kind = this.listener.zoneKindAt?.(pos);
    const room = kind ? (this.data.rooms[kind] as { echoSend?: number } | undefined) : undefined;
    const req: PlayRequest = {
      voice: admit.voice.id,
      sound,
      def,
      gain,
      pan: sp.pan,
      echoSend: footstepEcho(room?.echoSend ?? 0),
      surface: (kind && F.surfaceByKind?.[kind]) || F.fallbackSurface,
      surfaceGain,
      pitchSemis: G.pitchSemis,
      guard: true,
    };
    if (kind) req.room = kind;
    if (sp.lowpassHz) req.lowpassHz = sp.lowpassHz;
    if (sp.shelfDb) req.shelfDb = sp.shelfDb;
    if (sp.rel) req.rel = sp.rel;
    const walled = sp.lowpassHz !== undefined && !!G.walled && cost <= G.walled.maxCost;
    if (walled) req.walled = true;
    this.backend.play(req);
    // A step nearby pulls the room bed and the player's own steps down a little, so it reads over both; a step
    // through a wall has less to read with, so the bed gives way more.
    const duckDb = walled ? G.walled!.duckAmbienceDb : G.duckAmbienceDb;
    if (duckDb && distTiles <= (G.duckTiles ?? 6)) {
      this.backend.duck("ambience", duckDb, 0.25);
      this.backend.duck("self", -3, 0.15);
    }
    this.caption(sound, { ...def, captionCooldown: 4 }, `guard-step:${npc}`, now, pos, npc, (G as { caption?: string }).caption, this.heardGain(gain, sp.lowpassHz));
    const cue: HeardCue = { sound, category: def.category, x: pos.x, y: pos.y, reachTiles: G.maxTiles * surfaceGain, hearTiles, muffled: sp.lowpassHz !== undefined, entity: npc, actor: npc, source: `footstep.${gait}` };
    this.onCue?.(cue);
    return "played";
  }

  // NPCs standing still breathe, cough, jingle keys and creak chairs, so a posted guard can be found by ear.
  private idleSounds(now: number): void {
    const I = this.data.idle;
    const me = this.listener.player();
    if (!I || !me || !this.listener.npcs || !this.listener.positionOf) return;
    const T = this.data.rules.spatial.unitsPerTile;
    const next = () => I.every[0] + (I.every[1] - I.every[0]) * this.rng();
    for (const id of this.listener.npcs()) {
      const role = this.listener.npcRole ? this.listener.npcRole(id) : "guard";
      const ch = role ? this.listener.characterOf?.(id) : undefined;
      const pool = (ch && I.byCharacter?.[ch]) || (role ? I.byRole[role] : undefined);
      if (!pool?.length) continue;
      const due = this.idleAt.get(id);
      if (due === undefined) {
        // Staggered first sounds, never in the first seconds of a run.
        this.idleAt.set(id, now + 2 + next() * this.rng());
        continue;
      }
      if (now < due) continue;
      this.idleAt.set(id, now + next());
      // A walker is already heard by its steps.
      const w = this.walkers.get(id);
      if (w && now - w.movedAt < 1) continue;
      const pos = this.listener.positionOf(id);
      if (!pos || Math.hypot(pos.x - me.x, pos.y - me.y) / T >= I.maxTiles) continue;
      const sound = pool[Math.floor(this.rng() * pool.length) % pool.length]!;
      const def = this.data.sounds[sound];
      if (!def) continue;
      const cost = this.costAt(pos);
      const sp = spatialize(pos, me, { ...this.data.rules.spatial, maxTiles: I.maxTiles }, cost);
      const admit = this.gate.admit({ sound: `idle:${id}`, now, length: recipeLength(def), cooldown: 1, maxPerSound: 1, priority: 2 });
      if (!admit.ok) continue;
      for (const v of admit.steal) this.backend.stop(v);
      const kind = this.listener.zoneKindAt?.(pos);
      const req: PlayRequest = { voice: admit.voice.id, sound, def, gain: sp.gain * I.gain * this.boost(), pan: sp.pan, echoSend: (kind ? (this.data.rooms[kind] as { echoSend?: number } | undefined)?.echoSend : 0) ?? 0 };
      if (kind) req.room = kind;
      if (sp.lowpassHz) req.lowpassHz = sp.lowpassHz;
      if (sp.shelfDb) req.shelfDb = sp.shelfDb;
      if (sp.rel) req.rel = sp.rel;
      if (def.category === "bark") req.pitchSemis = this.voiceOf(id).semis;
      this.backend.play(req);
      this.caption(sound, def, `idle:${id}`, now, pos, id, def.caption, this.heardGain(req.gain, sp.lowpassHz));
      this.onCue?.({ sound, category: def.category, x: pos.x, y: pos.y, reachTiles: I.maxTiles, hearTiles: 0, muffled: sp.lowpassHz !== undefined, entity: id, actor: id, source: "idle" });
    }
  }

  // Crouch-walking makes no noise for guards (radius 0, so no sim event), but the player still hears cloth.
  private crouchFoley(now: number): void {
    const C = this.data.crouch;
    const me = this.listener.player();
    if (!C || !me || !this.listener.playerGait) return;
    if (this.listener.playerGait() !== "crouch" || !this.crouch) {
      this.crouch = { x: me.x, y: me.y, acc: 0 };
      return;
    }
    const d = Math.hypot(me.x - this.crouch.x, me.y - this.crouch.y);
    this.crouch.x = me.x;
    this.crouch.y = me.y;
    if (d > 2 * this.data.rules.spatial.unitsPerTile) return;
    this.crouch.acc += d;
    if (this.crouch.acc < C.strideUnits) return;
    this.crouch.acc %= C.strideUnits;
    this.playCue({ play: C.sound, at: "none", volume: C.gain, footstep: false }, {}, now, "crouch");
  }

  // A hidden player hears their own heart when a guard is close, faster and louder as he closes in.
  private heartbeat(now: number): void {
    const G = this.data.footsteps.guards;
    const me = this.listener.player();
    if (!this.hidden || !G?.heartbeatTiles || !me || !this.data.sounds["heart.beat"]) return;
    const T = this.data.rules.spatial.unitsPerTile;
    let nearest = Infinity;
    for (const w of this.walkers.values()) nearest = Math.min(nearest, Math.hypot(w.x - me.x, w.y - me.y) / T);
    if (nearest > G.heartbeatTiles) return;
    const near = G.heartbeatNearTiles ?? 0.5;
    const k = Math.max(0, Math.min(1, (G.heartbeatTiles - nearest) / (G.heartbeatTiles - near || 1)));
    const [b0, b1] = G.heartbeatBpm ?? [70, 70];
    const beat = 60 / (b0 + (b1 - b0) * k);
    if (now - this.lastHeartbeat < beat) return;
    this.lastHeartbeat = now;
    // The room and the score thin out as he closes, leaving his steps and the heart.
    const D = G.heartbeatDuck;
    if (D && k > 0) {
      this.backend.duck("ambience", D.ambienceDb * k, beat + 0.15);
      this.backend.duck("music", D.musicDb * k, beat + 0.15);
    }
    this.playCue({ play: "heart.beat", at: "none", volume: 10 ** (((G.heartbeatBoostDb ?? 0) * k) / 20) }, {}, now);
  }

  setApproachCue(on: boolean): void {
    this.approachOn = on;
  }

  get isListening(): boolean {
    return this.listening;
  }

  // Standing still for a moment is listening: the room dips and the guards come up. Read from the player's position,
  // so it needs no input of its own.
  private listenStance(now: number): void {
    const L = this.data.listen;
    const me = this.listener.player();
    if (!L || !me) return;
    const T = this.data.rules.spatial.unitsPerTile;
    if (!this.still || Math.hypot(me.x - this.still.x, me.y - this.still.y) > L.moveTiles * T) this.still = { x: me.x, y: me.y, since: now };
    // Hidden counts (critic round 4 G4-1, ear to the wall): the wait in a cabinet is time spent listening.
    const on = !this.caught && now - this.still.since >= L.stillSec;
    if (on === this.listening) return;
    this.listening = on;
    this.backend.listen?.(on);
  }

  // A guard the player cannot see (walls or a closed door between) walking towards him: a soft two-note, faster as
  // he nears. Closing speed is measured over ~0.4 s, since positions move in sim ticks.
  private approachCue(now: number): void {
    const A = this.data.approach;
    const me = this.listener.player();
    if (!this.approachOn || !A || !me || !this.data.sounds[A.sound]) return;
    const T = this.data.rules.spatial.unitsPerTile;
    let nearest = Infinity;
    for (const [id, w] of this.walkers) {
      const d = Math.hypot(w.x - me.x, w.y - me.y) / T;
      const seen = this.approachSeen.get(id);
      if (!seen) {
        this.approachSeen.set(id, { d, t: now, closing: 0 });
        continue;
      }
      if (now - seen.t >= 0.4) Object.assign(seen, { closing: (seen.d - d) / (now - seen.t), d, t: now });
      if (d > A.tiles || seen.closing < A.minClosingTilesPerSec) continue;
      if (this.costAt({ x: w.x, y: w.y }) <= 0) continue;
      nearest = Math.min(nearest, d);
    }
    if (nearest === Infinity) return;
    const k = Math.max(0, Math.min(1, (A.tiles - nearest) / Math.max(0.01, A.tiles - 1)));
    if (now - this.approachAt < A.everySec[0] + (A.everySec[1] - A.everySec[0]) * k) return;
    this.approachAt = now;
    this.playCue({ play: A.sound, at: "none", volume: 0.55 + 0.45 * k }, {}, now, "approach");
  }

  setPaused(on: boolean): void {
    this.paused = on;
    this.backend.setPaused?.(on);
  }

  // A fresh run in the same engine: nothing from the last run (loops, voices, holds, caught, music, gate) survives.
  // keepMusic: a rewind carries on the score instead of starting it again at bar 1.
  reset(opts: { keepMusic?: boolean; tension?: number } = {}): void {
    const now = this.clock();
    for (const key of this.loops.keys()) this.backend.stopLoop(key);
    this.loops.clear();
    for (const v of this.gate.active(now)) this.backend.stop(v.id);
    this.gate.reset();
    this.stageUntil.clear();
    this.lastStinger = -Infinity;
    this.lastStingerByStage.clear();
    this.alarm = "calm";
    this.caught = false;
    this.walkers.clear();
    this.knownNpcs.clear();
    this.hidden = false;
    this.lastHeartbeat = -Infinity;
    this.lastPlayed.clear();
    this.captionAt.clear();
    this.idleAt.clear();
    this.npcStage.clear();
    this.barkAt.clear();
    this.leftCalmAt.clear();
    this.npcBehav.clear();
    this.lastSting = undefined;
    this.still = undefined;
    this.approachSeen.clear();
    this.approachAt = -Infinity;
    this.stepsSeen.clear();
    this.rollNo = 0;
    this.lastFacility = undefined;
    this.captionHoldUntil = -Infinity;
    this.habitAt.clear();
    this.scatterAt.clear();
    if (this.listening) this.backend.listen?.(false);
    this.listening = false;
    this.crouch = undefined;
    this.backend.setHidden(false);
    this.backend.caughtMix?.(false);
    if (opts.keepMusic && !this.musicStopped) {
      // A rewind lands mid-run: the score carries on from the replayed guards' mood and eases down from there.
      if (opts.tension !== undefined) this.tensionNow = opts.tension;
      return;
    }
    this.tensionNow = 0;
    this.backend.setTension(0);
    this.backend.music("stop");
    this.musicStopped = false;
    this.backend.music("start");
  }

  get isCaught(): boolean {
    return this.caught;
  }

  private startLoop(rule: Rule, p: Record<string, unknown>): void {
    const def = this.data.sounds[rule.loop!];
    if (!def) return;
    const key = resolveKey(rule.key ?? rule.at ?? rule.loop!, p);
    if (this.loops.has(key)) return;
    const ent = rule.atName ? this.listener.entityNamed?.(rule.atName) : rule.at && rule.at !== "none" ? p[rule.at] : undefined;
    const st: LoopState = { sound: rule.loop!, muffled: p.muffled === true };
    if (rule.maxTiles) st.maxTiles = rule.maxTiles;
    if (rule.volume !== undefined) st.volume = rule.volume;
    if (typeof ent === "number") st.entity = ent;
    else if (rule.at !== "none") {
      const pos = this.positionFor(rule, p);
      if (pos) st.point = pos;
    }
    this.loops.set(key, st);
    const sp = this.loopSpatial(st, def);
    this.backend.startLoop(key, rule.loop!, def, sp);
    const pos = st.entity !== undefined ? this.listener.positionOf?.(st.entity) : st.point;
    if (p.actor !== this.listener.playerId?.() || p.actor === undefined) this.caption(rule.loop!, def, key, this.clock(), pos, st.entity);
  }

  private loopSpatial(st: LoopState, def: SoundDef): Spatial {
    const pos = st.entity !== undefined ? this.listener.positionOf?.(st.entity) : st.point;
    // An entity gone from the map (the van driven off) takes its loop with it, not to a flat full-volume copy.
    if (!pos) return st.entity !== undefined && this.listener.positionOf ? { ...FLAT, gain: 0 } : FLAT;
    const sp = this.spatialFor(def, pos, this.costAt(pos, st.muffled), st.maxTiles);
    return st.volume !== undefined ? { ...sp, gain: sp.gain * st.volume } : sp;
  }

  // Loops held by facility-time windows, and one-shots at facility times, for the level's clock.
  private clockAudio(now: number): void {
    const lv = this.listener.levelId?.();
    const C = lv ? this.data.levels?.[lv]?.clock : undefined;
    const ft = this.listener.facilityTime?.();
    if (!C || ft === undefined) return;
    for (const L of C.loops ?? []) {
      const on = ft >= hms(L.from) && ft < hms(L.to) && !L.endOn?.some((s) => this.stepsSeen.has(s));
      const has = this.loops.has(L.key);
      if (on && !has) {
        const r: Rule = { loop: L.loop, key: L.key };
        if (L.atName) r.atName = L.atName;
        else r.at = "none";
        if (L.maxTiles) r.maxTiles = L.maxTiles;
        if (L.volume !== undefined) r.volume = L.volume;
        this.startLoop(r, {});
      } else if (!on && has) {
        this.loops.delete(L.key);
        this.backend.stopLoop(L.key);
      }
    }
    const prev = this.lastFacility;
    this.lastFacility = ft;
    if (prev === undefined || ft <= prev || ft - prev > MAX_MARK_JUMP_SEC) return;
    for (const M of C.marks ?? []) {
      const t = hms(M.at);
      if (prev < t && t <= ft) this.fireMark(M, now);
    }
  }

  private fireMark(M: ClockMark, now: number): void {
    const { at: _at, ...rule } = M;
    if (rule.stop && this.loops.delete(rule.stop)) this.backend.stopLoop(rule.stop);
    if (rule.loop) this.startLoop(rule, {});
    for (const a of rule.also ?? []) if (a.play || a.variants?.length) this.playCue(a, {}, now, "clock_mark");
    if (rule.play || rule.variants?.length) this.playCue(rule, {}, now, "clock_mark");
  }

  // A character's habit (Teague's coin), heard whether he walks or stands.
  private habits(now: number): void {
    const H = this.data.habits;
    if (!H || !this.listener.npcs || !this.listener.characterOf) return;
    for (const id of this.listener.npcs()) {
      const ch = this.listener.characterOf(id);
      const h = ch ? H[ch] : undefined;
      if (!h || (this.listener.npcRole && !this.listener.npcRole(id))) continue;
      const next = () => h.every[0] + (h.every[1] - h.every[0]) * this.rng();
      const due = this.habitAt.get(id);
      if (due === undefined) {
        this.habitAt.set(id, now + next());
        continue;
      }
      if (now < due) continue;
      this.habitAt.set(id, now + next());
      const r: Rule = { play: h.sound, at: "npc" };
      if (h.maxTiles) r.maxTiles = h.maxTiles;
      if (h.volume !== undefined) r.volume = h.volume;
      this.playCue(r, { npc: id }, now, "habit");
    }
  }

  // Sparse one-shots at random spots of a level's rooms, so a long wait has something to listen to.
  private scatter(now: number): void {
    const lv = this.listener.levelId?.();
    const list = lv ? this.data.levels?.[lv]?.scatter : undefined;
    if (!list?.length) return;
    const T = this.data.rules.spatial.unitsPerTile;
    list.forEach((sc, i) => {
      const next = () => sc.every[0] + (sc.every[1] - sc.every[0]) * this.rng();
      const due = this.scatterAt.get(i);
      if (due === undefined) {
        this.scatterAt.set(i, now + next());
        return;
      }
      if (now < due) return;
      this.scatterAt.set(i, now + next());
      let at: Point | undefined;
      if (sc.atNames?.length) at = this.namedPos(sc.atNames[Math.floor(this.rng() * sc.atNames.length) % sc.atNames.length]!);
      else if (sc.zoneKinds?.length) {
        const rects = (this.listener.zones?.() ?? []).filter((z) => sc.zoneKinds!.includes(z.kind)).flatMap((z) => z.rects);
        const r = rects[Math.floor(this.rng() * rects.length) % Math.max(1, rects.length)];
        if (r) at = { x: (r.x + this.rng() * r.w) * T, y: (r.y + this.rng() * r.h) * T };
      }
      if (!at) return;
      const play = sc.sounds[Math.floor(this.rng() * sc.sounds.length) % sc.sounds.length]!;
      const rule: Rule = { play, at: "xy" };
      if (sc.maxTiles) rule.maxTiles = sc.maxTiles;
      if (sc.volume !== undefined) rule.volume = sc.volume;
      this.playCue(rule, { x: at.x, y: at.y }, now, "scatter");
    });
  }

  // Call every frame (or on a timer): eases music tension, follows moving loops, moves the ambience listener.
  tick(dtSec: number): void {
    if (this.paused) return;
    const now = this.clock();
    const target = this.targetTension(now);
    const music = Object.values(this.data.music)[0];
    const rise = music?.riseRate ?? 0.7;
    const fall = music?.fallRate ?? 0.06;
    this.tensionNow = target > this.tensionNow ? Math.min(target, this.tensionNow + rise * dtSec) : Math.max(target, this.tensionNow - fall * dtSec);
    if (!this.musicStopped) this.backend.setTension(this.tensionNow);
    for (const [key, st] of this.loops) {
      const def = this.data.sounds[st.sound];
      if (def) this.backend.updateLoop(key, this.loopSpatial(st, def));
    }
    if (this.listener.positionOf && !this.caught) {
      const ids = new Set(this.knownNpcs);
      for (const id of this.listener.npcs?.() ?? []) ids.add(id);
      for (const id of ids) {
        const pos = this.listener.positionOf(id);
        if (pos) this.npcMoved(id, pos);
      }
      this.idleSounds(now);
      this.habits(now);
      this.crouchFoley(now);
      this.approachCue(now);
    }
    if (!this.caught) {
      this.clockAudio(now);
      this.scatter(now);
    }
    this.listenStance(now);
    this.heartbeat(now);
    this.backend.frame(this.listener.player());
  }

  activeLoops(): string[] {
    return [...this.loops.keys()];
  }
}
