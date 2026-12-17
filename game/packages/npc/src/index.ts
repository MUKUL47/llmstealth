import type { ComponentType, Plugin } from "@llmstealth/core";
import { AVOID_SPEC, NpcAvoid, avoidSystem, type AvoidSpec } from "./avoid.js";
import { Brain, brainSystem } from "./brain.js";
import { Carried, Civilian, carrySystem, civilianSystem } from "./civilian.js";
import { NpcMark } from "./common.js";
import { GUARD_SPEC, NPC_ROLE_SPECS, type BrainSpec, type NpcRoleSpecs } from "./spec.js";
import { CameraFeed, Drone, Watcher, watchSystem } from "./watch.js";
import { FOOTSTEP_SPEC, NpcStride, footstepSystem, type FootstepSpec } from "./footsteps.js";
import { Noticed } from "./escalation.js";

export * from "./brain.js";
export * from "./avoid.js";
export * from "./path.js";
export * from "./spec.js";
export * from "./senses-adapter.js";
export * from "./reactions.js";
export * from "./civilian.js";
export * from "./watch.js";
export * from "./stimulus.js";
export * from "./orders.js";
export * from "./footsteps.js";
export * from "./escalation.js";
export { expectState, setClockRollCalls, swapRoute } from "./schedule.js";
export { checkContainer } from "./search.js";
export { NpcMark } from "./common.js";

const COMPONENTS = [Brain, NpcMark, Civilian, Carried, CameraFeed, Watcher, Drone, NpcAvoid, NpcStride, Noticed] as ComponentType<unknown>[];

export function createNpcPlugin(spec: BrainSpec = GUARD_SPEC, roles: NpcRoleSpecs = NPC_ROLE_SPECS, avoid: AvoidSpec = AVOID_SPEC, footsteps: FootstepSpec = FOOTSTEP_SPEC): Plugin {
  return {
    manifest: {
      id: "npc.guards",
      version: "0.2.0",
      kind: "gameplay",
      requires: { "base.core": "^0.1.0", "base.solid": "^0.1.0", "base.mover": "^0.1.0", "base.actors": "^0.1.0", "base.objects": "^0.1.0" },
      provides: { components: COMPONENTS.map((c) => c.id), systems: ["npc.brain", "npc.civilians", "npc.watch", "npc.avoid", "npc.carry", "npc.footsteps"] },
    },
    install: (ctx) => {
      for (const c of COMPONENTS) ctx.registerComponent(c);
      ctx.registerSystem(brainSystem(spec));
      ctx.registerSystem({ ...civilianSystem(roles.civilian), after: ["npc.brain"] });
      ctx.registerSystem({ ...watchSystem(roles.operator, roles.drone), after: ["npc.civilians"] });
      ctx.registerSystem({ ...avoidSystem(avoid), after: ["npc.watch"] });
      ctx.registerSystem(carrySystem);
      ctx.registerSystem(footstepSystem(footsteps, spec));
    },
  };
}

export const npcPlugin: Plugin = createNpcPlugin();
