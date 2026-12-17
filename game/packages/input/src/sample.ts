import type { Command } from "@llmstealth/core";
import { quantizeStick } from "@llmstealth/gameplay-base";
import { ACTIONS, MOVE_COMMAND, type ActionId, type Gait, type MovePayload } from "./actions.js";
import type { Bindings } from "./bindings.js";

// Raw device state at one 20 Hz sample, as plain data: tests and replays build it without a DOM.
export interface PadFrame {
  axes: number[];
  pressed: boolean[];
}

export interface RawFrame {
  keys: string[];
  mouse: number[];
  pad: PadFrame | null;
}

export const EMPTY_FRAME: RawFrame = { keys: [], mouse: [], pad: null };

export interface SampleState {
  tick: number;
  actor: number;
  now: RawFrame;
  // The previous sample; null on the first tick. Presses are edges, so they need it.
  prev: RawFrame | null;
  bindings: Bindings;
}

function held(f: RawFrame, b: Bindings, action: ActionId): boolean {
  if (b.keys[action]?.some((k) => f.keys.includes(k))) return true;
  if (b.mouse[action]?.some((m) => f.mouse.includes(m))) return true;
  return !!f.pad && !!b.pad[action]?.some((i) => f.pad!.pressed[i]);
}

function axis(f: RawFrame, b: Bindings, neg: ActionId, pos: ActionId): number {
  return (held(f, b, pos) ? 1 : 0) - (held(f, b, neg) ? 1 : 0);
}

export function moveIntent(f: RawFrame, b: Bindings): MovePayload {
  const crouch = held(f, b, "crouch");
  const sneak = held(f, b, "sneak");
  const run = held(f, b, "run");
  // Crouched you cannot run, so crouch wins over everything.
  const gaitOf = (light: boolean): Gait => (crouch ? "crouch" : sneak ? "sneak" : run ? "run" : light ? "sneak" : "walk");

  // Digital directions (keys, d-pad) win over the stick so a resting thumb on a drifting stick cannot fight them.
  const dx = axis(f, b, "moveLeft", "moveRight");
  const dy = axis(f, b, "moveUp", "moveDown");
  if (dx || dy) return { ...quantizeStick(dx, dy, 0), gait: gaitOf(false) };

  if (f.pad) {
    const { ix, iy } = quantizeStick(f.pad.axes[b.stick.xAxis] ?? 0, f.pad.axes[b.stick.yAxis] ?? 0, b.stick.deadzone);
    if (ix || iy) return { ix, iy, gait: gaitOf(ix * ix + iy * iy <= b.stick.sneakTilt * b.stick.sneakTilt) };
  }
  return { ix: 0, iy: 0, gait: gaitOf(false) };
}

const sameMove = (a: MovePayload, b: MovePayload) => a.ix === b.ix && a.iy === b.iy && a.gait === b.gait;

// Pure: the same state always gives the same commands. A move command is sent only when intent changes, so a
// recording holds edges, not 20 copies a second of the same stick position.
export function sample(s: SampleState): Command[] {
  const out: Command[] = [];
  const cmd = (type: string, payload?: unknown): Command => ({ tick: s.tick, source: "input", actor: s.actor, type, ...(payload === undefined ? {} : { payload }) });

  const move = moveIntent(s.now, s.bindings);
  if (!s.prev || !sameMove(move, moveIntent(s.prev, s.bindings))) {
    // Nothing held on the very first tick is not news.
    if (s.prev || move.ix || move.iy) out.push(cmd(MOVE_COMMAND, move));
  }

  for (const a of ACTIONS) {
    if (a.kind !== "press" || !a.command) continue;
    if (held(s.now, s.bindings, a.id) && !(s.prev && held(s.prev, s.bindings, a.id))) out.push(cmd(a.command));
  }
  return out;
}

// Steer-to-cursor movement: a direction as an integer vector on the 1024 scale (the face table's degToVec), turned
// into the very intent a fully tilted stick pointing the same way gives, so both inputs walk identically.
export function steerIntent(fx: number, fy: number, gait: Gait): MovePayload {
  const { ix, iy } = quantizeStick(fx / 1024, fy / 1024, 0);
  return { ix, iy, gait };
}
