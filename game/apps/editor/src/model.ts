import { SEG_SUB, type ArcData, type EdgeBlocks, type EdgeRun, type EntityData, type FloorData, type MapData, type RoomData, type RouteData, type SegmentData, type TileRect, type WaypointData, type ZoneData } from "@llmstealth/schema";

// The editor edits the raw file, never parseMap's output: parseMap expands arcs into segments, and saving that would
// lose the arcs. Every op returns a new doc and shares untouched parts, so undo is a list of docs and an unchanged
// floor keeps its object (the renderer caches geometry by identity).
export type Doc = MapData;

export const AXES = ["h", "v"] as const;
export type Axis = (typeof AXES)[number];

const withFloor = (doc: Doc, fi: number, f: (fl: FloorData) => FloorData): Doc => {
  const old = doc.floors[fi];
  if (!old) return doc;
  const next = f(old);
  if (next === old) return doc;
  const floors = doc.floors.slice();
  floors[fi] = next;
  return { ...doc, floors };
};

const replaceAt = <T>(list: readonly T[], i: number, v: T): T[] => {
  const out = list.slice();
  out[i] = v;
  return out;
};
const removeAt = <T>(list: readonly T[], i: number): T[] => list.filter((_, k) => k !== i);

export function newMap(name: string, w: number, h: number): Doc {
  return {
    schemaVersion: 3,
    name,
    tile: 12,
    size: { w, h },
    seed: 1,
    floors: [{ id: 0, label: "Ground", rooms: [], blocks: [], edges: [] }],
  };
}

export function addFloor(doc: Doc): { doc: Doc; index: number } {
  const id = Math.max(...doc.floors.map((f) => f.id)) + 1;
  const floor: FloorData = { id, label: `Floor ${id}`, rooms: [], blocks: [], edges: [] };
  return { doc: { ...doc, floors: [...doc.floors, floor] }, index: doc.floors.length };
}

// ---- edge walls

const lineKey = (axis: Axis, x: number, y: number) => (axis === "h" ? y : x);
const posOf = (axis: Axis, x: number, y: number) => (axis === "h" ? x : y);

// Unit positions along one grid line, each with its wall kind ("both" for a run without `blocks`).
export function lineUnits(floor: FloorData, axis: Axis, line: number): Map<number, EdgeBlocks> {
  const out = new Map<number, EdgeBlocks>();
  for (const e of floor.edges ?? []) {
    if (e.axis !== axis || lineKey(axis, e.x, e.y) !== line) continue;
    const p0 = posOf(axis, e.x, e.y);
    for (let i = 0; i < e.len; i++) out.set(p0 + i, e.blocks ?? "both");
  }
  return out;
}

export function wallAt(floor: FloorData, axis: Axis, x: number, y: number): EdgeBlocks | undefined {
  return lineUnits(floor, axis, lineKey(axis, x, y)).get(posOf(axis, x, y));
}

// Only the runs on the touched line are rewritten (merged, in order, at the first old run's place), so a one-unit edit
// leaves every other run of the file as it was.
function setLine(doc: Doc, fi: number, axis: Axis, line: number, from: number, to: number, kind: EdgeBlocks | null): Doc {
  const max = axis === "h" ? doc.size.w : doc.size.h;
  const lineMax = axis === "h" ? doc.size.h : doc.size.w;
  if (line < 0 || line > lineMax) return doc;
  const a = Math.max(0, Math.min(from, to));
  const b = Math.min(max, Math.max(from, to));
  if (b <= a) return doc;
  return withFloor(doc, fi, (f) => {
    const units = lineUnits(f, axis, line);
    let changed = false;
    for (let p = a; p < b; p++) {
      if (kind === null ? units.has(p) : units.get(p) !== kind) changed = true;
      if (kind === null) units.delete(p);
      else units.set(p, kind);
    }
    if (!changed) return f;
    const runs: EdgeRun[] = [];
    let cur: EdgeRun | undefined;
    for (const p of [...units.keys()].sort((m, n) => m - n)) {
      const k = units.get(p)!;
      if (cur && posOf(axis, cur.x, cur.y) + cur.len === p && (cur.blocks ?? "both") === k) {
        cur.len++;
        continue;
      }
      cur = axis === "h" ? { x: p, y: line, len: 1, axis } : { x: line, y: p, len: 1, axis };
      if (k !== "both") cur.blocks = k;
      runs.push(cur);
    }
    const old = f.edges ?? [];
    const first = old.findIndex((e) => e.axis === axis && lineKey(axis, e.x, e.y) === line);
    const kept = old.filter((e) => !(e.axis === axis && lineKey(axis, e.x, e.y) === line));
    const at = first < 0 ? kept.length : first;
    return { ...f, edges: [...kept.slice(0, at), ...runs, ...kept.slice(at)] };
  });
}

export const addWall = (doc: Doc, fi: number, axis: Axis, line: number, from: number, to: number, kind: EdgeBlocks = "both") =>
  setLine(doc, fi, axis, line, from, to, kind);
export const removeWall = (doc: Doc, fi: number, axis: Axis, line: number, from: number, to: number) =>
  setLine(doc, fi, axis, line, from, to, null);

// ---- blocks (solid tiles) and rooms

const inRect = (r: TileRect, x: number, y: number) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

// The rect minus one tile, as up to four rects: full-width bands above and below, then left and right of the tile.
export function cutTile(r: TileRect, x: number, y: number): TileRect[] {
  if (!inRect(r, x, y)) return [r];
  const out: TileRect[] = [];
  if (y > r.y) out.push({ x: r.x, y: r.y, w: r.w, h: y - r.y });
  if (y + 1 < r.y + r.h) out.push({ x: r.x, y: y + 1, w: r.w, h: r.y + r.h - y - 1 });
  if (x > r.x) out.push({ x: r.x, y, w: x - r.x, h: 1 });
  if (x + 1 < r.x + r.w) out.push({ x: x + 1, y, w: r.x + r.w - x - 1, h: 1 });
  return out;
}

export const isSolid = (floor: FloorData, x: number, y: number) => floor.blocks.some((b) => inRect(b, x, y));

// A block may not overlap a room, so painting into a room splits it; the extra pieces follow the existing
// "<id>-2" / "<label> (2)" naming.
function cutRooms(rooms: readonly RoomData[], x: number, y: number): RoomData[] {
  const ids = new Set(rooms.map((r) => r.id));
  const out: RoomData[] = [];
  for (const room of rooms) {
    if (!inRect(room.rect, x, y)) {
      out.push(room);
      continue;
    }
    const pieces = cutTile(room.rect, x, y).sort((a, b) => b.w * b.h - a.w * a.h);
    pieces.forEach((rect, i) => {
      if (i === 0) return out.push({ ...room, rect });
      let n = 2;
      while (ids.has(`${room.id}-${n}`)) n++;
      ids.add(`${room.id}-${n}`);
      out.push({ ...room, id: `${room.id}-${n}`, label: `${room.label} (${n})`, rect });
    });
  }
  return out;
}

export function paintTile(doc: Doc, fi: number, x: number, y: number, solid: boolean): Doc {
  if (x < 0 || y < 0 || x >= doc.size.w || y >= doc.size.h) return doc;
  return withFloor(doc, fi, (f) => {
    if (isSolid(f, x, y) === solid) return f;
    if (!solid) return { ...f, blocks: f.blocks.flatMap((b) => cutTile(b, x, y)) };
    const rooms = f.rooms.some((r) => inRect(r.rect, x, y)) ? cutRooms(f.rooms, x, y) : f.rooms;
    // Grow a one-tile-thick neighbour run instead of adding a new 1x1 block, so a dragged stroke stays one rect.
    const blocks = f.blocks.slice();
    const k = blocks.findIndex((b) => (b.h === 1 && b.y === y && b.x + b.w === x) || (b.w === 1 && b.x === x && b.y + b.h === y));
    if (k >= 0) {
      const b = blocks[k]!;
      blocks[k] = b.h === 1 && b.y === y && b.x + b.w === x ? { ...b, w: b.w + 1 } : { ...b, h: b.h + 1 };
    } else blocks.push({ x, y, w: 1, h: 1 });
    return { ...f, rooms, blocks };
  });
}

// ---- entities

export function entityIds(doc: Doc): Set<string> {
  const ids = new Set<string>();
  for (const f of doc.floors) for (const e of f.entities ?? []) if (e.id) ids.add(e.id);
  return ids;
}

export function freshId(taken: ReadonlySet<string>, prefix: string): string {
  let n = 1;
  while (taken.has(`${prefix}-${n}`)) n++;
  return `${prefix}-${n}`;
}

export function addEntity(doc: Doc, fi: number, e: EntityData): { doc: Doc; index: number } {
  const index = doc.floors[fi]?.entities?.length ?? 0;
  return { doc: withFloor(doc, fi, (f) => ({ ...f, entities: [...(f.entities ?? []), e] })), index };
}

export function updateEntity(doc: Doc, fi: number, i: number, patch: Partial<EntityData>): Doc {
  return withFloor(doc, fi, (f) => {
    const old = f.entities?.[i];
    if (!old) return f;
    const next: EntityData = { ...old, ...patch };
    for (const k of Object.keys(patch) as Array<keyof EntityData>) if (patch[k] === undefined) delete next[k];
    return { ...f, entities: replaceAt(f.entities!, i, next) };
  });
}

// An empty value removes the key, and an empty overrides object is dropped, so the file only says what differs.
export function setOverride(doc: Doc, fi: number, i: number, key: string, value: string | number | boolean | undefined): Doc {
  const e = doc.floors[fi]?.entities?.[i];
  if (!e) return doc;
  const ov = { ...(e.overrides ?? {}) };
  if (value === undefined) delete ov[key];
  else ov[key] = value;
  return updateEntity(doc, fi, i, { overrides: Object.keys(ov).length > 0 ? ov : undefined });
}

export const removeEntity = (doc: Doc, fi: number, i: number): Doc =>
  withFloor(doc, fi, (f) => (f.entities?.[i] ? { ...f, entities: removeAt(f.entities, i) } : f));

// Edge-snapped entities sit on a gap: rot 0/180 on the h line at the top of `at`, 90/270 on the v line at its left.
export function edgeSpan(e: Pick<EntityData, "at" | "rot">, width: number): { axis: Axis; line: number; from: number; to: number } {
  const v = e.rot === 90 || e.rot === 270;
  return v ? { axis: "v", line: e.at.x, from: e.at.y, to: e.at.y + width } : { axis: "h", line: e.at.y, from: e.at.x, to: e.at.x + width };
}

export function cutWallFor(doc: Doc, fi: number, e: Pick<EntityData, "at" | "rot">, width: number): Doc {
  const s = edgeSpan(e, width);
  return removeWall(doc, fi, s.axis, s.line, s.from, s.to);
}

// ---- zones

export function normRect(x0: number, y0: number, x1: number, y1: number): TileRect {
  return { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0) + 1, h: Math.abs(y1 - y0) + 1 };
}

export function zoneIds(doc: Doc): Set<string> {
  return new Set(doc.floors.flatMap((f) => (f.zones ?? []).map((z) => z.id)));
}

export function addZone(doc: Doc, fi: number, z: ZoneData): { doc: Doc; index: number } {
  const index = doc.floors[fi]?.zones?.length ?? 0;
  return { doc: withFloor(doc, fi, (f) => ({ ...f, zones: [...(f.zones ?? []), z] })), index };
}

export const updateZone = (doc: Doc, fi: number, i: number, patch: Partial<ZoneData>): Doc =>
  withFloor(doc, fi, (f) => (f.zones?.[i] ? { ...f, zones: replaceAt(f.zones, i, { ...f.zones[i]!, ...patch }) } : f));

export const removeZone = (doc: Doc, fi: number, i: number): Doc =>
  withFloor(doc, fi, (f) => (f.zones?.[i] ? { ...f, zones: removeAt(f.zones, i) } : f));

// ---- routes

export function addRoute(doc: Doc, r: RouteData): { doc: Doc; index: number } {
  const routes = doc.routes ?? [];
  return { doc: { ...doc, routes: [...routes, r] }, index: routes.length };
}

export const updateRoute = (doc: Doc, ri: number, patch: Partial<RouteData>): Doc =>
  doc.routes?.[ri] ? { ...doc, routes: replaceAt(doc.routes, ri, { ...doc.routes[ri]!, ...patch }) } : doc;

export const removeRoute = (doc: Doc, ri: number): Doc => (doc.routes?.[ri] ? { ...doc, routes: removeAt(doc.routes, ri) } : doc);

export function addWaypoint(doc: Doc, ri: number, w: WaypointData): Doc {
  const r = doc.routes?.[ri];
  return r ? updateRoute(doc, ri, { waypoints: [...r.waypoints, w] }) : doc;
}

export function updateWaypoint(doc: Doc, ri: number, wi: number, patch: Partial<WaypointData>): Doc {
  const r = doc.routes?.[ri];
  const old = r?.waypoints[wi];
  if (!r || !old) return doc;
  const next: WaypointData = { ...old, ...patch };
  for (const k of Object.keys(patch) as Array<keyof WaypointData>) if (patch[k] === undefined) delete next[k];
  return updateRoute(doc, ri, { waypoints: replaceAt(r.waypoints, wi, next) });
}

export function removeWaypoint(doc: Doc, ri: number, wi: number): Doc {
  const r = doc.routes?.[ri];
  return r?.waypoints[wi] ? updateRoute(doc, ri, { waypoints: removeAt(r.waypoints, wi) }) : doc;
}

// ---- angled walls

// Tiles to integer sixteenths, clamped to the map.
export function snapSub(v: number, maxTiles: number): number {
  return Math.max(0, Math.min(maxTiles * SEG_SUB, Math.round(v * SEG_SUB)));
}

export function snapPoint(doc: Doc, x: number, y: number, step = 1): [number, number] {
  const s = (v: number, max: number) => Math.round(snapSub(v, max) / step) * step;
  return [s(x, doc.size.w), s(y, doc.size.h)];
}

export function addSegment(doc: Doc, fi: number, s: SegmentData): { doc: Doc; index: number } {
  if (s.a[0] === s.b[0] && s.a[1] === s.b[1]) return { doc, index: -1 };
  const index = doc.floors[fi]?.segments?.length ?? 0;
  return { doc: withFloor(doc, fi, (f) => ({ ...f, segments: [...(f.segments ?? []), s] })), index };
}

export const updateSegment = (doc: Doc, fi: number, i: number, patch: Partial<SegmentData>): Doc =>
  withFloor(doc, fi, (f) => (f.segments?.[i] ? { ...f, segments: replaceAt(f.segments, i, { ...f.segments[i]!, ...patch }) } : f));

export const removeSegment = (doc: Doc, fi: number, i: number): Doc =>
  withFloor(doc, fi, (f) => {
    if (!f.segments?.[i]) return f;
    const segments = removeAt(f.segments, i);
    if (segments.length > 0) return { ...f, segments };
    const { segments: _s, ...rest } = f;
    return rest;
  });

export function addArc(doc: Doc, fi: number, a: ArcData): { doc: Doc; index: number } {
  if (a.radius < 1 || a.from === a.to) return { doc, index: -1 };
  const index = doc.floors[fi]?.arcs?.length ?? 0;
  return { doc: withFloor(doc, fi, (f) => ({ ...f, arcs: [...(f.arcs ?? []), a] })), index };
}

export const updateArc = (doc: Doc, fi: number, i: number, patch: Partial<ArcData>): Doc =>
  withFloor(doc, fi, (f) => (f.arcs?.[i] ? { ...f, arcs: replaceAt(f.arcs, i, { ...f.arcs[i]!, ...patch }) } : f));

export const removeArc = (doc: Doc, fi: number, i: number): Doc =>
  withFloor(doc, fi, (f) => {
    if (!f.arcs?.[i]) return f;
    const arcs = removeAt(f.arcs, i);
    if (arcs.length > 0) return { ...f, arcs };
    const { arcs: _a, ...rest } = f;
    return rest;
  });

// ---- undo / redo

// A drag is one step: begin() remembers the doc, replace() moves it without history, end() records it if it changed.
export class History {
  private past: Doc[] = [];
  private future: Doc[] = [];
  private base: Doc | undefined;

  constructor(public doc: Doc, private readonly limit = 300) {}

  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }

  set(next: Doc): boolean {
    if (this.base !== undefined) {
      this.doc = next;
      return true;
    }
    if (next === this.doc) return false;
    this.push(this.doc);
    this.doc = next;
    return true;
  }

  begin(): void {
    this.base ??= this.doc;
  }

  end(): void {
    const base = this.base;
    this.base = undefined;
    if (base !== undefined && base !== this.doc) this.push(base);
  }

  undo(): boolean {
    this.end();
    const prev = this.past.pop();
    if (!prev) return false;
    this.future.push(this.doc);
    this.doc = prev;
    return true;
  }

  redo(): boolean {
    this.end();
    const next = this.future.pop();
    if (!next) return false;
    this.past.push(this.doc);
    this.doc = next;
    return true;
  }

  reset(doc: Doc): void {
    this.past = [];
    this.future = [];
    this.base = undefined;
    this.doc = doc;
  }

  private push(d: Doc): void {
    this.past.push(d);
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }
}
