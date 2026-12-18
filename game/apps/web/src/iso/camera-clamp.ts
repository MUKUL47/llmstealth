import { pickFloor, projectFloor } from "./pick.js";

// Keeps the iso follow camera over the level (3D critic round 2, fix 1): the 2D rig's clamp works on flat map edges,
// which mean nothing once the view is rotated 45 degrees and tilted.

export interface Bounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface ViewSize {
  halfW: number;
  halfH: number;
  elevDeg?: number;
}

// Tiles the view may hang past the level's edge: the border wall and its shadow, not black void.
export const CLAMP_MARGIN = 0.75;
// How far from the screen centre the player may sit when the clamp holds the camera (fraction of the half view).
export const PLAYER_SAFE = { x: 0.7, y: 0.6 };

// Normalised screen spots whose floor point must stay over the level: the four edge midpoints. A rotated view's
// corners reach about twice as far along the map diagonals, so demanding them as well would pin every frame to the
// map centre; their small triangles of void are accepted.
const SAMPLES: readonly [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

// The floor offset from the camera target to the floor point under normalised screen spot (nx, ny).
export function floorOffset(v: ViewSize, nx: number, ny: number): { x: number; y: number } {
  const p = pickFloor({ x: 0, y: 0, halfW: v.halfW, halfH: v.halfH, elevDeg: v.elevDeg }, nx + 1, 1 - ny, 2, 2)!;
  return { x: p.x, y: p.y };
}

// The smallest zoom factor (multiplying the one `v` was measured at) at which the sampled spots fit inside the level.
export function minZoom(v: ViewSize, b: Bounds, margin = CLAMP_MARGIN): number {
  const offs = SAMPLES.map(([nx, ny]) => floorOffset(v, nx, ny));
  const spanX = Math.max(...offs.map((o) => o.x)) - Math.min(...offs.map((o) => o.x));
  const spanY = Math.max(...offs.map((o) => o.y)) - Math.min(...offs.map((o) => o.y));
  return Math.max(spanX / (b.x1 - b.x0 + 2 * margin), spanY / (b.y1 - b.y0 + 2 * margin));
}

// The camera target nearest `t` that keeps the view over the level, then pulled back just enough that `player` stays
// inside the safe part of the screen (seeing him beats hiding the void).
export function clampTarget(t: { x: number; y: number }, player: { x: number; y: number } | undefined, v: ViewSize, b: Bounds, margin = CLAMP_MARGIN): { x: number; y: number } {
  let loX = -Infinity;
  let hiX = Infinity;
  let loY = -Infinity;
  let hiY = Infinity;
  for (const [nx, ny] of SAMPLES) {
    const o = floorOffset(v, nx, ny);
    loX = Math.max(loX, b.x0 - margin - o.x);
    hiX = Math.min(hiX, b.x1 + margin - o.x);
    loY = Math.max(loY, b.y0 - margin - o.y);
    hiY = Math.min(hiY, b.y1 + margin - o.y);
  }
  const out = {
    x: loX > hiX ? (loX + hiX) / 2 : Math.min(hiX, Math.max(loX, t.x)),
    y: loY > hiY ? (loY + hiY) / 2 : Math.min(hiY, Math.max(loY, t.y)),
  };
  if (!player) return out;
  const s = projectFloor({ ...out, halfW: v.halfW, halfH: v.halfH, elevDeg: v.elevDeg }, player, 2, 2);
  const nx = s.x - 1;
  const ny = 1 - s.y;
  const cx = Math.min(PLAYER_SAFE.x, Math.max(-PLAYER_SAFE.x, nx));
  const cy = Math.min(PLAYER_SAFE.y, Math.max(-PLAYER_SAFE.y, ny));
  if (cx === nx && cy === ny) return out;
  const o = floorOffset(v, cx, cy);
  return { x: player.x - o.x, y: player.y - o.y };
}
