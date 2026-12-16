import type { EntityId } from "@llmstealth/core";
import type { FloorData, MapData } from "@llmstealth/schema";
import type { ArtPack, ArtTokens } from "./art.js";
import { worldToScreen, type Camera, type Viewport } from "./camera.js";
import type { EntityView } from "./index.js";
import { dynamicLightSegments, rayHit, staticLightSegments, type Segment } from "./light.js";

// Light at tile centres, 0..1, row-major; the client fills it from the sim's own light rule so cones agree with detection.
export interface LightField {
  w: number;
  h: number;
  values: ArrayLike<number>;
}

// Bilinear between tile centres; outside the map reads the nearest edge value.
export function lightAtField(f: LightField, x: number, y: number): number {
  const fx = Math.min(f.w - 1, Math.max(0, x - 0.5));
  const fy = Math.min(f.h - 1, Math.max(0, y - 0.5));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(f.w - 1, x0 + 1);
  const y1 = Math.min(f.h - 1, y0 + 1);
  const u = fx - x0;
  const v = fy - y0;
  const at = (cx: number, cy: number) => f.values[cy * f.w + cx] ?? 0;
  return (at(x0, y0) * (1 - u) + at(x1, y0) * u) * (1 - v) + (at(x0, y1) * (1 - u) + at(x1, y1) * u) * v;
}

export interface ObserverView {
  id: EntityId;
  x: number;
  y: number;
  floor: number;
  // Degrees, clockwise from +x like Transform.rot.
  rot: number;
  kind: string;
  // Cone half-angle cosine, 0..1.
  cosHalf: number;
  // Tiles at full light.
  range: number;
  // Fraction of range still reached in full dark (detection.json light.rangeFloor).
  rangeFloor: number;
  active: boolean;
  // Cameras and drones look down from above: low props cast no shadow in their cones.
  overhead: boolean;
  // 0..1 of meterMax.
  meter: number;
  stage: string;
  inSight: boolean;
  // Out of sight but not draining yet: the arc keeps its fill with a dashed track.
  hold: boolean;
}

export interface DetectStageView {
  id: string;
  // 0..1 of meterMax.
  from: number;
}

export type LightBand = "dark" | "dim" | "lit";

export interface HudView {
  // The player's light, 0..1, and its band word.
  light: number;
  band: LightBand;
  // Highest stage over every observer, and its pips.
  stage: string;
  // The highest meter, 0..1, so a stage that deepens across its band shows how far along it is.
  meter: number;
  pips: number;
  maxPips: number;
}

export interface NoiseRingView {
  x: number;
  y: number;
  // Seconds since the noise.
  age: number;
}

export interface DetectView {
  stages: readonly DetectStageView[];
  observers: readonly ObserverView[];
  lightField?: LightField;
  hud?: HudView;
  noise?: readonly NoiseRingView[];
}

// The sim's sight rule as segments: walls and partitions that block sight, blocks, closed doors and tall tile solids.
// Open door leaves do not block sight in the sim, so unlike light they are left out.
export function sightSegments(map: Readonly<MapData>, floor: Readonly<FloorData>, entities: readonly Readonly<EntityView>[], art: ArtPack): Segment[] {
  const sightOnly = { ...art.tokens, light: { ...art.tokens.light, blockers: ["edges", "blocks", "closedDoors"] } } as ArtTokens;
  const out = [...staticLightSegments(map, floor, sightOnly), ...dynamicLightSegments(entities, floor.id, { ...art, tokens: sightOnly })];
  for (const e of entities) {
    const b = e.sightBox;
    if (!b || e.floor !== floor.id) continue;
    const [x, y, w, h] = b;
    out.push({ x1: x, y1: y, x2: x + w, y2: y }, { x1: x, y1: y + h, x2: x + w, y2: y + h }, { x1: x, y1: y, x2: x, y2: y + h }, { x1: x + w, y1: y, x2: x + w, y2: y + h });
  }
  return out;
}

export interface ConeOptions {
  rays?: number;
  // Tiles between light samples along a ray.
  step?: number;
}

// Apex first, then the rim points in angle order. Each ray stops at the first blocker, then is cut back by the light
// rule: a point at distance d is in reach when d <= range x (floor + (1 - floor) x light there). Along a ray the cone
// keeps the farthest point in reach, so a lit room past a dark stretch still shows as watched.
export function conePolygon(o: Pick<ObserverView, "x" | "y" | "rot" | "cosHalf" | "range" | "rangeFloor">, segs: readonly Segment[], field?: LightField, opts: ConeOptions = {}): number[] {
  const half = Math.acos(Math.min(1, Math.max(-1, o.cosHalf)));
  const dir = (o.rot * Math.PI) / 180;
  const R = o.range;
  // An eye on a grid line (NPCs stand on tile corners) sits on a wall's line; the sim floors it into the tile to the
  // lower right, so the cone is cast from just inside that tile.
  const nudge = (v: number) => (Math.abs(v - Math.round(v)) < 1e-6 ? Math.round(v) + 1e-3 : v);
  o = { ...o, x: nudge(o.x), y: nudge(o.y) };
  const near = segs.filter((s) => Math.max(s.x1, s.x2) > o.x - R && Math.min(s.x1, s.x2) < o.x + R && Math.max(s.y1, s.y2) > o.y - R && Math.min(s.y1, s.y2) < o.y + R);
  const n = opts.rays ?? Math.max(8, Math.ceil(half * R * 6));
  const offs: number[] = [];
  for (let k = 0; k <= n; k++) offs.push(-half + (2 * half * k) / n);
  // Rays either side of every blocker end inside the cone, and one at the end itself, so the rim turns exactly at the
  // corner and never cuts across a wall end or a box side.
  for (const s of near) {
    for (const [px, py] of [[s.x1, s.y1], [s.x2, s.y2]] as const) {
      if (Math.hypot(px - o.x, py - o.y) > R + 1e-6) continue;
      let a = Math.atan2(py - o.y, px - o.x) - dir;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      for (const e of [-1e-4, 0, 1e-4]) if (Math.abs(a + e) <= half) offs.push(a + e);
    }
  }
  offs.sort((a, b) => a - b);
  const step = opts.step ?? 0.125;
  const out = [o.x, o.y];
  for (const a of offs) {
    const dx = Math.cos(dir + a);
    const dy = Math.sin(dir + a);
    const t = rayHit(o.x, o.y, dx, dy, R, near);
    let ext = t;
    if (field) {
      const reachAt = (d: number) => R * (o.rangeFloor + (1 - o.rangeFloor) * lightAtField(field, o.x + dx * d, o.y + dy * d));
      ext = Math.min(t, R * o.rangeFloor);
      for (let d = ext + step; d < t; d += step) if (d <= reachAt(d)) ext = d;
      if (t <= reachAt(t)) ext = t;
    }
    out.push(o.x + dx * ext, o.y + dy * ext);
  }
  return out;
}

export interface StageLook {
  color: string;
  glyph: string;
  solid: boolean;
}

interface StageToken {
  color: string;
  colorTo?: string;
  glyph: string;
  solid: boolean;
}

export interface DetectTokens {
  arc: { radius: number; width: number; startDeg: number; trackAlpha: number; trackDash: [number, number]; tickLen: number; tickAlpha: number; drainAlpha: number; glow: string; pulseS: number; pulseGrow: number };
  track: Record<string, string>;
  stages: Record<string, StageToken>;
  glyph: { size: number; gap: number; outline: string };
  offscreen: { max: number; sizePx: number; insetPx: number; ringPx: number; ringWidthPx: number; glyphPx: number; panel: string; panelAlpha: number };
}

export const detectTokens = (tokens: ArtTokens): DetectTokens | undefined => tokens.detect as DetectTokens | undefined;

const hex2 = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0");
const rgb = (hex: string): [number, number, number] => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex);
  return m ? [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)] : [255, 0, 255];
};

export function stageOfMeter(stages: readonly DetectStageView[], meter: number): string {
  let id = stages[0]?.id ?? "unaware";
  for (const s of stages) if (meter >= s.from) id = s.id;
  return id;
}

// A stage with colorTo deepens toward it across its own band (alerting goes from amber to red as it nears full).
export function stageLook(art: ArtPack, stages: readonly DetectStageView[], stage: string, meter: number): StageLook | undefined {
  const S = detectTokens(art.tokens)?.stages[stage];
  if (!S) return undefined;
  const C = art.tokens.colors;
  let color = C[S.color] ?? "#ff00ff";
  if (S.colorTo) {
    const i = stages.findIndex((s) => s.id === stage);
    const from = stages[i]?.from ?? 0;
    const to = stages[i + 1]?.from ?? 1;
    const u = Math.min(1, Math.max(0, (meter - from) / Math.max(1e-9, to - from)));
    const a = rgb(color);
    const b = rgb(C[S.colorTo] ?? color);
    color = `#${a.map((x, k) => hex2(x + (b[k]! - x) * u)).join("")}`;
  }
  return { color, glyph: S.glyph, solid: S.solid };
}

export interface ArcDraw {
  fill: number;
  look: StageLook;
  track: string;
  dashed: boolean;
  // Alpha of the fill: full while seen or full, dimmed while draining.
  alpha: number;
  // Fractions of a turn where stage ticks go.
  ticks: number[];
}

// What one observer's ring shows, or undefined when the meter is empty.
export function arcDraw(art: ArtPack, stages: readonly DetectStageView[], o: ObserverView): ArcDraw | undefined {
  const D = detectTokens(art.tokens);
  if (!D || o.meter <= 0) return undefined;
  const look = stageLook(art, stages, o.stage, o.meter);
  if (!look) return undefined;
  const full = o.meter >= 1;
  return {
    fill: Math.min(1, o.meter),
    look,
    track: art.tokens.colors[D.track[o.kind] ?? "state.calm"] ?? "#ff00ff",
    dashed: o.hold && !o.inSight,
    alpha: o.inSight || o.hold || full ? 1 : D.arc.drainAlpha,
    ticks: stages.map((s) => s.from).filter((u) => u > 0.001 && u < 1),
  };
}

export interface OffscreenArrow {
  observer: ObserverView;
  // Where the arrow sits and the angle it points, CSS px.
  x: number;
  y: number;
  angle: number;
}

// Off-screen observers with a meter above 0, fullest first (nearest to the camera on ties), clamped to an inset box.
export function offscreenArrows(observers: readonly ObserverView[], camera: Camera, vp: Viewport, max: number, insetPx: number): OffscreenArrow[] {
  const list = observers
    .filter((o) => o.meter > 0)
    .map((o) => ({ o, s: worldToScreen(camera, vp, o) }))
    .filter(({ s }) => s.x < 0 || s.y < 0 || s.x > vp.w || s.y > vp.h)
    .sort((a, b) => b.o.meter - a.o.meter || Math.hypot(a.o.x - camera.x, a.o.y - camera.y) - Math.hypot(b.o.x - camera.x, b.o.y - camera.y) || a.o.id - b.o.id)
    .slice(0, max);
  const cx = vp.w / 2;
  const cy = vp.h / 2;
  return list.map(({ o, s }) => {
    const dx = s.x - cx;
    const dy = s.y - cy;
    const k = Math.min((cx - insetPx) / Math.abs(dx || 1e-9), (cy - insetPx) / Math.abs(dy || 1e-9));
    return { observer: o, x: cx + dx * k, y: cy + dy * k, angle: Math.atan2(dy, dx) };
  });
}
