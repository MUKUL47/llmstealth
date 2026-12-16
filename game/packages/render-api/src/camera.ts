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

export interface CameraRigOptions {
  zoom: number;
  // Per second; 8 closes about 99.97% of the gap in one second.
  rate?: number;
}

// The only stateful piece: remembers where the camera was so following can smooth between frames.
export class CameraRig {
  private cam: Camera | null = null;
  zoom: number;
  readonly rate: number;

  constructor(opts: CameraRigOptions) {
    this.zoom = opts.zoom;
    this.rate = opts.rate ?? 8;
  }

  get camera(): Camera | null {
    return this.cam;
  }

  // Jump without smoothing (level start, teleport).
  snapTo(target: Point, map: Size, vp: Viewport): Camera {
    this.cam = clampCamera({ x: target.x, y: target.y, zoom: this.zoom }, map, vp);
    return this.cam;
  }

  update(target: Point, dt: number, map: Size, vp: Viewport): Camera {
    if (!this.cam) return this.snapTo(target, map, vp);
    const moved = followCamera({ ...this.cam, zoom: this.zoom }, target, dt, this.rate);
    this.cam = clampCamera(moved, map, vp);
    return this.cam;
  }
}
