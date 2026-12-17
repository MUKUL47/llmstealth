import { matches, pickRule, resolveKey } from "./mapping.js";
import { FLAT, spatialize, type Spatial } from "./spatial.js";
import type { AudioListener, Category, Gait, GuardSteps, Point, Rule, SoundDef, SoundsData, Stage } from "./types.js";
import { VoiceGate, recipeLength } from "./voices.js";

export interface PlayRequest {
  voice: number;
  sound: string;
  def: SoundDef;
  gain: number;
  pan: number;
  lowpassHz?: number;
  echoSend: number;
  surface?: string;
  surfaceGain?: number;
  // Added to the recipe's own pitch: a guard's voice height, or the heavier, lower guard boots.
  pitchSemis?: number;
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
  muffled: boolean;
  entity?: number;
  actor?: number;
  // The event's `source` (footstep.walk, coin, ...), else the event type.
  source: string;
}

const GAITS: Gait[] = ["sneak", "walk", "run"];
// Stable voice height per entity, so the same guard always murmurs at the same pitch.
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
}

export interface AudioEvent {
  type: string;
  payload: unknown;
}

const STAGE_RANK: Record<Stage, number> = { curious: 1, suspicious: 2, alerting: 3, spotted: 4, caught: 5 };
const CATEGORY_PRIORITY: Record<string, number> = { foley: 3, sfx: 5, bark: 6, ui: 7, stinger: 8 };

interface Walker {
  x: number;
  y: number;
  t: number;
  stride: number;
  // Set once the sim emits this NPC's own footstep noise: then the movement-driven steps stop, or each step plays twice.
  simDriven: boolean;
}

interface LoopState {
  sound: string;
  entity?: number;
  point?: Point;
  muffled: boolean;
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
  onCue: ((c: HeardCue) => void) | undefined;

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
    const ctx = { playerId: this.listener.playerId?.(), assetOf: this.listener.assetOf?.bind(this.listener) };

    this.learnNpcs(p, ctx.playerId);
    if (e.type === "hid" && p.actor === ctx.playerId) this.hidden = true;
    if (e.type === "unhid" && p.actor === ctx.playerId) this.hidden = false;
    const npcStep = this.npcFootstep(e.type, p, ctx.playerId);
    if (npcStep) return npcStep;
    // One caught cue per run: a second guard's catch, or the failed cue right behind it, played on top of it.
    if (this.caught && e.type === "caught") return "silent";
    if (this.caught && e.type === "mission_failed") {
      this.musicStopped = true;
      this.backend.music("stop");
      return "silent";
    }

    for (const d of this.data.rules.duck) if (d.on === e.type && matches(d.when, p, ctx)) this.backend.duck(d.bus, d.db, d.sec);
    if (e.type === "alarm_level" && typeof p.level === "string") this.alarm = p.level;

    const rule = pickRule(this.data.events[e.type], p, ctx);
    if (!rule) return "no-rule";

    if (rule.mix) this.backend.setHidden(rule.mix === "hidden.on");
    if (rule.stop) {
      const key = resolveKey(rule.stop, p);
      if (this.loops.delete(key)) this.backend.stopLoop(key);
    }
    if (rule.loop) this.startLoop(rule, p);
    if (rule.music === "caught") this.caught = true;
    if (rule.music === "stop" || rule.music === "won" || rule.music === "failed") {
      this.musicStopped = true;
      this.backend.music("stop");
    }

    let gated = false;
    if (rule.stage) gated = !this.stingerAllowed(rule.stage, now);
    // A guard eyeing a thrown coin or another NPC is not a threat to the player, so it does not raise the music.
    const atPlayer = p.target === undefined || ctx.playerId === undefined || p.target === ctx.playerId;
    if (rule.stage && atPlayer) this.holdStage(rule.stage, now);
    if (!rule.play) return "silent";
    if (gated) return "stinger-gated";
    return this.playCue(rule, p, now, e.type);
  }

  private stingerAllowed(stage: Stage, now: number): boolean {
    const R = this.data.rules.stingers;
    if (stage === "caught") return true;
    if (R.highestOnly && STAGE_RANK[stage] < this.heldRank(now)) return false;
    if (now - this.lastStinger < R.minGapSec) return false;
    const same = this.lastStingerByStage.get(stage);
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

  private positionFor(rule: Rule, p: Record<string, unknown>): Point | undefined {
    if (rule.at === "none") return undefined;
    if (rule.at && rule.at !== "xy") {
      const ent = p[rule.at];
      const pos = typeof ent === "number" ? this.listener.positionOf?.(ent) : undefined;
      if (pos) return pos;
    }
    if (typeof p.x === "number" && typeof p.y === "number") return { x: p.x, y: p.y };
    if (typeof p.lastX === "number" && typeof p.lastY === "number") return { x: p.lastX, y: p.lastY };
    return undefined;
  }

  private spatialFor(def: SoundDef, pos: Point | undefined, muffled: boolean): Spatial {
    if (!pos) return FLAT;
    const sp = spatialize(pos, this.listener.player(), this.data.rules.spatial, muffled);
    // Stingers and UI tell the player where the eyes are, but must never get lost in distance.
    if (def.category === "stinger" || def.category === "ui") return { gain: 1, pan: sp.pan };
    return sp;
  }

  private muffledAt(p: Record<string, unknown>, pos: Point | undefined): boolean {
    if (p.muffled === true) return true;
    return pos !== undefined && this.listener.occluded?.(pos) === true;
  }

  private hearTiles(p: Record<string, unknown>): number {
    const r = typeof p.radius === "number" ? p.radius : typeof p.soundRadius === "number" ? p.soundRadius : 0;
    return r / this.data.rules.spatial.unitsPerTile;
  }

  private playCue(rule: Rule, p: Record<string, unknown>, now: number, type = ""): Outcome {
    const def = this.data.sounds[rule.play!];
    if (!def) return "no-sound";
    const pos = this.positionFor(rule, p);
    const sp = this.spatialFor(def, pos, this.muffledAt(p, pos));
    const gain = sp.gain * (rule.volume ?? 1);
    if (gain <= 0.001) return "silent";
    const admit = this.gate.admit({
      sound: rule.play!,
      now,
      length: recipeLength(def),
      cooldown: rule.cooldown ?? def.cooldown ?? 0,
      maxPerSound: rule.maxVoices ?? def.maxVoices ?? this.data.rules.voices?.defaultMaxPerSound ?? 4,
      priority: rule.priority ?? def.priority ?? CATEGORY_PRIORITY[def.category] ?? 5,
    });
    if (!admit.ok) return admit.why;
    for (const id of admit.steal) this.backend.stop(id);
    if (rule.stage) {
      this.lastStinger = now;
      this.lastStingerByStage.set(rule.stage, now);
      const db = this.data.rules.stingers.duckMusicDb;
      if (db) this.backend.duck("music", db, 0.6);
    }
    const kind = pos ? this.listener.zoneKindAt?.(pos) : undefined;
    const room = kind ? (this.data.rooms[kind] as { echoSend?: number } | undefined) : undefined;
    const req: PlayRequest = { voice: admit.voice.id, sound: rule.play!, def, gain, pan: sp.pan, echoSend: room?.echoSend ?? 0 };
    if (sp.lowpassHz) req.lowpassHz = sp.lowpassHz;
    if (rule.footstep) {
      const F = this.data.footsteps;
      req.surface = (kind && F.surfaceByKind?.[kind]) || F.fallbackSurface;
      req.surfaceGain = F.surfaceGain[rule.play!.split(".").pop()!] ?? 1;
      req.echoSend = footstepEcho(req.echoSend);
    }
    const ent = rule.at && rule.at !== "xy" && rule.at !== "none" ? p[rule.at] : undefined;
    if (def.category === "bark" && typeof ent === "number") req.pitchSemis = voiceSemis(ent);
    this.backend.play(req);
    if (pos) {
      const cue: HeardCue = {
        sound: rule.play!,
        category: def.category,
        x: pos.x,
        y: pos.y,
        reachTiles: this.data.rules.spatial.maxTiles * (rule.volume ?? 1) * (req.surfaceGain ?? 1),
        hearTiles: this.hearTiles(p),
        muffled: sp.lowpassHz !== undefined,
        source: typeof p.source === "string" ? p.source : type,
      };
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
    const w = this.walkers.get(p.actor);
    if (w) Object.assign(w, { x: p.x, y: p.y, simDriven: true });
    else this.walkers.set(p.actor, { x: p.x, y: p.y, t: this.clock(), stride: 0, simDriven: true });
    return this.guardStep(p.actor, { x: p.x, y: p.y }, GAITS.includes(gait as Gait) ? (gait as Gait) : "walk", p.audience === "player" ? 0 : this.hearTiles(p));
  }

  // Movement-driven NPC footsteps until the sim emits them: one step per stride travelled, gait read from speed.
  npcMoved(npc: number, pos: Point, gait?: Gait): Outcome | undefined {
    const G = this.data.footsteps.guards;
    if (!G) return undefined;
    const now = this.clock();
    const w = this.walkers.get(npc);
    if (!w) {
      this.walkers.set(npc, { x: pos.x, y: pos.y, t: now, stride: 0, simDriven: false });
      return undefined;
    }
    if (w.simDriven) return undefined;
    const dist = Math.hypot(pos.x - w.x, pos.y - w.y);
    const dt = now - w.t;
    w.x = pos.x;
    w.y = pos.y;
    w.t = now;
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
    if (listener && Math.hypot(pos.x - listener.x, pos.y - listener.y) / S.unitsPerTile >= G.maxTiles) return "silent";
    const muffled = this.listener.occluded?.(pos) === true;
    const sp = spatialize(pos, listener, { ...S, maxTiles: G.maxTiles }, muffled);
    const surfaceGain = F.surfaceGain[gait] ?? 1;
    const gain = sp.gain * G.gain;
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
    };
    if (sp.lowpassHz) req.lowpassHz = sp.lowpassHz;
    this.backend.play(req);
    this.onCue?.({ sound, category: def.category, x: pos.x, y: pos.y, reachTiles: G.maxTiles * surfaceGain, hearTiles, muffled, entity: npc, actor: npc, source: `footstep.${gait}` });
    return "played";
  }

  // A hidden player hears their own heart when a guard is close.
  private heartbeat(now: number): void {
    const G = this.data.footsteps.guards;
    const me = this.listener.player();
    if (!this.hidden || !G?.heartbeatTiles || !me || !this.data.sounds["heart.beat"]) return;
    if (now - this.lastHeartbeat < 0.85) return;
    const near = [...this.walkers.values()].some((w) => Math.hypot(w.x - me.x, w.y - me.y) / this.data.rules.spatial.unitsPerTile <= G.heartbeatTiles!);
    if (!near) return;
    this.lastHeartbeat = now;
    this.playCue({ play: "heart.beat", at: "none" }, {}, now);
  }

  // A fresh run in the same engine: nothing from the last run (loops, voices, holds, caught, music, gate) survives.
  reset(): void {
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
    this.tensionNow = 0;
    this.walkers.clear();
    this.knownNpcs.clear();
    this.hidden = false;
    this.lastHeartbeat = -Infinity;
    this.backend.setHidden(false);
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
    const ent = rule.at && rule.at !== "none" ? p[rule.at] : undefined;
    const st: LoopState = { sound: rule.loop!, muffled: p.muffled === true };
    if (typeof ent === "number") st.entity = ent;
    else if (rule.at !== "none") {
      const pos = this.positionFor(rule, p);
      if (pos) st.point = pos;
    }
    this.loops.set(key, st);
    this.backend.startLoop(key, rule.loop!, def, this.loopSpatial(st, def));
  }

  private loopSpatial(st: LoopState, def: SoundDef): Spatial {
    const pos = st.entity !== undefined ? this.listener.positionOf?.(st.entity) : st.point;
    if (!pos) return FLAT;
    return this.spatialFor(def, pos, st.muffled || this.listener.occluded?.(pos) === true);
  }

  // Call every frame (or on a timer): eases music tension, follows moving loops, moves the ambience listener.
  tick(dtSec: number): void {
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
    }
    this.heartbeat(now);
    this.backend.frame(this.listener.player());
  }

  activeLoops(): string[] {
    return [...this.loops.keys()];
  }
}
