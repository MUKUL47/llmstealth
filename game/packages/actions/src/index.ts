import type { ComponentType, Plugin } from "@llmstealth/core";
import { ActionRegistry, runActions } from "./action.js";
import { mergeConfig, type ActionsConfig, type DeepPartial } from "./config.js";
import { interactAction, refreshPrompt } from "./interact.js";
import { moveAction } from "./move.js";
import { peekAction } from "./peek.js";
import { forceAction } from "./force.js";
import { Facing, faceAction } from "./face.js";
import { ActorAction, ForceProgress, Stance, UseHold } from "./state.js";

export * from "./action.js";
export * from "./config.js";
export * from "./interact.js";
export * from "./move.js";
export * from "./peek.js";
export * from "./force.js";
export * from "./face.js";
export * from "./state.js";

const isTicks = (n: unknown, min: number) => typeof n === "number" && Number.isInteger(n) && n >= min;

export function checkConfig(c: ActionsConfig): string[] {
  const errors: string[] = [];
  for (const [mode, v] of Object.entries(c.move.speeds)) if (!isTicks(v, 0) || v > 4096) errors.push(`move.speeds.${mode}: must be an integer 0..4096`);
  if (!isTicks(c.interact.defaultTicks, 1)) errors.push("interact.defaultTicks: must be an integer >= 1");
  for (const [verb, v] of Object.entries(c.interact.ticks)) if (!isTicks(v, 1)) errors.push(`interact.ticks.${verb}: must be an integer >= 1`);
  for (const k of ["facingCos", "wideCos"] as const) if (!isTicks(c.interact[k] + 1000, 0) || c.interact[k] > 1000) errors.push(`interact.${k}: must be an integer -1000..1000`);
  if (!isTicks(c.peek.ticks, 1)) errors.push("peek.ticks: must be an integer >= 1");
  if (!isTicks(c.force.ticks, 1)) errors.push("force.ticks: must be an integer >= 1");
  if (!isTicks(c.force.decayEvery, 0)) errors.push("force.decayEvery: must be an integer >= 0");
  if (!isTicks(c.force.noise.level, 0) || c.force.noise.level > 100) errors.push("force.noise.level: must be an integer 0..100");
  if (!isTicks(c.force.noise.radius, 0) || c.force.noise.radius > 4096) errors.push("force.noise.radius: must be an integer 0..4096");
  if (!isTicks(c.doorUnderUnits, 0) || c.doorUnderUnits > 1024) errors.push("doorUnderUnits: must be an integer 0..1024");
  return errors;
}

export interface ActionsPlugin {
  plugin: Plugin;
  // Other plugins add their verbs here before the first tick.
  registry: ActionRegistry;
  config: ActionsConfig;
}

// Not in config/plugins.json yet: the integrator adds it to a profile once the client sends move/interact commands.
export function createActionsPlugin(over?: DeepPartial<ActionsConfig>): ActionsPlugin {
  const config = mergeConfig(over);
  const errors = checkConfig(config);
  if (errors.length > 0) throw new Error(`invalid actions config:\n${errors.map((e) => `  - ${e}`).join("\n")}`);
  const registry = new ActionRegistry();
  registry.register(moveAction(config));
  registry.register(interactAction(config));
  registry.register(faceAction());
  registry.register(peekAction(config));
  registry.register(forceAction(config));
  const plugin: Plugin = {
    manifest: {
      id: "base.actions",
      version: "0.1.0",
      kind: "gameplay",
      requires: { "base.core": "^0.1.0", "base.mover": "^0.1.0", "base.objects": "^0.1.0", "base.solid": "^0.1.0" },
      provides: { components: [ActorAction.id, Stance.id, Facing.id, UseHold.id, ForceProgress.id], systems: ["actions.run", "actions.prompt"], actions: registry.ids() },
    },
    install(ctx) {
      ctx.registerComponent(ActorAction as ComponentType<unknown>);
      ctx.registerComponent(Stance as ComponentType<unknown>);
      ctx.registerComponent(Facing as ComponentType<unknown>);
      ctx.registerComponent(UseHold as ComponentType<unknown>);
      ctx.registerComponent(ForceProgress as ComponentType<unknown>);
      ctx.registerSystem({ id: "actions.run", phase: "action", run: (tick) => runActions(tick, registry) });
      // After movement and world rules, so the prompt matches what the player sees at the end of the tick.
      ctx.registerSystem({
        id: "actions.prompt",
        phase: "sense",
        run: (tick) => {
          for (const e of tick.world.query(ActorAction)) refreshPrompt(tick.world, e, tick.world.get(e, ActorAction)!, config.interact.facingCos, config.interact.wideCos, config.doorUnderUnits);
        },
      });
    },
  };
  return { plugin, registry, config };
}
