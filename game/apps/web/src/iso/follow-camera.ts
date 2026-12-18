// The iso follow camera, ported from the forge viewer's walk mode (forge/viewer/walk-mode.js): a critically damped
// lag on the player, a look-ahead along his velocity, and a wheel zoom that narrows the orthographic view.
export const CAMERA_SMOOTH = 0.22;
// Loop 1 UX critic 9: the view trailed the player (he drifted to the edge he walked toward). The look-ahead is now
// about 2 tiles at a walk and 2.5 at a run, so the camera leads; still critically damped, so it never overshoots.
export const LOOK_AHEAD_S = 1.2;
export const LOOK_AHEAD_MAX = 2.5;
export const LOOK_AHEAD_SMOOTH = 0.4;
// Out to 0.7x for planning (UX critic 10); the level clamp still stops it where the view would pass the map.
export const ZOOM_MIN = 0.7;
export const ZOOM_MAX = 2.6;
// A jump this far in one frame (a rewind, a restart, a level change) is a cut, not a pan.
const CUT_TILES = 6;
// Loop 2 (gameplay 8, ux 10): the lead unwound for 0.8-2 s after a stop, so the world slid on after the player had
// stopped. Below STOP_SPEED the lead is held where it is and the camera closes its last gap on STOP_SMOOTH, settling
// inside 0.3 s; the lead only changes again when he moves.
export const STOP_SPEED = 0.15;
export const STOP_SMOOTH = 0.07;
// Frames the speed must stay under STOP_SPEED before it counts as a stop (an interpolated walk can dip for one).
const STOP_FRAMES = 3;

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
  private slow = 0;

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

  // `p` is the player's drawn spot this frame; returns the floor point the camera looks at. `keep` is the level clamp
  // (the nearest camera target that keeps the view over the level).
  update(p: { x: number; y: number }, dt: number, reducedMotion = false, keep?: (t: { x: number; y: number }) => { x: number; y: number }): { x: number; y: number; zoom: number } {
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
    this.slow = Math.hypot(velX, velY) < STOP_SPEED ? this.slow + 1 : 0;
    const stopped = this.slow >= STOP_FRAMES;
    if (stopped) this.avx.v = this.avy.v = 0;
    else {
      let ax = velX * LOOK_AHEAD_S;
      let ay = velY * LOOK_AHEAD_S;
      const al = Math.hypot(ax, ay);
      if (al > LOOK_AHEAD_MAX) (ax *= LOOK_AHEAD_MAX / al), (ay *= LOOK_AHEAD_MAX / al);
      this.ax = smoothDamp(this.ax, ax, this.avx, LOOK_AHEAD_SMOOTH, d);
      this.ay = smoothDamp(this.ay, ay, this.avy, LOOK_AHEAD_SMOOTH, d);
    }
    const speed = Math.hypot(velX, velY);
    const t = keep ? edgeTarget({ x: this.x, y: this.y }, { x: p.x + this.ax, y: p.y + this.ay }, stopped || speed < STOP_SPEED ? undefined : { x: velX / speed, y: velY / speed }, keep) : { x: p.x + this.ax, y: p.y + this.ay };
    const smooth = stopped ? STOP_SMOOTH : CAMERA_SMOOTH;
    this.x = smoothDamp(this.x, t.x, this.vx, smooth, d);
    this.y = smoothDamp(this.y, t.y, this.vy, smooth, d);
    this.zoom += (this.zoomWant - this.zoom) * (1 - Math.exp(-d * 8));
    return { x: this.x, y: this.y, zoom: this.zoom };
  }
}

// The level clamp works per map axis, and the map axes are screen diagonals: running screen-down into the bottom edge,
// the clamped target slid along that edge and took the camera 204 px sideways (loop 2 gameplay 8). While the clamp
// bites on a moving player, the camera moves only along his travel, as far as the level allows; along an edge he runs
// beside, that is the edge itself. From outside the level (a cut, a zoom-out) the plain clamp applies.
export function edgeTarget(cam: { x: number; y: number }, t: { x: number; y: number }, travel: { x: number; y: number } | undefined, keep: (t: { x: number; y: number }) => { x: number; y: number }): { x: number; y: number } {
  const tc = keep(t);
  if ((Math.abs(tc.x - t.x) < 1e-4 && Math.abs(tc.y - t.y) < 1e-4) || !inside(cam, keep)) return tc;
  // Standing by an edge the camera stays put: sliding to the plain clamp after a stop was the old 0.8-2 s drift.
  if (!travel) return cam;
  const along = (tc.x - cam.x) * travel.x + (tc.y - cam.y) * travel.y;
  return keepOnLine(cam, { x: cam.x + travel.x * along, y: cam.y + travel.y * along }, keep);
}

const inside = (q: { x: number; y: number }, keep: (t: { x: number; y: number }) => { x: number; y: number }) => {
  const k = keep(q);
  return Math.abs(k.x - q.x) < 1e-4 && Math.abs(k.y - q.y) < 1e-4;
};

// The farthest point from `cam` toward `t` that the level allows (cam must be inside).
export function keepOnLine(cam: { x: number; y: number }, t: { x: number; y: number }, keep: (t: { x: number; y: number }) => { x: number; y: number }): { x: number; y: number } {
  if (inside(t, keep)) return t;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 14; i++) {
    const m = (lo + hi) / 2;
    if (inside({ x: cam.x + (t.x - cam.x) * m, y: cam.y + (t.y - cam.y) * m }, keep)) lo = m;
    else hi = m;
  }
  return { x: cam.x + (t.x - cam.x) * lo, y: cam.y + (t.y - cam.y) * lo };
}
