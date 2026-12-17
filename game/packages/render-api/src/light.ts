import type { EntityId } from "@llmstealth/core";
import type { FloorData, MapData } from "@llmstealth/schema";
import type { ArtPack, ArtTokens } from "./art.js";
import type { EntityView, WorldView } from "./index.js";
import { spriteLayer } from "./layers.js";
import { floorWalls } from "./walls.js";

// A light as the renderer reads it, already in tiles and 0..1 so no renderer knows sim units.
export interface LightView {
  radius: number;
  // Token ids: colors.* and light.flicker.*.
  color: string;
  intensity: number;
  flicker: string;
  on: boolean;
  // Switch group; lamps that share one in a row draw as a run of tube fixtures.
  group?: string;
}

export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

// Flat x, y pairs in tiles, in angle order around the light.
export type LightPolygon = readonly number[];

export interface FlickerPreset {
  kind: "steady" | "noise" | "hum" | "blink";
  base?: number;
  amp?: number;
  rate?: number;
  hz?: number;
  gateRate?: number;
  period?: number;
  offset?: number;
  low?: number;
  off?: [number, number][];
}

export interface LightTokens {
  ambient: [number, number, number];
  maskTint: [number, number, number];
  wash: number;
  desat: number;
  desatTo: [number, number, number];
  lightmapPxPerTile: number;
  blurPx: number;
  falloff: [number, number][];
  blockers: string[];
  flicker: Record<string, FlickerPreset>;
  mood: Record<string, { r: number; i: number; color: string; flicker?: string; offset?: [number, number] }>;
}

export const lightTokens = (tokens: ArtTokens): LightTokens => tokens.light as unknown as LightTokens;

// The feel mock's hash, kept identical so the same preset flickers the same way in both. Render only: never feeds the sim.
export const hash01 = (n: number): number => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

export function flickerAt(preset: FlickerPreset | undefined, t: number, seed = 0): number {
  if (!preset) return 1;
  switch (preset.kind) {
    case "noise":
      return (preset.base ?? 1) + (preset.amp ?? 0) * hash01(Math.floor(t * (preset.rate ?? 1) + seed));
    case "hum":
      return (preset.base ?? 1) + (preset.amp ?? 0) * Math.sin(t * (preset.hz ?? 0)) * hash01(Math.floor(t * (preset.gateRate ?? 1)));
    case "blink": {
      const k = (t + (preset.offset ?? 0)) % (preset.period ?? 1);
      return (preset.off ?? []).some(([a, b]) => k >= a && k < b) ? (preset.low ?? 0) : 1;
    }
    default:
      return 1;
  }
}

const seg = (axis: "h" | "v", at: number, a: number, b: number): Segment => (axis === "h" ? { x1: a, y1: at, x2: b, y2: at } : { x1: at, y1: a, x2: at, y2: b });

// Walls are cut on their grid line, extended like their collision box so a corner or door jamb never leaks light.
export function staticLightSegments(map: Readonly<MapData>, floor: Readonly<FloorData>, tokens: ArtTokens): Segment[] {
  const which = new Set(lightTokens(tokens).blockers);
  const ext = tokens.scale.wall.endExtend;
  const out: Segment[] = [];
  if (which.has("edges")) {
    for (const e of floor.edges ?? []) {
      // "move" is a window: it stops feet, not light.
      if ((e.blocks ?? "both") === "move") continue;
      out.push(e.axis === "h" ? seg("h", e.y, e.x - ext, e.x + e.len + ext) : seg("v", e.x, e.y - ext, e.y + e.len + ext));
    }
  }
  // Angled walls are cut on their centre line, where the sim's lineBlocked tests them.
  if (which.has("edges")) for (const w of floorWalls(floor)) if (w.blocks !== "move") out.push({ x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 });
  if (which.has("blocks")) {
    const { w: W, h: H } = map.size;
    for (const b of floor.blocks) {
      const x0 = Math.max(0, b.x);
      const y0 = Math.max(0, b.y);
      const x1 = Math.min(W, b.x + b.w);
      const y1 = Math.min(H, b.y + b.h);
      if (x1 <= x0 || y1 <= y0) continue;
      out.push(seg("h", y0, x0, x1), seg("h", y1, x0, x1), seg("v", x0, y0, y1), seg("v", x1, y0, y1));
    }
  }
  return out;
}

const isDoor = (e: Readonly<EntityView>, art: ArtPack) => spriteLayer(e.sprite ? art.entries.get(e.sprite) : undefined, art.tokens.draw.overLightTag) === "doors";

// Edge solids that change at run time: closed doors, open door leaves and sight-blocking edge props (partitions).
export function dynamicLightSegments(entities: readonly Readonly<EntityView>[], floorId: number, art: ArtPack): Segment[] {
  const which = new Set(lightTokens(art.tokens).blockers);
  const ext = art.tokens.scale.wall.endExtend;
  const D = art.tokens.structure.door;
  const out: Segment[] = [];
  for (const e of entities) {
    const edge = e.edge;
    if (!edge || e.floor !== floorId) continue;
    const door = isDoor(e, art);
    if (e.active !== false) {
      if (e.blocks === "move") continue;
      if (door ? !which.has("closedDoors") : !which.has("edges")) continue;
      out.push(edge.axis === "h" ? seg("h", edge.y, edge.x - ext, edge.x + edge.len + ext) : seg("v", edge.x, edge.y - ext, edge.y + edge.len + ext));
    } else if (door && which.has("openLeaves") && D.openLeafBlocksLight) {
      // The same points as the door icon's open state: the leaf stands across the floor from the hinge.
      const r = (e.rot * Math.PI) / 180;
      const c = Math.cos(r);
      const s = Math.sin(r);
      const at = (lx: number, ly: number) => [e.x + lx * c - ly * s, e.y + lx * s + ly * c] as const;
      const [x1, y1] = at(-0.5, 0);
      const [x2, y2] = at(-0.5, -D.leafLength);
      out.push({ x1, y1, x2, y2 });
    }
  }
  return out;
}

// Changes exactly when a dynamic blocker does; positions are included so a moved door also counts.
export function blockerKey(entities: readonly Readonly<EntityView>[], floorId: number): string {
  let k = "";
  for (const e of entities) {
    if (e.floor !== floorId) continue;
    if (e.edge) k += `${e.id}:${e.active === false ? 0 : 1}:${e.x},${e.y},${e.rot};`;
    else if (e.sightBox) k += `b${e.id}:${e.sightBox.join(",")};`;
  }
  return k;
}

// The four sides of every active tall tile solid (racks, shelves, cabinets): the sim's light and sight stop at them.
export function sightBoxSegments(entities: readonly Readonly<EntityView>[], floorId: number): Segment[] {
  const out: Segment[] = [];
  for (const e of entities) {
    const b = e.sightBox;
    if (!b || e.floor !== floorId) continue;
    const [x, y, w, h] = b;
    out.push({ x1: x, y1: y, x2: x + w, y2: y }, { x1: x, y1: y + h, x2: x + w, y2: y + h }, { x1: x, y1: y, x2: x, y2: y + h }, { x1: x + w, y1: y, x2: x + w, y2: y + h });
  }
  return out;
}

export function rayHit(ox: number, oy: number, dx: number, dy: number, max: number, segs: readonly Segment[]): number {
  let best = max;
  for (const s of segs) {
    const ex = s.x2 - s.x1;
    const ey = s.y2 - s.y1;
    const den = dx * ey - dy * ex;
    const qx = s.x1 - ox;
    const qy = s.y1 - oy;
    if (Math.abs(den) < 1e-9) {
      // A ray running along a wall's own line is stopped where it reaches the wall, as the sim's line test does.
      if (Math.abs(qx * dy - qy * dx) > 1e-9) continue;
      const t1 = qx * dx + qy * dy;
      const t2 = (s.x2 - ox) * dx + (s.y2 - oy) * dy;
      const t = Math.max(0, Math.min(t1, t2));
      if (Math.max(t1, t2) > 1e-6 && t > 1e-6 && t < best) best = t;
      continue;
    }
    const t = (qx * ey - qy * ex) / den;
    const u = (qx * dy - qy * dx) / den;
    if (t > 1e-6 && t < best && u >= -1e-6 && u <= 1 + 1e-6) best = t;
  }
  return best;
}

const TAU = Math.PI * 2;

// Angular sweep: evenly spaced rays plus a pair just either side of every segment end in reach. Without the pair the
// polygon chord cuts across a wall end next to a door gap.
export function visibilityPolygon(x: number, y: number, r: number, segs: readonly Segment[], rays = r < 1.6 ? 120 : 540): number[] {
  const near = segs.filter((s) => Math.max(s.x1, s.x2) > x - r && Math.min(s.x1, s.x2) < x + r && Math.max(s.y1, s.y2) > y - r && Math.min(s.y1, s.y2) < y + r);
  const angs: number[] = [];
  for (let k = 0; k < rays; k++) angs.push((TAU * k) / rays);
  for (const s of near) {
    for (const [px, py] of [[s.x1, s.y1], [s.x2, s.y2]] as const) {
      if (Math.hypot(px - x, py - y) > r + 1e-6) continue;
      const base = Math.atan2(py - y, px - x);
      for (const e of [-1e-4, 1e-4]) angs.push((((base + e) % TAU) + TAU) % TAU);
    }
  }
  angs.sort((a, b) => a - b);
  const out: number[] = [];
  for (const a of angs) {
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const t = rayHit(x, y, dx, dy, r, near);
    out.push(x + dx * t, y + dy * t);
  }
  return out;
}

export interface CastLight {
  entity: Readonly<EntityView>;
  light: LightView;
  poly: LightPolygon;
}

interface CachedPoly {
  x: number;
  y: number;
  r: number;
  poly: LightPolygon;
}

// Polygons are rebuilt only when a dynamic blocker changes, a light moves or one is switched on without a polygon yet;
// flicker and intensity are applied when drawing, so they never touch the cache.
export class LightPolyCache {
  builds = 0;
  private staticSegs = new WeakMap<object, Map<number, Segment[]>>();
  private scope: { map: object; floor: number; key: string } | null = null;
  private segs: Segment[] = [];
  private boxes: (readonly [number, number, number, number])[] = [];
  private polys = new Map<EntityId, CachedPoly>();

  private staticFor(map: Readonly<MapData>, floor: Readonly<FloorData>, tokens: ArtTokens): Segment[] {
    let m = this.staticSegs.get(map);
    if (!m) this.staticSegs.set(map, (m = new Map()));
    let s = m.get(floor.id);
    if (!s) m.set(floor.id, (s = staticLightSegments(map, floor, tokens)));
    return s;
  }

  lights(view: WorldView, floor: Readonly<FloorData>, art: ArtPack): CastLight[] {
    const key = blockerKey(view.entities, floor.id);
    const sc = this.scope;
    if (!sc || sc.map !== view.map || sc.floor !== floor.id || sc.key !== key) {
      this.scope = { map: view.map, floor: floor.id, key };
      this.segs = [...this.staticFor(view.map, floor, art.tokens), ...dynamicLightSegments(view.entities, floor.id, art)];
      // Tall props too, so the colour wash stops where the sim's light grid does.
      this.boxes = view.entities.filter((e) => e.sightBox && e.floor === floor.id).map((e) => e.sightBox!);
      this.polys.clear();
    }
    const out: CastLight[] = [];
    for (const e of view.entities) {
      const L = e.light;
      if (!L || !L.on || e.floor !== floor.id || L.radius <= 0 || L.intensity <= 0) continue;
      let c = this.polys.get(e.id);
      if (!c || c.x !== e.x || c.y !== e.y || c.r !== L.radius) {
        // A light on or inside a tall prop (a rack's LEDs) is not shut in by that prop's own sides.
        const own = (b: readonly [number, number, number, number]) => e.x >= b[0] - 1e-6 && e.x <= b[0] + b[2] + 1e-6 && e.y >= b[1] - 1e-6 && e.y <= b[1] + b[3] + 1e-6;
        const boxSegs = sightBoxSegments(this.boxes.filter((b) => !own(b)).map((b, i) => ({ id: i, x: 0, y: 0, floor: floor.id, rot: 0, sightBox: b })), floor.id);
        c = { x: e.x, y: e.y, r: L.radius, poly: visibilityPolygon(e.x, e.y, L.radius, boxSegs.length ? [...this.segs, ...boxSegs] : this.segs) };
        this.polys.set(e.id, c);
        this.builds++;
      }
      out.push({ entity: e, light: L, poly: c.poly });
    }
    return out;
  }

  // The walls and doors the current polygons were cut against (tall props come on top, per light), for tests and debug.
  get segments(): readonly Segment[] {
    return this.segs;
  }
}
