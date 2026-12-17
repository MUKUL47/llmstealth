import type { Command, EntityId, World } from "@llmstealth/core";

// Route ghost (owner answer 2, 2026-12-17): holding the key shows each known guard's next 6 s of routine and slows
// time. The forecast runs a disposable copy of the run with no further input; the live run is never touched.
export const FORECAST_SECONDS = 6;
export const TICK_HZ = 20;
export const FORECAST_TICKS = FORECAST_SECONDS * TICK_HZ;
// Time scale while the key is held, and how fast it eases there and back (seconds to about 63 %).
export const SLOW_SCALE = 0.3;
export const SCALE_EASE_S = 0.08;
export const REFRESH_S = 0.5;
// Samples per path: one every SAMPLE_EVERY ticks is enough for a dotted line and an end-facing tick.
const SAMPLE_EVERY = 2;

export interface ForkSession {
  world: World;
  sched: { step(): void; commands: { push(c: Command): void } };
  player: EntityId;
}
export interface Forkable {
  session: ForkSession;
}

export interface RouteSample {
  tick: number;
  x: number;
  y: number;
  rot: number;
}

export interface RouteForecast {
  // "routine": what the guards do if nothing changes (player standing still, no director orders; the demo sim has no
  // director, so nothing to switch off yet).
  label: "routine";
  fromTick: number;
  toTick: number;
  paths: Map<EntityId, RouteSample[]>;
}

type Pose = { x: number; y: number; rot: number };

const poseOf = (world: World, id: EntityId): Pose | undefined => {
  const T = world.componentType("transform");
  return T ? (world.get(id, T as never) as Pose | undefined) : undefined;
};

// Steps `run` FORECAST_TICKS ahead with the player stopped and records the given guards, a slice per frame so the
// press never hitches. `run` is consumed: pass a fork, never the live run.
export class ForecastJob {
  private readonly s: ForkSession;
  private readonly from: number;
  private readonly ids: EntityId[];
  private readonly paths = new Map<EntityId, RouteSample[]>();
  private done = 0;

  constructor(
    run: Forkable,
    ids: Iterable<EntityId>,
    private readonly ticks = FORECAST_TICKS,
  ) {
    this.s = run.session;
    this.from = this.s.world.tick;
    this.ids = [...ids];
    this.s.sched.commands.push({ tick: this.from, source: "forecast", actor: this.s.player, type: "move", payload: { ix: 0, iy: 0, gait: "walk" } });
    this.sample();
  }

  private sample(): void {
    const w = this.s.world;
    for (const id of this.ids) {
      if (!w.isAlive(id)) continue;
      const p = poseOf(w, id);
      if (!p) continue;
      let list = this.paths.get(id);
      if (!list) this.paths.set(id, (list = []));
      list.push({ tick: w.tick, x: p.x, y: p.y, rot: p.rot });
    }
  }

  // Undefined until the last tick has run.
  step(budgetMs: number, now: () => number = () => performance.now()): RouteForecast | undefined {
    const until = now() + budgetMs;
    while (this.done < this.ticks) {
      this.s.sched.step();
      this.done++;
      if (this.done % SAMPLE_EVERY === 0 || this.done === this.ticks) this.sample();
      if (now() >= until) break;
    }
    return this.done < this.ticks ? undefined : { label: "routine", fromTick: this.from, toTick: this.s.world.tick, paths: this.paths };
  }
}

export function forecastRoutes(run: Forkable, ids: Iterable<EntityId>, ticks = FORECAST_TICKS): RouteForecast {
  return new ForecastJob(run, ids, ticks).step(Infinity)!;
}

// A copy of the live run made the way rewind makes one: a fresh start fed the same command log (the sim keeps state
// in WeakMaps outside the ECS, so there is no snapshot to clone). One spare is kept warm in the background under a
// per-frame time budget; take() hands it over once it stands at the live tick and starts the next one from zero.
export class ReplayFork<T extends Forkable> {
  private spare: T | undefined;
  private idx = 0;
  private lastFed: Command | undefined;

  constructor(
    private readonly start: () => T,
    private readonly log: () => readonly Command[],
  ) {}

  get tick(): number {
    return this.spare?.session.world.tick ?? -1;
  }

  // Advances the spare toward `to` until `budgetMs` of wall time is spent; true once it stands at `to`.
  pump(to: number, budgetMs: number, now: () => number = () => performance.now()): boolean {
    const log = this.log();
    // A rewind or checkpoint restart cuts the log: anything already fed past the cut is another timeline.
    if (this.spare && (this.idx > log.length || (this.idx > 0 && log[this.idx - 1] !== this.lastFed) || this.spare.session.world.tick > to)) this.spare = undefined;
    if (!this.spare) {
      this.spare = this.start();
      this.idx = 0;
      this.lastFed = undefined;
    }
    const s = this.spare.session;
    const until = now() + budgetMs;
    while (s.world.tick < to) {
      const t = s.world.tick;
      while (this.idx < log.length && log[this.idx]!.tick <= t) s.sched.commands.push((this.lastFed = log[this.idx++]!));
      s.sched.step();
      if (now() >= until) break;
    }
    return s.world.tick === to;
  }

  // The spare, standing at `to` with every logged command before `to` fed; the caller owns it from here.
  take(to: number): T | undefined {
    const s = this.spare?.session;
    if (!s || s.world.tick !== to) return undefined;
    const log = this.log();
    // Commands stamped `to` were sent this frame and run in step `to`, as on the live run.
    while (this.idx < log.length && log[this.idx]!.tick <= to) s.sched.commands.push(log[this.idx++]!);
    const run = this.spare;
    this.spare = undefined;
    return run;
  }

  reset(): void {
    this.spare = undefined;
  }
}

// Eases the game clock to SLOW_SCALE while held and back to 1 after; frame-rate independent.
export class HeldTimeScale {
  value = 1;

  update(held: boolean, realDt: number, reducedMotion = false): number {
    const want = held ? SLOW_SCALE : 1;
    if (reducedMotion) return (this.value = want);
    const k = 1 - Math.exp(-Math.max(0, realDt) / SCALE_EASE_S);
    this.value += (want - this.value) * k;
    if (Math.abs(this.value - want) < 1e-3) this.value = want;
    return this.value;
  }
}

export interface RouteGhostOptions<T extends Forkable> {
  fork: ReplayFork<T>;
  // Fixed replay budget per frame (tests); by default a share of the frame's own length, so a slow machine still
  // catches up: about 1 ms idle and 4 ms held at 60 fps.
  idleBudgetMs?: number;
  heldBudgetMs?: number;
}

// The key, the clock and the forecast together: call update() once per frame with the live tick and the guards the
// player knows now (owner rule 1: the forecast never draws a guard the player can't see).
export class RouteGhost<T extends Forkable> {
  readonly scale = new HeldTimeScale();
  forecast: RouteForecast | undefined;
  private job: ForecastJob | undefined;
  private madeAt = -Infinity;
  private idleMs = 1;
  private heldMs = 4;

  constructor(private readonly opts: RouteGhostOptions<T>) {}

  update(held: boolean, liveTick: number, known: Iterable<EntityId>, realDt: number, nowS: number, reducedMotion = false): { scale: number; forecast: RouteForecast | undefined; pending: boolean } {
    const scale = this.scale.update(held, realDt, reducedMotion);
    this.idleMs = this.opts.idleBudgetMs ?? Math.max(0.5, 60 * realDt);
    this.heldMs = this.opts.heldBudgetMs ?? Math.max(2, 240 * realDt);
    if (!held) {
      this.forecast = undefined;
      this.job = undefined;
      this.madeAt = -Infinity;
      this.opts.fork.pump(liveTick, this.idleMs);
      return { scale, forecast: undefined, pending: false };
    }
    if (this.job) {
      const f = this.job.step(this.heldMs);
      if (f) (this.forecast = f), (this.job = undefined);
    } else {
      const ready = this.opts.fork.pump(liveTick, this.heldMs);
      if (ready && nowS - this.madeAt >= REFRESH_S) {
        const run = this.opts.fork.take(liveTick);
        if (run) {
          this.madeAt = nowS;
          this.job = new ForecastJob(run, known);
          const f = this.job.step(this.heldMs);
          if (f) (this.forecast = f), (this.job = undefined);
        }
      }
    }
    return { scale, forecast: this.forecast, pending: !this.forecast };
  }
}

// The part of a path still ahead of `tick`, for drawing as the slowed clock walks along it.
export function pathAhead(path: readonly RouteSample[], tick: number): RouteSample[] {
  const i = path.findIndex((p) => p.tick >= tick);
  return i < 0 ? [] : path.slice(Math.max(0, i - 1));
}

// Lure forecast (owner answer 3, 2026-12-17): an assist scaled by difficulty, on for easy and normal, off on hard, and
// using it costs the ghost star. Only the hook and the setting exist so far; the forecast itself comes later.
export type ForecastDifficulty = "easy" | "normal" | "hard";

export function lureForecastEnabled(difficulty: ForecastDifficulty, override?: boolean): boolean {
  return override ?? difficulty !== "hard";
}

export class LureForecastHook {
  // Set on first use in a run; the debrief voids the ghost star from it.
  used = false;

  constructor(private readonly enabled: () => boolean) {}

  // Called by the (future) lure forecast before it draws; false means the assist is off and nothing is shown.
  use(): boolean {
    if (!this.enabled()) return false;
    this.used = true;
    return true;
  }

  get costsGhost(): boolean {
    return this.used;
  }

  reset(): void {
    this.used = false;
  }
}
