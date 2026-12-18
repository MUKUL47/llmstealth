import type { EntityId } from "@llmstealth/core";

// Spawned map entities to turn into frame views. The player is spawned with an asset too, but the frame draws it once
// as its own view (id -1, interpolated, with the glow and stance states); drawing the sim entity as well put a second
// skinned player in the iso view, whose x-ray rim showed through the first (critic 3D round 1 B1).
export function* drawnSpawned(spawned: Iterable<EntityId>, player: EntityId): Generator<EntityId> {
  for (const e of spawned) if (e !== player) yield e;
}
