// The "you were seen" beat (3D critic round 2, fix 4), after Shadow Tactics (the game slows and turns the view to the
// spotter) and Mark of the Ninja (be very explicit when you are seen): a short slow-down, a camera nudge toward the
// guard, an edge cue for one off screen, and a popping "!". All of it is brief and none of it holds input.

export const STAGES = ["unaware", "curious", "suspicious", "alerting", "spotted"] as const;
export const SLOW_S = 0.25;
export const SLOW_SCALE = 0.3;
export const NUDGE_S = 0.6;
// About 20 px at the default zoom: the old 1.4 tiles (70 px) yanked the view while the player was steering.
export const NUDGE_TILES = 0.4;
// The beat (slow-down and nudge) is for being seen, not for every stage up: one per spot (loop 1, gameplay critic 7).
export const BEAT_LEVEL = 4;
// A guard must fall back this low before a new spot by him counts as a new beat.
const REARM_LEVEL = 1;
export const POP_S = 0.4;
export const CUE_S = 2;

export interface SpotEvent {
  id: number;
  level: number;
  at: number;
  x: number;
  y: number;
}

export const stageLevel = (s: string | undefined): number => STAGES.indexOf((s ?? "unaware") as (typeof STAGES)[number]);

export class SpotFx {
  private last = new Map<number, SpotEvent>();
  private slowAt = -Infinity;
  private nudgeOf: SpotEvent | undefined;
  private beaten = new Set<number>();
  beats = 0;

  // A stage change for guard `id` at `now` (s); true on a stage up (icon pop and edge cue). Only the first crossing
  // into "spotted" since the guard last calmed down also slows the sim and nudges the camera.
  stage(id: number, from: string | undefined, to: string, now: number, at: { x: number; y: number }): boolean {
    const a = stageLevel(from);
    const b = stageLevel(to);
    if (b <= REARM_LEVEL) this.beaten.delete(id);
    if (b <= Math.max(0, a)) return false;
    const e = { id, level: b, at: now, x: at.x, y: at.y };
    this.last.set(id, e);
    if (b >= BEAT_LEVEL && !this.beaten.has(id)) {
      this.beaten.add(id);
      this.beats++;
      this.slowAt = now;
      this.nudgeOf = e;
    }
    return true;
  }

  // Keeps a guard's cue on him as he moves.
  track(id: number, x: number, y: number): void {
    const e = this.last.get(id);
    if (e) (e.x = x), (e.y = y);
  }

  // Sim speed factor: held low for the first third, then eased back to 1.
  timeScale(now: number): number {
    const u = (now - this.slowAt) / SLOW_S;
    if (u < 0 || u >= 1) return 1;
    if (u < 1 / 3) return SLOW_SCALE;
    const k = (u - 1 / 3) * 1.5;
    return SLOW_SCALE + (1 - SLOW_SCALE) * k * k * (3 - 2 * k);
  }

  // Floor offset (tiles) for the camera target: out toward the spotter and back, a sine bump over NUDGE_S.
  nudge(now: number, player: { x: number; y: number }, reducedMotion = false): { x: number; y: number } {
    const e = this.nudgeOf;
    if (!e || reducedMotion) return { x: 0, y: 0 };
    const u = (now - e.at) / NUDGE_S;
    if (u < 0 || u >= 1) return { x: 0, y: 0 };
    const dx = e.x - player.x;
    const dy = e.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 1e-3) return { x: 0, y: 0 };
    const len = Math.min(NUDGE_TILES, d * 0.4) * Math.sin(Math.PI * u);
    return { x: (dx / d) * len, y: (dy / d) * len };
  }

  // Scale factor for the guard's stage icon: a quick overshoot and settle after a stage up, else 1.
  pop(id: number, now: number): number {
    const e = this.last.get(id);
    const u = e ? (now - e.at) / POP_S : 1;
    if (u < 0 || u >= 1) return 1;
    return 1 + 0.8 * Math.sin(Math.PI * Math.min(1, u * 1.6)) * (1 - u);
  }

  // Guards that stepped up recently, for the edge cue; `fade` runs 1 to 0 over CUE_S.
  cues(now: number): (SpotEvent & { fade: number })[] {
    const out: (SpotEvent & { fade: number })[] = [];
    for (const e of this.last.values()) {
      const u = (now - e.at) / CUE_S;
      if (u >= 0 && u < 1) out.push({ ...e, fade: 1 - u });
    }
    return out;
  }

  clear(): void {
    this.last.clear();
    this.slowAt = -Infinity;
    this.nudgeOf = undefined;
    this.beaten.clear();
    this.beats = 0;
  }
}

// Where an edge cue sits for a spotter at screen point `p` (CSS px) in a w x h view, `pad` px in from the edge:
// undefined while he is on screen; else the edge point on the line from the screen centre and its angle (radians).
export function edgeCue(p: { x: number; y: number }, w: number, h: number, pad: number): { x: number; y: number; angle: number } | undefined {
  if (p.x >= pad && p.x <= w - pad && p.y >= pad && p.y <= h - pad) return undefined;
  const cx = w / 2;
  const cy = h / 2;
  const dx = p.x - cx;
  const dy = p.y - cy;
  const sx = dx === 0 ? Infinity : (cx - pad) / Math.abs(dx);
  const sy = dy === 0 ? Infinity : (cy - pad) / Math.abs(dy);
  const s = Math.min(sx, sy);
  return { x: cx + dx * s, y: cy + dy * s, angle: Math.atan2(dy, dx) };
}
