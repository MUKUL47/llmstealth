import type { Command } from "@llmstealth/core";
import type { PlaySession } from "./play.js";

export const TICKS_PER_SECOND = 20;
export const REWIND_TICKS = 10 * TICKS_PER_SECOND;
// The trailing run stays this far behind live, so a rewind of up to this many ticks is a short catch-up from it.
export const TRAIL_TICKS = 15 * TICKS_PER_SECOND;

export interface Rewindable {
  session: PlaySession;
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

  constructor(private readonly start: () => T) {
    this.live = this.track(start());
    this.trail = start();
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

  rewindFromCaught(caughtTick: number): T {
    return this.rewindTo(caughtTick - REWIND_TICKS);
  }

  // State at tick T is the state before step T ran, so commands stamped T and later belong to the discarded future.
  rewindTo(tick: number): T {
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
    this.rewinds++;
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
