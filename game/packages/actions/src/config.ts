import type { MoveMode } from "./state.js";

// Tuning data for the built-in actions. A host may pass a partial override; ids and verbs stay plain strings.
export interface ActionsConfig {
  move: {
    // Units per tick at full tilt. walk and run match the motion table in content/design/DETECTION.md; sneak is the
    // worked example's 12 u/t; crouch is detection.json stance.crouchSpeed.
    speeds: Record<MoveMode, number>;
  };
  interact: {
    // Ticks from the use command to the `interact` event, counting the start tick.
    defaultTicks: number;
    ticks: Record<string, number>;
    // Cosine permille of the half-angle in front of the actor that a target must lie in (500 = +-60 degrees).
    facingCos: number;
    interruptible: boolean;
  };
}

export const DEFAULT_ACTIONS_CONFIG: ActionsConfig = {
  move: { speeds: { sneak: 12, walk: 31, run: 51, crouch: 10 } },
  interact: { defaultTicks: 6, ticks: {}, facingCos: 500, interruptible: true },
};

export function mergeConfig(over: DeepPartial<ActionsConfig> = {}): ActionsConfig {
  const d = DEFAULT_ACTIONS_CONFIG;
  return {
    move: { speeds: { ...d.move.speeds, ...over.move?.speeds } as Record<MoveMode, number> },
    interact: { ...d.interact, ...over.interact, ticks: { ...d.interact.ticks, ...over.interact?.ticks } as Record<string, number> },
  };
}

export type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };
