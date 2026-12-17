import type { TriggerDef } from "./triggers.js";
import { priorityOf } from "./triggers.js";
import type { TriggerHit } from "./types.js";

export interface BrakeConfig {
  cooldownTicks: number;
  pendingMax: number;
  pendingMaxAgeTicks: number;
}

// 20 ticks a second: 15 s shared cooldown, 3 queued triggers at most, each kept 30 s.
export const DEFAULT_BRAKES: BrakeConfig = { cooldownTicks: 300, pendingMax: 3, pendingMaxAgeTicks: 600 };

export interface BrakeState {
  causes: string[];
  pending: TriggerHit[];
  lastCall: number;
  inflight: string;
}

export const freshBrakes = (): BrakeState => ({ causes: [], pending: [], lastCall: -1_000_000, inflight: "" });

export type BrakeVerdict = { go: true } | { go: false; queued: boolean; why: string; dropped?: { hit: TriggerHit; why: string } };

// Pure over plain state so it hashes and replays; ticks only, never wall time.
export function admit(s: BrakeState, cfg: BrakeConfig, defs: readonly TriggerDef[], hit: TriggerHit, tick: number): BrakeVerdict {
  if (s.causes.includes(hit.cause) || s.pending.some((p) => p.cause === hit.cause)) return { go: false, queued: false, why: "already called for this cause" };
  const wait = s.inflight ? "another call is in flight" : tick - s.lastCall < cfg.cooldownTicks ? `shared cooldown, ${cfg.cooldownTicks - (tick - s.lastCall)} ticks left` : "";
  if (!wait) return { go: true };
  // A busy director queues the trigger instead of burning its cause, so it still gets its call when the brakes release.
  s.pending.push(hit);
  s.pending.sort((a, b) => priorityOf(defs, a.kind) - priorityOf(defs, b.kind) || a.tick - b.tick || (a.cause < b.cause ? -1 : a.cause > b.cause ? 1 : 0));
  let dropped: { hit: TriggerHit; why: string } | undefined;
  if (s.pending.length > cfg.pendingMax) dropped = { hit: s.pending.pop()!, why: "queue full, lowest priority dropped" };
  return { go: false, queued: true, why: wait, dropped };
}

export function ready(s: BrakeState, cfg: BrakeConfig, tick: number): boolean {
  return !s.inflight && tick - s.lastCall >= cfg.cooldownTicks;
}
