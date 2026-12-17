import type { MoveMode } from "./state.js";

// Tuning data for the built-in actions. A host may pass a partial override; ids and verbs stay plain strings.
export interface ActionsConfig {
  move: {
    // Units per tick at full tilt, the same numbers as detection.json stance. Sneak (30) closes on a walking guard (24)
    // at 0.47 tiles/s (critic round 2 G2: at 26 a 5-tile chase never landed); crouch (10) cannot. Walk (36) is the
    // fast, readable gait (critic round 3 G3-5: at 31 it was a louder sneak); its steps carry past take-down reach.
    // Run (44) equals the guard's chase speed: any faster and a spotted runner can never be caught.
    speeds: Record<MoveMode, number>;
  };
  interact: {
    // Ticks from the use command to the `interact` event, counting the start tick.
    defaultTicks: number;
    ticks: Record<string, number>;
    // Cosine permille of the half-angle that counts as "in front" (500 = +-60 degrees); in-front targets win.
    facingCos: number;
    // The wider cone a target may still be picked from when nothing is in front (-174 = +-100 degrees), so E works
    // without aiming exactly.
    wideCos: number;
    interruptible: boolean;
  };
  peek: {
    // Ticks a peek lasts (2 s).
    ticks: number;
    // The verb a door offers for it, from its interactable.
    verb: string;
  };
  // Shouldering a stuck door (lockable.stuck) open without its key.
  force: {
    ticks: number;
    noise: { level: number; radius: number };
    // Critic round 3 GI-13: letting go keeps the progress, which fades one tick per this many ticks away, so a door
    // can be forced in bursts between a guard's passes. 0 = progress is lost on release.
    decayEvery: number;
  };
  // A door's middle this close counts as under the actor whatever the facing (critic round 2 G8: walking along a wall
  // to a door faces along the wall, never at it).
  doorUnderUnits: number;
}

export const DEFAULT_ACTIONS_CONFIG: ActionsConfig = {
  move: { speeds: { sneak: 30, walk: 36, run: 44, crouch: 10 } },
  interact: { defaultTicks: 6, ticks: {}, facingCos: 500, wideCos: -174, interruptible: true },
  peek: { ticks: 40, verb: "peek" },
  // Level 10 is a walking footstep's; the scrape carries 5 tiles before walls (levels: the c1-l1 cleaner should hear it).
  force: { ticks: 60, noise: { level: 10, radius: 1280 }, decayEvery: 4 },
  doorUnderUnits: 192,
};

export function mergeConfig(over: DeepPartial<ActionsConfig> = {}): ActionsConfig {
  const d = DEFAULT_ACTIONS_CONFIG;
  return {
    move: { speeds: { ...d.move.speeds, ...over.move?.speeds } as Record<MoveMode, number> },
    interact: { ...d.interact, ...over.interact, ticks: { ...d.interact.ticks, ...over.interact?.ticks } as Record<string, number> },
    peek: { ...d.peek, ...over.peek },
    force: { ...d.force, ...over.force, noise: { ...d.force.noise, ...over.force?.noise } },
    doorUnderUnits: over.doorUnderUnits ?? d.doorUnderUnits,
  };
}

export type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };
