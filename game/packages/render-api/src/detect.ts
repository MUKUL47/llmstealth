import type { EntityId } from "@llmstealth/core";
import type { FloorData, MapData } from "@llmstealth/schema";
import type { ArtPack, ArtTokens } from "./art.js";
import { worldToScreen, type Camera, type Viewport } from "./camera.js";
import type { EntityView } from "./index.js";
import { dynamicLightSegments, rayHit, sightBoxSegments, staticLightSegments, type Segment } from "./light.js";

// Light at cell centres, 0..1, row-major; the client fills it from the sim's own light rule so cones agree with
// detection. w and h are tiles; each tile holds sub x sub cells (1 when absent), so values has w*sub x h*sub entries.
export interface LightField {
  w: number;
  h: number;
  sub?: number;
  values: ArrayLike<number>;
}

// Bilinear between cell centres; outside the map reads the nearest edge value.
export function lightAtField(f: LightField, x: number, y: number): number {
  const n = f.sub ?? 1;
  const W = f.w * n;
  const H = f.h * n;
  const fx = Math.min(W - 1, Math.max(0, x * n - 0.5));
  const fy = Math.min(H - 1, Math.max(0, y * n - 0.5));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(W - 1, x0 + 1);
  const y1 = Math.min(H - 1, y0 + 1);
  const u = fx - x0;
  const v = fy - y0;
  const at = (cx: number, cy: number) => f.values[cy * W + cx] ?? 0;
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
  // Knocked out, dead or carried: blind, so no cone and no ring.
  down?: boolean;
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
  // Observers busy with something other than the player (a noise, a coin): their meters never reach stage and meter.
  investigating?: number;
}

export interface NoiseRingView {
  x: number;
  y: number;
  // Seconds since the noise.
  age: number;
  // Tiles the sound carries (hearing radius); absent grows by the old fixed rate.
  radius?: number;
  // 0..100, hearing level; absent reads as full.
  level?: number;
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
  return [...staticLightSegments(map, floor, sightOnly), ...dynamicLightSegments(entities, floor.id, { ...art, tokens: sightOnly }), ...sightBoxSegments(entities, floor.id)];
}

export interface ConeOptions {
  rays?: number;
  // Tiles between light samples along a ray.
  step?: number;
}

type ConeEye = Pick<ObserverView, "x" | "y" | "rot" | "cosHalf" | "range" | "rangeFloor">;

interface ConeRay {
  dx: number;
  dy: number;
  // Distance to the first sight blocker, at most the range.
  t: number;
}

// The eye (nudged off grid lines) and its rays in angle order, each stopped at the first blocker.
function coneRays(o0: ConeEye, segs: readonly Segment[], opts: ConeOptions): { x: number; y: number; rays: ConeRay[] } {
  const half = Math.acos(Math.min(1, Math.max(-1, o0.cosHalf)));
  const dir = (o0.rot * Math.PI) / 180;
  const R = o0.range;
  // An eye on a grid line (NPCs stand on tile corners) sits on a wall's line; the sim floors it into the tile to the
  // lower right, so the cone is cast from just inside that tile.
  const nudge = (v: number) => (Math.abs(v - Math.round(v)) < 1e-6 ? Math.round(v) + 1e-3 : v);
  const o = { x: nudge(o0.x), y: nudge(o0.y) };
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
  const rays = offs.map((a) => {
    const dx = Math.cos(dir + a);
    const dy = Math.sin(dir + a);
    return { dx, dy, t: rayHit(o.x, o.y, dx, dy, R, near) };
  });
  return { ...o, rays };
}

// Apex first, then the rim points in angle order. Each ray stops at the first blocker, then is cut back by the light
// rule: a point at distance d is in reach when d <= range x (floor + (1 - floor) x light there). Along a ray the cone
// keeps the farthest point in reach, so this outline can include dark stretches the guard does not see; coneShape is
// what is drawn.
export function conePolygon(o: ConeEye, segs: readonly Segment[], field?: LightField, opts: ConeOptions = {}): number[] {
  const R = o.range;
  const step = opts.step ?? 0.125;
  const eye = coneRays(o, segs, opts);
  const out = [eye.x, eye.y];
  for (const { dx, dy, t } of eye.rays) {
    let ext = t;
    if (field) {
      const reachAt = (d: number) => R * (o.rangeFloor + (1 - o.rangeFloor) * lightAtField(field, eye.x + dx * d, eye.y + dy * d));
      ext = Math.min(t, R * o.rangeFloor);
      for (let d = ext + step; d < t; d += step) if (d <= reachAt(d)) ext = d;
      if (t <= reachAt(t)) ext = t;
    }
    out.push(eye.x + dx * ext, eye.y + dy * ext);
  }
  return out;
}

export interface ConeShape {
  // Filled as one path: x, y of four corners each (two on one ray, two on the next).
  quads: number[][];
  // Outline pieces, x1 y1 x2 y2: the far and near ends of every reach run and the two side rays.
  rim: number[][];
  // Farthest drawn point from the eye, tiles.
  reach: number;
}

// Where the observer would really see the player (owner F22): along each ray only the stretches where
// d <= range x (floor + (1 - floor) x light at d), so a dark gap in a lit corridor stays undrawn. Each stretch end is
// found by bisection between light samples, so the edge is a smooth curve (an arc at even light) instead of a staircase.
export function coneShape(o: ConeEye, segs: readonly Segment[], field?: LightField, opts: ConeOptions = {}): ConeShape {
  const R = o.range;
  const step = opts.step ?? 0.125;
  const eye = coneRays(o, segs, opts);
  const runsOf = ({ dx, dy, t }: ConeRay): [number, number][] => {
    if (!field) return t > 1e-6 ? [[0, t]] : [];
    const ok = (d: number) => d <= 1e-9 || d <= R * (o.rangeFloor + (1 - o.rangeFloor) * lightAtField(field, eye.x + dx * d, eye.y + dy * d));
    const edge = (a: number, b: number) => {
      // ok(a) !== ok(b): bisect to the crossing.
      const okA = ok(a);
      for (let i = 0; i < 12; i++) {
        const m = (a + b) / 2;
        if (ok(m) === okA) a = m;
        else b = m;
      }
      return (a + b) / 2;
    };
    const runs: [number, number][] = [];
    let start: number | undefined = 0;
    let prev = 0;
    for (let d = step; ; d += step) {
      const dd = Math.min(d, t);
      const now = ok(dd);
      if (start !== undefined && !now) {
        runs.push([start, edge(prev, dd)]);
        start = undefined;
      } else if (start === undefined && now) start = edge(prev, dd);
      prev = dd;
      if (dd >= t) break;
    }
    if (start !== undefined && t - start > 1e-6) runs.push([start, t]);
    return runs.filter(([a, b]) => b - a > 1e-6);
  };
  const all = eye.rays.map((r) => ({ r, runs: runsOf(r) }));
  const P = (r: ConeRay, d: number) => [eye.x + r.dx * d, eye.y + r.dy * d] as const;
  const quads: number[][] = [];
  const rim: number[][] = [];
  let reach = 0;
  for (let i = 0; i + 1 < all.length; i++) {
    const A = all[i]!;
    const B = all[i + 1]!;
    for (const [a0, a1] of A.runs) {
      for (const [b0, b1] of B.runs) {
        if (Math.min(a1, b1) <= Math.max(a0, b0) - step) continue;
        quads.push([...P(A.r, a0), ...P(A.r, a1), ...P(B.r, b1), ...P(B.r, b0)]);
        rim.push([...P(A.r, a1), ...P(B.r, b1)]);
        if (a0 > 1e-6 || b0 > 1e-6) rim.push([...P(A.r, a0), ...P(B.r, b0)]);
        reach = Math.max(reach, a1, b1);
      }
    }
  }
  for (const side of [all[0], all[all.length - 1]]) for (const [a, b] of side?.runs ?? []) rim.push([...P(side!.r, a), ...P(side!.r, b)]);
  return { quads, rim, reach };
}

export interface PeekView {
  // The closed door being peeked through and the side looked into: +1 is +y for a horizontal door, +x for a vertical.
  door: EntityId;
  side: 1 | -1;
  // Seconds since the peek started, and how long it lasts (PEEK_SECONDS when absent).
  age: number;
  seconds?: number;
}

export const PEEK_SECONDS = 2;

// The floor seen through a door gap from its far side: a half-disc fan from the gap centre, cut by the sight blockers
// (pass them without the peeked door). Cones and light are only redrawn inside it.
export function peekRegion(door: Pick<EntityView, "edge">, side: 1 | -1, segs: readonly Segment[], radius: number): number[] {
  const e = door.edge;
  if (!e) return [];
  const cx = e.axis === "h" ? e.x + e.len / 2 : e.x;
  const cy = e.axis === "h" ? e.y : e.y + e.len / 2;
  const rot = e.axis === "h" ? (side > 0 ? 90 : 270) : side > 0 ? 0 : 180;
  // Just off the door's line so the jamb walls on that line do not stop every ray at the start.
  const off = 0.02 * side;
  const x = e.axis === "h" ? cx : cx + off;
  const y = e.axis === "h" ? cy + off : cy;
  return conePolygon({ x, y, rot, cosHalf: Math.cos((88 * Math.PI) / 180), range: radius, rangeFloor: 1 }, segs, undefined, { rays: Math.ceil(radius * 24) });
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
