// Screen to floor for the iso view without Three.js: the orthographic camera at the game's fixed angle, a ray through
// the pixel, and its hit on the floor plane (tile x is world x, tile y is world z, up is y).

export const ISO_ELEV_DEG = 35;
export const ISO_YAW_DEG = 45;

export interface IsoCam {
  // The floor point the camera looks at, tiles.
  x: number;
  y: number;
  // Half the view in world units across and up the screen.
  halfW: number;
  halfH: number;
  elevDeg?: number;
  yawDeg?: number;
}

export interface FloorPick {
  x: number;
  y: number;
  tx: number;
  ty: number;
}

type V = [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V): V => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

// The camera's right, up and back axes as Three's lookAt builds them (back points from the target to the eye).
export function isoBasis(elevDeg = ISO_ELEV_DEG, yawDeg = ISO_YAW_DEG): { right: V; up: V; back: V } {
  const e = (elevDeg * Math.PI) / 180;
  const y = (yawDeg * Math.PI) / 180;
  const back: V = norm([Math.cos(e) * Math.sin(y), Math.sin(e), Math.cos(e) * Math.cos(y)]);
  const right = norm(cross([0, 1, 0], back));
  const up = cross(back, right);
  return { right, up, back };
}

// The floor point under CSS pixel (sx, sy) of a w x h view; `floorY` lifts the plane (a raised floor), tiles.
export function pickFloor(cam: IsoCam, sx: number, sy: number, w: number, h: number, floorY = 0): FloorPick | undefined {
  if (w <= 0 || h <= 0) return undefined;
  const { right, up, back } = isoBasis(cam.elevDeg, cam.yawDeg);
  const nx = (sx / w) * 2 - 1;
  const ny = 1 - (sy / h) * 2;
  const o: V = [cam.x + right[0] * nx * cam.halfW + up[0] * ny * cam.halfH, right[1] * nx * cam.halfW + up[1] * ny * cam.halfH, cam.y + right[2] * nx * cam.halfW + up[2] * ny * cam.halfH];
  const d = sub([0, 0, 0], back);
  if (Math.abs(d[1]) < 1e-9) return undefined;
  const t = (floorY - o[1]) / d[1];
  const x = o[0] + d[0] * t;
  const z = o[2] + d[2] * t;
  return { x, y: z, tx: Math.floor(x), ty: Math.floor(z) };
}

// The inverse: CSS pixel of a floor point (lifted `h` tiles).
export function projectFloor(cam: IsoCam, p: { x: number; y: number }, w: number, h: number, lift = 0): { x: number; y: number } {
  const { right, up } = isoBasis(cam.elevDeg, cam.yawDeg);
  const rel: V = [p.x - cam.x, lift, p.y - cam.y];
  const nx = (rel[0] * right[0] + rel[1] * right[1] + rel[2] * right[2]) / cam.halfW;
  const ny = (rel[0] * up[0] + rel[1] * up[1] + rel[2] * up[2]) / cam.halfH;
  return { x: ((nx + 1) / 2) * w, y: ((1 - ny) / 2) * h };
}

// A click on a wall top or a prop's side lands, on the floor plane, inside the solid (or behind it). What the player
// pointed at is the floor in front of it, toward the camera: walk the pick ray back up until it is over an open tile
// (loop 2 ux 2). `maxTiles` covers the tallest solid at this camera angle.
export function frontFloor(p: { x: number; y: number }, open: (tx: number, ty: number) => boolean, maxTiles = 4, yawDeg = ISO_YAW_DEG): { x: number; y: number } | undefined {
  if (open(Math.floor(p.x), Math.floor(p.y))) return p;
  const y = (yawDeg * Math.PI) / 180;
  const dx = Math.sin(y);
  const dy = Math.cos(y);
  for (let s = 0.1; s <= maxTiles; s += 0.1) {
    const q = { x: p.x + dx * s, y: p.y + dy * s };
    if (open(Math.floor(q.x), Math.floor(q.y))) return q;
  }
  return undefined;
}
