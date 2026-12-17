import { matches, pickRule, resolveKey } from "./mapping.js";
import { FLAT, spatialize, type Spatial } from "./spatial.js";
import type { AudioListener, Point, Rule, SoundDef, SoundsData, Stage } from "./types.js";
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
}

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
    if (rule.stage) this.holdStage(rule.stage, now);
    if (!rule.play) return "silent";
    if (gated) return "stinger-gated";
    return this.playCue(rule, p, now);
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

  private playCue(rule: Rule, p: Record<string, unknown>, now: number): Outcome {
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
    }
    this.backend.play(req);
    return "played";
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
    this.backend.frame(this.listener.player());
  }

  activeLoops(): string[] {
    return [...this.loops.keys()];
  }
}
