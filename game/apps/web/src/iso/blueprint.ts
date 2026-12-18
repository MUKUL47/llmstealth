import { buildFloorGeometry, type ArtPack, type WorldView } from "@llmstealth/render-canvas2d";

// Unseen space as a blueprint (owner bold move 3, 2026-12-18): a room the player cannot see into right now draws as a
// hatched plan, with walls, doors and props in line style, instead of a black pit. The map layout stays known (owner
// rule); guards there still show only as traces, which the stealth view's knowledge rule already handles. Pure: no
// Three.js, so tests run it directly.

export interface PlanRoom {
  id: string;
  rects: readonly { x: number; z: number; w: number; d: number }[];
}

const inRoom = (r: PlanRoom, x: number, y: number) => r.rects.some((q) => x >= q.x && x < q.x + q.w && y >= q.z && y < q.z + q.d);

// A room is seen when the player stands in it, or when `sees` reaches any of its tile centres (tried nearest first, so
// an open doorway answers in a few lines).
export function visibleRooms(rooms: readonly PlanRoom[], player: { x: number; y: number } | undefined, sees: ((x: number, y: number) => boolean) | undefined): Set<string> {
  const out = new Set<string>();
  if (!player) return out;
  for (const r of rooms) {
    if (inRoom(r, player.x, player.y)) {
      out.add(r.id);
      continue;
    }
    if (!sees) continue;
    const pts: [number, number, number][] = [];
    for (const q of r.rects) for (let y = q.z; y < q.z + q.d; y++) for (let x = q.x; x < q.x + q.w; x++) pts.push([x + 0.5, y + 0.5, Math.hypot(x + 0.5 - player.x, y + 0.5 - player.y)]);
    pts.sort((a, b) => a[2] - b[2]);
    if (pts.some(([x, y]) => sees(x, y))) out.add(r.id);
  }
  return out;
}

// Per tile (row-major, row 0 = map y 0, `sub` cells a tile): 255 where the floor is seen now, 0 for blueprint. Tiles
// in no room (mass, wall lines) follow their room neighbours, so the wall between a seen and an unseen room stays drawn.
export function roomMask(rooms: readonly PlanRoom[], seen: ReadonlySet<string>, w: number, h: number, sub = 2): Uint8Array {
  const tile = new Int8Array(w * h).fill(-1);
  for (const r of rooms) {
    const v = seen.has(r.id) ? 1 : 0;
    for (const q of r.rects) {
      for (let y = Math.max(0, q.z); y < Math.min(h, q.z + q.d); y++) for (let x = Math.max(0, q.x); x < Math.min(w, q.x + q.w); x++) tile[y * w + x] = Math.max(tile[y * w + x]!, v);
    }
  }
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : tile[y * w + x]!);
  const out = new Uint8Array(w * sub * h * sub);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = at(x, y);
      if (v < 0) {
        v = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (at(x + dx, y + dy) === 1) v = 1;
      }
      if (!v) continue;
      for (let sy = 0; sy < sub; sy++) for (let sx = 0; sx < sub; sx++) out[(y * sub + sy) * w * sub + x * sub + sx] = 255;
    }
  }
  return out;
}

export type PlanKind = "wall" | "door" | "prop";
// x1, y1, x2, y2 in tiles.
export type PlanLine = [number, number, number, number, PlanKind];

// The plan's lines from the map (the same wall walk as the map-built level) and the entities: walls, doors as their
// edge, and every standing prop as its footprint rectangle. Characters, floor items and editor-only markers are left out.
export function planLines(view: WorldView, art: ArtPack): PlanLine[] {
  const floor = view.map.floors.find((f) => f.id === (view.floor ?? view.map.floors[0]?.id));
  if (!floor) return [];
  const geo = buildFloorGeometry(view.map, floor, art.tokens);
  const out: PlanLine[] = [];
  for (const e of geo.edgeBands) {
    const [x, y, w, h] = e.rect;
    if (e.axis === "h") out.push([x, y + h / 2, x + w, y + h / 2, "wall"]);
    else out.push([x + w / 2, y, x + w / 2, y + h, "wall"]);
  }
  for (const [x, y, w, h] of geo.rims) {
    if (w >= h) out.push([x, y + h / 2, x + w, y + h / 2, "wall"]);
    else out.push([x + w / 2, y, x + w / 2, y + h, "wall"]);
  }
  for (const ch of geo.walls) for (let i = 0; i + 3 < ch.pts.length; i += 2) out.push([ch.pts[i]!, ch.pts[i + 1]!, ch.pts[i + 2]!, ch.pts[i + 3]!, "wall"]);
  for (const e of view.entities) {
    if (e.floor !== floor.id || !e.sprite) continue;
    const entry = art.entries.get(e.sprite);
    if (!entry || entry.tags.includes("editor-only") || entry.category === "character" || entry.category === "item" || entry.tags.includes("flat")) continue;
    if (e.edge) {
      const g = e.edge;
      out.push(g.axis === "h" ? [g.x, g.y, g.x + g.len, g.y, "door"] : [g.x, g.y, g.x, g.y + g.len, "door"]);
      continue;
    }
    const box = (entry as { body?: { box?: number[] } }).body?.box ?? entry.size;
    if (!box || box.length < 2) continue;
    const hw = box[0]! / 2;
    const hh = box[1]! / 2;
    const a = (e.rot * Math.PI) / 180;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const pts = [
      [-hw, -hh],
      [hw, -hh],
      [hw, hh],
      [-hw, hh],
    ].map(([u, v]) => [e.x + u! * c - v! * s, e.y + u! * s + v! * c] as const);
    for (let i = 0; i < 4; i++) {
      const p = pts[i]!;
      const q = pts[(i + 1) % 4]!;
      out.push([p[0], p[1], q[0], q[1], "prop"]);
    }
  }
  return out;
}
