// Camera maths shared by every renderer: plain data in, plain data out, so it is tested without a canvas.

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  w: number;
  h: number;
}

// x, y: the world point (tiles) at the centre of the screen. zoom: CSS px per tile.
export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

// CSS px, plus the device pixel ratio the backing store uses.
export interface Viewport {
  w: number;
  h: number;
  dpr: number;
}

// World tiles to device px: device = world * scale + (ox, oy).
export interface ViewTransform {
  scale: number;
  ox: number;
  oy: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// A map narrower than the screen is centred on that axis instead of pinned to one side.
export function clampCamera(cam: Camera, map: Size, vp: Viewport): Camera {
  const hx = vp.w / 2 / cam.zoom;
  const hy = vp.h / 2 / cam.zoom;
  return {
    zoom: cam.zoom,
    x: map.w <= 2 * hx ? map.w / 2 : clamp(cam.x, hx, map.w - hx),
    y: map.h <= 2 * hy ? map.h / 2 : clamp(cam.y, hy, map.h - hy),
  };
}

// Exponential approach: the same distance is covered per second whatever the frame rate.
export function followCamera(cam: Camera, target: Point, dt: number, rate: number): Camera {
  const k = 1 - Math.exp(-rate * Math.max(0, dt));
  return { zoom: cam.zoom, x: cam.x + (target.x - cam.x) * k, y: cam.y + (target.y - cam.y) * k };
}

export function fitZoom(map: Size, vp: Viewport, marginPx = 0): number {
  return Math.max(1e-6, Math.min((vp.w - 2 * marginPx) / map.w, (vp.h - 2 * marginPx) / map.h));
}

// The offset is rounded to whole device pixels: a sub-pixel offset that changes every frame makes thin lines shimmer.
export function cameraTransform(cam: Camera, vp: Viewport): ViewTransform {
  const scale = cam.zoom * vp.dpr;
  return {
    scale,
    ox: Math.round((vp.w / 2 - cam.x * cam.zoom) * vp.dpr),
    oy: Math.round((vp.h / 2 - cam.y * cam.zoom) * vp.dpr),
  };
}

// Both conversions go through the snapped transform so a click lands exactly where the thing was drawn.
export function worldToScreen(cam: Camera, vp: Viewport, p: Point): Point {
  const t = cameraTransform(cam, vp);
  return { x: (p.x * t.scale + t.ox) / vp.dpr, y: (p.y * t.scale + t.oy) / vp.dpr };
}

export function screenToWorld(cam: Camera, vp: Viewport, p: Point): Point {
  const t = cameraTransform(cam, vp);
  return { x: (p.x * vp.dpr - t.ox) / t.scale, y: (p.y * vp.dpr - t.oy) / t.scale };
}

// tokens.camera, plus the owner's lean and idle zoom (owner yes #6); the extra fields fall back to these defaults until
// the art pack names them.
export interface CameraTokens {
  followRate?: number;
  // Most the camera leans toward the cursor or right stick, tiles.
  leanTiles?: number;
  // Share of the player-to-cursor distance the camera leans, before the cap.
  leanShare?: number;
  // Per second, how fast the lean and the zoom ease toward their targets.
  lookAheadRate?: number;
  // Zoom factor once the player has stood still for idleS seconds (below 1 zooms out).
  idleZoom?: number;
  idleS?: number;
  // Seconds of the zoom tween.
  zoomS?: number;
  // Critic round 2 A18 (owner Q3): world tiles the screen height shows at play zoom, the same at every resolution.
  tilesTall?: number;
  // Floor for the play zoom on tiny windows, CSS px per tile.
  minTilePx?: number;
}

// Play zoom (CSS px per tile) from the screen height, so a 1080p player sees the same world as a 720p one. Whole px:
// the transform snaps offsets to device px, and a whole zoom keeps tile edges on the same pixel phase.
export function zoomForViewport(vp: Pick<Viewport, "h">, tilesTall: number, minTilePx = 1): number {
  return Math.max(minTilePx, Math.round(vp.h / Math.max(1, tilesTall)));
}

// Critic round 2 A19: the camera is clamped to the map on the real screen, so HUD panels sit over the dark outside;
// only when a point that matters (the player) would end up under a panel is the camera pushed, by the least amount,
// until that point is back inside `safe` (CSS px).
export function keepInSafe(cam: Camera, vp: Viewport, p: Point, safe: { l: number; t: number; r: number; b: number }): Camera {
  const sx = vp.w / 2 + (p.x - cam.x) * cam.zoom;
  const sy = vp.h / 2 + (p.y - cam.y) * cam.zoom;
  let dx = 0;
  let dy = 0;
  if (safe.r - safe.l > 0) dx = sx < safe.l ? sx - safe.l : sx > safe.r ? sx - safe.r : 0;
  if (safe.b - safe.t > 0) dy = sy < safe.t ? sy - safe.t : sy > safe.b ? sy - safe.b : 0;
  if (!dx && !dy) return cam;
  return { ...cam, x: cam.x + dx / cam.zoom, y: cam.y + dy / cam.zoom };
}

export const CAMERA_DEFAULTS = { followRate: 8, leanTiles: 2, leanShare: 0.35, lookAheadRate: 3, idleZoom: 0.9, idleS: 1.5, zoomS: 0.45 } as const;

// The lean offset for an aim point: a share of the player-to-aim vector, capped to leanTiles.
export function leanOffset(from: Point, aim: Point | undefined, share: number, max: number): Point {
  if (!aim) return { x: 0, y: 0 };
  const dx = (aim.x - from.x) * share;
  const dy = (aim.y - from.y) * share;
  const d = Math.hypot(dx, dy);
  const k = d > max ? max / d : 1;
  return { x: dx * k, y: dy * k };
}

export interface CameraUpdate {
  // World point the player aims at (cursor), or the player plus the right stick scaled to leanTiles / leanShare.
  aim?: Point;
  // prefers-reduced-motion: no lean, the zoom snaps.
  reducedMotion?: boolean;
  // Held map view (Tab): ease out to fit the whole level, centred; back to the player on release.
  overview?: boolean;
}

export interface CameraRigOptions {
  zoom: number;
  // Per second; 8 closes about 99.97% of the gap in one second.
  rate?: number;
  tokens?: CameraTokens;
}

// The only stateful piece: remembers where the camera was so following can smooth between frames.
export class CameraRig {
  private cam: Camera | null = null;
  zoom: number;
  readonly rate: number;
  readonly tokens: Required<CameraTokens>;
  // Eased lean (tiles) and zoom factor, and how long the follow target has not moved.
  lean: Point = { x: 0, y: 0 };
  zoomK = 1;
  still = 0;
  private lastTarget: Point | null = null;
  private wasOverview = false;

  constructor(opts: CameraRigOptions) {
    this.zoom = opts.zoom;
    this.tokens = { ...CAMERA_DEFAULTS, ...(opts.tokens ?? {}) } as Required<CameraTokens>;
    this.rate = opts.rate ?? opts.tokens?.followRate ?? 8;
  }

  get camera(): Camera | null {
    return this.cam;
  }

  // Jump without smoothing (level start, teleport).
  snapTo(target: Point, map: Size, vp: Viewport): Camera {
    this.cam = clampCamera({ x: target.x, y: target.y, zoom: this.zoom }, map, vp);
    return this.cam;
  }

  // Lean and idle zoom run only when `opts` is given, so a caller that never aims keeps the plain follow.
  update(target: Point, dt: number, map: Size, vp: Viewport, opts?: CameraUpdate): Camera {
    if (!opts) {
      if (!this.cam) return this.snapTo(target, map, vp);
      this.cam = clampCamera(followCamera({ ...this.cam, zoom: this.zoom }, target, dt, this.rate), map, vp);
      return this.cam;
    }
    const T = this.tokens;
    const step = Math.max(0, dt);
    const lt = this.lastTarget;
    this.still = lt && Math.hypot(target.x - lt.x, target.y - lt.y) < 1e-4 ? this.still + step : 0;
    this.lastTarget = { x: target.x, y: target.y };
    const want = opts.reducedMotion ? { x: 0, y: 0 } : leanOffset(target, opts.aim, T.leanShare, T.leanTiles);
    const k = 1 - Math.exp(-T.lookAheadRate * step);
    this.lean = opts.reducedMotion ? want : { x: this.lean.x + (want.x - this.lean.x) * k, y: this.lean.y + (want.y - this.lean.y) * k };
    // Easing never overshoots, but clamp anyway so the lean is never more than the cap.
    const L = Math.hypot(this.lean.x, this.lean.y);
    if (L > T.leanTiles) this.lean = { x: (this.lean.x * T.leanTiles) / L, y: (this.lean.y * T.leanTiles) / L };
    // 0.94 leaves a margin so the outer walls are not flush with the screen edge.
    const fitK = (0.94 * Math.min(vp.w / Math.max(1, map.w), vp.h / Math.max(1, map.h))) / this.zoom;
    const zoomTo = opts.overview ? Math.min(1, fitK) : this.still >= T.idleS ? T.idleZoom : 1;
    // zoomS is the tween time; 3/zoomS as a rate closes 95% of the gap in that time.
    this.zoomK = opts.reducedMotion ? zoomTo : this.zoomK + (zoomTo - this.zoomK) * (1 - Math.exp((-3 / Math.max(1e-3, T.zoomS)) * step));
    const zoom = this.zoom * this.zoomK;
    const goal = opts.overview ? { x: map.w / 2, y: map.h / 2 } : { x: target.x + this.lean.x, y: target.y + this.lean.y };
    if (!this.cam) return this.snapTo(goal, map, vp);
    if (opts.reducedMotion && (opts.overview || this.wasOverview)) {
      this.wasOverview = !!opts.overview;
      this.cam = clampCamera({ ...goal, zoom }, map, vp);
      return this.cam;
    }
    this.wasOverview = !!opts.overview;
    const moved = followCamera({ ...this.cam, zoom }, goal, dt, this.rate);
    this.cam = clampCamera(moved, map, vp);
    return this.cam;
  }
}
