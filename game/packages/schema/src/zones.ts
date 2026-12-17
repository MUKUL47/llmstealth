import type { MapData, TileRect } from "./map.js";

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const overlap = (a: TileRect, b: TileRect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export function checkZones(
  list: unknown,
  path: string,
  rooms: Array<{ id: string; rect: TileRect }>,
  rectOk: (r: unknown, path: string) => r is TileRect,
  err: (path: string, msg: string) => void,
  warn: (path: string, msg: string) => void,
): void {
  if (list === undefined) return;
  if (!Array.isArray(list)) return err(path, "must be an array");

  const ids = new Set<string>();
  const zones: Array<{ id: string; rects: TileRect[] }> = [];
  list.forEach((z: unknown, i) => {
    const zp = `${path}[${i}]`;
    if (!isObj(z)) return err(zp, "must be an object");
    const idOk = typeof z.id === "string" && z.id !== "";
    if (!idOk) err(`${zp}.id`, "must be a non-empty string");
    else if (ids.has(z.id as string)) err(`${zp}.id`, `duplicate zone id "${z.id}"`);
    else ids.add(z.id as string);
    if (typeof z.name !== "string" || z.name === "") err(`${zp}.name`, "must be a non-empty string");
    if (z.kind !== undefined && (typeof z.kind !== "string" || z.kind === "" || /\s/.test(z.kind)))
      err(`${zp}.kind`, "must be a non-empty string without spaces when given");
    if (z.access !== "public" && z.access !== "restricted")
      err(`${zp}.access`, `must be "public" or "restricted", got ${JSON.stringify(z.access)}`);
    if (typeof z.light !== "number" || !(z.light >= 0 && z.light <= 1)) err(`${zp}.light`, "must be a number from 0 to 1");
    if (z.safeRoom !== undefined && typeof z.safeRoom !== "boolean") err(`${zp}.safeRoom`, "must be a boolean when given");

    if (!Array.isArray(z.roles) || z.roles.some((r) => typeof r !== "string" || r === "")) {
      err(`${zp}.roles`, "must be an array of non-empty strings");
    } else {
      if (new Set(z.roles).size !== z.roles.length) err(`${zp}.roles`, "has duplicate roles");
      if (z.access === "public" && z.roles.length > 0) err(`${zp}.roles`, "a public zone cannot list roles");
    }

    const rects: TileRect[] = [];
    if (!Array.isArray(z.rects) || z.rects.length === 0) err(`${zp}.rects`, "must be a non-empty array");
    else z.rects.forEach((r: unknown, ri) => rectOk(r, `${zp}.rects[${ri}]`) && rects.push(r));
    if (idOk) zones.push({ id: z.id as string, rects });
  });

  // Zones are flat: no nesting, so a tile has at most one zone and the lookup needs no priority rule.
  for (let i = 0; i < zones.length; i++) {
    for (let j = i + 1; j < zones.length; j++) {
      const hit = zones[i]!.rects.some((a) => zones[j]!.rects.some((b) => overlap(a, b)));
      if (hit) err(path, `zones "${zones[i]!.id}" and "${zones[j]!.id}" overlap`);
    }
  }

  // Per room, not per tile, so a map with no zones yet gives one line per room.
  for (const room of rooms) {
    const { x, y, w, h } = room.rect;
    let uncovered = 0;
    for (let ty = y; ty < y + h; ty++)
      for (let tx = x; tx < x + w; tx++)
        if (!zones.some((z) => z.rects.some((r) => tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h))) uncovered++;
    if (uncovered > 0) warn(path, `room "${room.id}" has ${uncovered} of ${w * h} tiles outside any zone`);
  }
}

export interface ZoneLookup {
  // Zone id at the tile, or undefined for no zone, a block outside every zone, or off the map / unknown floor.
  zoneAt(floor: number, x: number, y: number): string | undefined;
}

// Int16 grid per floor holding zone index + 1 (0 = none), so zoneAt is two array reads.
export function buildZoneLookup(map: MapData): ZoneLookup {
  const { w, h } = map.size;
  const grids = new Map<number, { grid: Int16Array; ids: string[] }>();
  for (const f of map.floors) {
    const grid = new Int16Array(w * h);
    const ids: string[] = [];
    (f.zones ?? []).forEach((z, zi) => {
      ids.push(z.id);
      for (const r of z.rects)
        for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) grid[y * w + x] = zi + 1;
    });
    grids.set(f.id, { grid, ids });
  }
  return {
    zoneAt(floor, x, y) {
      const g = grids.get(floor);
      if (!g || !Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= w || y >= h) return undefined;
      const v = g.grid[y * w + x]!;
      return v === 0 ? undefined : g.ids[v - 1];
    },
  };
}
