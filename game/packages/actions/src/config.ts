import type { MoveMode } from "./state.js";

// Tuning data for the built-in actions. A host may pass a partial override; ids and verbs stay plain strings.
export interface ActionsConfig {
  move: {
    // Units per tick at full tilt, the same numbers as detection.json stance. Sneak (26) is just above a guard's walk
    // (24) so the player can close on a walking guard from behind; crouch (10) cannot. Run (44) equals the guard's
    // chase speed: any faster and a spotted runner can never be caught.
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
}

export const DEFAULT_ACTIONS_CONFIG: ActionsConfig = {
  move: { speeds: { sneak: 26, walk: 31, run: 44, crouch: 10 } },
  interact: { defaultTicks: 6, ticks: {}, facingCos: 500, wideCos: -174, interruptible: true },
  peek: { ticks: 40, verb: "peek" },
};

export function mergeConfig(over: DeepPartial<ActionsConfig> = {}): ActionsConfig {
  const d = DEFAULT_ACTIONS_CONFIG;
  return {
    move: { speeds: { ...d.move.speeds, ...over.move?.speeds } as Record<MoveMode, number> },
    interact: { ...d.interact, ...over.interact, ticks: { ...d.interact.ticks, ...over.interact?.ticks } as Record<string, number> },
    peek: { ...d.peek, ...over.peek },
  };
}

export type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };
