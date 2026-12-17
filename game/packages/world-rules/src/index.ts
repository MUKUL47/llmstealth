import type { ComponentType, EntityId, EventBus, GameEvent, Plugin } from "@llmstealth/core";
import { INTERACT_EVENT, type InteractEvent } from "@llmstealth/actions";
import { applyDoorRequest, applyInteract, applyNpcUse, type DoorRequest, type NpcUse } from "./rules.js";
import {
  ALARM_NUDGE_EVENT,
  ALARM_RAISED_EVENT,
  BODY_FOUND_EVENT,
  DEFAULT_FACILITY_CONFIG,
  GUARD_MISSING_EVENT,
  Hidden,
  SPOT_EVENT,
  facilityComponents,
  type AlarmRaisedRequest,
  type FacilityConfig,
} from "./components.js";
import type { RulesCtx, WorldRulesOptions } from "./ctx.js";
import { countSpot, nudgeAlarm, raiseAlarm, tickAlarm, tickFuses } from "./facility.js";

export * from "./events.js";
export * from "./components.js";
export * from "./ctx.js";
export * from "./doors.js";
export * from "./rules.js";
export * from "./facility.js";
export * from "./clock.js";

export const WORLD_RULES_SYSTEM = "rules.world";
export const FACILITY_SYSTEM = "rules.facility";

// Plugins get no bus at install time, so the system subscribes on its first run. Events flushed at the end of tick N
// are applied in the rules phase of tick N+1, in delivery order.
// Interacts and NPC door requests share one queue so they apply in delivery order.
type Queued = GameEvent<InteractEvent> | GameEvent<DoorRequest> | GameEvent<NpcUse>;
const queues = new WeakMap<EventBus, Queued[]>();

// The NPC package's event name, matched by string so world-rules never imports it.
export const DOOR_REQUEST_EVENT = "door_request";
export const NPC_USE_EVENT = "npc_use";

function queueFor(bus: EventBus): Queued[] {
  let q = queues.get(bus);
  if (!q) {
    const fresh: Queued[] = [];
    bus.on(INTERACT_EVENT, (e) => void fresh.push(e as GameEvent<InteractEvent>));
    bus.on(DOOR_REQUEST_EVENT, (e) => void fresh.push(e as GameEvent<DoorRequest>));
    bus.on(NPC_USE_EVENT, (e) => void fresh.push(e as GameEvent<NpcUse>));
    queues.set(bus, fresh);
    q = fresh;
  }
  return q;
}

// The facility settings the interact path needs (lockdown tag, timers) live per bus, set by the facility system. It runs
// in the first step, and no interact can be applied before the second, so the interact path never misses them.
const facilityByBus = new WeakMap<EventBus, FacilityConfig>();

export function createWorldRulesPlugin(options: WorldRulesOptions = {}): Plugin {
  const opts = { requiredItem: options.requiredItem ?? "", exitTag: options.exitTag ?? "exit" };
  return {
    manifest: {
      id: "rules.world",
      version: "0.1.0",
      kind: "gameplay",
      requires: { "base.core": "^0.1.0", "base.solid": "^0.1.0", "base.actors": "^0.1.0", "base.objects": "^0.1.0" },
      provides: { components: [Hidden.id], systems: [WORLD_RULES_SYSTEM] },
      // Fuse boxes, alarm panels and portals are applied on the interact path, so this system emits their events too.
      emits: [
        "alarm_level", "code_learned", "door_closed", "door_locked", "door_opened", "door_refused", "door_unlocked",
        "exit_denied", "exit_reached", "floor_changed", "hid", "item_picked", "lights_switched", "lockdown_started",
        "no_power", "portal_locked", "power_cut", "power_restored", "unhid",
      ],
      listens: ["door_request", "interact", "npc_use"],
    },
    install: (ctx) => {
      ctx.registerComponent(Hidden as ComponentType<unknown>);
      ctx.registerSystem({
        id: WORLD_RULES_SYSTEM,
        phase: "rules",
        run: (tick) => {
          const q = queueFor(tick.bus);
          if (q.length === 0) return;
          const batch = q.splice(0, q.length);
          const c: RulesCtx = { world: tick.world, bus: tick.bus, opts, taken: new Set(), codes: new Map(), facility: facilityByBus.get(tick.bus) };
          for (const e of batch) {
            if (e.type === DOOR_REQUEST_EVENT) applyDoorRequest({ ...c, parent: e }, e.payload as DoorRequest);
            else if (e.type === NPC_USE_EVENT) applyNpcUse({ ...c, parent: e }, e.payload as NpcUse);
            else applyInteract({ ...c, parent: e }, e.payload as InteractEvent);
          }
        },
      });
    },
  };
}

export const worldRulesPlugin: Plugin = createWorldRulesPlugin();

type FacilityQueued = GameEvent<unknown>;
const facilityQueues = new WeakMap<EventBus, FacilityQueued[]>();

function facilityQueueFor(bus: EventBus): FacilityQueued[] {
  let q = facilityQueues.get(bus);
  if (!q) {
    const fresh: FacilityQueued[] = [];
    for (const type of [SPOT_EVENT, ALARM_RAISED_EVENT, BODY_FOUND_EVENT, GUARD_MISSING_EVENT, ALARM_NUDGE_EVENT]) bus.on(type, (e) => void fresh.push(e));
    facilityQueues.set(bus, fresh);
    q = fresh;
  }
  return q;
}

// C08 power, alarm and lockdown, floors and codes. A separate plugin so its components (which enter the state
// hash) are opt-in; without it the interact path skips fuse boxes, panels, portals and codes.
export function createFacilityPlugin(config: Partial<FacilityConfig> = {}): Plugin {
  const cfg: FacilityConfig = { ...DEFAULT_FACILITY_CONFIG, ...config };
  return {
    manifest: {
      id: "rules.facility",
      version: "0.1.0",
      kind: "gameplay",
      requires: { "rules.world": "^0.1.0", "base.actors": "^0.1.0", "base.objects": "^0.1.0" },
      provides: { components: facilityComponents.map((t) => t.id), systems: [FACILITY_SYSTEM] },
      emits: ["alarm_level", "door_closed", "lockdown_ended", "lockdown_started", "power_restored"],
      listens: ["alarm_nudge", "alarm_raised", "body_found", "guard_missing", "spot"],
    },
    install: (ctx) => {
      for (const t of facilityComponents) ctx.registerComponent(t);
      ctx.registerSystem({
        id: FACILITY_SYSTEM,
        phase: "rules",
        after: [WORLD_RULES_SYSTEM],
        run: (tick) => {
          facilityByBus.set(tick.bus, cfg);
          const base: RulesCtx = {
            world: tick.world,
            bus: tick.bus,
            opts: { requiredItem: "", exitTag: "exit" },
            taken: new Set(),
            facility: cfg,
          };
          const q = facilityQueueFor(tick.bus);
          for (const e of q.splice(0, q.length)) {
            const c = { ...base, parent: e };
            if (e.type === SPOT_EVENT) countSpot(c);
            else if (e.type === BODY_FOUND_EVENT) raiseAlarm(c, "body", (e.payload as { npc?: EntityId }).npc ?? 0);
            else if (e.type === GUARD_MISSING_EVENT) raiseAlarm(c, "missing", (e.payload as { npc?: EntityId }).npc ?? 0);
            else if (e.type === ALARM_NUDGE_EVENT) nudgeAlarm(c, (e.payload as { cause?: string }).cause ?? "nudge");
            else {
              const p = (e.payload ?? {}) as AlarmRaisedRequest;
              raiseAlarm(c, "npc", p.npc ?? 0, p.lockdown === true);
            }
          }
          tickAlarm(base);
          tickFuses(base);
        },
      });
    },
  };
}

export const facilityPlugin: Plugin = createFacilityPlugin();
