import type { Layer, Range, SoundDef } from "./types.js";

export interface Voice {
  id: number;
  sound: string;
  priority: number;
  start: number;
  end: number;
}

export interface AdmitRequest {
  sound: string;
  now: number;
  length: number;
  cooldown: number;
  maxPerSound: number;
  priority: number;
}

export type Admit = { ok: false; why: "cooldown" | "busy" } | { ok: true; voice: Voice; steal: number[] };

// Cooldowns, a per-sound voice cap and a global cap. A full sound steals its own oldest voice (a new footstep
// replaces the old one); a full mix steals the lowest-priority, oldest voice, and only if it ranks below the newcomer.
export class VoiceGate {
  private voices: Voice[] = [];
  private lastStart = new Map<string, number>();
  private seq = 1;

  constructor(private readonly maxTotal: number) {}

  reset(): void {
    this.voices = [];
    this.lastStart.clear();
  }

  active(now: number): Voice[] {
    this.voices = this.voices.filter((v) => v.end > now);
    return this.voices;
  }

  admit(r: AdmitRequest): Admit {
    const last = this.lastStart.get(r.sound);
    if (last !== undefined && r.now - last < r.cooldown) return { ok: false, why: "cooldown" };
    const live = this.active(r.now);
    const steal: number[] = [];
    const same = live.filter((v) => v.sound === r.sound);
    if (same.length >= r.maxPerSound) steal.push(same[0]!.id);
    if (steal.length === 0 && live.length >= this.maxTotal) {
      const victim = [...live].sort((a, b) => a.priority - b.priority || a.start - b.start)[0]!;
      if (victim.priority >= r.priority) return { ok: false, why: "busy" };
      steal.push(victim.id);
    }
    this.voices = live.filter((v) => !steal.includes(v.id));
    const voice: Voice = { id: this.seq++, sound: r.sound, priority: r.priority, start: r.now, end: r.now + r.length };
    this.voices.push(voice);
    this.lastStart.set(r.sound, r.now);
    return { ok: true, voice, steal };
  }
}

const hi = (v: unknown, fallback: number): number => {
  if (Array.isArray(v)) return Math.max(...(v as number[]));
  return typeof v === "number" ? v : fallback;
};

// Upper bound of a recipe's length in seconds, from its envelopes, delays and repeats; the gate uses it to free voices.
export function recipeLength(def: Pick<SoundDef, "layers" | "fx">): number {
  let end = 0;
  for (const l of (def.layers ?? []) as Layer[]) {
    if (l.type === "murmur") {
      end = Math.max(end, hi(l.delay, 0) + murmurLength(l));
      continue;
    }
    const env = (l.env ?? {}) as Record<string, unknown>;
    const hold = env.hold === "dur" ? 0 : hi(env.hold, 0);
    const one = hi(env.a, 0.005) + hi(env.d, 0.1) + hold + hi(env.r, 0.02);
    const rep = l.repeat as { count: Range; interval: Range } | undefined;
    const reps = rep ? (hi(rep.count, 1) - 1) * hi(rep.interval, 0) : 0;
    end = Math.max(end, hi(l.delay, 0) + reps + one);
  }
  return end + (def.fx?.echo?.tailSec ?? 0);
}

// Upper bound of a murmur layer: every syllable at its longest plus its longest gap.
export function murmurLength(l: Layer): number {
  return hi(l.syllables, 3) * (hi(l.syllable, 0.12) + hi(l.gap, 0.05)) + 0.06;
}
