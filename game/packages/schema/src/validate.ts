import { migrateToLatest, MigrationError } from "./migrate.js";
import { checkEntities, type AssetLookup } from "./entities.js";
import type { MapData, TileRect } from "./map.js";
import { checkConnectors } from "./connectors.js";
import { collectRouteIds, checkRoutes } from "./routes.js";
import { buildZoneLookup, checkZones } from "./zones.js";
import { checkEdges, checkPlacement } from "./edges.js";
import { checkSegments } from "./segments.js";

export class MapError extends Error {
  constructor(readonly problems: string[]) {
    super(`invalid map:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    this.name = "MapError";
  }
}

// Warnings never fail parseMap; they flag things that are legal but probably unintended.
export type MapResult =
  | { ok: true; map: MapData; warnings: string[] }
  | { ok: false; errors: string[]; warnings: string[] };

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);

export function validateMap(raw: unknown, assetLookup?: AssetLookup): MapResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const err = (path: string, msg: string) => errors.push(`${path}: ${msg}`);
  const warn = (path: string, msg: string) => warnings.push(`${path}: ${msg}`);

  if (!isObj(raw)) return { ok: false, errors: ["map: must be an object"], warnings };

  // A failed migration is reported but validation goes on with the raw file, so one run lists every problem.
  let input: Obj = raw;
  try {
    input = migrateToLatest("map", raw);
  } catch (e) {
    if (!(e instanceof MigrationError)) throw e;
    err(e.path, e.detail);
  }
  if (typeof input.name !== "string" || input.name === "") err("name", "must be a non-empty string");
  if (typeof input.tile !== "number" || !(input.tile > 0)) err("tile", "must be a number greater than 0");
  if (!isInt(input.seed)) err("seed", "must be an integer");

  const entityIds = new Map<string, string>();
  const expanded = new Map<number, unknown[]>();
  const routeIds = collectRouteIds(input.routes);
  const floorBlocks = new Map<number, TileRect[]>();
  const zonedFloors = new Set<number>();
  let w = 0;
  let h = 0;
  const size = input.size;
  if (!isObj(size) || !isInt(size.w) || !isInt(size.h) || size.w < 1 || size.h < 1) {
    err("size", "must be { w, h } with positive integer tile counts");
  } else {
    w = size.w;
    h = size.h;
  }

  const rectOk = (r: unknown, path: string): r is TileRect => {
    if (!isObj(r) || !isInt(r.x) || !isInt(r.y) || !isInt(r.w) || !isInt(r.h)) {
      err(path, "must be { x, y, w, h } with integer tile values");
      return false;
    }
    if (r.w < 1 || r.h < 1) {
      err(path, `w and h must be at least 1, got ${r.w}x${r.h}`);
      return false;
    }
    if (w > 0 && (r.x < 0 || r.y < 0 || r.x + r.w > w || r.y + r.h > h)) {
      err(path, `rect ${r.x},${r.y} ${r.w}x${r.h} leaves the ${w}x${h} map`);
      return false;
    }
    return true;
  };

  const overlap = (a: TileRect, b: TileRect) =>
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  if (!Array.isArray(input.floors) || input.floors.length === 0) {
    err("floors", "must be a non-empty array");
  } else {
    const floorIds = new Set<number>();
    input.floors.forEach((f: unknown, fi) => {
      const fp = `floors[${fi}]`;
      if (!isObj(f)) return err(fp, "must be an object");
      if (f.label !== undefined && (typeof f.label !== "string" || f.label === ""))
        err(`${fp}.label`, "must be a non-empty string when given");
      if (f.elevation !== undefined && !(typeof f.elevation === "number" && Number.isFinite(f.elevation)))
        err(`${fp}.elevation`, "must be a finite number when given");
      if (!isInt(f.id)) err(`${fp}.id`, "must be an integer");
      else if (floorIds.has(f.id)) err(`${fp}.id`, `duplicate floor id ${f.id}`);
      else floorIds.add(f.id);
      if (fi === 0 && f.id !== 0) err(`${fp}.id`, "the first floor must have id 0");

      const rooms: Array<{ id: string; rect: TileRect }> = [];
      const roomIds = new Set<string>();
      if (!Array.isArray(f.rooms)) err(`${fp}.rooms`, "must be an array");
      else
        f.rooms.forEach((r: unknown, ri) => {
          const rp = `${fp}.rooms[${ri}]`;
          if (!isObj(r)) return err(rp, "must be an object");
          const idOk = typeof r.id === "string" && r.id !== "";
          if (!idOk) err(`${rp}.id`, "must be a non-empty string");
          else if (roomIds.has(r.id as string)) err(`${rp}.id`, `duplicate room id "${r.id}"`);
          else roomIds.add(r.id as string);
          if (typeof r.label !== "string" || r.label === "") err(`${rp}.label`, "must be a non-empty string");
          if (typeof r.lit !== "boolean") err(`${rp}.lit`, "must be true or false");
          if (rectOk(r.rect, `${rp}.rect`) && idOk) rooms.push({ id: r.id as string, rect: r.rect });
        });

      const blocks: TileRect[] = [];
      if (!Array.isArray(f.blocks)) err(`${fp}.blocks`, "must be an array");
      else
        f.blocks.forEach((b: unknown, bi) => {
          if (rectOk(b, `${fp}.blocks[${bi}]`)) blocks.push(b);
        });
      const edges = checkEdges(f.edges, `${fp}.edges`, { w, h }, blocks, err, warn);
      const segs = checkSegments(f.segments, f.arcs, fp, { w, h }, new Set(), err);
      if (segs && f.arcs !== undefined) expanded.set(fi, segs);

      checkZones(f.zones, `${fp}.zones`, rooms, rectOk, err, warn);

      checkEntities(f.entities, `${fp}.entities`, { w, h }, entityIds, err, assetLookup, routeIds);
      if (assetLookup) checkPlacement(f.entities, `${fp}.entities`, { w, h }, edges, assetLookup, err);
      if (isInt(f.id) && !floorBlocks.has(f.id)) {
        floorBlocks.set(f.id, blocks);
        if (Array.isArray(f.zones) && f.zones.length > 0) zonedFloors.add(f.id);
      }

      for (let i = 0; i < rooms.length; i++) {
        for (let j = i + 1; j < rooms.length; j++) {
          if (overlap(rooms[i]!.rect, rooms[j]!.rect))
            err(fp, `rooms "${rooms[i]!.id}" and "${rooms[j]!.id}" overlap`);
        }
        const hit = blocks.findIndex((b) => overlap(rooms[i]!.rect, b));
        if (hit >= 0) err(fp, `block ${hit} overlaps room "${rooms[i]!.id}"`);
      }
    });
  }

  // Zone lookup trusts valid rects, so it only runs on a map that has no errors so far.
  const zoneAt = errors.length === 0 ? buildZoneLookup(input as unknown as MapData).zoneAt : undefined;
  checkRoutes(input.routes, "routes", { size: { w, h }, floorBlocks, zonedFloors, zoneAt }, err, warn);

  checkConnectors(input.connectors, "connectors", { size: { w, h }, floorBlocks }, err, warn);

  if (errors.length > 0) return { ok: false, errors, warnings };
  // Only floors with arcs get a new object, so a map without them comes back as the very input it was.
  if (expanded.size > 0) {
    const floors = (input.floors as Obj[]).map((f, fi) => {
      const segs = expanded.get(fi);
      if (!segs) return f;
      const { arcs: _arcs, ...rest } = f;
      return { ...rest, segments: segs };
    });
    input = { ...input, floors };
  }
  return { ok: true, map: input as unknown as MapData, warnings };
}

export function parseMap(input: unknown, assetLookup?: AssetLookup): MapData {
  const r = validateMap(input, assetLookup);
  if (!r.ok) throw new MapError(r.errors);
  return r.map;
}
