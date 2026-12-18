// Render-side animation driver: maps one character's sim state, every render frame, to the clip an AnimationMixer
// should play. Pure (no Three.js, no sim imports); the sim never depends on it. Tables come from the forge manifest,
// passed in. Numbers and selection rules follow forge/viewer/walk-mode.js and the forge's round-4 contract.

export type AnimRole = "player" | "guard" | "civilian";

export interface ClipEvent {
  name: string;
  frame: number;
}

export interface ClipMeta {
  name: string;
  duration: number;
  loop: boolean;
  fps: number;
  // Yaw the clip's root turns by (degrees, positive = left), for turn and hide clips.
  turn?: number;
  events: ClipEvent[];
}

export interface GaitEntry {
  speed: number;
  clip: string;
  rate: number;
  turnRate: number;
  overlays: string[];
}

export interface StopEntry {
  clip: string;
  fromFrame: number;
}

export interface AnimTables {
  gaits: Record<string, GaitEntry>;
  stops: Record<string, { left: StopEntry; right: StopEntry }>;
  turnClips: { left90?: string; right90?: string; left135?: string; right135?: string; left180?: string; right180?: string };
  turnRate: { relaxed: number; alerted: number };
  idle: Partial<Record<AnimRole, { clip: string; overlays: string[] }>>;
  clips: Map<string, ClipMeta>;
}

export interface AnimInteract {
  // "peek", "strike" (or "takedown"), "use_high"; other kinds play nothing of their own.
  kind: string;
  target?: number;
  side?: "L" | "R";
}

export interface AnimFlags {
  crouched?: boolean;
  // Inside a hiding spot (locker, cabinet), not merely in the dark.
  hidden?: boolean;
  carrying?: boolean;
  alerted?: boolean;
  searching?: boolean;
  stunned?: boolean;
  down?: boolean;
  caught?: boolean;
  listening?: boolean;
  interact?: AnimInteract | null;
  // The sim's move intent and gait (player): the clip follows what the player asked for, not the smoothed speed,
  // which passes through the sneak band on every start and the walk band on every run stop.
  moveIntent?: boolean;
  simGait?: "sneak" | "walk" | "run" | "crouch";
}

export interface AnimInput {
  // Metres on the floor plane.
  x: number;
  z: number;
  // Metres per second; estimated from the position when absent.
  speed?: number;
  // Degrees, the sim convention (EntityView.rot): heading (cos, sin) in (x, z). A left turn lowers it.
  facingDeg: number;
  flags?: AnimFlags;
}

export interface AnimCommand {
  clip: string;
  // Seconds into the clip; the renderer sets the action's time to it so the driver and mixer never drift apart.
  time: number;
  rate: number;
  loop: boolean;
  // Cross-fade into this clip when `serial` changes. 0 = switch at once (after a clip that turned the root).
  fade: number;
  // Bumps whenever a clip (re)starts, so the same one-shot twice in a row still restarts.
  serial: number;
  overlays: string[];
  // Visual facing to place the model at, sim convention. Held during a turn clip, whose root shows the turn.
  facingDeg: number;
  visible: boolean;
  // Clip events crossed this frame: impact, grab, release, inside, open, use, hold.
  events: string[];
  gait: string | null;
  // True while the character is down; with no down clip in the library the renderer should tip the body itself.
  down: boolean;
}

export interface AnimDriverOptions {
  // Facing change from a standstill that steps round with a turn clip instead of keying the yaw.
  turnClipMinDeg?: number;
  moveStart?: number;
  moveStop?: number;
  // Fraction of the gait speed the body must have held for a halt to play a stop clip (walk-mode.js: 0.6).
  stopMinShare?: number;
  // Visual turn cap in degrees per second, overriding the manifest's turn rates (the player: about 1,440).
  turnRateDegS?: number;
  // Longest a standing turn clip or a stop clip may take; faster clips play at their own rate.
  turnClipMaxS?: number;
  stopClipMaxS?: number;
  // A move shorter than this (tiles) ends without a stop clip: a 416 ms stop after a 150 ms step read as a stumble
  // (loop 2 gameplay 11).
  stopMinTiles?: number;
  clipNames?: Partial<typeof DEFAULT_CLIPS>;
}

const DEFAULT_CLIPS = {
  idle: "idle",
  crouchIdle: "crouch_idle",
  crouchIn: "crouch_in",
  crouchOut: "crouch_out",
  hideIn: "hide_in",
  hideOut: "hide_out",
  pickup: "body_pickup",
  drop: "body_drop",
  strike: "strike",
  caught: "caught",
  listen: "listen",
  useHigh: "use_high",
  stunned: "imp_hit_a",
  knockedDown: "imp_knocked_down",
  lying: "imp_lie_idle",
};

const FADE_LOOP = 0.25;
const FADE_ONCE = 0.15;
const FADE_STOP = 0.1;
const SPEED_TAU = 0.12;
const STILL_SNAP = 0.05;
const RATE_MIN = 0.25;
const RATE_MAX = 2.5;
// A gait switch needs the other gait nearer by this much (m/s), so speed noise at a boundary does not flicker.
const GAIT_HYSTERESIS = 0.1;
// With a move intent held, the body keeps its gait through a still spell this short (a hit-stop, a one-tick snag);
// longer, it is pushing into a wall and idles.
const INTENT_STILL_S = 0.3;
// Fast turns run at full rate until this many degrees short, then close exponentially, so they land without a snap.
const TURN_EASE_DEG = 15;
const SIM_GAIT: Record<NonNullable<AnimFlags["simGait"]>, string> = { sneak: "player.sneak", walk: "player.walk", run: "player.run", crouch: "player.crouch" };

const ROLE_GAITS: Record<AnimRole, string[]> = {
  player: ["player.sneak", "player.walk", "player.run"],
  guard: ["guard.cautious", "guard.walk", "guard.run"],
  civilian: ["civilian.walk", "civilian.run"],
};

export const wrapDeg = (a: number): number => ((((a + 180) % 360) + 360) % 360) - 180;

// Model yaw (radians about +Y, +Z front) for a sim facing.
export const modelYaw = (facingDeg: number): number => Math.PI / 2 - (facingDeg * Math.PI) / 180;

type Json = any;

// Gait, stop, turn and idle tables for one character, plus every clip of the libraries on its rig.
export function tablesFromManifest(manifest: Json, characterId?: string): AnimTables {
  const chars: Json[] = manifest.characters ?? [];
  const ch = chars.find((c) => c.id === characterId) ?? chars.find((c) => c.locomotion);
  if (!ch) throw new Error("forge manifest has no character with locomotion");
  const loco = ch.locomotion ?? {};
  const clips = new Map<string, ClipMeta>();
  for (const lib of manifest.animationLibraries ?? []) {
    if (lib.rig !== ch.rig) continue;
    for (const c of lib.clips ?? []) {
      clips.set(c.name, {
        name: c.name,
        duration: c.duration,
        loop: !!c.loop,
        fps: c.fps ?? 30,
        ...(typeof c.turn === "number" ? { turn: c.turn } : {}),
        events: (c.events ?? []).filter((e: Json) => e.name !== "from").map((e: Json) => ({ name: e.name, frame: e.frame })),
      });
    }
  }
  const gaits: Record<string, GaitEntry> = {};
  for (const [k, g] of Object.entries<Json>(loco.gaits ?? {})) {
    gaits[k] = { speed: g.speed, clip: g.clip, rate: g.rate ?? 1, turnRate: g.turnRate ?? loco.turnRate?.relaxed ?? 120, overlays: g.overlays ?? [] };
  }
  const stops: AnimTables["stops"] = {};
  for (const [k, s] of Object.entries<Json>(loco.stops ?? {})) {
    if (s?.left?.clip && s?.right?.clip) stops[k] = { left: { clip: s.left.clip, fromFrame: s.left.fromFrame }, right: { clip: s.right.clip, fromFrame: s.right.fromFrame } };
  }
  const tc = loco.turnClips ?? {};
  const idle: AnimTables["idle"] = {};
  for (const r of ["player", "guard", "civilian"] as const) if (loco.idle?.[r]) idle[r] = { clip: loco.idle[r].clip, overlays: loco.idle[r].overlays ?? [] };
  return {
    gaits,
    stops,
    turnClips: { left90: tc.left90, right90: tc.right90, left135: tc.left135, right135: tc.right135, left180: tc.left180 ?? tc.turn180, right180: tc.right180 ?? tc.turn180 },
    turnRate: { relaxed: loco.turnRate?.relaxed ?? 120, alerted: loco.turnRate?.alerted ?? 180 },
    idle,
    clips,
  };
}

// Bands from the forge contract (N4-3): up to 112° the 90 clip, up to 157° the 135, beyond that the 180.
export function pickTurnClip(t: AnimTables, diffDeg: number): string | undefined {
  const a = Math.abs(diffDeg);
  // Sim convention: a lower facing is a left turn.
  const left = diffDeg < 0;
  if (a <= 112) return left ? t.turnClips.left90 : t.turnClips.right90;
  if (a <= 157) return left ? t.turnClips.left135 : t.turnClips.right135;
  return left ? t.turnClips.left180 : t.turnClips.right180;
}

// The stop whose start pose (a heel strike of the gait) is nearest the gait's current frame, either way round.
export function pickStopClip(t: AnimTables, gaitClip: string, gaitTime: number): string | undefined {
  const s = t.stops[gaitClip];
  const meta = t.clips.get(gaitClip);
  if (!s || !meta) return undefined;
  const frames = meta.duration * meta.fps;
  const f = (((gaitTime * meta.fps) % frames) + frames) % frames;
  const dist = (k: number) => {
    const d = Math.abs(f - k) % frames;
    return Math.min(d, frames - d);
  };
  return dist(s.left.fromFrame) <= dist(s.right.fromFrame) ? s.left.clip : s.right.clip;
}

export function gaitRate(g: GaitEntry, speed: number): number {
  return Math.min(RATE_MAX, Math.max(RATE_MIN, (speed / g.speed) * g.rate));
}

// A fast turn: full `capDegPerS` until TURN_EASE_DEG short of the target, then an exponential close at the same
// time constant, so 180 degrees at 1,440 deg/s lands within 5 degrees in about 0.13 s.
export function turnFacing(from: number, to: number, capDegPerS: number, dt: number): number {
  const d = wrapDeg(to - from);
  const a = Math.abs(d);
  const k = capDegPerS / TURN_EASE_DEG;
  let step: number;
  if (a <= TURN_EASE_DEG) step = a < 0.05 ? a : a * (1 - Math.exp(-k * dt));
  else if (a - capDegPerS * dt >= TURN_EASE_DEG) step = capDegPerS * dt;
  else {
    const rest = dt - (a - TURN_EASE_DEG) / capDegPerS;
    step = a - TURN_EASE_DEG + TURN_EASE_DEG * (1 - Math.exp(-k * rest));
  }
  return wrapDeg(from + Math.sign(d) * step);
}

// Eases `from` toward `to` (degrees) by at most capDegPerS * dt, slowing over the last few degrees.
export function easeFacing(from: number, to: number, capDegPerS: number, dt: number): number {
  const d = wrapDeg(to - from);
  const w = Math.min(capDegPerS, Math.abs(d) * 6);
  const step = Math.min(Math.abs(d), Math.max(w, 1) * dt);
  return wrapDeg(from + Math.sign(d) * step);
}

interface Once {
  clip: string;
  rate: number;
  // Freeze on the last frame (caught) instead of ending.
  hold?: boolean;
  interruptible?: boolean;
  // Facing when a root-turning clip started; the body takes the clip's turn when it ends.
  turnFrom?: number;
  // Next fade after the clip ends; 0 after a clip that turned or carried the root.
  fadeAfter: number;
  onEnd?: () => void;
}

interface Playing {
  clip: string;
  time: number;
  rate: number;
  loop: boolean;
  serial: number;
  fade: number;
  once?: Once;
}

export class AnimDriver {
  private readonly names: typeof DEFAULT_CLIPS;
  private readonly turnMin: number;
  private readonly moveStart: number;
  private readonly moveStop: number;
  private readonly stopShare: number;
  private readonly turnRate: number | undefined;
  private readonly turnClipMaxS: number | undefined;
  private readonly stopClipMaxS: number | undefined;
  private readonly stopMinTiles: number;
  private moveDist = 0;
  private serial = 0;
  private cur: Playing | null = null;
  private facing: number | null = null;
  private last: { x: number; z: number } | null = null;
  private speedEst = 0;
  private moving = false;
  private gait: string | null = null;
  private moveSpeed = 0;
  private prev: AnimFlags = {};
  private inside = false;
  private peekSide: "L" | "R" | null = null;
  private fadeNext = FADE_LOOP;
  private stillFor = 0;

  constructor(
    private readonly t: AnimTables,
    readonly role: AnimRole,
    opts: AnimDriverOptions = {},
  ) {
    this.names = { ...DEFAULT_CLIPS, ...opts.clipNames };
    this.turnMin = opts.turnClipMinDeg ?? 90;
    this.moveStart = opts.moveStart ?? 0.25;
    this.moveStop = opts.moveStop ?? 0.1;
    this.stopShare = opts.stopMinShare ?? 0.6;
    this.turnRate = opts.turnRateDegS;
    this.turnClipMaxS = opts.turnClipMaxS;
    this.stopClipMaxS = opts.stopClipMaxS;
    this.stopMinTiles = opts.stopMinTiles ?? 0;
  }

  private clipRate(clip: string, base: number, maxS: number | undefined): number {
    const d = this.t.clips.get(clip)?.duration ?? 0;
    return maxS && d > 0 ? Math.max(base, d / maxS) : base;
  }

  private has(name: string | undefined): name is string {
    return !!name && this.t.clips.has(name);
  }

  private start(clip: string, opts: { rate?: number; fade: number; once?: Once; time?: number }): void {
    const meta = this.t.clips.get(clip)!;
    this.cur = { clip, time: opts.time ?? 0, rate: opts.rate ?? 1, loop: !opts.once && meta.loop, serial: ++this.serial, fade: opts.fade, once: opts.once };
  }

  private once(clip: string, o: Omit<Once, "clip" | "fadeAfter" | "rate"> & { rate?: number; fadeAfter?: number; fade?: number }): boolean {
    if (!this.has(clip)) {
      o.onEnd?.();
      return false;
    }
    this.start(clip, { rate: o.rate, fade: o.fade ?? FADE_ONCE, once: { ...o, clip, rate: o.rate ?? 1, fadeAfter: o.fadeAfter ?? FADE_LOOP } });
    return true;
  }

  private loop(clip: string, rate: number, fade: number, keepPhase = false): void {
    if (this.cur && !this.cur.once && this.cur.clip === clip) {
      this.cur.rate = rate;
      return;
    }
    let time = 0;
    if (keepPhase && this.cur && !this.cur.once) {
      const a = this.t.clips.get(this.cur.clip)!;
      const b = this.t.clips.get(clip)!;
      time = ((this.cur.time % a.duration) / a.duration) * b.duration;
    }
    this.start(clip, { rate, fade, time });
    this.fadeNext = FADE_LOOP;
  }

  private pickGait(speed: number, f: AnimFlags): string | null {
    const ok = (k: string) => !!this.t.gaits[k] && this.has(this.t.gaits[k]!.clip);
    if (this.role === "player" && f.carrying && ok("player.drag")) return "player.drag";
    if (this.role === "player" && f.crouched && ok("player.crouch")) return "player.crouch";
    if (f.simGait && ok(SIM_GAIT[f.simGait])) return SIM_GAIT[f.simGait];
    const keys = ROLE_GAITS[this.role].filter(ok);
    if (!keys.length) return null;
    let best = keys[0]!;
    for (const k of keys) if (Math.abs(this.t.gaits[k]!.speed - speed) < Math.abs(this.t.gaits[best]!.speed - speed)) best = k;
    const cur = this.gait;
    if (cur && cur !== best && keys.includes(cur)) {
      const dc = Math.abs(this.t.gaits[cur]!.speed - speed);
      const db = Math.abs(this.t.gaits[best]!.speed - speed);
      if (dc - db < GAIT_HYSTERESIS) return cur;
    }
    return best;
  }

  private idleClip(f: AnimFlags): { clip: string; overlays: string[] } {
    if (f.crouched && this.has(this.names.crouchIdle)) return { clip: this.names.crouchIdle, overlays: [] };
    const r = this.t.idle[this.role];
    // The manifest's player idle is the crouch idle; a standing player must read as standing.
    if (r && this.has(r.clip) && !(this.role === "player" && r.clip === this.names.crouchIdle)) return r;
    return { clip: this.names.idle, overlays: r?.overlays ?? [] };
  }

  get visualFacing(): number | null {
    return this.facing;
  }

  // `posDt`: real time since the last position, when the caller clamps `dt` (a slow frame would read as speed).
  update(input: AnimInput, dt: number, posDt = dt): AnimCommand {
    const f = input.flags ?? {};
    const p = this.prev;
    const events: string[] = [];
    dt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;

    if (input.speed !== undefined) this.speedEst = input.speed;
    else if (this.last && posDt > 0) {
      const v = Math.hypot(input.x - this.last.x, input.z - this.last.z) / posDt;
      this.speedEst += (v - this.speedEst) * (1 - Math.exp(-posDt / SPEED_TAU));
      // Interpolated sim positions stop dead on a halt; snapping keeps the cruise speed for the stop-clip check
      // instead of letting the smoothed speed decay through it.
      this.stillFor = v < 1e-3 ? this.stillFor + posDt : 0;
      if (this.stillFor >= STILL_SNAP) this.speedEst = 0;
    }
    const stepDist = this.last ? Math.hypot(input.x - this.last.x, input.z - this.last.z) : 0;
    this.last = { x: input.x, z: input.z };
    const speed = this.speedEst;
    if (this.facing === null) this.facing = wrapDeg(input.facingDeg);

    // Advance the playing clip and fire the events it crosses.
    const c = this.cur;
    if (c) {
      const meta = this.t.clips.get(c.clip)!;
      const t0 = c.time;
      let t1 = t0 + dt * c.rate;
      if (c.once) {
        for (const e of meta.events) {
          const et = e.frame / meta.fps;
          if ((et > t0 || (t0 === 0 && et === 0)) && et <= t1) events.push(e.name);
        }
        if (c.once.hold) t1 = Math.min(t1, meta.duration);
      }
      c.time = t1;
      c.fade = 0;
    }

    const endOnce = (o: Once) => {
      if (o.turnFrom !== undefined) {
        const turn = this.t.clips.get(o.clip)?.turn ?? 0;
        this.facing = wrapDeg(o.turnFrom - turn);
      }
      this.cur = null;
      this.fadeNext = o.fadeAfter;
      o.onEnd?.();
    };
    // A cut-short turn keeps the share of the yaw it got through.
    const cutOnce = (fade: number) => {
      const o = this.cur?.once;
      if (!o) return;
      if (o.turnFrom !== undefined) {
        const m = this.t.clips.get(o.clip)!;
        this.facing = wrapDeg(o.turnFrom - (m.turn ?? 0) * Math.min(1, this.cur!.time / m.duration));
      }
      this.cur = null;
      this.fadeNext = fade;
    };
    if (this.cur?.once && !this.cur.once.hold && this.cur.time >= this.t.clips.get(this.cur.clip)!.duration) endOnce(this.cur.once);

    // Movement with hysteresis; a halt from a held gait speed plays that gait's stop.
    const wasMoving = this.moving;
    if (f.moveIntent === undefined) this.moving = this.moving ? speed > this.moveStop : speed > this.moveStart;
    else this.moving = f.moveIntent && (speed > 0.02 || (this.moving && this.stillFor < INTENT_STILL_S));
    const gait = this.moving ? this.pickGait(speed, f) : null;
    if (this.moving) this.moveSpeed = speed;
    if (this.moving && !wasMoving) this.moveDist = 0;
    if (this.moving || wasMoving) this.moveDist += stepDist;

    let downNow = false;
    const blocked = () => !!this.cur?.once && !this.cur.once.interruptible;

    if (f.down) {
      downNow = true;
      this.facing = wrapDeg(input.facingDeg);
      if (!p.down) {
        this.inside = false;
        this.peekSide = null;
        if (!this.once(this.names.knockedDown, { fadeAfter: FADE_ONCE })) this.cur = null;
      }
      if (!this.cur?.once) this.loop(this.has(this.names.lying) ? this.names.lying : this.names.idle, 1, this.fadeNext);
    } else if (f.caught) {
      if (!p.caught) this.once(this.names.caught, { hold: true, fade: FADE_STOP });
      if (!this.cur?.once) this.loop(this.idleClip(f).clip, 1, this.fadeNext);
    } else {
      if (p.down || p.caught) this.cur = null;
      // Edge-triggered one-shots, highest priority first.
      if (f.hidden && !p.hidden) {
        this.peekSide = null;
        if (!this.once(this.names.hideIn, { turnFrom: this.facing, fade: FADE_ONCE, fadeAfter: 0, onEnd: () => (this.inside = true) })) this.inside = true;
      } else if (!f.hidden && p.hidden) {
        this.inside = false;
        this.facing = wrapDeg(input.facingDeg);
        this.once(this.names.hideOut, { fade: 0, fadeAfter: FADE_STOP });
      } else if (f.stunned && !p.stunned) {
        this.once(this.names.stunned, { fade: FADE_STOP });
      } else if (f.carrying && !p.carrying) {
        this.once(this.names.pickup, {});
      } else if (!f.carrying && p.carrying) {
        this.once(this.names.drop, {});
      } else if (isKind(f.interact, "strike") && !isKind(p.interact, "strike")) {
        this.once(this.names.strike, { fade: FADE_STOP });
      } else if (isKind(f.interact, "use_high") && !isKind(p.interact, "use_high")) {
        this.once(this.names.useHigh, {});
      } else if (isKind(f.interact, "peek") && !isKind(p.interact, "peek") && !blocked()) {
        const side = f.interact!.side ?? "L";
        this.peekSide = side;
        this.once(`peek_${side}_in`, { fadeAfter: FADE_STOP });
      } else if (!isKind(f.interact, "peek") && this.peekSide) {
        const side = this.peekSide;
        this.peekSide = null;
        if (!blocked()) this.once(`peek_${side}_out`, { fadeAfter: FADE_STOP });
      } else if (!!f.crouched !== !!p.crouched && !this.moving && !blocked() && !f.carrying) {
        this.once(f.crouched ? this.names.crouchIn : this.names.crouchOut, { interruptible: true, fadeAfter: FADE_STOP });
      }

      const o = this.cur?.once;
      if (o && o.interruptible && this.moving) cutOnce(FADE_ONCE);

      if (!this.cur?.once) {
        if (this.inside) {
          this.loop(this.names.idle, 1, 0);
        } else if (this.peekSide && this.has(`peek_${this.peekSide}_hold`)) {
          this.loop(`peek_${this.peekSide}_hold`, 1, this.fadeNext);
        } else if (this.moving && gait) {
          const g = this.t.gaits[gait]!;
          const fade = this.gait && this.gait !== gait ? FADE_LOOP : this.fadeNext;
          this.loop(g.clip, gaitRate(g, speed), fade, !!this.gait);
        } else {
          const lastGait = this.gait ? this.t.gaits[this.gait] : undefined;
          const diff = wrapDeg(input.facingDeg - this.facing);
          const stop = wasMoving && lastGait && this.moveDist >= this.stopMinTiles && this.moveSpeed >= lastGait.speed * this.stopShare && this.cur && !this.cur.once && this.cur.clip === lastGait.clip ? pickStopClip(this.t, lastGait.clip, this.cur.time) : undefined;
          const turn = !f.crouched && !f.carrying && Math.abs(diff) >= this.turnMin ? pickTurnClip(this.t, diff) : undefined;
          if (stop && this.has(stop)) {
            this.once(stop, { rate: this.clipRate(stop, 1, this.stopClipMaxS), interruptible: true, fade: FADE_STOP, fadeAfter: FADE_STOP });
          } else if (turn && this.has(turn)) {
            // Authored at the relaxed rate; the alerted contract is 1.5x.
            this.once(turn, { rate: this.clipRate(turn, f.alerted ? this.t.turnRate.alerted / this.t.turnRate.relaxed : 1, this.turnClipMaxS), interruptible: true, turnFrom: this.facing, fadeAfter: 0 });
          } else if (f.carrying && this.has(this.t.gaits["player.drag"]?.clip)) {
            // No drag idle clip: hold the drag pose.
            this.loop(this.t.gaits["player.drag"]!.clip, 0, this.fadeNext);
          } else if (f.listening && this.has(this.names.listen)) {
            this.loop(this.names.listen, 1, this.fadeNext);
          } else {
            this.loop(this.idleClip(f).clip, 1, this.fadeNext);
          }
        }
      }
    }
    this.gait = this.moving ? gait : null;
    if (!this.moving) this.moveSpeed = wasMoving ? this.moveSpeed : 0;

    // Facing: held while a root-turning clip plays; otherwise eased at no more than the contract rate.
    const turning = this.cur?.once?.turnFrom !== undefined;
    if (!turning && !downNow) {
      if (this.inside) this.facing = wrapDeg(input.facingDeg);
      else {
        const g = this.gait ? this.t.gaits[this.gait] : undefined;
        const base = f.alerted ? this.t.turnRate.alerted : this.t.turnRate.relaxed;
        this.facing = this.turnRate ? turnFacing(this.facing, input.facingDeg, this.turnRate, dt) : easeFacing(this.facing, input.facingDeg, Math.max(base, g?.turnRate ?? 0), dt);
      }
    }
    this.prev = { ...f, interact: f.interact ? { ...f.interact } : null };

    const cur = this.cur!;
    const meta = this.t.clips.get(cur.clip)!;
    const overlays = cur.once || this.inside ? [] : this.gait && this.moving ? this.t.gaits[this.gait]!.overlays : cur.clip === this.idleClip(f).clip ? this.idleClip(f).overlays : [];
    return {
      clip: cur.clip,
      time: cur.loop ? cur.time % meta.duration : Math.min(cur.time, meta.duration),
      rate: cur.rate,
      loop: cur.loop,
      fade: cur.fade,
      serial: cur.serial,
      overlays,
      facingDeg: this.facing,
      visible: !this.inside,
      events,
      gait: this.moving ? this.gait : null,
      down: downNow,
    };
  }
}

function isKind(i: AnimInteract | null | undefined, kind: "strike" | "use_high" | "peek"): boolean {
  if (!i) return false;
  return kind === "strike" ? i.kind === "strike" || i.kind === "takedown" : i.kind === kind;
}
