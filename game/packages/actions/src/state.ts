import type { ComponentType } from "@llmstealth/core";

export const MOVE_MODES = ["sneak", "walk", "run", "crouch"] as const;
export type MoveMode = (typeof MOVE_MODES)[number];

// Read by senses (by id) for low-prop sight blocking. Added on the first crouch only, so worlds that never crouch keep
// their state hash.
export interface Stance {
  crouched: boolean;
}
export const Stance: ComponentType<Stance> = {
  id: "stance",
  defaults: () => ({ crouched: false }),
  schema: { crouched: { kind: "bool" } },
};

// The one action slot of an actor, kept in the world (not in plugin memory) so it is part of the state hash and a save.
// Fields are flat rather than a per-action args object: component schemas only hash and validate flat, typed data.
export interface ActorAction {
  // Running action id; "" when idle.
  current: string;
  elapsed: number;
  // Entity id of the action's target; 0 is none (entity ids start at 1).
  target: number;
  verb: string;
  ix: number;
  iy: number;
  mode: MoveMode;
  // Last non-zero move intent, or the face heading once the actor has a Facing; (0, 0) until either, then the
  // mover's heading stands in.
  fx: number;
  fy: number;
  // What the UI shows for the use key, refreshed every tick by actions.prompt.
  promptTarget: number;
  promptVerb: string;
}

const int = (min: number, max: number) => ({ kind: "number", int: true, min, max }) as const;

export const ActorAction: ComponentType<ActorAction> = {
  id: "action",
  defaults: () => ({ current: "", elapsed: 0, target: 0, verb: "", ix: 0, iy: 0, mode: "walk", fx: 0, fy: 0, promptTarget: 0, promptVerb: "" }),
  schema: {
    current: { kind: "string" },
    elapsed: int(0, 1 << 30),
    target: int(0, 1 << 30),
    verb: { kind: "string" },
    ix: int(-127, 127),
    iy: int(-127, 127),
    mode: { kind: "string", enum: MOVE_MODES },
    fx: int(-1024, 1024),
    fy: int(-1024, 1024),
    promptTarget: int(0, 1 << 30),
    promptVerb: { kind: "string" },
  },
};

// On a target: its use takes this many ticks whatever the verb (critic round 3 G3-2: lifting the Dead Hours log is a
// short hold, a rack you unlatch, so a sprint cannot grab it in passing). Levels add it from the design sidecar.
export interface UseHold {
  ticks: number;
}
export const UseHold: ComponentType<UseHold> = {
  id: "use_hold",
  defaults: () => ({ ticks: 30 }),
  schema: { ticks: int(1, 1200) },
};

// On a stuck door someone let go of mid-force (GI-13): ticks of shouldering done, as of `tick`.
export interface ForceProgress {
  done: number;
  tick: number;
}
export const ForceProgress: ComponentType<ForceProgress> = {
  id: "force_progress",
  defaults: () => ({ done: 0, tick: 0 }),
  schema: { done: int(0, 1 << 20), tick: int(0, 1 << 30) },
};
