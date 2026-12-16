import { UNITS_PER_TILE as U, floorDiv, isqrt, tileCenterUnits, tileToUnits, truncDiv, type ComponentType, type World } from "@llmstealth/core";
import { Light, Transform, occupancyOf } from "@llmstealth/gameplay-base";
import { table, type Table } from "./config.js";
import { sightBlocked } from "./ray.js";

export interface LightOptions {
  // Permille of intensity by permille of radius; mirrors the art pack's light.falloff so sim and lightmap agree.
  falloff: Table;
  // Lights with these flicker presets are screens and LEDs: drawn, but never count for detection.
  moodFlickers: readonly string[];
}

export const DEFAULT_LIGHT_OPTIONS: LightOptions = {
  falloff: [
    [0, 1000],
    [450, 500],
    [1000, 0],
  ],
  moodFlickers: ["screen"],
};

// Sum of every on, non-mood light on the floor that reaches the point unblocked, capped at 1000. No ambient term:
// a room with its lights off is full dark, which is what the owner's light rule plays on.
export function lightAt(world: World, floor: number, x: number, y: number, opts: LightOptions = DEFAULT_LIGHT_OPTIONS): number {
  const type = world.componentType(Light.id) as ComponentType<Light> | undefined;
  if (!type) return 0;
  const occ = occupancyOf(world);
  let sum = 0;
  for (const e of world.query(type as ComponentType<unknown>, Transform as ComponentType<unknown>)) {
    const l = world.get(e, type)!;
    if (!l.on || l.radius <= 0 || l.intensity <= 0 || opts.moodFlickers.includes(l.flicker)) continue;
    const t = world.get(e, Transform)!;
    if (t.floor !== floor) continue;
    const lx = tileCenterUnits(floorDiv(tileToUnits(t.x), U));
    const ly = tileCenterUnits(floorDiv(tileToUnits(t.y), U));
    const dx = x - lx;
    const dy = y - ly;
    const d2 = dx * dx + dy * dy;
    if (d2 > l.radius * l.radius) continue;
    const f = table(opts.falloff, truncDiv(isqrt(d2) * 1000, l.radius));
    if (f <= 0) continue;
    if (sightBlocked(occ, floor, lx, ly, x, y)) continue;
    sum += truncDiv(l.intensity * 10 * f, 1000);
    if (sum >= 1000) return 1000;
  }
  return sum;
}
