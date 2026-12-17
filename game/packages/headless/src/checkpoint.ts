import type { EntityId, GameEvent } from "@llmstealth/core";

// Checkpoints at safe rooms (owner, critic round 3 Q8 / LI-24): a mission longer than CHECKPOINT_MIN_SECONDS saves
// when the player walks into a zone tagged `safeRoom`, and a catch restarts from the last one instead of the start
// (hosts keep Hard restarting from the start). Only the engine hook: no current level is long enough to use it.
// Restarting is a replay to the checkpoint's tick through RunRewind.rewindTo, which is exact (see rewind.ts).
export const CHECKPOINT_MIN_SECONDS = 360;

export interface Checkpoint {
  zone: string;
  tick: number;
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

export class CheckpointTracker {
  private readonly rooms: Set<string>;
  private readonly visited = new Set<string>();
  last: Checkpoint | undefined;

  constructor(map: MapLike, parSeconds: number | null) {
    this.rooms = usesCheckpoints(parSeconds) ? safeRooms(map) : new Set();
  }

  get enabled(): boolean {
    return this.rooms.size > 0;
  }

  // Feed the run's events (rules.zones' zone_entered); each safe room saves once, the first time the player enters.
  observe(events: readonly GameEvent[], player: EntityId): Checkpoint | undefined {
    let saved: Checkpoint | undefined;
    for (const e of events) {
      if (e.type !== "zone_entered") continue;
      const p = e.payload as { actor?: EntityId; zone?: string };
      if (p.actor !== player || !p.zone || !this.rooms.has(p.zone) || this.visited.has(p.zone)) continue;
      this.visited.add(p.zone);
      saved = this.last = { zone: p.zone, tick: e.tick };
    }
    return saved;
  }
}
