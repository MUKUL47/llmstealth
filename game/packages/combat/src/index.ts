import type { ComponentType, EntityId, Plugin, TickContext, World } from "@llmstealth/core";
import { Health, Mover, Solid, Transform, occupancyOf } from "@llmstealth/gameplay-base";
import type { ActionRegistry } from "@llmstealth/actions";
import { COMBAT_ACTIONS, dragAction, inReach, dropAction, findTakedown, shootAction, stowTarget, takedownAction, takedownTicks } from "./actions.js";
import { dropCarried } from "./body.js";
import { checkCombatConfig, mergeCombatConfig, type CombatConfig, type CombatOverride, type NoiseSpec } from "./config.js";
import { isDown, isStowed, nearestCharacter } from "./geometry.js";
import { Body, COMBAT_EVENTS, Carrying, Grabbed, type WokeEvent } from "./state.js";

export * from "./actions.js";
export * from "./body.js";
export * from "./config.js";
export * from "./geometry.js";
export * from "./state.js";

export interface CombatPlugin {
  plugin: Plugin;
  config: CombatConfig;
}

// Carrier speed is capped after actions.run, which re-applies the gait speed every tick.
function capCarriers(tick: TickContext, cap: number): void {
  for (const e of tick.world.query(Carrying as ComponentType<unknown>, Mover as ComponentType<unknown>)) {
    const m = tick.world.get(e, Mover)!;
    if (m.speed > cap) m.speed = cap;
  }
}

// After the step, a carried body sits on its carrier. A carrier that went down itself lets go.
function followCarriers(tick: TickContext, dropNoise: NoiseSpec): void {
  const w = tick.world;
  for (const e of w.query(Carrying as ComponentType<unknown>)) {
    const body = w.get(e, Carrying)!.body;
    if (!w.isAlive(e) || isDown(w, e) || !w.isAlive(body)) {
      dropCarried(tick, e, 0, dropNoise);
      continue;
    }
    const at = w.get(e, Transform);
    const bt = w.get(body, Transform);
    if (!at || !bt) continue;
    bt.x = at.x;
    bt.y = at.y;
    bt.floor = at.floor;
  }
}

// Accepted rule: knocked-out characters wake after their koTicks unless hidden; a carried one does not wake mid-carry.
function wakeBodies(tick: TickContext): void {
  const w = tick.world;
  let changed = false;
  for (const e of w.query(Health as ComponentType<unknown>)) {
    const h = w.get(e, Health)!;
    if (h.state !== "knockedOut" || h.wakeIn === 0 || isStowed(w, e)) continue;
    if (--h.wakeIn > 0) continue;
    h.state = "alive";
    const b = w.get(e, Body);
    const sol = w.get(e, Solid);
    if (sol && b) sol.active = b.solid;
    if (b) w.remove(e, Body);
    changed = true;
    tick.bus.emit<WokeEvent>(COMBAT_EVENTS.woke, { target: e, tick: tick.tick });
  }
  if (changed) occupancyOf(w)?.sync(w);
}

export interface CombatOption {
  verb: string;
  target: EntityId;
  // Ticks the use key must be held.
  hold: number;
  // A take-down from a hiding spot or a doorway: the prompt names it so the player knows facing does not matter.
  ambush?: boolean;
  // A strike in the guard's reaction beat: fast, but it costs the ghost star and half an alarm step.
  reflex?: boolean;
}

// What the use prompt can offer for combat right now, for the UI. Shoot is left out: it is aimed, not prompted.
export function combatOptions(world: World, actor: EntityId, c: CombatConfig): CombatOption[] {
  const out: CombatOption[] = [];
  if (world.has(actor, Carrying)) {
    const box = stowTarget(world, actor, c);
    out.push(box !== undefined ? { verb: "hide", target: box, hold: c.drag.hideTicks } : { verb: COMBAT_ACTIONS.drop, target: world.get(actor, Carrying)!.body, hold: c.drag.dropTicks });
    return out;
  }
  const td = findTakedown(world, actor, c);
  if (td !== undefined) {
    const ambush = td.mode !== "behind";
    const extra = td.mode === "reflex" ? { reflex: true } : ambush ? { ambush } : {};
    out.push({ verb: COMBAT_ACTIONS.subdue, target: td.target, hold: takedownTicks("subdue", ambush, c), ...extra });
    out.push({ verb: COMBAT_ACTIONS.kill, target: td.target, hold: takedownTicks("kill", ambush, c), ...extra });
  }
  const body = nearestCharacter(world, actor, c.drag.reach, c.drag.facingCos, (e) => isDown(world, e) && !isStowed(world, e) && inReach(world, actor, e, c.drag.reach));
  if (body !== undefined) out.push({ verb: COMBAT_ACTIONS.drag, target: body, hold: c.drag.pickupTicks });
  return out;
}

// Registers its verbs into the actions registry at creation, so it must be built before the first tick.
export function createCombatPlugin(registry: ActionRegistry, over?: CombatOverride): CombatPlugin {
  const config = mergeCombatConfig(over);
  const errors = checkCombatConfig(config);
  if (errors.length > 0) throw new Error(`invalid combat config:\n${errors.map((e) => `  - ${e}`).join("\n")}`);
  registry.register(takedownAction("subdue", config));
  registry.register(takedownAction("kill", config));
  registry.register(shootAction(config));
  registry.register(dragAction(config));
  registry.register(dropAction(config));
  const plugin: Plugin = {
    manifest: {
      id: "combat.basic",
      version: "0.1.0",
      kind: "gameplay",
      requires: { "base.core": "^0.1.0", "base.actors": "^0.1.0", "base.objects": "^0.1.0", "base.solid": "^0.1.0", "base.mover": "^0.1.0", "base.actions": "^0.1.0" },
      provides: { components: [Carrying.id, Body.id, Grabbed.id], systems: ["combat.carry-speed", "combat.carry-follow", "combat.wake"], actions: Object.values(COMBAT_ACTIONS) },
      // The verbs run inside base.actions' system; the dev checker credits these to combat through provides.actions.
      emits: ["body_dragged", "body_dropped", "body_hidden", "kill", "knocked_out", "noise", "shot", "takedown", "unhid", "woke"],
    },
    install(ctx) {
      ctx.registerComponent(Carrying as ComponentType<unknown>);
      ctx.registerComponent(Body as ComponentType<unknown>);
      ctx.registerComponent(Grabbed as ComponentType<unknown>);
      ctx.registerSystem({ id: "combat.carry-speed", phase: "action", after: ["actions.run"], run: (t) => capCarriers(t, config.drag.speed) });
      ctx.registerSystem({ id: "combat.carry-follow", phase: "move", after: ["base.collision-move"], run: (t) => followCarriers(t, config.drag.dropNoise) });
      ctx.registerSystem({ id: "combat.wake", phase: "rules", run: wakeBodies });
    },
  };
  return { plugin, config };
}
