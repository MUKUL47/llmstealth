import type { MapData } from "./map.js";

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);

export type ParamKind = "string" | "bool" | "int" | "entity" | "zone" | "floor" | "connector";

export interface ParamSpec {
  kind: ParamKind;
  optional?: boolean;
  // Only for "int".
  min?: number;
}

// One entry per type; adding a type means adding one entry, never touching checkParams.
export type ParamTable = Readonly<Record<string, Readonly<Record<string, ParamSpec>>>>;

export interface MapIndex {
  entityFloor: ReadonlyMap<string, number>;
  zoneFloors: ReadonlyMap<string, ReadonlySet<number>>;
  floors: ReadonlySet<number>;
  // Floors each connector touches.
  connectorFloors: ReadonlyMap<string, ReadonlySet<number>>;
}

export function buildMapIndex(map: MapData): MapIndex {
  const entityFloor = new Map<string, number>();
  const zoneFloors = new Map<string, Set<number>>();
  const floors = new Set<number>();
  for (const f of map.floors) {
    floors.add(f.id);
    for (const e of f.entities ?? []) if (e.id !== undefined) entityFloor.set(e.id, f.id);
    for (const z of f.zones ?? []) {
      const s = zoneFloors.get(z.id) ?? new Set<number>();
      s.add(f.id);
      zoneFloors.set(z.id, s);
    }
  }
  const connectorFloors = new Map<string, Set<number>>();
  for (const c of map.connectors ?? []) connectorFloors.set(c.id, new Set(c.ends.map((e) => e.floor)));
  return { entityFloor, zoneFloors, floors, connectorFloors };
}

export function checkParams(
  params: unknown,
  path: string,
  table: Readonly<Record<string, ParamSpec>>,
  err: (path: string, msg: string) => void,
  index?: MapIndex,
): void {
  if (!isObj(params)) return err(path, "must be an object");
  for (const k of Object.keys(params))
    if (!(k in table)) err(`${path}.${k}`, `unknown param (allowed: ${Object.keys(table).join(", ") || "none"})`);

  const floorGiven = isInt(params.floor) ? params.floor : undefined;
  for (const [k, spec] of Object.entries(table)) {
    const v = params[k];
    const p = `${path}.${k}`;
    if (v === undefined) {
      if (!spec.optional) err(p, "is required");
      continue;
    }
    switch (spec.kind) {
      case "string":
        if (typeof v !== "string" || v === "") err(p, "must be a non-empty string");
        break;
      case "bool":
        if (typeof v !== "boolean") err(p, "must be true or false");
        break;
      case "int":
        if (!isInt(v) || v < (spec.min ?? -Infinity)) err(p, `must be an integer${spec.min !== undefined ? ` of at least ${spec.min}` : ""}, got ${JSON.stringify(v)}`);
        break;
      case "floor":
        if (!isInt(v)) err(p, "must be an integer floor id");
        else if (index && !index.floors.has(v)) err(p, `floor ${v} does not exist in the map`);
        break;
      case "entity":
        if (typeof v !== "string" || v === "") err(p, "must be an entity id string");
        else if (index && !index.entityFloor.has(v)) err(p, `entity "${v}" does not exist in the map`);
        break;
      case "connector": {
        if (typeof v !== "string" || v === "") {
          err(p, "must be a connector id string");
          break;
        }
        const on = index?.connectorFloors.get(v);
        if (index && !on) err(p, `connector "${v}" does not exist in the map`);
        else if (on && floorGiven !== undefined && !on.has(floorGiven)) err(p, `connector "${v}" has no end on floor ${floorGiven}`);
        break;
      }
      case "zone": {
        if (typeof v !== "string" || v === "") {
          err(p, "must be a zone id string");
          break;
        }
        const on = index?.zoneFloors.get(v);
        if (index && !on) err(p, `zone "${v}" does not exist in the map`);
        // Zone ids repeat across floors, so a sibling "floor" param narrows the lookup.
        else if (on && floorGiven !== undefined && !on.has(floorGiven)) err(p, `zone "${v}" is not on floor ${floorGiven}`);
        break;
      }
    }
  }
}
