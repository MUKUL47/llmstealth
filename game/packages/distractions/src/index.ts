import { STIMULUS_EVENT, byId, type ComponentType, type EventBus, type GameEvent, type Plugin } from "@llmstealth/core";
import type { ActionRegistry } from "@llmstealth/actions";
import { checkDistractionsConfig, mergeDistractionsConfig, type DistractionsConfig, type DistractionsOverride } from "./config.js";
import { onLightsSwitched, onPowerCut, tickDevices, useDevice } from "./devices.js";
import { DISTRACTION_EVENT_DECLS } from "./events.js";
import { flyProjectiles, throwAction } from "./throw.js";
import { DISTRACTION_ACTIONS, DISTRACTION_LISTENS as IN, Device, Mark, Projectile, ThrowAim, TrickLog } from "./state.js";

export * from "./config.js";
export * from "./devices.js";
export * from "./events.js";
export * from "./flight.js";
export * from "./state.js";
export * from "./stimulus.js";
export * from "./throw.js";

export const DISTRACTIONS_SYSTEMS = { fly: "distractions.fly", rules: "distractions.rules" } as const;

export interface DistractionsPlugin {
  plugin: Plugin;
  config: DistractionsConfig;
}

// Plugins get no bus at install time, so the system subscribes on its first run; events flushed at the end of tick N
// are applied in the rules phase of tick N+1, in delivery order (the same contract as world-rules).
const queues = new WeakMap<EventBus, GameEvent[]>();
function queueFor(bus: EventBus): GameEvent[] {
  let q = queues.get(bus);
  if (!q) {
    const fresh: GameEvent[] = [];
    for (const type of Object.values(IN)) bus.on(type, (e) => void fresh.push(e));
    queues.set(bus, fresh);
    q = fresh;
  }
  return q;
}

// Registers `throw` into the actions registry at creation, so it must be built before the first tick.
export function createDistractionsPlugin(registry: ActionRegistry, over?: DistractionsOverride): DistractionsPlugin {
  const config = mergeDistractionsConfig(over);
  const errors = checkDistractionsConfig(config);
  if (errors.length > 0) throw new Error(`invalid distractions config:\n${errors.map((e) => `  - ${e}`).join("\n")}`);
  registry.register(throwAction(config));
  const components = [Projectile, Mark, Device, TrickLog, ThrowAim] as ComponentType<unknown>[];
  const plugin: Plugin = {
    manifest: {
      id: "distractions.basic",
      version: "0.1.0",
      kind: "gameplay",
      requires: { "base.core": "^0.1.0", "base.objects": "^0.1.0", "base.solid": "^0.1.0", "base.mover": "^0.1.0", "base.actions": "^0.1.0" },
      provides: { components: components.map((t) => t.id), systems: Object.values(DISTRACTIONS_SYSTEMS), actions: Object.values(DISTRACTION_ACTIONS) },
      emits: [STIMULUS_EVENT, "noise", ...DISTRACTION_EVENT_DECLS.map((d) => d.name)].sort(byId),
      listens: Object.values(IN).sort(byId),
    },
    install(ctx) {
      for (const t of components) ctx.registerComponent(t);
      ctx.registerSystem({ id: DISTRACTIONS_SYSTEMS.fly, phase: "move", run: (t) => flyProjectiles(t, config) });
      ctx.registerSystem({
        id: DISTRACTIONS_SYSTEMS.rules,
        phase: "rules",
        run: (t) => {
          const q = queueFor(t.bus);
          for (const e of q.splice(0, q.length)) {
            const p = e.payload as { actor?: number; npc?: number; target: number; verb: string };
            if (e.type === IN.interact) useDevice(t, config, p.actor ?? 0, p.target, p.verb, e);
            else if (e.type === IN.npcUse) useDevice(t, config, p.npc ?? 0, p.target, p.verb, e, true);
            else if (e.type === IN.lightsSwitched) onLightsSwitched(t, config, e);
            else onPowerCut(t, config, e);
          }
          tickDevices(t, config);
        },
      });
    },
  };
  return { plugin, config };
}
