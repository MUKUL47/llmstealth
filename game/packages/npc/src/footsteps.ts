import { isqrt, tileToUnits, type ComponentType, type EntityId, type System, type World } from "@llmstealth/core";
import { Role, Transform } from "@llmstealth/gameplay-base";
import type { NoiseEvent } from "@llmstealth/senses";
import { Brain, envOf } from "./brain.js";
import { Civilian } from "./civilian.js";
import { isAlive, isCarriedBody } from "./common.js";
import type { BrainSpec } from "./spec.js";

// NPC footsteps for the player's ears only (audio, captions): one noise per stride. The gait comes from what the brain
// asks for, so slowing into a waypoint is not heard as a sneak; other NPCs fall back to the distance moved.
export interface FootstepSpec {
  strideUnits: { sneak: number; walk: number; run: number };
  // Fallback by units per tick: at or below sneakMax is a sneak, at or above runMin a run.
  sneakMax: number;
  runMin: number;
  // Used when the detection config has no hearing source for the gait.
  fallback: Record<"sneak" | "walk" | "run", { level: number; radius: number }>;
}

export const FOOTSTEP_SPEC: FootstepSpec = {
  strideUnits: { sneak: 141, walk: 179, run: 243 },
  sneakMax: 16,
  runMin: 34,
  fallback: { sneak: { level: 5, radius: 154 }, walk: { level: 10, radius: 230 }, run: { level: 25, radius: 1024 } },
};

export interface NpcStride {
  x: number;
  y: number;
  primed: boolean;
  travelled: number;
}
const int = { kind: "number", int: true } as const;
export const NpcStride: ComponentType<NpcStride> = {
  id: "npcStride",
  defaults: () => ({ x: 0, y: 0, primed: false, travelled: 0 }),
  schema: { x: int, y: int, primed: { kind: "bool" }, travelled: { ...int, min: 0 } },
};

type Gait = "sneak" | "walk" | "run";

function gaitOf(world: World, e: EntityId, speed: number, spec: FootstepSpec, brain: BrainSpec): Gait {
  const b = world.get(e, Brain);
  if (b) {
    const pace = brain.states[b.state].speed;
    return pace === "run" ? "run" : pace === "cautious" && !b.task ? "sneak" : "walk";
  }
  const v = world.get(e, Civilian);
  if (v) return v.state === "flee" ? "run" : "walk";
  return speed <= spec.sneakMax ? "sneak" : speed >= spec.runMin ? "run" : "walk";
}

export function footstepSystem(spec: FootstepSpec, brain: BrainSpec): System {
  return {
    id: "npc.footsteps",
    phase: "move",
    after: ["npc.carry"],
    run: ({ world, bus, tick }) => {
      const sources = envOf(world).detection?.hearing?.sources;
      for (const e of world.query(Role as ComponentType<unknown>, Transform as ComponentType<unknown>)) {
        if (world.get(e, Role)!.kind === "player") continue;
        const t = world.get(e, Transform)!;
        const x = tileToUnits(t.x);
        const y = tileToUnits(t.y);
        const s = world.get(e, NpcStride) ?? world.add(e, NpcStride);
        // A carried body moves with its carrier but takes no steps.
        const walking = s.primed && isAlive(world, e) && !isCarriedBody(world, e);
        const speed = walking ? isqrt((x - s.x) * (x - s.x) + (y - s.y) * (y - s.y)) : 0;
        s.x = x;
        s.y = y;
        s.primed = true;
        if (speed === 0) continue;
        const gait = gaitOf(world, e, speed, spec, brain);
        s.travelled += speed;
        if (s.travelled < spec.strideUnits[gait]) continue;
        s.travelled %= spec.strideUnits[gait];
        const source = `footstep.${gait}`;
        const src = sources?.[source] ?? spec.fallback[gait];
        if (src.level <= 0 || src.radius <= 0) continue;
        bus.emit("noise", { x, y, level: src.level, radius: src.radius, source, actor: e, floor: t.floor, audience: "player", tick } satisfies NoiseEvent);
      }
    },
  };
}
