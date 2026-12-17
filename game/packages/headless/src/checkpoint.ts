import type { ComponentType, EntityId, GameEvent, World } from "@llmstealth/core";

// Checkpoints (owner, critic round 3 Q8 / LI-24; round 4 L4-I5). A mission longer than CHECKPOINT_MIN_SECONDS, or one
// whose sidecar forces them on (`checkpoints.enabled`, L4-13: par from lever bots may fall under the threshold),
// saves when the player walks into a zone tagged `safeRoom`, and at the clock steps the sidecar lists if the player is
// hidden and unseen at that moment. A catch restarts from the last one instead of the start, on every difficulty.
// Restarting is a replay to the checkpoint's tick through RunRewind.restartAt, which is exact (see rewind.ts).
export const CHECKPOINT_MIN_SECONDS = 360;

export interface Checkpoint {
  // The safe room's zone id, or the clock step's id.
  zone: string;
  tick: number;
}

export interface CheckpointOptions {
  enabled: boolean;
  steps: string[];
}

interface ZoneLike {
  id: string;
  safeRoom?: boolean;
}
interface MapLike {
  floors: Array<{ zones?: ZoneLike[] }>;
}

export function safeRooms(map: MapLike): Set<string> {
  return new Set(map.floors.flatMap((f) => (f.zones ?? []).filter((z) => z.safeRoom === true).map((z) => z.id)));
}

// Missions measure length by par (the sidecar's soak-derived par, or the mission file's parTimeSeconds).
export const usesCheckpoints = (parSeconds: number | null): boolean => parSeconds !== null && parSeconds > CHECKPOINT_MIN_SECONDS;

const QUIET_STATES = new Set(["chase", "search", "detain"]);

// Under a third of the meter (of 1,000,000) is a glance fading out, not a threat: a guard who glimpsed the locker door
// as it shut still decays from there for a while.
const GLANCE_METER = 333_333;

// Hidden in a container, no observer looking at the player or past a glance on him, and no guard hunting anyone: a
// moment worth saving at and safe to fast-forward through. Components are looked up by id so this works with any
// profile.
export function quietMoment(world: World, player: EntityId): boolean {
  const hidden = world.componentType("hidden");
  if (!hidden || !world.isAlive(player) || !world.has(player, hidden)) return false;
  const det = world.componentType("detection") as ComponentType<{ meter: number; inSight: boolean; target?: EntityId }> | undefined;
  if (det)
    for (const e of world.query(det as ComponentType<unknown>)) {
      const d = world.get(e, det)!;
      if ((d.target === undefined || d.target === player) && (d.inSight || d.meter > GLANCE_METER)) return false;
    }
  const brain = world.componentType("brain") as ComponentType<{ state: string; down?: boolean }> | undefined;
  if (brain)
    for (const e of world.query(brain as ComponentType<unknown>)) {
      const b = world.get(e, brain)!;
      if (!b.down && QUIET_STATES.has(b.state)) return false;
    }
  return true;
}

export class CheckpointTracker {
  private readonly rooms: Set<string>;
  private readonly steps: Set<string>;
  private readonly visited = new Set<string>();
  last: Checkpoint | undefined;

  constructor(map: MapLike, parSeconds: number | null, opts?: Partial<CheckpointOptions>) {
    const on = opts?.enabled === true || usesCheckpoints(parSeconds);
    this.rooms = on ? safeRooms(map) : new Set();
    this.steps = on ? new Set(opts?.steps ?? []) : new Set();
  }

  get enabled(): boolean {
    return this.rooms.size + this.steps.size > 0;
  }

  // Feed the run's events (rules.zones' zone_entered, the clock's clock_step); each safe room and each step saves once.
  // `quiet` is asked only at a listed clock step; without it a step never saves.
  observe(events: readonly GameEvent[], player: EntityId, quiet?: () => boolean): Checkpoint | undefined {
    let saved: Checkpoint | undefined;
    for (const e of events) {
      let id: string | undefined;
      if (e.type === "zone_entered") {
        const p = e.payload as { actor?: EntityId; zone?: string };
        if (p.actor === player && p.zone && this.rooms.has(p.zone)) id = p.zone;
      } else if (e.type === "clock_step") {
        const step = (e.payload as { step?: string }).step;
        if (step && this.steps.has(step) && quiet?.() === true) id = step;
      }
      if (id === undefined || this.visited.has(id)) continue;
      this.visited.add(id);
      saved = this.last = { zone: id, tick: e.tick };
    }
    return saved;
  }
}
