import {
  PEEK_SECONDS,
  arcDraw,
  blockerKey,
  conePolygon,
  coneShape,
  peekRegion,
  detectTokens,
  offscreenArrows,
  sightSegments,
  stageLook,
  type ArtPack,
  type DetectView,
  type EntityView,
  type ObserverView,
  type PeekView,
  type Segment,
  type WorldView,
  tokenColor,
} from "@llmstealth/render-api";
import type { FloorData } from "@llmstealth/schema";
import type { Canvas2DApi } from "./draw.js";
import { rgbOf } from "./lightmap.js";
import type { CanvasFactory, OffscreenSurface } from "./floor-texture.js";

const TAU = Math.PI * 2;

export const hexA = (hex: string, a: number): string => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex);
  return m ? `rgba(${parseInt(m[1]!, 16)},${parseInt(m[2]!, 16)},${parseInt(m[3]!, 16)},${a})` : hex;
};

// Sight blockers for cones, rebuilt only when a door or a tall solid changes, and the spotted pulse clock per observer.
export class DetectCache {
  private scope: { map: object; floor: number; key: string } | null = null;
  private segs: Segment[] = [];
  builds = 0;
  readonly spottedAt = new Map<EntityView["id"], number>();
  // Stage pop: the last stage seen per observer and when it last went up.
  readonly stageOf = new Map<EntityView["id"], { stage: string; at: number }>();
  private peekSegs = new Map<string, Segment[]>();

  private cone: { surf: OffscreenSurface; px: number } | undefined;
  constructor(private readonly makeCanvas?: CanvasFactory) {}

  // One scratch canvas for every cone, grown to the biggest cone seen.
  coneSurface(px: number): OffscreenSurface | undefined {
    if (!this.cone || this.cone.px < px) {
      const surf = this.makeCanvas?.(px, px);
      if (!surf) return undefined;
      this.cone = { surf, px };
    }
    return this.cone.surf;
  }

  segments(view: WorldView, floor: Readonly<FloorData>, art: ArtPack): readonly Segment[] {
    const key = blockerKey(view.entities, floor.id);
    const s = this.scope;
    if (!s || s.map !== view.map || s.floor !== floor.id || s.key !== key) {
      this.scope = { map: view.map, floor: floor.id, key };
      this.segs = sightSegments(view.map, floor, view.entities as Readonly<EntityView>[], art);
      this.peekSegs.clear();
      this.builds++;
    }
    return this.segs;
  }

  // Sight blockers with one door left out, for the view through it; cleared with the main set.
  segmentsWithout(view: WorldView, floor: Readonly<FloorData>, art: ArtPack, door: EntityView["id"]): readonly Segment[] {
    this.segments(view, floor, art);
    const k = String(door);
    let s = this.peekSegs.get(k);
    if (!s) this.peekSegs.set(k, (s = sightSegments(view.map, floor, view.entities.filter((e) => e.id !== door) as Readonly<EntityView>[], art)));
    return s;
  }
}

const coneColor = (art: ArtPack, kind: string, stage: string): string => {
  const C = art.tokens.colors;
  return (stage === "spotted" ? C["cone.alert"] : C[`cone.${kind}`]) ?? C["cone.guard"] ?? "#ff00ff";
};

// tokens.cone: the art pack's soft-cone profile (feel mock coneLayer()). Only the radial profile is used now.
interface ConeTokens {
  fadeIn: number;
  fadeStart: number;
  stops: number;
}

const ease = (x: number) => x * x * (3 - 2 * x);
// Same profile as ArtSymbol.coneRadial, used when the pack's drawer does not provide it.
const radialOf = (C: ConeTokens, u: number) => (u <= 0 || u >= 1 ? 0 : u < C.fadeIn ? ease(u / C.fadeIn) : u > C.fadeStart ? ease((1 - u) / (1 - C.fadeStart)) : 1);

function path(c: CanvasRenderingContext2D, pts: readonly number[]): void {
  for (let i = 0; i < pts.length; i += 2) (i ? c.lineTo(pts[i]!, pts[i + 1]!) : c.moveTo(pts[i]!, pts[i + 1]!));
  c.closePath();
}

// Critic round 2 A14: a cone is a soft light on the floor, with no visible start, end or side (STYLE "Vision cones"):
// the reach shape (coneShape: only where it would see the player at the light there) is filled with the radial profile
// into a small offscreen at tokens.cone.pxPerTile, masked by the angular profile, then drawn up with smoothing. The near
// band (rangeFloor, where it sees even in full dark) is a soft core, not a second wedge with a hard arc. Cones lie under
// the walls in the draw order, so the soft edge never shows on a wall band. Knocked-out, dead and carried observers are
// blind and draw nothing. The alert cone alone keeps a crisp outline and hatch (QA V5).
export function drawCones(api: Canvas2DApi, detect: DetectView, floorId: number, segs: readonly Segment[], cache: DetectCache, boost = 1, player?: { x: number; y: number }): void {
  const { ctx, art } = api;
  const K = art.tokens.cone as (ConeTokens & { pxPerTile?: number; edgeSoftDeg?: number }) | undefined;
  const cones = detect.observers.filter((o) => o.active && !o.down && o.floor === floorId);
  if (!K || !cones.length) return;
  const radial = (u: number) => art.drawer?.coneRadial?.(K, u) ?? radialOf(K, u);
  const strength0 = Math.min(1, ((art.tokens.light as unknown as { cone?: number }).cone ?? 0.5) * boost);
  const ppt = K.pxPerTile ?? 24;
  ctx.save();
  for (const o of cones) {
    const rgb = rgbOf(coneColor(art, o.kind, o.stage)).join(",");
    const shape = coneShape(o, segs, detect.lightField);
    if (!shape.quads.length) continue;
    // Critic A3-4: a civilian is a witness, not a hunter: a fainter cone in its own colour, no reach line.
    const witness = o.kind === "civilian";
    const strength = witness ? strength0 * 0.55 : strength0;
    const R = o.range;
    const half = Math.acos(Math.max(-1, Math.min(1, o.cosHalf)));
    const px = Math.max(2, Math.ceil(2 * R * ppt));
    const surf = cache.coneSurface(px);
    if (surf) {
      const c = surf.ctx;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = "source-over";
      c.clearRect(0, 0, px, px);
      c.setTransform(ppt, 0, 0, ppt, (R - o.x) * ppt, (R - o.y) * ppt);
      const g = c.createRadialGradient(o.x, o.y, 0, o.x, o.y, R);
      // The fade-in at the eye is skipped: a cone that starts invisible reads as detached from its guard.
      for (let i = 0; i <= K.stops; i++) {
        const u = i / K.stops;
        g.addColorStop(u, `rgba(${rgb},${strength * (u < K.fadeIn ? 1 : radial(u))})`);
      }
      c.beginPath();
      for (const q of shape.quads) path(c, q);
      c.fillStyle = g;
      c.fill();
      if (o.rangeFloor > 0 && o.rangeFloor < 1) {
        const near = conePolygon({ ...o, range: R * o.rangeFloor }, segs);
        const n = c.createRadialGradient(o.x, o.y, 0, o.x, o.y, R * o.rangeFloor);
        n.addColorStop(0, `rgba(${rgb},${strength * 0.5})`);
        n.addColorStop(0.6, `rgba(${rgb},${strength * 0.3})`);
        n.addColorStop(1, `rgba(${rgb},0)`);
        c.beginPath();
        path(c, near);
        c.fillStyle = n;
        c.fill();
      }
      if (half < Math.PI - 1e-3 && typeof c.createConicGradient === "function") {
        const rot = (o.rot * Math.PI) / 180;
        const soft = Math.min(half, ((K.edgeSoftDeg ?? 14) * Math.PI) / 180);
        const q = c.createConicGradient(rot - half, o.x, o.y);
        const span = (2 * half) / TAU;
        const steps = 12;
        for (let i = 0; i <= steps; i++) {
          const a = (2 * half * i) / steps;
          const edge = Math.min(a, 2 * half - a);
          const x = soft > 0 ? Math.min(1, edge / soft) : 1;
          q.addColorStop((span * i) / steps, `rgba(0,0,0,${x * x * (3 - 2 * x)})`);
        }
        q.addColorStop(Math.min(1, span + 1e-4), "rgba(0,0,0,0)");
        q.addColorStop(1, "rgba(0,0,0,0)");
        c.globalCompositeOperation = "destination-in";
        c.fillStyle = q;
        c.fillRect(o.x - R, o.y - R, 2 * R, 2 * R);
        c.globalCompositeOperation = "source-over";
      }
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(surf.canvas, 0, 0, px, px, o.x - R, o.y - R, px / ppt, px / ppt);
    }
    if (!witness && o.stage !== "spotted") coneMarks(api, o, shape, rgb, half, player);
    // QA V5 (cone.alertCue): an alert cone also gets a crisp outline and a static 45 degree hatch, so it reads
    // without hue.
    const Q = (art.tokens.cone as { alertCue?: { edgeLine: string; edgeAlpha: number; hatchSpacing: number; hatchAngleDeg: number; hatchLine: string; hatchAlpha: number } } | undefined)?.alertCue;
    if (Q && o.stage === "spotted") {
      ctx.save();
      ctx.strokeStyle = `rgba(${rgb},${Q.edgeAlpha})`;
      ctx.lineWidth = art.tokens.lines[Q.edgeLine] ?? 0.035;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (const [x1, y1, x2, y2] of shape.rim) {
        ctx.moveTo(x1!, y1!);
        ctx.lineTo(x2!, y2!);
      }
      ctx.stroke();
      ctx.beginPath();
      for (const q of shape.quads) path(ctx, q);
      ctx.clip();
      ctx.strokeStyle = `rgba(${rgb},${Q.hatchAlpha})`;
      ctx.lineWidth = art.tokens.lines[Q.hatchLine] ?? 0.02;
      const a = (Q.hatchAngleDeg * Math.PI) / 180;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      ctx.beginPath();
      // Lines along the hatch angle, spaced along its normal, anchored to the world grid so they do not crawl.
      const n0 = Math.floor((-dy * o.x + dx * o.y - R) / Q.hatchSpacing);
      const n1 = Math.ceil((-dy * o.x + dx * o.y + R) / Q.hatchSpacing);
      for (let n = n0; n <= n1; n++) {
        const cc = n * Q.hatchSpacing;
        const px0 = -dy * cc;
        const py0 = dx * cc;
        const t0 = dx * o.x + dy * o.y;
        ctx.moveTo(px0 + dx * (t0 - R), py0 + dy * (t0 - R));
        ctx.lineTo(px0 + dx * (t0 + R), py0 + dy * (t0 + R));
      }
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

// Owner r3 Q2 (critic A3-3, AI-5, AI-6): what makes a cone sight and not lamp light. A crisp line at its reach for the
// light out there, a dashed arc where it still sees in full dark, and, while the meter fills, a brighter wedge from the
// guard toward the player that grows with the meter, so how close you are to being caught is in the world.
function coneMarks(api: Canvas2DApi, o: DetectView["observers"][number], shape: ReturnType<typeof coneShape>, rgb: string, half: number, player?: { x: number; y: number }): void {
  const { ctx, art, px } = api;
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = `rgba(${rgb},0.6)`;
  ctx.lineWidth = Math.max(art.tokens.lines.hair ?? 0.02, 1.5 * px);
  ctx.beginPath();
  for (const [x1, y1, x2, y2] of shape.rim) {
    ctx.moveTo(x1!, y1!);
    ctx.lineTo(x2!, y2!);
  }
  ctx.stroke();
  ctx.beginPath();
  for (const q of shape.quads) path(ctx, q);
  ctx.clip();
  const rot = (o.rot * Math.PI) / 180;
  if (o.rangeFloor > 0 && o.rangeFloor < 1) {
    ctx.strokeStyle = `rgba(${rgb},0.35)`;
    ctx.lineWidth = Math.max(art.tokens.lines.hair ?? 0.02, px);
    ctx.setLineDash([0.1, 0.09]);
    ctx.beginPath();
    ctx.arc(o.x, o.y, o.range * o.rangeFloor, rot - half, rot + half);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (player && o.inSight && o.meter > 0.02) {
    const dx = player.x - o.x;
    const dy = player.y - o.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.3) {
      const len = d * Math.min(1, o.meter * 1.1);
      const ux = dx / d;
      const uy = dy / d;
      const w = 0.12 + 0.3 * (len / d);
      const col = rgbOf(tokenColor(art, o.meter >= 2 / 3 ? "state.alert" : "state.suspicious")).join(",");
      const g = ctx.createLinearGradient(o.x, o.y, o.x + ux * len, o.y + uy * len);
      g.addColorStop(0, `rgba(${col},0.5)`);
      g.addColorStop(1, `rgba(${col},0.15)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(o.x - uy * 0.06, o.y + ux * 0.06);
      ctx.lineTo(o.x + ux * len - uy * w, o.y + uy * len + ux * w);
      ctx.lineTo(o.x + ux * len + uy * w, o.y + uy * len - ux * w);
      ctx.lineTo(o.x + uy * 0.06, o.y - ux * 0.06);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

// tokens.peek (radius, tint, tintAlpha, boost); the fades and dash are render-only.
const PEEK_DEFAULT = { radius: 3, tint: "interactive.use", tintAlpha: 0.12, boost: 0.35 };
const PEEK = { fadeIn: 0.15, fadeOut: 0.4, dash: [0.12, 0.08] as [number, number] };
const peekTokens = (art: ArtPack) => ({ ...PEEK_DEFAULT, ...((art.tokens.peek as Partial<typeof PEEK_DEFAULT> | undefined) ?? {}) });

export function peekAlpha(age: number, reduced: boolean, seconds = PEEK_SECONDS): number {
  if (age < 0 || age >= seconds) return 0;
  if (reduced) return 1;
  return Math.min(1, age / PEEK.fadeIn, (seconds - age) / PEEK.fadeOut);
}

// Door peek (owner yes #7): for the peek's own length, the floor behind the door is revealed inside a clip cut from the door
// gap: a faint tint and the cones there drawn stronger, outlined by a dashed rim.
export function drawPeeks(api: Canvas2DApi, view: WorldView, floor: Readonly<FloorData>, cache: DetectCache, peeks: readonly PeekView[]): void {
  const { ctx, art, frame } = api;
  const K = peekTokens(art);
  for (const p of peeks) {
    const door = view.entities.find((e) => e.id === p.door && e.floor === floor.id);
    const a = peekAlpha(p.age, !!frame.reducedMotion, p.seconds);
    if (!door?.edge || a <= 0) continue;
    const segs = cache.segmentsWithout(view, floor, art, p.door);
    const region = peekRegion(door, p.side, segs, K.radius);
    if (region.length < 6) continue;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.beginPath();
    path(ctx, region);
    ctx.clip();
    // boost: light added inside the reveal (screened, never full bright), then the tint.
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = `rgba(255,255,255,${K.boost * 0.5})`;
    ctx.fillRect(door.x - K.radius, door.y - K.radius, 2 * K.radius, 2 * K.radius);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = hexA(art.tokens.colors[K.tint] ?? "#ffffff", K.tintAlpha);
    ctx.fillRect(door.x - K.radius, door.y - K.radius, 2 * K.radius, 2 * K.radius);
    if (view.detect) {
      const inside: ObserverView[] = view.detect.observers.filter((o) => o.floor === floor.id);
      drawCones(api, { ...view.detect, observers: inside }, floor.id, segs, cache, 1.5);
    }
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = a;
    ctx.strokeStyle = art.tokens.colors[K.tint] ?? "#ffffff";
    ctx.lineWidth = art.tokens.lines["hair"] ?? 0.02;
    ctx.setLineDash(PEEK.dash);
    ctx.beginPath();
    path(ctx, region);
    ctx.stroke();
    ctx.restore();
  }
}

interface RingTokens {
  color: string;
  line: string;
  alpha: number;
  r0: number;
  life: number;
  lifeBase?: number;
  lifePerTile?: number;
  alphaByLevel?: [number, number][];
  growth?: number;
}

export const ringTokens = (art: ArtPack): RingTokens | undefined => (art.tokens.noise as { ring?: RingTokens } | undefined)?.ring;

const piecewise = (pts: readonly [number, number][], x: number): number => {
  if (!pts.length) return 1;
  if (x <= pts[0]![0]) return pts[0]![1];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]!;
    const [x1, y1] = pts[i]!;
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / Math.max(1e-9, x1 - x0);
  }
  return pts[pts.length - 1]![1];
};

// MUFFLED: a sound heard through a wall or door draws at this share of its alpha.
const MUFFLED_ALPHA = 0.45;

// One noise ring's radius and alpha at its age (STYLE.md noise ring): grows from r0 to the sound's own reach, ease out,
// over lifeBase + lifePerTile x reach seconds, fading to 0. Reduced motion: the ring sits at full reach and only fades.
// Undefined once gone, or for a silent sound.
export function noiseRing(N: RingTokens, r: { age: number; radius?: number; level?: number; muffled?: boolean }, reduced = false): { r: number; alpha: number } | undefined {
  if (r.radius !== undefined && r.radius <= 0) return undefined;
  const mul = r.muffled ? MUFFLED_ALPHA : 1;
  if (r.radius === undefined) {
    // Payloads without a reach: the fixed growth rate of the first ring token.
    if (r.age < 0 || r.age >= N.life) return undefined;
    return { r: N.r0 + r.age * (N.growth ?? 2), alpha: N.alpha * mul * (1 - r.age / N.life) };
  }
  const life = (N.lifeBase ?? N.life) + (N.lifePerTile ?? 0) * r.radius;
  if (r.age < 0 || r.age >= life) return undefined;
  const u = r.age / life;
  const e = reduced ? 1 : 1 - (1 - u) * (1 - u);
  const level = piecewise(N.alphaByLevel ?? [], r.level ?? 100);
  return { r: N.r0 + (r.radius - N.r0) * e, alpha: N.alpha * mul * level * (1 - u) };
}

// Critic round 2 A29: a ring is a firm line with a faint fill inside, so its reach reads on lit carpet; a muffled sound
// (through a wall or door) is dashed as well as fainter.
// Critic S12: rings start at the figure's edge, not its centre, so a step ring is not hidden under the glyph.
const RING_START = 0.45;

// Critic S11: with reach radii (one per ray, east first, clockwise on screen) the ring follows where the sound
// actually carries, cut short by walls; otherwise a circle.
function ringPath(ctx: CanvasRenderingContext2D, x: number, y: number, R: number, radius: number | undefined, reach: readonly number[] | undefined): void {
  ctx.beginPath();
  if (!reach?.length || !radius) {
    ctx.arc(x, y, R, 0, TAU);
    return;
  }
  const k = R / radius;
  for (let i = 0; i < reach.length; i++) {
    const a = (i / reach.length) * TAU;
    const r = Math.max(RING_START, Math.min(R, reach[i]! * k + RING_START * (1 - k)));
    if (i === 0) ctx.moveTo(x + r * Math.cos(a), y + r * Math.sin(a));
    else ctx.lineTo(x + r * Math.cos(a), y + r * Math.sin(a));
  }
  ctx.closePath();
}

function strokeRings(api: Canvas2DApi, rings: readonly { x: number; y: number; age: number; radius?: number; level?: number; muffled?: boolean; reach?: readonly number[] }[]): void {
  const { ctx, art, frame } = api;
  const N = ringTokens(art) as (RingTokens & { fillAlpha?: number; muffledDash?: [number, number] }) | undefined;
  if (!N || !rings.length) return;
  const col = art.tokens.colors[N.color] ?? "#ff00ff";
  ctx.save();
  ctx.strokeStyle = col;
  // Critic A29, AI-13: never thinner than 2 CSS px, so a ring stays a solid shape and not a jagged hairline.
  ctx.lineWidth = Math.max(art.tokens.lines[N.line] ?? 0.02, 2 * api.px);
  for (const r of rings) {
    const ring = noiseRing(N, r, !!frame.reducedMotion);
    if (!ring) continue;
    const R = r.radius && r.radius > RING_START ? RING_START + Math.max(0, ring.r) * (1 - RING_START / r.radius) : Math.max(0, ring.r);
    const cut = !!r.reach?.some((v) => v < (r.radius ?? 0) - 0.05);
    if (N.fillAlpha) {
      const g = ctx.createRadialGradient(r.x, r.y, 0, r.x, r.y, Math.max(1e-3, R));
      g.addColorStop(0, hexA(col, 0));
      g.addColorStop(0.7, hexA(col, N.fillAlpha * 0.4 * ring.alpha));
      g.addColorStop(1, hexA(col, N.fillAlpha * ring.alpha));
      ctx.fillStyle = g;
      ringPath(ctx, r.x, r.y, R, r.radius, r.reach);
      ctx.fill();
    }
    if (cut) {
      // Faint spill: the full circle, so the player sees how far the sound would have gone without the walls.
      ctx.globalAlpha = ring.alpha * 0.18;
      ctx.setLineDash(N.muffledDash ?? []);
      ctx.beginPath();
      ctx.arc(r.x, r.y, R, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = ring.alpha;
    ctx.setLineDash(r.muffled && N.muffledDash ? N.muffledDash : []);
    ringPath(ctx, r.x, r.y, R, r.radius, r.reach);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

export function drawNoise(api: Canvas2DApi, detect: DetectView): void {
  if (detect.noise?.length) strokeRings(api, detect.noise);
}

// What createAudio's onCue reports for a positional sound: x, y in sim units (256 per tile), reach in tiles.
export interface SoundCue {
  x: number;
  y: number;
  reachTiles: number;
  muffled?: boolean;
  level?: number;
  reachRadii?: number[];
}

interface LiveRing {
  x: number;
  y: number;
  radius: number;
  muffled: boolean;
  level?: number;
  reach?: number[];
  // Render clock of the first frame that drew it; unset until then, since cues arrive between frames.
  t0?: number;
}

const UNITS_PER_TILE = 256;

// Sound you can see (critic A1): rings pushed from the audio listener, drawn in the noise layer, with a screen-edge
// ping for the ones whose centre is off-screen. Kept until their life ends.
export class SoundRings {
  private live: LiveRing[] = [];

  push(c: SoundCue): void {
    if (!(c.reachTiles > 0)) return;
    this.live.push({ x: c.x / UNITS_PER_TILE, y: c.y / UNITS_PER_TILE, radius: c.reachTiles, muffled: !!c.muffled, ...(c.level !== undefined ? { level: c.level } : {}), ...(c.reachRadii?.length ? { reach: c.reachRadii } : {}) });
  }

  clear(): void {
    this.live = [];
  }

  get size(): number {
    return this.live.length;
  }

  // Ages at `time`, dropping finished rings.
  current(art: ArtPack, time: number): { x: number; y: number; age: number; radius: number; level?: number; muffled: boolean; reach?: number[] }[] {
    const N = ringTokens(art);
    if (!N) return [];
    for (const r of this.live) r.t0 ??= time;
    this.live = this.live.filter((r) => time - r.t0! < (N.lifeBase ?? N.life) + (N.lifePerTile ?? 0) * r.radius);
    return this.live.map((r) => ({ x: r.x, y: r.y, age: time - r.t0!, radius: r.radius, muffled: r.muffled, ...(r.level !== undefined ? { level: r.level } : {}), ...(r.reach ? { reach: r.reach } : {}) }));
  }

  draw(api: Canvas2DApi): void {
    strokeRings(api, this.current(api.art, api.frame.time));
  }

  // CSS px, in the hud layer: a small arc on the screen edge toward each off-screen sound, faded like its ring.
  drawPings(api: Canvas2DApi): void {
    const N = ringTokens(api.art);
    if (!N) return;
    const rings = this.current(api.art, api.frame.time).map((r) => {
      const ring = noiseRing(N, r, !!api.frame.reducedMotion);
      const u = r.age / ((N.lifeBase ?? N.life) + (N.lifePerTile ?? 0) * r.radius);
      return ring ? { x: r.x, y: r.y, alpha: ring.alpha, u } : undefined;
    });
    drawEdgePings(api, rings.filter((r): r is NonNullable<typeof r> => !!r));
  }
}

// Screen-edge arcs toward world points that are off-screen (x, y tiles; alpha; u 0..1 of their life).
export function drawEdgePings(api: Canvas2DApi, pings: readonly { x: number; y: number; alpha: number; u: number }[]): void {
  {
    const { ctx, art, frame, vp } = api;
    const N = ringTokens(art);
    if (!N || !pings.length) return;
    const O = detectTokens(art.tokens)?.offscreen;
    const inset = O?.insetPx ?? 44;
    const cx = vp.w / 2;
    const cy = vp.h / 2;
    ctx.save();
    ctx.strokeStyle = art.tokens.colors[N.color] ?? "#ff00ff";
    ctx.lineWidth = 2;
    for (const r of pings) {
      const s = worldToScreenOf(frame.camera, vp, r.x, r.y);
      if (s.x >= 0 && s.y >= 0 && s.x <= vp.w && s.y <= vp.h) continue;
      const dx = s.x - cx;
      const dy = s.y - cy;
      const k = Math.min((cx - inset / 2) / Math.abs(dx || 1e-9), (cy - inset / 2) / Math.abs(dy || 1e-9));
      const a = Math.atan2(dy, dx);
      const u = r.u;
      ctx.globalAlpha = Math.min(1, r.alpha * 1.6);
      ctx.beginPath();
      ctx.arc(cx + dx * k, cy + dy * k, 6 + (frame.reducedMotion ? 6 : 12 * u), a - 0.9, a + 0.9);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// tokens.heard is not in the art pack yet: pulse size, life and strength, a run step bigger and brighter.
const HEARD = { r: 0.6, s: 0.6, alpha: 0.45, runScale: 1.35, runAlpha: 1.4, color: "state.calm" };

// Heard but not seen: a short ring at each hidden guard's step, growing to r over s and fading, and (owner r3 Q3, AI-12)
// a pair of footprints in the guard colour that stays FOOT_S, turned along his walk (from his previous heard step), so
// you can track him without seeing him. Reduced motion: a static ring that only fades. Off-screen steps get the edge ping.
const FOOT_S = 1.5;
const FOOT_STEP = 1.3;
export function drawHeard(api: Canvas2DApi, floorId: number): void {
  const { ctx, art, frame } = api;
  const H = { ...HEARD, ...((art.tokens.heard as Partial<typeof HEARD> | undefined) ?? {}) };
  const all = (frame.view.heard ?? []).filter((h) => h.floor === floorId);
  if (!all.length) return;
  ctx.save();
  const foot = tokenColor(art, art.tokens.colors["role.guard"] ? "role.guard" : H.color);
  ctx.fillStyle = foot;
  for (const h of all) {
    if (h.age >= FOOT_S) continue;
    let prev: (typeof all)[number] | undefined;
    let best = FOOT_STEP;
    for (const o of all) {
      if (o.age <= h.age) continue;
      const d = Math.hypot(o.x - h.x, o.y - h.y);
      if (d > 0.2 && d < best) (best = d), (prev = o);
    }
    const a = prev ? Math.atan2(h.y - prev.y, h.x - prev.x) : undefined;
    ctx.globalAlpha = 0.6 * (1 - h.age / FOOT_S);
    if (a === undefined) {
      ctx.beginPath();
      ctx.arc(h.x, h.y, 0.06, 0, TAU);
      ctx.fill();
      continue;
    }
    const c = Math.cos(a);
    const sn = Math.sin(a);
    for (const [along, across] of [[0.08, 0.09], [-0.08, -0.09]] as const) {
      ctx.beginPath();
      ctx.ellipse(h.x + c * along - sn * across, h.y + sn * along + c * across, 0.1, 0.05, a, 0, TAU);
      ctx.fill();
    }
  }
  ctx.strokeStyle = tokenColor(art, H.color);
  ctx.lineWidth = art.tokens.lines["thin"] ?? 0.035;
  for (const h of all) {
    if (h.age >= H.s) continue;
    const u = h.age / H.s;
    const R = H.r * (h.run ? H.runScale : 1);
    const a = Math.min(1, H.alpha * (h.run ? H.runAlpha : 1) * (0.6 + 0.4 * Math.min(1, h.level / 50)));
    ctx.globalAlpha = a * (1 - u);
    ctx.beginPath();
    ctx.arc(h.x, h.y, R * (frame.reducedMotion ? 1 : 0.3 + 0.7 * (1 - (1 - u) * (1 - u))), 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

export function heardPings(art: ArtPack, heard: readonly { x: number; y: number; age: number; run: boolean }[]): { x: number; y: number; alpha: number; u: number }[] {
  const H = { ...HEARD, ...((art.tokens.heard as Partial<typeof HEARD> | undefined) ?? {}) };
  return heard.filter((h) => h.age < H.s).map((h) => ({ x: h.x, y: h.y, u: h.age / H.s, alpha: H.alpha * (h.run ? H.runAlpha : 1) * (1 - h.age / H.s) }));
}

function worldToScreenOf(cam: { x: number; y: number; zoom: number }, vp: { w: number; h: number }, x: number, y: number): { x: number; y: number } {
  return { x: vp.w / 2 + (x - cam.x) * cam.zoom, y: vp.h / 2 + (y - cam.y) * cam.zoom };
}

function glyph(ctx: CanvasRenderingContext2D, font: string, size: number, text: string, x: number, y: number, color: string, solid: boolean, lw: number): void {
  ctx.font = font.replace("{size}", String(size));
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (solid) {
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.lineJoin = "round";
    ctx.strokeText(text, x, y);
  }
}

// Round-1 A20: who is seeing you. A dotted eye line from each observer that has the player in sight and is past curious
// to the player, in the observer's stage colour, so the source of a rising meter is never a guess.
export function drawSeenBy(api: Canvas2DApi, detect: DetectView, floorId: number, player: { x: number; y: number } | undefined): void {
  if (!player) return;
  const { ctx, art } = api;
  ctx.save();
  ctx.lineWidth = art.tokens.lines["thin"] ?? 0.035;
  ctx.setLineDash([0.06, 0.12]);
  ctx.lineCap = "round";
  for (const o of detect.observers) {
    if (o.floor !== floorId || o.down || !o.inSight || o.stage === "unaware" || o.stage === "curious") continue;
    const look = arcDraw(art, detect.stages, o)?.look;
    if (!look) continue;
    const d = Math.hypot(player.x - o.x, player.y - o.y);
    if (d < 0.8) continue;
    const ux = (player.x - o.x) / d;
    const uy = (player.y - o.y) / d;
    ctx.strokeStyle = look.color;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.moveTo(o.x + ux * 0.55, o.y + uy * 0.55);
    ctx.lineTo(player.x - ux * 0.4, player.y - uy * 0.4);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawArcs(api: Canvas2DApi, detect: DetectView, floorId: number, cache: DetectCache): void {
  const { ctx, art, frame, vp } = api;
  const D = detectTokens(art.tokens);
  if (!D) return;
  const A = D.arc;
  const a0 = (A.startDeg * Math.PI) / 180;
  const G = art.tokens.glow;
  // shadowBlur is in device px whatever the transform, so the glow size in tiles is scaled by the zoom here.
  const blur = G.maxBlur * G.global * (G.levels[A.glow] ?? 0) * frame.camera.zoom * vp.dpr;
  const FX = art.tokens.fx as { stagePop?: { s: number; grow: number; glyphGrow: number }; spotted?: { guardRingS: number; guardRingGrow: number } } | undefined;
  const rank = (id: string) => detect.stages.findIndex((s) => s.id === id);
  for (const o of detect.observers) {
    if (o.meter < 1) cache.spottedAt.delete(o.id);
    else if (!cache.spottedAt.has(o.id)) cache.spottedAt.set(o.id, frame.time);
    const was = cache.stageOf.get(o.id);
    if (!was) cache.stageOf.set(o.id, { stage: o.stage, at: -Infinity });
    else if (was.stage !== o.stage) cache.stageOf.set(o.id, { stage: o.stage, at: rank(o.stage) > rank(was.stage) ? frame.time : -Infinity });
    if (o.floor !== floorId || o.down) continue;
    const arc = arcDraw(art, detect.stages, o);
    if (!arc) continue;
    // Stage pop: ring and glyph swell for a moment on every stage up; reduced motion keeps only the glyph change.
    const P = FX?.stagePop;
    const pu = P ? (frame.time - (cache.stageOf.get(o.id)?.at ?? -Infinity)) / P.s : 1;
    const pop = P && !frame.reducedMotion && pu >= 0 && pu < 1 ? Math.sin(Math.PI * pu) : 0;
    const r = A.radius * (1 + (P?.grow ?? 0) * pop);
    ctx.save();
    ctx.lineCap = "butt";
    ctx.lineWidth = A.width;
    ctx.strokeStyle = arc.track;
    ctx.globalAlpha = A.trackAlpha;
    ctx.setLineDash(arc.dashed ? A.trackDash : []);
    ctx.beginPath();
    ctx.arc(o.x, o.y, r, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = A.tickAlpha;
    ctx.lineWidth = art.tokens.lines.hair ?? 0.02;
    ctx.strokeStyle = art.tokens.colors["text.label"] ?? "#ff00ff";
    for (const u of arc.ticks) {
      const a = a0 + TAU * u;
      const c = Math.cos(a);
      const s = Math.sin(a);
      ctx.beginPath();
      ctx.moveTo(o.x + c * (r - A.tickLen / 2), o.y + s * (r - A.tickLen / 2));
      ctx.lineTo(o.x + c * (r + A.tickLen / 2), o.y + s * (r + A.tickLen / 2));
      ctx.stroke();
    }
    ctx.globalAlpha = arc.alpha;
    ctx.lineWidth = A.width;
    ctx.strokeStyle = arc.look.color;
    ctx.lineCap = "round";
    ctx.shadowColor = arc.look.color;
    ctx.shadowBlur = blur < 0.5 ? 0 : blur;
    ctx.beginPath();
    ctx.arc(o.x, o.y, r, a0, a0 + TAU * arc.fill);
    ctx.stroke();
    const t0 = cache.spottedAt.get(o.id);
    if (o.meter >= 1 && t0 !== undefined && !frame.reducedMotion) {
      // Spotted: the spotting observer's ring expands to guardRingGrow over guardRingS (fx.spotted).
      const S = FX?.spotted;
      const u = (frame.time - t0) / (S?.guardRingS ?? A.pulseS);
      if (u >= 0 && u < 1) {
        ctx.globalAlpha = 1 - u;
        ctx.beginPath();
        ctx.arc(o.x, o.y, A.radius * (1 + (S?.guardRingGrow ?? A.pulseGrow) * u), 0, TAU);
        ctx.stroke();
      }
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    const gs = D.glyph.size * (1 + (P?.glyphGrow ?? 0) * pop);
    glyph(ctx, art.tokens.font, gs, arc.look.glyph, o.x, o.y - r - D.glyph.gap, arc.look.color, arc.look.solid, art.tokens.lines[D.glyph.outline] ?? 0.02);
    ctx.restore();
  }
}

interface LightMeterTokens {
  segments: number;
  segW: number;
  segH: number;
  segGap: number;
  on: string;
  off: string;
  textSize: number;
  text: string;
  textHidden: string;
  panel: string;
  panelAlpha: number;
  margin: number;
  labels: Record<string, string>;
}

// CSS px. Bottom-left: the light meter row, the detection row (glyph, stage word, 3 pips) above it; off-screen arrows.
// Accessibility review (team/qa/ACCESSIBILITY.md): HUD text at least this size at 1080p.
const HUD_TEXT_PX = 18;

export function drawHud(api: Canvas2DApi, detect: DetectView): void {
  const { ctx, art, frame, vp } = api;
  const C = art.tokens.colors;
  const H = (art.tokens.hud as { lightMeter?: LightMeterTokens } | undefined)?.lightMeter;
  const hud = detect.hud;
  if (H && hud) {
    // Readable from the couch: the whole panel scales so its text is HUD_TEXT_PX at a 1080 px tall window, and never
    // drops below the pack's own size on small windows.
    const k = Math.max(1, (HUD_TEXT_PX / H.textSize) * (vp.h / 1080)) * (frame.textScale ?? 1);
    ctx.save();
    ctx.translate(0, vp.h);
    ctx.scale(k, k);
    const step = H.segW + H.segGap;
    const rowH = Math.max(H.segH, H.textSize) + 12;
    // The panel's left padding is 10, so the margin must cover it or the panel starts off-screen.
    const x = Math.max(H.margin, 10) + 6;
    const yLight = -H.margin - rowH / 2;
    const yDet = yLight - rowH;
    ctx.font = art.tokens.font.replace("{size}", String(H.textSize));
    const words = Math.max(...["LIGHT  DARK", "LIGHT  DIM", "LIGHT  LIT", "SUSPICIOUS  ", "ALERTING  "].map((w) => ctx.measureText(w)?.width || 150));
    const panelW = H.segments * step + 10 + words + 16;
    ctx.fillStyle = hexA(C[H.panel] ?? "#000000", H.panelAlpha);
    ctx.fillRect(x - 10, yDet - rowH / 2, panelW + 20, rowH * 2);
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    const lit = Math.ceil(hud.light * H.segments - 0.01);
    for (let i = 0; i < H.segments; i++) {
      ctx.fillStyle = C[i < lit ? H.on : H.off] ?? "#ff00ff";
      ctx.fillRect(x + i * step, yLight - H.segH / 2, H.segW, H.segH);
    }
    ctx.fillStyle = C[hud.band === "dark" ? H.textHidden : H.text] ?? "#ff00ff";
    ctx.fillText(`LIGHT  ${H.labels[hud.band] ?? hud.band.toUpperCase()}`, x + H.segments * step + 10, yLight);

    // Never colour alone: glyph + word + pip count all carry the stage.
    const look = stageLook(art, detect.stages, hud.stage, hud.meter);
    const col = look?.color ?? C[H.text] ?? "#ff00ff";
    const pip = H.segH;
    for (let i = 0; i < hud.maxPips; i++) {
      const px = x + i * (pip + H.segGap);
      ctx.lineWidth = 1.5;
      // Empty pips in hud.pipOff (QA V1: 3:1 on the panel for non-text marks).
      ctx.strokeStyle = i < hud.pips ? col : (C["hud.pipOff"] ?? C["hud.textDim"] ?? "#ff00ff");
      ctx.strokeRect(px + 0.75, yDet - pip / 2 + 0.75, pip - 1.5, pip - 1.5);
      if (i < hud.pips) {
        ctx.fillStyle = col;
        ctx.fillRect(px, yDet - pip / 2, pip, pip);
      }
    }
    const tx = x + H.segments * step + 10;
    if (look) glyph(ctx, art.tokens.font, H.textSize + 2, look.glyph, tx + 5, yDet, col, look.solid, 1.5);
    ctx.font = art.tokens.font.replace("{size}", String(H.textSize));
    ctx.textAlign = "left";
    ctx.fillStyle = look ? col : (C[H.text] ?? "#ff00ff");
    ctx.fillText(hud.stage === "unaware" ? "UNSEEN" : hud.stage.toUpperCase(), tx + (look ? 16 : 0), yDet);
    ctx.restore();
  }

  const D = detectTokens(art.tokens);
  if (!D) return;
  const O = D.offscreen;
  const a0 = (D.arc.startDeg * Math.PI) / 180;
  for (const { observer: o, x, y, angle } of offscreenArrows(detect.observers, frame.camera, vp, O.max, O.insetPx)) {
    const arc = arcDraw(art, detect.stages, o);
    if (!arc) continue;
    const R = O.ringPx;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = hexA(C[O.panel] ?? "#000000", O.panelAlpha);
    ctx.beginPath();
    ctx.arc(0, 0, R + 4, 0, TAU);
    ctx.fill();
    ctx.lineWidth = O.ringWidthPx;
    ctx.strokeStyle = arc.track;
    ctx.globalAlpha = D.arc.trackAlpha;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = arc.alpha;
    ctx.strokeStyle = arc.look.color;
    ctx.beginPath();
    ctx.arc(0, 0, R, a0, a0 + TAU * arc.fill);
    ctx.stroke();
    ctx.globalAlpha = 1;
    glyph(ctx, art.tokens.font, O.glyphPx, arc.look.glyph, 0, 1, arc.look.color, arc.look.solid, 1.5);
    ctx.rotate(angle);
    ctx.fillStyle = arc.look.color;
    ctx.beginPath();
    ctx.moveTo(R + 6 + O.sizePx, 0);
    ctx.lineTo(R + 6, -O.sizePx * 0.6);
    ctx.lineTo(R + 6, O.sizePx * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
