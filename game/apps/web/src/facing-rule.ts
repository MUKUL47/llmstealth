import { degOf, turnToward } from "@llmstealth/client";

// Loop 1 (gameplay critic 1 and 2, UX critic 1): the sim facing snaps in one 20 Hz tick, and the renderer eases the
// body round in about 0.13 s. The old 24 per tick left the player walking backwards for 0.4 s per reversal.
export const TURN_STEP = 180;

// Where the player wants to face this tick, before the turn rate. Any move (keys, stick, click route, steer) faces
// the way he travels: there are no strafe or backpedal clips, so facing the cursor while walking read as moving in
// reverse. Standing still, the pad's right stick may turn him; the mouse never does.
export function wantedFacing(move: { ix: number; iy: number }, standingStickDeg: number | undefined): number | undefined {
  return degOf(move.ix, move.iy) ?? standingStickDeg;
}

// The heading to send with this tick's face command, or undefined when it would not change.
export function nextFacing(cur: number, want: number | undefined, last: number | undefined): number | undefined {
  if (want === undefined) return undefined;
  const next = turnToward(((Math.round(cur) % 360) + 360) % 360, want, TURN_STEP);
  return next === last ? undefined : next;
}

// Loop 2 (FIXLIST C6, gameplay 6-7): from a standstill, a move key that asks for a turn of at least TAP_TURN_MIN_DEG
// turns him first and holds the step back for TAP_TURN_MS after the key went down. A key let go inside that window
// was a tap: a turn in place, with the standing turn clip, instead of a 0.25-tile shuffle. A key still held walks.
export const TAP_TURN_MS = 130;
export const TAP_TURN_MIN_DEG = 60;

export class TapTurn {
  // Key-down time of the move being held back; null while moving freely; undefined with no move wanted.
  private since: number | null | undefined;

  // Whether this tick's move may translate. `standing`: no move was being sent; `errDeg`: wanted heading minus facing.
  allow(wanted: boolean, standing: boolean, errDeg: number, pressedAt: number, now: number): boolean {
    if (!wanted) {
      this.since = undefined;
      return true;
    }
    if (this.since === undefined) {
      if (!standing || Math.abs(errDeg) < TAP_TURN_MIN_DEG) {
        this.since = null;
        return true;
      }
      this.since = Math.min(pressedAt, now);
    }
    if (this.since === null) return true;
    if (now - this.since >= TAP_TURN_MS) {
      this.since = null;
      return true;
    }
    return false;
  }

  reset(): void {
    this.since = undefined;
  }
}
