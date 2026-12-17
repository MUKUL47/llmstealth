import type { RouteData, TileRect } from "./map.js";

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);

const ROTATIONS = [0, 90, 180, 270];

// Override keys ending in ".route" name a route. Per-asset value types arrive with C02; until then the suffix is the rule.
export const isRouteKey = (key: string) => key.endsWith(".route");

// Route ids live in their own namespace, separate from entity ids: they are only ever
// referenced through ".route" overrides, so an entity and a route may share a name.
export function collectRouteIds(routes: unknown): Set<string> {
  const ids = new Set<string>();
  if (Array.isArray(routes))
    for (const r of routes) if (isObj(r) && typeof r.id === "string" && r.id !== "") ids.add(r.id);
  return ids;
}

export interface RouteContext {
  size: { w: number; h: number };
  // Valid block rects per floor id; a floor missing from the map is an unknown floor.
  floorBlocks: Map<number, TileRect[]>;
  // Floors that declare zones; the outside-every-zone warning is noise on a floor without any.
  zonedFloors: Set<number>;
  // Absent when the rest of the map was invalid, because the lookup assumes valid zone rects.
  zoneAt?: (floor: number, x: number, y: number) => string | undefined;
}

export function checkRoutes(
  list: unknown,
  path: string,
  ctx: RouteContext,
  err: (path: string, msg: string) => void,
  warn: (path: string, msg: string) => void,
): void {
  if (list === undefined) return;
  if (!Array.isArray(list)) return err(path, "must be an array");

  const seen = new Map<string, string>();
  list.forEach((r: unknown, i) => {
    const rp = `${path}[${i}]`;
    if (!isObj(r)) return err(rp, "must be an object");

    if (typeof r.id !== "string" || r.id === "" || /\s/.test(r.id)) err(`${rp}.id`, "must be a non-empty string without spaces");
    else if (seen.has(r.id)) err(`${rp}.id`, `duplicate route id "${r.id}" (first used at ${seen.get(r.id)})`);
    else seen.set(r.id, `${rp}.id`);

    if (r.leash !== undefined && (!isInt(r.leash) || r.leash < 0 || r.leash > 16))
      err(`${rp}.leash`, `must be an integer number of tiles 0..16 when given, got ${JSON.stringify(r.leash)}`);

    if (r.mode !== "loop" && r.mode !== "pingpong")
      err(`${rp}.mode`, `must be "loop" or "pingpong", got ${JSON.stringify(r.mode)}`);

    const wp = `${rp}.waypoints`;
    if (!Array.isArray(r.waypoints) || r.waypoints.length < 2) return err(wp, "must be an array of at least 2 waypoints");
    r.waypoints.forEach((p: unknown, pi) => {
      const pp = `${wp}[${pi}]`;
      if (!isObj(p)) return err(pp, "must be an object");

      const floorOk = isInt(p.floor) && ctx.floorBlocks.has(p.floor);
      if (!isInt(p.floor)) err(`${pp}.floor`, "must be an integer floor id");
      else if (!floorOk) err(`${pp}.floor`, `floor ${p.floor} does not exist`);

      const at = p.at;
      if (!isObj(at) || !isInt(at.x) || !isInt(at.y)) {
        err(`${pp}.at`, "must be { x, y } with integer tile values");
      } else if (at.x < 0 || at.y < 0 || at.x >= ctx.size.w || at.y >= ctx.size.h) {
        err(`${pp}.at`, `${at.x},${at.y} is outside the ${ctx.size.w}x${ctx.size.h} map`);
      } else if (floorOk) {
        const floor = p.floor as number;
        const { x, y } = at;
        const hit = ctx.floorBlocks.get(floor)!.findIndex((w) => x >= w.x && x < w.x + w.w && y >= w.y && y < w.y + w.h);
        if (hit >= 0) err(`${pp}.at`, `${at.x},${at.y} is inside block ${hit} of floor ${floor}`);
        else if (ctx.zoneAt && ctx.zonedFloors.has(floor) && ctx.zoneAt(floor, at.x, at.y) === undefined)
          warn(`${pp}.at`, `${at.x},${at.y} on floor ${floor} is outside every zone`);
      }

      if (p.pause !== undefined && (!isInt(p.pause) || p.pause < 0))
        err(`${pp}.pause`, `must be a non-negative integer tick count when given, got ${JSON.stringify(p.pause)}`);
      if (p.face !== undefined && !ROTATIONS.includes(p.face as number))
        err(`${pp}.face`, `must be one of 0, 90, 180, 270 when given, got ${JSON.stringify(p.face)}`);
    });
  });
}

export type { RouteData };
