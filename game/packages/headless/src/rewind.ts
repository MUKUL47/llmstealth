import type { Command, GameEvent } from "@llmstealth/core";
import type { PlaySession } from "./play.js";

export const TICKS_PER_SECOND = 20;
export const REWIND_TICKS = 10 * TICKS_PER_SECOND;
// The trailing run stays this far behind live, so a rewind of up to this many ticks is a short catch-up from it.
export const TRAIL_TICKS = 15 * TICKS_PER_SECOND;
// Critic round 3 GI-14 (owner yes): rewind goes back to the last calm moment, not a fixed 10 s, so it never drops you
// mid-chase. Normal has this many per level; the host passes Infinity for unlimited or 0 for none.
export const REWIND_CHARGES_NORMAL = 3;
// The incident that ended in the catch starts with the chase or search it grew from (npc `state` events into these),
// reached back through any notice or spot no more than CALM_GAP_TICKS before it; the rewind lands CALM_MARGIN_TICKS
// before that first sign.
const TENSE_STATES = new Set(["chase", "search", "detain"]);
const SIGNS = new Set(["notice", "spot", "hide_seen", "disguise_blown"]);
export const CALM_GAP_TICKS = 10 * TICKS_PER_SECOND;
export const CALM_MARGIN_TICKS = 2 * TICKS_PER_SECOND;

// The tick to rewind to for a catch at `caughtTick`. With no tense state on record (a catch the log cannot explain),
// the old fixed 10 s.
export function calmTick(events: readonly GameEvent[], caughtTick: number): number {
  const tense = new Set<number>();
  let periodStart = -1;
  let upTo = 0;
  for (; upTo < events.length && events[upTo]!.tick <= caughtTick; upTo++) {
    const e = events[upTo]!;
    if (e.type !== "state") continue;
    const p = e.payload as { npc?: number; to?: unknown };
    if (typeof p.npc !== "number") continue;
    if (TENSE_STATES.has(String(p.to))) {
      if (tense.size === 0) periodStart = e.tick;
      tense.add(p.npc);
    } else tense.delete(p.npc);
  }
  if (periodStart < 0) return Math.max(0, caughtTick - REWIND_TICKS);
  let start = periodStart;
  for (let i = upTo - 1; i >= 0; i--) {
    const e = events[i]!;
    if (e.tick > start || !SIGNS.has(e.type)) continue;
    if (start - e.tick > CALM_GAP_TICKS) break;
    start = e.tick;
  }
  return Math.max(0, start - CALM_MARGIN_TICKS);
}

export interface Rewindable {
  session: PlaySession;
}

export interface RewindOptions {
  // Rewinds allowed this level; Infinity is unlimited.
  charges?: number;
}

// Rewind by deterministic replay, not world snapshots: npc, senses, rules, zones and occupancy keep per-world state in
// WeakMaps outside the ECS, which a serialized world would miss. A fresh start fed the same command log reaches the
// same stateHash at every tick (restart test), so a replay is exact. To keep a rewind fast, a second run trails live
// by TRAIL_TICKS, fed the same log; rewinding steps it forward to the target and it becomes live. Only two runs ever
// exist, and the log holds only commands before the live tick.
export class RunRewind<T extends Rewindable> {
  private log: Command[] = [];
  private live: T;
  private trail: T;
  private trailIdx = 0;
  rewinds = 0;
  readonly charges: number;

  constructor(
    private readonly start: () => T,
    opts: RewindOptions = {},
  ) {
    this.charges = opts.charges ?? Infinity;
    this.live = this.track(start());
    this.trail = start();
  }

  // Charges left; Infinity when unlimited.
  get left(): number {
    return Math.max(0, this.charges - this.rewinds);
  }

  get canRewind(): boolean {
    return this.left > 0;
  }

  // Where a rewind from this catch would land, for the caught card ("Back to 23 s ago").
  targetFor(caughtTick: number): number {
    return calmTick(this.live.session.events ?? [], caughtTick);
  }

  get current(): T {
    return this.live;
  }

  get commands(): readonly Command[] {
    return this.log;
  }

  get trailTick(): number {
    return this.trail.session.world.tick;
  }

  // Call once per frame; normal play needs one trail tick per live tick, so a small budget keeps up.
  pump(budget = 40): void {
    const want = Math.max(0, this.live.session.world.tick - TRAIL_TICKS);
    const to = Math.min(want, this.trail.session.world.tick + budget);
    this.trailIdx = this.advance(this.trail, this.trailIdx, to);
  }

  // Spends a charge; with none left it returns the live run unchanged.
  rewindFromCaught(caughtTick: number): T {
    if (!this.canRewind) return this.live;
    return this.rewindTo(this.targetFor(caughtTick));
  }

  // State at tick T is the state before step T ran, so commands stamped T and later belong to the discarded future.
  rewindTo(tick: number): T {
    const run = this.restartAt(tick);
    this.rewinds++;
    return run;
  }

  // The same replay without spending a charge: a checkpoint restart, which works with charges 0 (Hard) too.
  restartAt(tick: number): T {
    const to = Math.max(0, Math.min(tick, this.live.session.world.tick));
    let keep = this.log.length;
    while (keep > 0 && this.log[keep - 1]!.tick >= to) keep--;
    this.log.length = keep;
    let base: T;
    let idx: number;
    if (this.trail.session.world.tick <= to) {
      base = this.trail;
      idx = this.trailIdx;
    } else {
      base = this.start();
      idx = 0;
    }
    this.advance(base, idx, to);
    this.live = this.track(base);
    this.trail = this.start();
    this.trailIdx = 0;
    return this.live;
  }

  private advance(run: T, idx: number, to: number): number {
    const s = run.session;
    while (s.world.tick < to) {
      const t = s.world.tick;
      while (idx < this.log.length && this.log[idx]!.tick <= t) s.sched.commands.push(this.log[idx++]!);
      s.sched.step();
    }
    return idx;
  }

  private track(run: T): T {
    const s = run.session;
    s.command = (type, payload) => {
      const c: Command = { tick: s.world.tick, source: "script", actor: s.player, type, payload: structuredClone(payload) };
      this.log.push(c);
      s.sched.commands.push(c);
    };
    return run;
  }
}
