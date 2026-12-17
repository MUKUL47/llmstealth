import { type EntityId, type EventBus, type GameEvent, type Plugin, type World } from "@llmstealth/core";
import { Mover } from "@llmstealth/gameplay-base";
import { INTERACT_EVENT, type InteractEvent } from "@llmstealth/actions";

export const ZONES_SYSTEM = "rules.zones";
export const READ_EVENT = "read";
export const ZONE_ENTERED_EVENT = "zone_entered";

export interface ReadEvent {
  actor: EntityId;
  target: EntityId;
  tick: number;
}
export interface ZoneEnteredEvent {
  actor: EntityId;
  zone: string;
  tick: number;
}

export type ZoneLookup = (e: EntityId) => string | undefined;

// Zones come from the map, which exists only once a host spawned it, so the lookup is bound per world.
const lookups = new WeakMap<World, ZoneLookup>();
// Last zone per mover; kept outside the world so the state hash and saves stay as they were. After a load the first
// tick re-announces every mover's zone, which only completes reach objectives that were already true.
const lastZone = new WeakMap<World, Map<EntityId, string | undefined>>();
const reads = new WeakMap<EventBus, GameEvent<InteractEvent>[]>();

export function bindZones(world: World, zoneOf: ZoneLookup): void {
  lookups.set(world, zoneOf);
  lastZone.delete(world);
}

function readQueue(bus: EventBus): GameEvent<InteractEvent>[] {
  let q = reads.get(bus);
  if (!q) {
    const fresh: GameEvent<InteractEvent>[] = [];
    bus.on(INTERACT_EVENT, (e) => {
      if ((e.payload as InteractEvent).verb === "read") fresh.push(e as GameEvent<InteractEvent>);
    });
    reads.set(bus, fresh);
    q = fresh;
  }
  return q;
}

// Emits `read` for every finished interact with the verb read, and `zone_entered` when a mover's zone changes.
export const zonesPlugin: Plugin = {
  manifest: {
    id: "rules.zones",
    version: "0.1.0",
    kind: "gameplay",
    requires: { "base.core": "^0.1.0", "base.mover": "^0.1.0", "base.actions": "^0.1.0" },
    provides: { systems: [ZONES_SYSTEM] },
    emits: [READ_EVENT, ZONE_ENTERED_EVENT],
    listens: [INTERACT_EVENT],
  },
  install: (ctx) => {
    ctx.registerSystem({
      id: ZONES_SYSTEM,
      phase: "rules",
      run: ({ world, bus, tick }) => {
        const q = readQueue(bus);
        for (const e of q.splice(0, q.length)) bus.emit<ReadEvent>(READ_EVENT, { actor: e.payload.actor, target: e.payload.target, tick });
        const zoneOf = lookups.get(world);
        if (!zoneOf) return;
        let last = lastZone.get(world);
        if (!last) lastZone.set(world, (last = new Map()));
        for (const e of world.query(Mover)) {
          const z = zoneOf(e);
          if (last.has(e) && last.get(e) === z) continue;
          last.set(e, z);
          if (z !== undefined) bus.emit<ZoneEnteredEvent>(ZONE_ENTERED_EVENT, { actor: e, zone: z, tick });
        }
      },
    });
  },
};
