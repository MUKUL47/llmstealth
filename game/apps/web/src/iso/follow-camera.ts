// The iso follow camera, ported from the forge viewer's walk mode (forge/viewer/walk-mode.js): a critically damped
// lag on the player, a look-ahead along his velocity, and a wheel zoom that narrows the orthographic view.
export const CAMERA_SMOOTH = 0.22;
export const LOOK_AHEAD_S = 0.45;
export const LOOK_AHEAD_MAX = 1.6;
export const LOOK_AHEAD_SMOOTH = 0.5;
export const ZOOM_MIN = 1;
export const ZOOM_MAX = 2.6;
// A jump this far in one frame (a rewind, a restart, a level change) is a cut, not a pan.
const CUT_TILES = 6;

// Critically damped spring toward a target (Game Programming Gems 4, 1.10, the form Unity's SmoothDamp uses).
export function smoothDamp(cur: number, target: number, vel: { v: number }, smooth: number, dt: number): number {
  const omega = 2 / smooth;
  const x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = cur - target;
  const temp = (vel.v + omega * change) * dt;
  vel.v = (vel.v - omega * temp) * exp;
  return target + (change + temp) * exp;
}

export class FollowCamera {
  x = NaN;
  y = NaN;
  zoom = 1;
  zoomWant = 1;
  private vx = { v: 0 };
  private vy = { v: 0 };
  private ax = 0;
  private ay = 0;
  private avx = { v: 0 };
  private avy = { v: 0 };
  private last: { x: number; y: number } | undefined;

  // Wheel delta in pixels (WheelEvent.deltaY): up zooms in.
  wheel(deltaY: number): void {
    this.zoomWant = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, this.zoomWant * Math.exp(-deltaY * 0.0015)));
  }

  snap(p: { x: number; y: number }): void {
    this.x = p.x;
    this.y = p.y;
    this.ax = this.ay = 0;
    this.vx.v = this.vy.v = this.avx.v = this.avy.v = 0;
    this.last = { ...p };
  }

  // `p` is the player's drawn spot this frame; returns the floor point the camera looks at.
  update(p: { x: number; y: number }, dt: number, reducedMotion = false): { x: number; y: number; zoom: number } {
    if (!Number.isFinite(this.x) || !this.last || Math.hypot(p.x - this.last.x, p.y - this.last.y) > CUT_TILES) this.snap(p);
    const d = Math.max(1e-4, dt);
    const velX = (p.x - this.last!.x) / d;
    const velY = (p.y - this.last!.y) / d;
    this.last = { ...p };
    if (reducedMotion) {
      this.zoom = this.zoomWant;
      this.x = p.x;
      this.y = p.y;
      return { x: p.x, y: p.y, zoom: this.zoom };
    }
    let ax = velX * LOOK_AHEAD_S;
    let ay = velY * LOOK_AHEAD_S;
    const al = Math.hypot(ax, ay);
    if (al > LOOK_AHEAD_MAX) (ax *= LOOK_AHEAD_MAX / al), (ay *= LOOK_AHEAD_MAX / al);
    this.ax = smoothDamp(this.ax, ax, this.avx, LOOK_AHEAD_SMOOTH, d);
    this.ay = smoothDamp(this.ay, ay, this.avy, LOOK_AHEAD_SMOOTH, d);
    this.x = smoothDamp(this.x, p.x + this.ax, this.vx, CAMERA_SMOOTH, d);
    this.y = smoothDamp(this.y, p.y + this.ay, this.vy, CAMERA_SMOOTH, d);
    this.zoom += (this.zoomWant - this.zoom) * (1 - Math.exp(-d * 8));
    return { x: this.x, y: this.y, zoom: this.zoom };
  }
}
