import { tileToUnits, type EntityId, type World } from "@llmstealth/core";
import { Mover, Solid, Transform, lineBlocked, occupancyOf } from "@llmstealth/gameplay-base";
import type { ObserverView } from "@llmstealth/render-api";
import { rayCounts } from "@llmstealth/senses";

// Sim rules the iso look draws (3D look round), read live from the world so the picture never disagrees with what the
// sim decides. No Three.js here: demo.ts hands these closures to the renderer and the stealth view.

// The player's body radius as senses/vision.ts targetOf reads it.
function bodyRadius(world: World, e: EntityId): number {
  const s = world.get(e, Solid);
  return world.get(e, Mover)?.radius ?? (s?.shape === "circle" ? s.radius : 90);
}

// senses/vision.ts: for a ground eye and a crouched target, each of the three rays that crosses a low prop counts as
// blocked; with every clear ray low the target is out of sight (rays 0), however long he stays. Overhead eyes look
// past low props, so they have no safe zone.
export function crouchSafeTest(world: World, player: EntityId): (o: ObserverView) => ((x: number, y: number) => boolean) | undefined {
  return (o) => {
    if (o.overhead) return undefined;
    const occ = occupancyOf(world);
    const t = world.get(o.id, Transform);
    if (!occ || !t) return undefined;
    const ex = tileToUnits(t.x);
    const ey = tileToUnits(t.y);
    const r = bodyRadius(world, player);
    const ignore = [o.id, player];
    return (x, y) => {
      const c = rayCounts(world, occ, t.floor, ex, ey, tileToUnits(x), tileToUnits(y), r, ignore);
      return c.clear > 0 && c.low >= c.clear;
    };
  };
}

// The client's PlayerView sight rule (walls, map blocks and closed doors stop it; furniture never does), from the
// player's centre to a floor point: which rooms he can see into right now.
export function roomSightTest(world: World, player: EntityId): ((x: number, y: number) => boolean) | undefined {
  const occ = occupancyOf(world);
  const t = world.get(player, Transform);
  if (!occ || !t) return undefined;
  const px = tileToUnits(t.x);
  const py = tileToUnits(t.y);
  return (x, y) => !lineBlocked(occ, t.floor, px, py, tileToUnits(x), tileToUnits(y), "sight", () => false);
}
